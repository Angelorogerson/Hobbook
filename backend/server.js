import dotenv from 'dotenv';
dotenv.config();

import { closeDB, connectDB } from './config/db.js';
import { createApp } from './app.js';

const SHUTDOWN_LIMIT_MS = 10 * 1000;

function assertConfig() {
  const secret = process.env.JWT_SECRET || '';
  const isProd = process.env.NODE_ENV === 'production';

  if (!secret) throw new Error('JWT_SECRET is not set. Refusing to start.');
  const weak = secret.length < 32 || /change[_-]?this|your[_-]?secret|example/i.test(secret);
  if (weak && isProd) throw new Error('JWT_SECRET is too weak for production (min. 32 random characters). Refusing to start.');
  if (weak) console.warn('Warning: JWT_SECRET looks weak. Use a long random value outside local development.');
  if (!process.env.JWT_EXPIRES_IN) process.env.JWT_EXPIRES_IN = '7d';
}

/**
 * While the server is awake it runs the weekly-game jobs itself every few
 * minutes. An external cron (POST /api/jobs/run) covers the time a free host
 * sleeps. Every step is idempotent, so both triggers can overlap safely.
 * Disable with JOBS_INTERVAL_MIN=0.
 */
function startJobTimer() {
  const minutes = Number(process.env.JOBS_INTERVAL_MIN ?? 5);
  if (!minutes) return;
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const { runJobs } = await import('./services/stammspiel.js');
      await runJobs(new Date());
    } catch (err) {
      console.error('[jobs] failed:', err.message);
    } finally {
      running = false;
    }
  };
  setInterval(tick, minutes * 60 * 1000).unref();
  setTimeout(tick, 15 * 1000).unref();
}

/** The host sends SIGTERM before every deploy: finish open requests, close the database, exit 0. */
function closeOnSignal(server) {
  let closing = false;
  const shutdown = (signal) => {
    if (closing) return;
    closing = true;
    console.log(`[server] ${signal}: shutting down`);
    setTimeout(() => {
      console.error('[server] open requests did not finish in time');
      process.exit(1);
    }, SHUTDOWN_LIMIT_MS).unref();
    server.close(async () => {
      await closeDB();
      console.log('[server] stopped');
      process.exit(0);
    });
    server.closeIdleConnections();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

async function start() {
  assertConfig();
  await connectDB();
  const port = process.env.PORT || 5000;
  const server = createApp().listen(port, () => console.log(`[server] running on port ${port}`));
  closeOnSignal(server);
  startJobTimer();
}

start().catch((err) => {
  console.error('[server] could not start:', err.message);
  process.exit(1);
});
