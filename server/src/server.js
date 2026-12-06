import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { seedInitialData } from './seeds/seedInitialData.js';
import { createApp } from './app.js';

async function bootstrap() {
  await connectDB(env.MONGODB_URI);
  console.log('[DB] Connected to MongoDB Atlas successfully');

  await seedInitialData();
  console.log('[DB] Initial config, admin account, and sample JDs verified');

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`[SERVER] Listening on http://localhost:${env.PORT}/api/v1`);
  });

  const shutdown = async (signal) => {
    console.log(`[SERVER] Received ${signal}. Shutting down gracefully...`);
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('[FATAL] Failed to start server:', err);
  process.exit(1);
});
