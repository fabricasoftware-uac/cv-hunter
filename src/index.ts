import { timingSafeEqual } from 'node:crypto';
import Fastify from 'fastify';
import { loadEnv } from './config/env.js';
import { runMigrations } from './db/migrate.js';
import { closePool, getPool } from './db/pool.js';
import { startScheduler } from './scheduler/cron.js';
import {
  createDefaultHandlerDeps,
  createTelegramUpdateHandler,
} from './telegram/handlers.js';
import { TelegramClient, type TelegramUpdate } from './telegram/telegramClient.js';

export function verifyWebhookSecret(provided: string | undefined, expected: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

async function bootstrap(): Promise<void> {
  const env = loadEnv();

  await runMigrations();

  const telegram = new TelegramClient(env.TELEGRAM_BOT_TOKEN);
  const handleUpdate = createTelegramUpdateHandler(
    createDefaultHandlerDeps(env.TELEGRAM_CHAT_ID, telegram),
  );

  const app = Fastify({
    logger: env.NODE_ENV !== 'test',
  });
  const inFlightUpdates = new Set<Promise<unknown>>();
  let isShuttingDown = false;

  app.get('/health', async (_request, reply) => {
    try {
      await getPool().query('SELECT 1');
      return reply.code(200).send({
        status: 'ok',
        service: 'cv-hunter',
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      app.log.error({ err }, 'Health check failed');
      return reply.code(503).send({
        status: 'error',
        service: 'cv-hunter',
        timestamp: new Date().toISOString(),
      });
    }
  });

  app.post('/webhooks/telegram', async (request, reply) => {
    const secretHeader = request.headers['x-telegram-bot-api-secret-token'];
    const providedSecret = Array.isArray(secretHeader) ? secretHeader[0] : secretHeader;

    if (!verifyWebhookSecret(providedSecret, env.TELEGRAM_WEBHOOK_SECRET)) {
      app.log.warn('Rejected Telegram webhook with invalid secret token');
      return reply.code(401).send({ ok: false, error: 'Unauthorized' });
    }

    const update = request.body as TelegramUpdate | undefined;
    if (!update || typeof update !== 'object') {
      return reply.code(400).send({ ok: false, error: 'Invalid payload' });
    }

    // Acknowledge immediately to prevent Telegram webhook timeouts/retries while AI + PDF runs
    const updatePromise = handleUpdate(update)
      .catch((err: unknown) => {
        app.log.error({ err, updateId: update.update_id }, 'Error handling Telegram update');
      })
      .finally(() => {
        inFlightUpdates.delete(updatePromise);
      });
    inFlightUpdates.add(updatePromise);

    return reply.code(200).send({ ok: true });
  });

  const scheduler = startScheduler(env, telegram);

  const shutdown = async (signal: string): Promise<void> => {
    if (isShuttingDown) {
      return;
    }
    isShuttingDown = true;
    app.log.info(`Received ${signal}, shutting down gracefully...`);
    try {
      await app.close();
      await scheduler.stop();
      if (inFlightUpdates.size > 0) {
        app.log.info(
          `Waiting for ${inFlightUpdates.size} in-flight Telegram update(s) to finish...`,
        );
        await Promise.allSettled([...inFlightUpdates]);
      }
    } catch (err) {
      app.log.error({ err }, 'Error during graceful shutdown');
    } finally {
      await closePool();
    }
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen({ port: env.PORT, host: env.HOST });
  app.log.info(`CV Hunter listening on http://${env.HOST}:${env.PORT}`);
}

bootstrap().catch((err: unknown) => {
  console.error('[bootstrap] Fatal error:', err);
  process.exit(1);
});
