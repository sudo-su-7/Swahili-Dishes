'use strict';

// ── Load environment variables first
require('dotenv').config();

const express = require('express');
const compression = require('compression');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const path = require('path');

const { connectDatabase } = require('./config/database');
const { connectRedis } = require('./config/redis');
const logger = require('./utils/logger');
const routes = require('./routes/index');
const { globalErrorHandler, notFoundHandler } = require('./middleware/errorHandler');
const {
  attachNonce,
  helmetMiddleware,
  apiRateLimiter,
  sanitizeMongoose,
  xssSanitize,
  hppProtect,
  attachRequestId,
  securityLogger,
} = require('./middleware/security');

// ── Cron jobs (scheduled tasks)
const cron = require('node-cron');
const { expireStalePoints, getUsersWithExpiringPoints } = require('./services/loyaltyService');
const { sendPointsExpiryEmail } = require('./services/emailService');

const app = express();

// ── Trust proxy (for correct IP behind Nginx/ALB)
if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

// ── Request ID (first middleware — needed for tracing)
app.use(attachRequestId);

// ── Security headers (helmet must come early)
app.use(attachNonce);
app.use(helmetMiddleware());

// ── CORS
const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'http://localhost:5000').split(',');
app.use(cors({
  origin: (origin, cb) => {
    if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
    cb(new Error(`CORS: Origin '${origin}' not allowed`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-ID'],
  exposedHeaders: ['X-Request-ID'],
}));

// ── Body parsing
app.use(express.json({ limit: '10kb' }));          // Reject oversized JSON
app.use(express.urlencoded({ extended: false, limit: '10kb' }));
app.use(cookieParser(process.env.COOKIE_SECRET));

// ── Compression
app.use(compression());

// ── HTTP request logging
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan(process.env.NODE_ENV === 'development' ? 'dev' : 'combined', {
    stream: { write: (msg) => logger.info(msg.trim()) },
    skip: (req) => req.path === '/health',
  }));
}

// ── Security sanitisation
app.use(sanitizeMongoose());
app.use(xssSanitize());
app.use(hppProtect());

// ── Rate limiting (global)
app.use('/api/', apiRateLimiter());

// ── Security event logging
app.use(securityLogger);

// ── Static files (frontend)
app.use(express.static(path.join(__dirname, '../public'), {
  maxAge: process.env.NODE_ENV === 'production' ? '7d' : 0,
  etag: true,
  lastModified: true,
}));

// ── API routes
app.use(routes);

// ── Serve SPA index for all non-API routes
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/') || req.path.startsWith('/health')) return next();
  res.sendFile(path.join(__dirname, '../public/index.html'), (err) => {
    if (err) next(err);
  });
});

// ── Error handling (must be last)
app.use(notFoundHandler);
app.use(globalErrorHandler);

// ── Scheduled Jobs
// Expire stale loyalty points daily at 01:00 EAT
cron.schedule('0 1 * * *', async () => {
  logger.info('CRON: Running loyalty points expiry');
  const expired = await expireStalePoints();
  logger.info(`CRON: Expired points for ${expired} users`);
}, { timezone: 'Africa/Nairobi' });

// Send 30-day expiry warnings at 09:00 EAT
cron.schedule('0 9 * * *', async () => {
  logger.info('CRON: Sending loyalty expiry notifications');
  const users = await getUsersWithExpiringPoints(30);
  await Promise.allSettled(users.map((u) => sendPointsExpiryEmail(u)));
  logger.info(`CRON: Sent expiry warnings to ${users.length} users`);
}, { timezone: 'Africa/Nairobi' });

// ── Startup
async function start() {
  try {
    await connectDatabase();
    await connectRedis();

    const PORT = Number(process.env.PORT) || 5000;
    const server = app.listen(PORT, () => {
      logger.info(`🌊 Swahili Dishes API running on port ${PORT} [${process.env.NODE_ENV}]`);
    });

    // ── Graceful shutdown
    const shutdown = async (signal) => {
      logger.info(`${signal} received — shutting down gracefully`);
      server.close(async () => {
        const { disconnectDatabase } = require('./config/database');
        await disconnectDatabase();
        logger.info('Process exiting cleanly');
        process.exit(0);
      });
      setTimeout(() => { logger.error('Forced exit'); process.exit(1); }, 10000);
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT',  () => shutdown('SIGINT'));

    return server;
  } catch (err) {
    logger.error(`Startup failed: ${err.message}`);
    process.exit(1);
  }
}

// Only start server if this file is run directly
if (require.main === module) {
  start();
}

module.exports = app; // for tests
