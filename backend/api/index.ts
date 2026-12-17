import type { Request, Response } from 'express';
import { connectDatabase } from '../src/config/database';
import { initRedis } from '../src/config/redis';
import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { ensureQuickSeed, seedFullDemo } from '../src/scripts/seedDemo';

let appPromise: Promise<ReturnType<typeof createApp>> | null = null;

async function getInitializedApp() {
  if (!appPromise) {
    appPromise = (async () => {
      await connectDatabase();
      await initRedis();
      if (env.demoMode) {
        await seedFullDemo();
      } else {
        await ensureQuickSeed();
      }
      return createApp();
    })();
  }
  return appPromise;
}

export default async function handler(req: Request, res: Response) {
  const app = await getInitializedApp();
  return app(req, res);
}

