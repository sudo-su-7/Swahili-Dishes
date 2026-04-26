'use strict';

require('dotenv').config();
const mongoose = require('mongoose');
const logger   = require('../src/utils/logger');

// ── Migration definitions (append new ones, never modify existing)
const migrations = [
  {
    id: '001_create_indexes',
    async up(db) {
      logger.info('Migration 001: ensuring indexes…');
      await db.collection('users').createIndex({ email: 1 }, { unique: true });
      await db.collection('menuitems').createIndex({ slug: 1 }, { unique: true });
      await db.collection('menuitems').createIndex({ name: 'text', description: 'text' });
      await db.collection('orders').createIndex({ orderNumber: 1 }, { unique: true });
      await db.collection('orders').createIndex({ customer: 1, createdAt: -1 });
      await db.collection('reviews').createIndex({ menuItem: 1, customer: 1, order: 1 }, { unique: true });
      logger.info('Migration 001: done');
    },
  },
  {
    id: '002_loyalty_referral_codes',
    async up(db) {
      logger.info('Migration 002: backfilling referral codes…');
      const crypto = require('crypto');
      const users = await db.collection('users').find({ 'loyalty.referralCode': { $exists: false } }).toArray();
      for (const user of users) {
        const code = crypto.randomBytes(4).toString('hex').toUpperCase();
        await db.collection('users').updateOne({ _id: user._id }, { $set: { 'loyalty.referralCode': code } });
      }
      logger.info(`Migration 002: backfilled ${users.length} users`);
    },
  },
];

async function run() {
  await mongoose.connect(process.env.MONGODB_URI);
  const db = mongoose.connection.db;

  // Ensure migrations collection
  const col = db.collection('_migrations');
  const applied = new Set((await col.find().toArray()).map(m => m.id));

  let ran = 0;
  for (const migration of migrations) {
    if (applied.has(migration.id)) {
      logger.info(`Skipping ${migration.id} (already applied)`);
      continue;
    }
    try {
      await migration.up(db);
      await col.insertOne({ id: migration.id, appliedAt: new Date() });
      logger.info(`✅ Applied ${migration.id}`);
      ran++;
    } catch (err) {
      logger.error(`❌ Migration ${migration.id} failed: ${err.message}`);
      process.exit(1);
    }
  }

  logger.info(`Migration complete. ${ran} migration(s) applied.`);
  await mongoose.disconnect();
  process.exit(0);
}

run();
