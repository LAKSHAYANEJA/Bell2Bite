import { loadDotEnv } from './load-env.js';
import { buildApp } from './app.js';

loadDotEnv();

async function main() {
  const { app, config } = await buildApp();

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, 'Shutting down Core API cleanly');
    await app.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen({
    port: config.CORE_API_PORT,
    host: config.CORE_API_HOST,
  });
}

main().catch((err) => {
  console.error('[core-api] Fatal startup error:', err);
  process.exit(1);
});
