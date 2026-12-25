/* eslint-disable */
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { pipeline } = require('stream/promises');
const { spawnSync } = require('child_process');
const { ObjectId } = require('mongodb');

const globalState = globalThis.__natoursMemoryMongo || (globalThis.__natoursMemoryMongo = {
    uri: null,
    promise: null,
    mongod: null,
});

function readSeed(name) {
    const file = path.join(__dirname, '..', 'dev-data', 'data', name);
    if (!fs.existsSync(file)) return [];
    return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function toObjectId(value) {
    if (!value) return value;
    if (value instanceof ObjectId) return value;
    return new ObjectId(String(value));
}

function toDate(value) {
    if (!value) return value;
    if (value instanceof Date) return value;
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? value : parsed;
}

function seedDocuments() {
    const slugify = require('slugify');
    const users = readSeed('users.json').map((user) => ({
        ...user,
        _id: toObjectId(user._id),
    }));

    const tours = readSeed('tours.json').map((tour) => ({
        ...tour,
        _id: toObjectId(tour._id),
        slug: tour.slug || slugify(tour.name, { lower: true }),
        guides: (tour.guides || []).map(toObjectId),
        startDates: (tour.startDates || []).map(toDate),
    }));

    const reviews = readSeed('reviews.json').map((review) => ({
        ...review,
        _id: toObjectId(review._id),
        tour: toObjectId(review.tour),
        user: toObjectId(review.user),
        createdAt: toDate(review.createdAt),
    }));

    const bookings = readSeed('bookings.json').map((booking) => ({
        ...booking,
        _id: toObjectId(booking._id),
        tour: toObjectId(booking.tour),
        user: toObjectId(booking.user),
        createdAt: toDate(booking.createdAt),
    }));

    return { users, tours, reviews, bookings };
}

async function seedDatabase(uri) {
    const { MongoClient } = require('mongodb');
    const client = new MongoClient(uri);
    await client.connect();

    try {
        const db = client.db();
        const { users, tours, reviews, bookings } = seedDocuments();

        if (await db.collection('users').countDocuments() === 0 && users.length) {
            await db.collection('users').insertMany(users);
        }
        if (await db.collection('tours').countDocuments() === 0 && tours.length) {
            await db.collection('tours').insertMany(tours);
        }
        if (await db.collection('reviews').countDocuments() === 0 && reviews.length) {
            await db.collection('reviews').insertMany(reviews);
        }
        if (await db.collection('bookings').countDocuments() === 0 && bookings.length) {
            await db.collection('bookings').insertMany(bookings);
        }
    } finally {
        await client.close();
    }
}

const MONGO_BINARY_TARGET = 'natours-mongod-7.0.28';

async function ensureMongodBinary() {
    if (process.env.MONGOMS_SYSTEM_BINARY) {
        return process.env.MONGOMS_SYSTEM_BINARY;
    }

    const bundled = path.join(__dirname, '..', 'mongo-bin', 'mongod.gz');
    if (process.platform === 'linux' && fs.existsSync(bundled)) {
        const target = path.join(os.tmpdir(), MONGO_BINARY_TARGET);
        if (!fs.existsSync(target)) {
            const temp = `${target}.${process.pid}`;
            await pipeline(
                fs.createReadStream(bundled),
                zlib.createGunzip(),
                fs.createWriteStream(temp)
            );
            fs.chmodSync(temp, 0o755);
            fs.renameSync(temp, target);
        }
        return target;
    }

    return null;
}

function verifyMongodBinary(binaryPath) {
    if (!binaryPath) return;
    const result = spawnSync(binaryPath, ['--version'], { encoding: 'utf8' });
    if (result.error || result.status !== 0) {
        const details = [
            result.error && result.error.message,
            result.stderr && result.stderr.trim(),
            result.stdout && result.stdout.trim(),
            `exit status ${result.status}`,
        ].filter(Boolean).join(' | ');
        throw new Error(`Bundled mongod failed to start (${binaryPath}): ${details}`);
    }
}

async function startMemoryMongo() {
    if (globalState.uri) return globalState.uri;
    if (!globalState.promise) {
        globalState.promise = (async () => {
            const { MongoMemoryServer } = require('mongodb-memory-server-core');
            const systemBinary = await ensureMongodBinary();
            verifyMongodBinary(systemBinary);
            const binary = systemBinary ? { systemBinary } : {};

            const mongod = await MongoMemoryServer.create({
                binary,
                instance: {
                    dbName: 'natours-test',
                    storageEngine: 'wiredTiger',
                },
            });

            const uri = mongod.getUri('natours-test');
            await seedDatabase(uri);

            globalState.mongod = mongod;
            globalState.uri = uri;
            return uri;
        })().catch((err) => {
            globalState.promise = null;
            throw err;
        });
    }
    return globalState.promise;
}

module.exports = startMemoryMongo;
