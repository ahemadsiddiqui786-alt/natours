#!/usr/bin/env node
/* eslint-disable */
/**
 * Downloads a Linux MongoDB binary compatible with Vercel's Amazon Linux 2023
 * runtime (glibc 2.34 + OpenSSL 3) and stores it gzip-compressed so it fits in
 * the serverless function bundle.
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const https = require('https');
const zlib = require('zlib');
const { pipeline } = require('stream/promises');
const { execFileSync } = require('child_process');

// MongoDB 7.0 uses the older per-thread TCMalloc allocator, which avoids the
// MongoDB 8.0 per-CPU TCMalloc crash on sandboxed runtimes that do not expose
// /sys/devices/system/cpu/possible.
const VERSION = process.env.MONGOMS_VERSION || '7.0.28';
const DISTRO = process.env.MONGOMS_DISTRO || 'amazon2023';
const URL = `https://fastdl.mongodb.org/linux/mongodb-linux-x86_64-${DISTRO}-${VERSION}.tgz`;
const outDir = path.join(__dirname, '..', 'mongo-bin');
const outFile = path.join(outDir, 'mongod.gz');

function download(url, dest) {
    return new Promise((resolve, reject) => {
        https
            .get(url, (res) => {
                if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                    res.resume();
                    return resolve(download(res.headers.location, dest));
                }
                if (res.statusCode !== 200) {
                    res.resume();
                    return reject(new Error(`Failed to download ${url}: HTTP ${res.statusCode}`));
                }
                const file = fs.createWriteStream(dest);
                pipeline(res, file).then(resolve).catch(reject);
            })
            .on('error', reject);
    });
}

async function main() {
    if (fs.existsSync(outFile) && fs.statSync(outFile).size > 40 * 1024 * 1024) {
        console.log(`MongoDB binary already prepared at ${outFile}`);
        return;
    }

    fs.mkdirSync(outDir, { recursive: true });
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'natours-mongo-'));
    const archive = path.join(workDir, 'mongodb.tgz');

    try {
        console.log(`Downloading MongoDB ${VERSION} (${DISTRO})...`);
        await download(URL, archive);

        const extractDir = path.join(workDir, 'extract');
        fs.mkdirSync(extractDir, { recursive: true });
        execFileSync('tar', ['-xzf', archive, '-C', extractDir]);

        const entries = fs.readdirSync(extractDir);
        const root = path.join(extractDir, entries[0]);
        const mongod = path.join(root, 'bin', 'mongod');
        if (!fs.existsSync(mongod)) {
            throw new Error(`mongod not found in archive at ${mongod}`);
        }

        const tempOut = `${outFile}.${process.pid}`;
        console.log('Compressing MongoDB binary...');
        await pipeline(
            fs.createReadStream(mongod),
            zlib.createGzip({ level: 9 }),
            fs.createWriteStream(tempOut)
        );
        fs.renameSync(tempOut, outFile);
        console.log(
            `Prepared ${outFile} (${(fs.statSync(outFile).size / 1024 / 1024).toFixed(1)} MB)`
        );
    } finally {
        fs.rmSync(workDir, { recursive: true, force: true });
    }
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
