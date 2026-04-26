'use strict';

const { createClient } = require('redis');
const logger = require('../utils/logger');

let redisClient = null;
let isConnected = false;

async function connectRedis() {
  const options = {
    url: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
    socket: {
      reconnectStrategy: (retries) => {
        if (retries > 10) {
          logger.error('Redis max reconnection attempts reached');
          return new Error('Redis max retries');
        }
        return Math.min(retries * 100, 3000);
      },
    },
  };

  if (process.env.REDIS_PASSWORD) {
    options.password = process.env.REDIS_PASSWORD;
  }

  if (process.env.REDIS_TLS === 'true') {
    options.socket.tls = true;
  }

  redisClient = createClient(options);

  redisClient.on('connect', () => {
    isConnected = true;
    logger.info('Redis connected');
  });

  redisClient.on('error', (err) => {
    isConnected = false;
    logger.error(`Redis error: ${err.message}`);
  });

  redisClient.on('reconnecting', () => {
    logger.warn('Redis reconnecting...');
  });

  try {
    await redisClient.connect();
  } catch (err) {
    logger.warn(`Redis unavailable: ${err.message}. Continuing without cache.`);
  }

  return redisClient;
}

function getRedisClient() {
  return redisClient;
}

function isRedisConnected() {
  return isConnected;
}

async function cacheGet(key) {
  if (!isConnected || !redisClient) return null;
  try {
    const val = await redisClient.get(key);
    return val ? JSON.parse(val) : null;
  } catch {
    return null;
  }
}

async function cacheSet(key, value, ttlSeconds = 300) {
  if (!isConnected || !redisClient) return false;
  try {
    await redisClient.setEx(key, ttlSeconds, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

async function cacheDel(key) {
  if (!isConnected || !redisClient) return false;
  try {
    await redisClient.del(key);
    return true;
  } catch {
    return false;
  }
}

async function cacheDelPattern(pattern) {
  if (!isConnected || !redisClient) return false;
  try {
    const keys = await redisClient.keys(pattern);
    if (keys.length > 0) {
      await redisClient.del(keys);
    }
    return true;
  } catch {
    return false;
  }
}

module.exports = {
  connectRedis,
  getRedisClient,
  isRedisConnected,
  cacheGet,
  cacheSet,
  cacheDel,
  cacheDelPattern,
};
