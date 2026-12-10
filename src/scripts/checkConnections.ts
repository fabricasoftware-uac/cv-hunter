import { pingOpenRouter } from '../ai/openrouter.js';
import { loadEnv } from '../config/env.js';
import { closePool, getPool } from '../db/pool.js';
import { TelegramClient } from '../telegram/telegramClient.js';

async function main(): Promise<void> {
  const env = loadEnv();
  let allOk = true;

  // 1. PostgreSQL
  try {
    const res = await getPool().query<{ now: Date }>('SELECT now() AS now');
    console.log(`[OK] PostgreSQL connected (${res.rows[0]?.now.toISOString() ?? 'ok'})`);
  } catch (err) {
    allOk = false;
    console.error('[FAIL] PostgreSQL:', err instanceof Error ? err.message : String(err));
  }

  // 2. OpenRouter
  try {
    const info = await pingOpenRouter();
    console.log(`[OK] OpenRouter API key valid (model: ${info.model})`);
  } catch (err) {
    allOk = false;
    console.error('[FAIL] OpenRouter:', err instanceof Error ? err.message : String(err));
  }

  // 3. Telegram Bot API
  try {
    const tg = new TelegramClient(env.TELEGRAM_BOT_TOKEN);
    const me = await tg.getMe();
    console.log(`[OK] Telegram Bot connected (@${me.username ?? me.first_name ?? me.id})`);
  } catch (err) {
    allOk = false;
    console.error('[FAIL] Telegram:', err instanceof Error ? err.message : String(err));
  }

  await closePool();

  if (!allOk) {
    process.exitCode = 1;
  }
}

main().catch((err: unknown) => {
  console.error('[check] Fatal error:', err);
  process.exit(1);
});
