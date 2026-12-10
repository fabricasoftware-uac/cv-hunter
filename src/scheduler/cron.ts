import cron, { type ScheduledTask } from 'node-cron';
import type { AppEnv } from '../config/env.js';
import { runFollowupReminders, runSourcingBatch } from '../pipeline/processJob.js';
import type { TelegramClient } from '../telegram/telegramClient.js';

export interface SchedulerHandle {
  stop: () => Promise<void>;
}

export function startScheduler(env: AppEnv, telegram: TelegramClient): SchedulerHandle {
  const tasks: ScheduledTask[] = [];
  let activeSourcingPromise: Promise<void> | null = null;
  let activeFollowupPromise: Promise<void> | null = null;
  let isStopped = false;

  if (env.SOURCING_CRON_ENABLED) {
    if (!cron.validate(env.SOURCING_CRON_SCHEDULE)) {
      throw new Error(`Invalid SOURCING_CRON_SCHEDULE: ${env.SOURCING_CRON_SCHEDULE}`);
    }

    const sourcingTask = cron.schedule(
      env.SOURCING_CRON_SCHEDULE,
      () => {
        if (isStopped) return;
        if (activeSourcingPromise) {
          console.warn('[cron:sourcing] Previous run still in progress, skipping.');
          return;
        }
        activeSourcingPromise = (async () => {
          try {
            console.log('[cron:sourcing] Starting scheduled sourcing batch...');
            const summary = await runSourcingBatch(telegram, env.TELEGRAM_CHAT_ID);
            console.log('[cron:sourcing] Finished:', summary);
          } catch (err) {
            console.error('[cron:sourcing] Failed:', err);
          } finally {
            activeSourcingPromise = null;
          }
        })();
        return activeSourcingPromise;
      },
      { timezone: env.CRON_TIMEZONE },
    );
    tasks.push(sourcingTask);
    console.log(
      `[cron] Sourcing enabled (${env.SOURCING_CRON_SCHEDULE} ${env.CRON_TIMEZONE})`,
    );
  } else {
    console.log('[cron] Sourcing cron disabled (SOURCING_CRON_ENABLED=false). Use /buscar in Telegram.');
  }

  if (!cron.validate(env.FOLLOWUP_CRON_SCHEDULE)) {
    throw new Error(`Invalid FOLLOWUP_CRON_SCHEDULE: ${env.FOLLOWUP_CRON_SCHEDULE}`);
  }

  const followupTask = cron.schedule(
    env.FOLLOWUP_CRON_SCHEDULE,
    () => {
      if (isStopped) return;
      if (activeFollowupPromise) return;
      activeFollowupPromise = (async () => {
        try {
          const sent = await runFollowupReminders(telegram, env.TELEGRAM_CHAT_ID);
          if (sent > 0) {
            console.log(`[cron:followup] Sent ${sent} follow-up reminder(s).`);
          }
        } catch (err) {
          console.error('[cron:followup] Failed:', err);
        } finally {
          activeFollowupPromise = null;
        }
      })();
      return activeFollowupPromise;
    },
    { timezone: env.CRON_TIMEZONE },
  );
  tasks.push(followupTask);
  console.log(
    `[cron] Follow-up reminders scheduled (${env.FOLLOWUP_CRON_SCHEDULE} ${env.CRON_TIMEZONE})`,
  );

  return {
    stop: async () => {
      isStopped = true;
      for (const task of tasks) {
        task.stop();
      }
      const inFlight = [activeSourcingPromise, activeFollowupPromise].filter(
        (promise): promise is Promise<void> => promise !== null,
      );
      if (inFlight.length > 0) {
        await Promise.allSettled(inFlight);
      }
    },
  };
}
