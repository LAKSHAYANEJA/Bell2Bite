import { loadWorkerConfig } from './config.js';
import { buildWorkerApp } from './app.js';

async function main() {
  const config = loadWorkerConfig();
  const { app } = await buildWorkerApp({ config });

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, 'Shutting down Workers service cleanly');
    await app.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen({
    port: config.WORKER_PORT,
    host: config.WORKER_HOST,
  });
}

main().catch((err) => {
  console.error('[workers] Fatal startup error:', err);
  process.exit(1);
});
