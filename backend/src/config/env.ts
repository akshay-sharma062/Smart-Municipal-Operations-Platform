import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '../.env') });
dotenv.config();

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '5000', 10),
  apiPrefix: process.env.API_PREFIX || '/api/v1',
  corsOrigin:
    process.env.CORS_ORIGIN ||
    'http://localhost:3000,https://smart-municipal-operations-platform.vercel.app',
  defaultTimezone: process.env.DEFAULT_TIMEZONE || 'Asia/Kolkata',
  demoMode: process.env.DEMO_MODE !== 'false',

  mongodbUri: process.env.MONGODB_URI || 'mongodb://localhost:27017/nagar_nigam',
  useInMemoryDb: process.env.USE_IN_MEMORY_DB === 'true' || process.env.NODE_ENV === 'test',

  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  useInMemoryRedis: process.env.USE_IN_MEMORY_REDIS === 'true' || process.env.NODE_ENV === 'test',

  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || 'dev-access-secret-nagar-nigam-2026',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret-nagar-nigam-2026',
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',

  gpsDefaultIntervalSeconds: parseInt(process.env.GPS_DEFAULT_INTERVAL_SECONDS || '15', 10),
  gpsMinMovementMeters: parseInt(process.env.GPS_MIN_MOVEMENT_METERS || '10', 10),
  gpsStaleThresholdSeconds: parseInt(process.env.GPS_STALE_THRESHOLD_SECONDS || '120', 10),
  gpsOfflineThresholdSeconds: parseInt(process.env.GPS_OFFLINE_THRESHOLD_SECONDS || '300', 10),
  gpsRetentionDays: parseInt(process.env.GPS_RETENTION_DAYS || '90', 10),

  localUploadDir:
    process.env.LOCAL_UPLOAD_DIR ||
    (process.env.VERCEL ? '/tmp/uploads' : path.resolve(process.cwd(), 'uploads')),
  osrmBaseUrl: process.env.OSRM_BASE_URL || 'https://router.project-osrm.org',
};

