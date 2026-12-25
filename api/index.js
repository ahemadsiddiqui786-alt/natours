/* eslint-disable */
const app = require('../app');
const { connectDatabase } = require('../utils/db');

module.exports = async (req, res) => {
    try {
        await connectDatabase();
    } catch (err) {
        console.error('Database connection failed:', err);
        return res.status(500).json({
            status: 'error',
            message: 'Database connection failed.',
        });
    }

    return app(req, res);
};
