import type { ApplicationStatus } from '../ai/schemas.js';
import {
  findJobById,
  getLatestPendingReviewJob,
  getPipelineSummary,
  listPendingReviewJobs,
  markJobApplied,
  updateJobStatus,
  type JobOfferRecord,
  type PipelineSummary,
} from '../db/jobsRepository.js';
import {
  buildFollowupKeyboard,
  processJobCandidate,
  reviseJobCv,
  runSourcingBatch,
  type ProcessJobInput,
  type ProcessJobResult,
  type SourcingBatchSummary,
} from '../pipeline/processJob.js';
import { fetchJobFromUrl } from '../sourcing/publicJobBoards.js';
import {
  escapeHtml,
  type InlineKeyboardMarkup,
  type TelegramClient,
  type TelegramUpdate,
} from './telegramClient.js';

export interface TelegramHandlerDeps {
  allowedChatId: string;
  telegram: Pick<TelegramClient, 'sendMessage' | 'sendDocument' | 'answerCallbackQuery'>;
  fetchJobFromUrl: typeof fetchJobFromUrl;
  processJobCandidate: (
    input: ProcessJobInput,
    telegram: TelegramClient,
    chatId: string,
  ) => Promise<ProcessJobResult>;
  reviseJobCv: (
    jobId: string,
    customInstruction: string,
    telegram: TelegramClient,
    chatId: string,
  ) => Promise<JobOfferRecord>;
  runSourcingBatch: (telegram: TelegramClient, chatId: string) => Promise<SourcingBatchSummary>;
  getLatestPendingReviewJob: () => Promise<JobOfferRecord | null>;
  listPendingReviewJobs: (limit?: number) => Promise<JobOfferRecord[]>;
  getPipelineSummary: () => Promise<PipelineSummary>;
  findJobById: (id: string) => Promise<JobOfferRecord | null>;
  markJobApplied: (id: string) => Promise<JobOfferRecord | null>;
  updateJobStatus: (id: string, status: ApplicationStatus) => Promise<JobOfferRecord | null>;
}

export interface HandleUpdateResult {
  handled: boolean;
  reason?: string;
}

export function createDefaultHandlerDeps(
  allowedChatId: string,
  telegram: TelegramClient,
): TelegramHandlerDeps {
  return {
    allowedChatId,
    telegram,
    fetchJobFromUrl,
    processJobCandidate,
    reviseJobCv,
    runSourcingBatch,
    getLatestPendingReviewJob,
    listPendingReviewJobs,
    getPipelineSummary,
    findJobById,
    markJobApplied,
    updateJobStatus,
  };
}

const HELP_TEXT = [
  '🤖 <b>CV Hunter — Comandos disponibles</b>',
  '',
  '• <code>/vacante &lt;url o texto&gt;</code> — Analiza una vacante, genera CV ATS 1 página + DM corto de LinkedIn + Cover Letter + Q&amp;A.',
  '• <code>/buscar</code> — Busca vacantes remotas LATAM/Worldwide Junior/Entry en Get on Board, Greenhouse, Ashby, Lever, Remotive, RemoteOK y Arbeitnow.',
  '• <code>/pendientes</code> — Lista vacantes pendientes de revisión.',
  '• <code>/pipeline</code> — Muestra métricas de tu embudo CRM de postulaciones.',
  '• <code>/corregir &lt;instrucción&gt;</code> — Regenera el CV de la última vacante pendiente (o seleccionada) con tus ajustes.',
  '• <code>/cancel</code> — Cancela el modo de corrección actual.',
  '• <code>/help</code> — Muestra esta ayuda.',
].join('\n');

