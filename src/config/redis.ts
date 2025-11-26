import { createClient, RedisClientType } from 'redis';
import dotenv from 'dotenv';

dotenv.config();

export const redisClient: RedisClientType = createClient({
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379'),
  password: process.env.REDIS_PASSWORD || undefined,
});

export const initRedis = async () => {
  try {
    await redisClient.connect();
    console.log('Redis connected successfully');
  } catch (error) {
    console.error('Redis connection failed:', error);
    process.exit(1);
  }
};

export const cacheKeys = {
  attorney: (id: string) => `attorney:${id}`,
  caller: (id: string) => `caller:${id}`,
  routingDecision: (callerId: string, caseId: string) => `routing:${callerId}:${caseId}`,
  callerHistory: (callerId: string) => `history:${callerId}`,
  attorneyAvailability: () => 'attorney_availability',
  vipCallers: () => 'vip_callers',
};