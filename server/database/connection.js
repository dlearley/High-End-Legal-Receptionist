const knex = require('knex');
const Redis = require('redis');

// Database configuration
const db = knex({
  client: 'pg',
  connection: {
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    database: process.env.DB_NAME || 'luxe_legal_analytics',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'password'
  },
  pool: {
    min: 2,
    max: 10
  },
  migrations: {
    directory: './database/migrations'
  },
  seeds: {
    directory: './database/seeds'
  }
});

// Redis configuration
const redis = Redis.createClient({
  host: process.env.REDIS_HOST || 'localhost',
  port: process.env.REDIS_PORT || 6379,
  password: process.env.REDIS_PASSWORD || undefined
});

redis.on('error', (err) => {
  console.error('Redis connection error:', err);
});

redis.on('connect', () => {
  console.log('Connected to Redis');
});

async function initializeDatabase() {
  try {
    await db.raw('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await db.raw('CREATE EXTENSION IF NOT EXISTS "timescaledb"');
    console.log('Database extensions initialized');
    
    // Run migrations
    await db.migrate.latest();
    console.log('Database migrations completed');
  } catch (error) {
    console.error('Database initialization error:', error);
    throw error;
  }
}

async function testConnections() {
  try {
    await db.raw('SELECT 1');
    console.log('Database connection successful');
    
    await redis.ping();
    console.log('Redis connection successful');
  } catch (error) {
    console.error('Connection test failed:', error);
    throw error;
  }
}

module.exports = {
  db,
  redis,
  initializeDatabase,
  testConnections
};