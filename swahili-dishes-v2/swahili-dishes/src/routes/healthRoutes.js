'use strict';

const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const { isRedisConnected } = require('../config/redis');

router.get('/', (req, res) => {
  const dbState = mongoose.connection.readyState;
  const dbStateMap = { 0: 'disconnected', 1: 'connected', 2: 'connecting', 3: 'disconnecting' };

  const health = {
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()),
    version: process.env.APP_VERSION || '2.0.0',
    environment: process.env.NODE_ENV,
    services: {
      database: { status: dbStateMap[dbState] || 'unknown', connected: dbState === 1 },
      redis: { status: isRedisConnected() ? 'connected' : 'disconnected', connected: isRedisConnected() },
    },
    memory: {
      heapUsed: `${Math.round(process.memoryUsage().heapUsed / 1024 / 1024)}MB`,
      heapTotal: `${Math.round(process.memoryUsage().heapTotal / 1024 / 1024)}MB`,
    },
  };

  const isHealthy = dbState === 1;
  return res.status(isHealthy ? 200 : 503).json(health);
});

module.exports = router;
