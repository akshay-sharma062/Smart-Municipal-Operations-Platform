import mongoose from 'mongoose';
import { env } from './env';

let memoryServer: { stop: () => Promise<unknown>; getUri: () => string } | null = null;

export async function connectDatabase(): Promise<void> {
  if (mongoose.connection.readyState === 1) return;

  if (env.useInMemoryDb) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    const server = await MongoMemoryServer.create();
    memoryServer = server;
    await mongoose.connect(server.getUri());
    console.log('[DB] Connected to in-memory MongoDB');
    return;
  }

  try {
    await mongoose.connect(env.mongodbUri, {
      serverSelectionTimeoutMS: 4000,
    });
    console.log('[DB] Connected to MongoDB:', env.mongodbUri);
  } catch (err) {
    if (env.nodeEnv !== 'production') {
      console.warn('[DB] Local MongoDB unreachable, falling back to MongoMemoryServer...');
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      const server = await MongoMemoryServer.create();
      memoryServer = server;
      await mongoose.connect(server.getUri());
      console.log('[DB] Connected to fallback in-memory MongoDB');
    } else {
      throw err;
    }
  }
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
