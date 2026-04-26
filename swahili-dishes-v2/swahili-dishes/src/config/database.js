'use strict';

const mongoose = require('mongoose');
const logger = require('../utils/logger');

const MAX_RETRIES = 5;
const RETRY_DELAY_MS = 5000;

const DB_OPTIONS = {
  serverSelectionTimeoutMS: 5000,
  socketTimeoutMS: 45000,
  maxPoolSize: 10,
  minPoolSize: 2,
  retryWrites: true,
  w: 'majority',
};

let retryCount = 0;

async function connectDatabase() {
  const uri = process.env.NODE_ENV === 'test'
    ? process.env.MONGODB_URI_TEST
    : process.env.MONGODB_URI;

  if (!uri) {
    throw new Error('MONGODB_URI is not defined in environment variables');
  }

  try {
    await mongoose.connect(uri, DB_OPTIONS);
    logger.info(`MongoDB connected: ${mongoose.connection.host}`);
    retryCount = 0;
  } catch (err) {
    retryCount++;
    logger.error(`MongoDB connection failed (attempt ${retryCount}/${MAX_RETRIES}): ${err.message}`);

    if (retryCount >= MAX_RETRIES) {
      logger.error('Max MongoDB retries reached. Exiting process.');
      process.exit(1);
    }

    logger.info(`Retrying in ${RETRY_DELAY_MS / 1000}s...`);
    setTimeout(connectDatabase, RETRY_DELAY_MS);
  }
}

mongoose.connection.on('disconnected', () => {
  logger.warn('MongoDB disconnected. Attempting reconnect...');
  connectDatabase();
});

mongoose.connection.on('error', (err) => {
  logger.error(`MongoDB error: ${err.message}`);
});

async function disconnectDatabase() {
  await mongoose.connection.close();
  logger.info('MongoDB connection closed.');
}

module.exports = { connectDatabase, disconnectDatabase };