export function createTelegramUpdateHandler(deps: TelegramHandlerDeps) {
  let pendingRevisionJobId: string | null = null;

  const isAuthorizedChat = (chatId: string | number | undefined): boolean =>
    chatId !== undefined && String(chatId) === String(deps.allowedChatId);

  const handleCommand = async (chatId: string, text: string): Promise<HandleUpdateResult> => {
    const trimmed = text.trim();
    const spaceIdx = trimmed.search(/\s/);
    const rawCmd = (spaceIdx === -1 ? trimmed : trimmed.slice(0, spaceIdx)).toLowerCase();
    const command = rawCmd.split('@')[0] ?? rawCmd;
    const args = spaceIdx === -1 ? '' : trimmed.slice(spaceIdx + 1).trim();

    if (command === '/help' || command === '/start') {
      await deps.telegram.sendMessage(chatId, HELP_TEXT);
      return { handled: true, reason: 'help' };
    }

    if (command === '/cancel') {
      pendingRevisionJobId = null;
      await deps.telegram.sendMessage(chatId, '✅ Operación cancelada.');
      return { handled: true, reason: 'cancel' };
    }

    if (command === '/pipeline') {
      const stats = await deps.getPipelineSummary();
      const lines = [
        '📊 <b>Pipeline CRM — CV Hunter</b>',
        '',
        `📝 Pendientes de revisión: <b>${stats.pending_review}</b>`,
        `📨 Postuladas (Applied): <b>${stats.applied}</b>`,
        `🎯 En entrevista: <b>${stats.interview}</b>`,
        `🎉 Ofertas: <b>${stats.offer}</b>`,
        `🏁 Rechazadas: <b>${stats.rejected}</b>`,
        `🗑 Descartadas: <b>${stats.discarded}</b>`,
        `⏭ Saltadas (score bajo): <b>${stats.skipped_low_score}</b>`,
        `──────────────`,
        `📦 Total procesadas: <b>${stats.total}</b>`,
      ];
      await deps.telegram.sendMessage(chatId, lines.join('\n'));
      return { handled: true, reason: 'pipeline' };
    }

    if (command === '/pendientes') {
      const pending = await deps.listPendingReviewJobs(10);
      if (pending.length === 0) {
        await deps.telegram.sendMessage(
          chatId,
          '✨ No tienes vacantes pendientes de revisión. Usa <code>/buscar</code> o <code>/vacante &lt;url&gt;</code>.',
        );
        return { handled: true, reason: 'pendientes_empty' };
      }

      const lines = ['📋 <b>Vacantes pendientes de revisión:</b>', ''];
      for (const [idx, job] of pending.entries()) {
        lines.push(
          `${idx + 1}. <b>${escapeHtml(job.roleTitle)}</b> — ${escapeHtml(job.company)} (Match: <b>${job.matchScore ?? 'N/A'}</b>/100, ${job.language.toUpperCase()})`,
        );
      }
      await deps.telegram.sendMessage(chatId, lines.join('\n'));
      return { handled: true, reason: 'pendientes' };
    }

    if (command === '/buscar') {
      await deps.telegram.sendMessage(
        chatId,
        '🔎 Buscando vacantes remotas LATAM/Worldwide (Get on Board, Greenhouse, Ashby, Lever, Remotive, RemoteOK, Arbeitnow)...',
      );
      const summary = await deps.runSourcingBatch(deps.telegram as TelegramClient, chatId);
      const report = [
        '✅ <b>Búsqueda finalizada</b>',
        `• Pre-filtradas relevantes: <b>${summary.totalDiscovered}</b>`,
        `• Duplicadas ignoradas: <b>${summary.duplicates}</b>`,
        `• Evaluadas con IA: <b>${summary.evaluated}</b>`,
        `• Enviadas a revisión: <b>${summary.pendingReview}</b>`,
        `• Descartadas por score bajo: <b>${summary.skippedLowScore}</b>`,
        summary.errors > 0 ? `• Errores: <b>${summary.errors}</b>` : '',
      ]
        .filter(Boolean)
        .join('\n');
      await deps.telegram.sendMessage(chatId, report);
      return { handled: true, reason: 'buscar' };
    }

    if (command === '/vacante') {
      if (!args) {
        await deps.telegram.sendMessage(
          chatId,
          '⚠️ Envía una URL o el texto de la vacante.\nEjemplo: <code>/vacante https://...</code> o <code>/vacante Junior Full-Stack Developer...</code>',
        );
        return { handled: true, reason: 'vacante_missing_args' };
      }

      await deps.telegram.sendMessage(chatId, '⚙️ Analizando vacante y generando CV ATS a medida...');
      try {
        const isUrl = /^https?:\/\/\S+$/i.test(args);
        let rawDescription = args;
        let applyUrl: string | null = null;
        let roleTitleHint: string | undefined;

        if (isUrl) {
          const fetched = await deps.fetchJobFromUrl(args);
          rawDescription = fetched.text;
          applyUrl = fetched.url;
          roleTitleHint = fetched.titleHint ?? undefined;
        }

        await deps.processJobCandidate(
          {
            source: 'manual',
            rawDescription,
            applyUrl,
            roleTitleHint,
            forceReview: true,
          },
          deps.telegram as TelegramClient,
          chatId,
        );
        return { handled: true, reason: 'vacante' };
      } catch (err) {
        await deps.telegram.sendMessage(
          chatId,
          `❌ Error procesando la vacante: ${escapeHtml(err instanceof Error ? err.message : String(err))}`,
        );
        return { handled: true, reason: 'vacante_error' };
      }
    }

    if (command === '/corregir') {
      if (!args) {
        await deps.telegram.sendMessage(
          chatId,
          '⚠️ Indica qué quieres ajustar.\nEjemplo: <code>/corregir enfatiza más mi experiencia en Fastify y PostgreSQL</code>',
        );
        return { handled: true, reason: 'corregir_missing_args' };
      }

      const targetJob = pendingRevisionJobId
        ? await deps.findJobById(pendingRevisionJobId)
        : await deps.getLatestPendingReviewJob();

      if (!targetJob) {
        await deps.telegram.sendMessage(
          chatId,
          '⚠️ No hay ninguna vacante pendiente de revisión para corregir.',
        );
        return { handled: true, reason: 'corregir_no_target' };
      }

      await deps.telegram.sendMessage(
        chatId,
        `🛠 Regenerando CV ATS para <b>${escapeHtml(targetJob.company)} — ${escapeHtml(targetJob.roleTitle)}</b>...`,
      );
      try {
        await deps.reviseJobCv(targetJob.id, args, deps.telegram as TelegramClient, chatId);
        pendingRevisionJobId = null;
        return { handled: true, reason: 'corregir' };
      } catch (err) {
        await deps.telegram.sendMessage(
          chatId,
          `❌ Error al regenerar CV: ${escapeHtml(err instanceof Error ? err.message : String(err))}`,
        );
        return { handled: true, reason: 'corregir_error' };
      }
    }

    // If user previously clicked "Ajustar CV con IA" and sends plain text without slash
    if (pendingRevisionJobId && !trimmed.startsWith('/')) {
      const targetId = pendingRevisionJobId;
      await deps.telegram.sendMessage(chatId, '🛠 Aplicando tus instrucciones y regenerando CV ATS...');
      try {
        await deps.reviseJobCv(targetId, trimmed, deps.telegram as TelegramClient, chatId);
        pendingRevisionJobId = null;
        return { handled: true, reason: 'corregir_inline' };
      } catch (err) {
        await deps.telegram.sendMessage(
          chatId,
          `❌ Error al regenerar CV: ${escapeHtml(err instanceof Error ? err.message : String(err))}`,
        );
        return { handled: true, reason: 'corregir_inline_error' };
      }
    }

    await deps.telegram.sendMessage(
      chatId,
      '❓ Comando no reconocido. Usa <code>/help</code> para ver los comandos disponibles.',
    );
    return { handled: true, reason: 'unknown_command' };
  };

  const handleCallbackQuery = async (
    callbackId: string,
    chatId: string,
    data: string,
  ): Promise<HandleUpdateResult> => {
    const [action, jobId] = data.split(':');
    if (!action || !jobId) {
      await deps.telegram.answerCallbackQuery(callbackId, 'Acción inválida');
      return { handled: true, reason: 'invalid_callback' };
    }

    if (action === 'apply') {
      const updated = await deps.markJobApplied(jobId);
      if (!updated) {
        await deps.telegram.answerCallbackQuery(callbackId, 'Vacante no encontrada');
        return { handled: true, reason: 'apply_not_found' };
      }
      await deps.telegram.answerCallbackQuery(callbackId, '✅ Marcada como postulada');
      await deps.telegram.sendMessage(
        chatId,
        `✅ <b>Postulación registrada:</b> ${escapeHtml(updated.company)} — ${escapeHtml(updated.roleTitle)}\n⏰ Te recordaré hacer seguimiento en 5 días.`,
        buildFollowupKeyboard(updated.id) as InlineKeyboardMarkup,
      );
      return { handled: true, reason: 'apply' };
    }

    if (action === 'revise') {
      const job = await deps.findJobById(jobId);
      if (!job) {
        await deps.telegram.answerCallbackQuery(callbackId, 'Vacante no encontrada');
        return { handled: true, reason: 'revise_not_found' };
      }
      await deps.telegram.answerCallbackQuery(callbackId, 'Modo edición activado');
      await deps.telegram.sendMessage(
        chatId,
        `🛠 Editando CV para <b>${escapeHtml(job.company)} — ${escapeHtml(job.roleTitle)}</b>.\nEscribe tus instrucciones directamente (o usa <code>/corregir ...</code>). Usa <code>/cancel</code> para cancelar.`,
      );
      pendingRevisionJobId = job.id;
      return { handled: true, reason: 'revise' };
    }

    const statusMap = new Map<string, { status: ApplicationStatus; label: string; emoji: string }>([
      ['discard', { status: 'discarded', label: 'Descartada', emoji: '❌' }],
      ['interview', { status: 'interview', label: 'En entrevista', emoji: '🎯' }],
      ['reject', { status: 'rejected', label: 'Rechazada', emoji: '🏁' }],
      ['offer', { status: 'offer', label: '¡Oferta recibida!', emoji: '🎉' }],
    ]);

    const mapped = statusMap.get(action);
    if (!mapped) {
      await deps.telegram.answerCallbackQuery(callbackId, 'Acción desconocida');
      return { handled: true, reason: 'unknown_callback' };
    }

    const updated = await deps.updateJobStatus(jobId, mapped.status);
    if (!updated) {
      await deps.telegram.answerCallbackQuery(callbackId, 'Vacante no encontrada');
      return { handled: true, reason: `${action}_not_found` };
    }

    await deps.telegram.answerCallbackQuery(callbackId, `${mapped.emoji} ${mapped.label}`);
    await deps.telegram.sendMessage(
      chatId,
      `${mapped.emoji} <b>${mapped.label}:</b> ${escapeHtml(updated.company)} — ${escapeHtml(updated.roleTitle)}`,
    );
    return { handled: true, reason: action };
  };

  return async function handleTelegramUpdate(update: TelegramUpdate): Promise<HandleUpdateResult> {
    if (update.callback_query) {
      const cb = update.callback_query;
      const chatId = cb.message?.chat.id;
      if (!isAuthorizedChat(chatId)) {
        return { handled: false, reason: 'unauthorized' };
      }
      return handleCallbackQuery(cb.id, String(chatId), cb.data ?? '');
    }

    if (update.message?.text) {
      const chatId = update.message.chat.id;
      if (!isAuthorizedChat(chatId)) {
        return { handled: false, reason: 'unauthorized' };
      }
      return handleCommand(String(chatId), update.message.text);
    }

    return { handled: false, reason: 'ignored' };
  };
}
