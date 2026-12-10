import 'dotenv/config';
import { z } from 'zod';

const csvList = (defaultValue: string) =>
  z
    .string()
    .default(defaultValue)
    .transform((val) =>
      val
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s.length > 0),
    );

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  HOST: z.string().min(1).default('0.0.0.0'),
  PUBLIC_BASE_URL: z.string().url().optional(),

  // PostgreSQL
  DATABASE_URL: z.string().min(1, 'DATABASE_URL es obligatorio'),

  // OpenRouter LLM API
  OPENROUTER_API_KEY: z.string().min(1, 'OPENROUTER_API_KEY es obligatorio'),
  OPENROUTER_TEXT_MODEL: z.string().min(1).default('google/gemini-3.5-flash-lite'),
  OPENROUTER_SCORING_MODEL: z.string().min(1).optional(),
  OPENROUTER_TAILOR_MODEL: z.string().min(1).optional(),
  OPENROUTER_APP_URL: z.string().url().default('https://fabsoft.app'),
  OPENROUTER_APP_NAME: z.string().min(1).default('CV Hunter - FabSoft'),

  // Telegram Bot API (HITL)
  TELEGRAM_BOT_TOKEN: z.string().min(1, 'TELEGRAM_BOT_TOKEN es obligatorio'),
  TELEGRAM_CHAT_ID: z.string().min(1, 'TELEGRAM_CHAT_ID es obligatorio'),
  TELEGRAM_WEBHOOK_SECRET: z.string().min(8, 'TELEGRAM_WEBHOOK_SECRET debe tener al menos 8 caracteres'),

  // Job Sourcing & Matching config
  MIN_MATCH_SCORE: z.coerce.number().int().min(0).max(100).default(70),
  MAX_JOBS_PER_RUN: z.coerce.number().int().min(1).max(30).default(5),
  GREENHOUSE_BOARDS: csvList('nubank,remotecom,gitlab,brex,twilio'),
  LEVER_BOARDS: csvList(''),
  ASHBY_BOARDS: csvList('deel,posthog,resend,supabase'),
  GETONBOARD_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((val) => val === 'true'),

  // Scheduler (Cron)
  SOURCING_CRON_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((val) => val === 'true'),
  SOURCING_CRON_SCHEDULE: z.string().min(1).default('0 9,16 * * 1-5'),
  FOLLOWUP_CRON_SCHEDULE: z.string().min(1).default('0 10 * * *'),
  CRON_TIMEZONE: z.string().min(1).default('America/Bogota'),
});

export type AppEnv = z.infer<typeof envSchema>;

let cachedEnv: AppEnv | null = null;

export function loadEnv(raw: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Variables de entorno inválidas:\n${details}`);
  }
  cachedEnv = parsed.data;
  return cachedEnv;
}

export function getEnv(): AppEnv {
  if (!cachedEnv) {
    return loadEnv();
  }
  return cachedEnv;
}
