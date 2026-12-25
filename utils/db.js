/* eslint-disable */
const mongoose = require('mongoose');

const globalCache = globalThis.__natoursMongoose || (globalThis.__natoursMongoose = {
    conn: null,
    promise: null,
});

function isLocalUri(uri) {
    return !uri || /(^|@|\/\/)(localhost|127\.0\.0\.1)(:|\/|$)/i.test(uri);
}

async function connectDatabase() {
    if (globalCache.conn) return globalCache.conn;

    let uri = process.env.MONGO_URI;
    const runningOnVercel = Boolean(process.env.VERCEL);
    const needsMemoryFallback = !uri || (runningOnVercel && isLocalUri(uri));

    if (needsMemoryFallback) {
        // Start an ephemeral Mongo-compatible server when no remote database is
        // configured (e.g. on Vercel with only the local development config).
        const startMemoryMongo = require('./memoryMongo');
        uri = await startMemoryMongo();
    }

    if (!globalCache.promise) {
        globalCache.promise = mongoose
            .connect(uri, {
                bufferCommands: false,
                serverSelectionTimeoutMS: 10000,
            })
            .catch((err) => {
                globalCache.promise = null;
                throw err;
            });
    }

    globalCache.conn = await globalCache.promise;
    return globalCache.conn;
}

module.exports = { connectDatabase, isLocalUri };
