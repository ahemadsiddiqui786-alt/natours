/* eslint-disable */
const path = require('path');
const dotenv = require('dotenv');

// Load local environment variables when config.env is present.
dotenv.config({ path: path.join(__dirname, 'config.env'), quiet: true });

const app = require('./app');
const { connectDatabase } = require('./utils/db');

process.on('uncaughtException', err => {
    console.log('UNCAUGHT EXCEPTION! 💥 Shutting down...');
    console.log(err.name, err.message);
    process.exit(1);
});

if (require.main === module) {
    const port = process.env.PORT || 8000;

    connectDatabase()
        .then(() => {
            console.log('MongoDB connected successfully');
            const server = app.listen(port, () => {
                console.log(`App running on port ${port}....`);
            });

            process.on('unhandledRejection', err => {
                console.log('UNHANDLED REJECTION! 💥 Shutting down...');
                console.log(err.name, err.message);
                server.close(() => {
                    process.exit(1);
                });
            });
        })
        .catch((error) => {
            console.error('MongoDB connection failed:', error.message);
            process.exit(1);
        });
}

module.exports = app;
