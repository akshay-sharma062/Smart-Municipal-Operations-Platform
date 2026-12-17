import http from 'http';
import { env } from './config/env';
import { connectDatabase } from './config/database';
import { initRedis } from './config/redis';
import { initSocketIO } from './config/socket';
import { createApp } from './app';
import { startMonitoringWorker } from './jobs/monitoring.worker';
import { ensureQuickSeed, seedFullDemo } from './scripts/seedDemo';

async function bootstrap() {
  await connectDatabase();
  await initRedis();
  if (env.demoMode) {
    await seedFullDemo();
  } else {
    await ensureQuickSeed();
  }

  const app = createApp();
  const httpServer = http.createServer(app);
  initSocketIO(httpServer);
  startMonitoringWorker();

  httpServer.listen(env.port, () => {
    console.log(`[Server] Municipal Operations API listening on http://localhost:${env.port}${env.apiPrefix}`);
  });
}

bootstrap().catch((err) => {
  console.error('[Bootstrap Error]', err);
  process.exit(1);
});

