import { config } from './config.js';
import { DatabaseManager } from './db/database.js';
import { seedDatabase } from './db/seed.js';
import { createApp } from './app.js';

async function bootstrap() {
  const db = new DatabaseManager(config.dbPath);
  await db.init();
  seedDatabase(db);

  const app = createApp(db);
  const server = app.listen(config.port, () => {
    console.log(`PulseCare AI server listening on http://localhost:${config.port}`);
  });

  const shutdown = () => {
    console.log('Shutting down PulseCare AI server...');
    server.close(() => {
      db.close();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('Failed to start PulseCare AI server:', err);
  process.exit(1);
});
