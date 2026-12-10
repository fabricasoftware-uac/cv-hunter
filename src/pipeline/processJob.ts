import { scoreJobOffer } from '../ai/scoringAgent.js';
import type { JobSource } from '../ai/schemas.js';
import { tailorApplicationForJob } from '../ai/tailorAgent.js';
import { getEnv } from '../config/env.js';
import {
  computeExternalHash,
  createJobOffer,
  findJobByExternalHash,
  findJobById,
  getDueFollowups,
  markFollowupSent,
  markKitSent,
  updateJobTailoring,
  updateTelegramMessageId,
  type JobOfferRecord,
} from '../db/jobsRepository.js';
import { buildResumeFilename, generateAtsResumePdf } from '../pdf/atsResumeGenerator.js';
import { discoverRemoteJuniorJobs } from '../sourcing/publicJobBoards.js';
import {
  escapeHtml,
  type InlineKeyboardMarkup,
  type TelegramClient,
} from '../telegram/telegramClient.js';

export interface ProcessJobInput {
  source: JobSource;
  rawDescription: string;
  companyHint?: string;
  roleTitleHint?: string;
  locationHint?: string;
  applyUrl?: string | null;
  forceReview?: boolean;
}

export interface ProcessJobResult {
  outcome: 'duplicate' | 'skipped_low_score' | 'pending_review';
  job: JobOfferRecord;
}

export function buildReviewKeyboard(job: JobOfferRecord): InlineKeyboardMarkup {
  const rows: InlineKeyboardMarkup['inline_keyboard'] = [
    [
      { text: '✅ Marcar Postulado', callback_data: `apply:${job.id}` },
      { text: '🛠 Ajustar CV con IA', callback_data: `revise:${job.id}` },
    ],
    [{ text: '❌ Descartar', callback_data: `discard:${job.id}` }],
  ];

  if (job.applyUrl) {
    rows.push([{ text: '🔗 Abrir enlace de vacante', url: job.applyUrl }]);
  }

  return { inline_keyboard: rows };
}

export function buildFollowupKeyboard(jobId: string): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [
        { text: '🎯 Entrevista', callback_data: `interview:${jobId}` },
        { text: '🏁 Rechazada', callback_data: `reject:${jobId}` },
        { text: '🎉 Oferta', callback_data: `offer:${jobId}` },
      ],
    ],
  };
}

export async function sendApplicationKitToTelegram(
  job: JobOfferRecord,
  telegram: TelegramClient,
  chatId: string,
  extraMeta?: { strengths?: string[]; gaps?: string[]; forceResend?: boolean },
): Promise<void> {
  if (!job.tailoredCv) {
    throw new Error(`Job ${job.id} does not have a tailored CV`);
  }

  const forceResend = extraMeta?.forceResend === true;

  if (forceResend || job.telegramMessageId === null) {
    const pdfBuffer = await generateAtsResumePdf(job.tailoredCv, job.language);
    const filename = buildResumeFilename(job.company, job.roleTitle);

    const captionLines = [
      `🎯 <b>${escapeHtml(job.roleTitle)}</b> — <b>${escapeHtml(job.company)}</b>`,
      `📊 Match: <b>${job.matchScore ?? 'N/A'}/100</b> | 🌐 ${job.language.toUpperCase()} | 📍 ${escapeHtml(job.location ?? 'Remote')}`,
      job.contactEmail ? `📧 Contacto: ${escapeHtml(job.contactEmail)}` : '',
      job.matchSummary ? `\n💡 ${escapeHtml(job.matchSummary)}` : '',
      extraMeta?.strengths?.length
        ? `\n✅ <b>Fortalezas:</b> ${escapeHtml(extraMeta.strengths.slice(0, 3).join(' • '))}`
        : '',
      extraMeta?.gaps?.length
        ? `⚠️ <b>Brechas:</b> ${escapeHtml(extraMeta.gaps.slice(0, 2).join(' • '))}`
        : '',
    ].filter(Boolean);

    const docMessage = await telegram.sendDocument(
      chatId,
      pdfBuffer,
      filename,
      captionLines.join('\n'),
      buildReviewKeyboard(job),
    );

    await updateTelegramMessageId(job.id, docMessage.message_id);
  }

  if (forceResend || !job.kitSent) {
    const kitParts: string[] = [];

    if (job.recruiterDm) {
      kitParts.push(
        `🤝 <b>DM corto LinkedIn / Reclutador (${job.language.toUpperCase()}):</b>`,
        `<pre>${escapeHtml(job.recruiterDm)}</pre>`,
      );
    }

    kitParts.push(
      `✉️ <b>Mensaje / Cover Letter (${job.language.toUpperCase()}):</b>`,
      `<pre>${escapeHtml(job.coverLetter ?? '')}</pre>`,
    );

    if (job.qaSnippets.length > 0) {
      kitParts.push('\n💬 <b>Respuestas rápidas ATS (Q&amp;A):</b>');
      for (const [idx, qa] of job.qaSnippets.entries()) {
        kitParts.push(
          `<b>${idx + 1}. ${escapeHtml(qa.question)}</b>\n${escapeHtml(qa.answer)}`,
        );
      }
    }

    kitParts.push(
      `\n🛠 Para afinar este CV responde: <code>/corregir enfatiza más experiencia en Node.js y Fastify</code>`,
    );

    await telegram.sendMessage(chatId, kitParts.join('\n\n'));
    await markKitSent(job.id);
  }
}

function needsTelegramDeliveryRetry(job: JobOfferRecord): boolean {
  return (
    job.status === 'pending_review' &&
    job.tailoredCv !== null &&
    (job.telegramMessageId === null || !job.kitSent)
  );
}

export async function processJobCandidate(
  input: ProcessJobInput,
  telegram: TelegramClient,
  chatId: string,
): Promise<ProcessJobResult> {
  const env = getEnv();
  const externalHash = computeExternalHash({
    source: input.source,
    applyUrl: input.applyUrl ?? null,
    company: input.companyHint ?? 'unknown',
    roleTitle: input.roleTitleHint ?? 'unknown',
    rawDescription: input.rawDescription,
  });

  const existing = await findJobByExternalHash(externalHash);
  if (existing && !input.forceReview) {
    if (needsTelegramDeliveryRetry(existing)) {
      await sendApplicationKitToTelegram(existing, telegram, chatId);
      return { outcome: 'pending_review', job: existing };
    }
    return { outcome: 'duplicate', job: existing };
  }

  const scoring = await scoreJobOffer({
    rawDescription: input.rawDescription,
    hintCompany: input.companyHint,
    hintRoleTitle: input.roleTitleHint,
    hintLocation: input.locationHint,
    applyUrl: input.applyUrl,
  });

  const shouldSkip =
    !input.forceReview &&
    (scoring.matchScore < env.MIN_MATCH_SCORE || scoring.recommendedAction === 'skip');

  if (shouldSkip) {
    const skippedJob = await createJobOffer({
      externalHash,
      source: input.source,
      company: scoring.company,
      roleTitle: scoring.roleTitle,
      location: scoring.location,
      isRemote: scoring.isRemote,
      language: scoring.language,
      applyUrl: input.applyUrl ?? null,
      contactEmail: scoring.contactEmail ?? null,
      rawDescription: input.rawDescription,
      matchScore: scoring.matchScore,
      matchSummary: scoring.matchSummary,
      status: 'skipped_low_score',
    });
    return { outcome: 'skipped_low_score', job: skippedJob };
  }

  const tailored = await tailorApplicationForJob({
    company: scoring.company,
    roleTitle: scoring.roleTitle,
    language: scoring.language,
    rawDescription: input.rawDescription,
  });

  const savedJob = existing
    ? (await updateJobTailoring(existing.id, {
        tailoredCv: tailored.tailoredCv,
        coverLetter: tailored.coverLetter,
        recruiterDm: tailored.recruiterDm,
        qaSnippets: tailored.qaSnippets,
        status: 'pending_review',
        resetDelivery: true,
      })) ?? existing
    : await createJobOffer({
        externalHash,
        source: input.source,
        company: scoring.company,
        roleTitle: scoring.roleTitle,
        location: scoring.location,
        isRemote: scoring.isRemote,
        language: scoring.language,
        applyUrl: input.applyUrl ?? null,
        contactEmail: scoring.contactEmail ?? null,
        rawDescription: input.rawDescription,
        matchScore: scoring.matchScore,
        matchSummary: scoring.matchSummary,
        tailoredCv: tailored.tailoredCv,
        coverLetter: tailored.coverLetter,
        recruiterDm: tailored.recruiterDm,
        qaSnippets: tailored.qaSnippets,
        status: 'pending_review',
      });

  await sendApplicationKitToTelegram(savedJob, telegram, chatId, {
    strengths: scoring.strengths,
    gaps: scoring.gaps,
    forceResend: Boolean(existing && input.forceReview),
  });

  return { outcome: 'pending_review', job: savedJob };
}

export async function reviseJobCv(
  jobId: string,
  customInstruction: string,
  telegram: TelegramClient,
  chatId: string,
): Promise<JobOfferRecord> {
  const job = await findJobById(jobId);
  if (!job) {
    throw new Error('No se encontró la vacante solicitada.');
  }

  const tailored = await tailorApplicationForJob({
    company: job.company,
    roleTitle: job.roleTitle,
    language: job.language,
    rawDescription: job.rawDescription,
    customInstruction,
  });

  const updated = await updateJobTailoring(job.id, {
    tailoredCv: tailored.tailoredCv,
    coverLetter: tailored.coverLetter,
    recruiterDm: tailored.recruiterDm,
    qaSnippets: tailored.qaSnippets,
    status: 'pending_review',
    resetDelivery: true,
  });

  if (!updated) {
    throw new Error('No se pudo actualizar el CV en base de datos.');
  }

  await sendApplicationKitToTelegram(updated, telegram, chatId, { forceResend: true });
  return updated;
}

export interface SourcingBatchSummary {
  totalDiscovered: number;
  duplicates: number;
  evaluated: number;
  skippedLowScore: number;
  pendingReview: number;
  errors: number;
}

export async function runSourcingBatch(
  telegram: TelegramClient,
  chatId: string,
): Promise<SourcingBatchSummary> {
  const env = getEnv();
  const candidates = await discoverRemoteJuniorJobs({
    greenhouseBoards: env.GREENHOUSE_BOARDS,
    leverBoards: env.LEVER_BOARDS,
    ashbyBoards: env.ASHBY_BOARDS,
    getOnBoardEnabled: env.GETONBOARD_ENABLED,
  });

  const summary: SourcingBatchSummary = {
    totalDiscovered: candidates.length,
    duplicates: 0,
    evaluated: 0,
    skippedLowScore: 0,
    pendingReview: 0,
    errors: 0,
  };

  for (const candidate of candidates) {
    const hash = computeExternalHash({
      source: candidate.source,
      applyUrl: candidate.applyUrl,
      company: candidate.company,
      roleTitle: candidate.roleTitle,
      rawDescription: candidate.rawDescription,
    });

    const alreadySeen = await findJobByExternalHash(hash);
    if (alreadySeen) {
      if (needsTelegramDeliveryRetry(alreadySeen)) {
        try {
          await sendApplicationKitToTelegram(alreadySeen, telegram, chatId);
          summary.pendingReview += 1;
        } catch (err) {
          summary.errors += 1;
          console.error(
            `[sourcing] Failed retrying Telegram delivery for ${alreadySeen.company} - ${alreadySeen.roleTitle}:`,
            err instanceof Error ? err.message : String(err),
          );
        }
        continue;
      }

      summary.duplicates += 1;
      continue;
    }

    if (summary.evaluated >= env.MAX_JOBS_PER_RUN) {
      continue;
    }

    try {
      summary.evaluated += 1;
      const result = await processJobCandidate(
        {
          source: candidate.source,
          companyHint: candidate.company,
          roleTitleHint: candidate.roleTitle,
          locationHint: candidate.location,
          applyUrl: candidate.applyUrl,
          rawDescription: candidate.rawDescription,
        },
        telegram,
        chatId,
      );

      if (result.outcome === 'pending_review') {
        summary.pendingReview += 1;
      } else if (result.outcome === 'skipped_low_score') {
        summary.skippedLowScore += 1;
      }
    } catch (err) {
      summary.errors += 1;
      console.error(
        `[sourcing] Failed processing ${candidate.company} - ${candidate.roleTitle}:`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  return summary;
}

export async function runFollowupReminders(
  telegram: TelegramClient,
  chatId: string,
): Promise<number> {
  const dueJobs = await getDueFollowups();
  let sentCount = 0;

  for (const job of dueJobs) {
    try {
      const text = [
        `⏰ <b>Recordatorio de seguimiento (5 días)</b>`,
        `🏢 <b>${escapeHtml(job.company)}</b> — ${escapeHtml(job.roleTitle)}`,
        job.applyUrl ? `🔗 ${escapeHtml(job.applyUrl)}` : '',
        `\n¿Hubo novedades con esta postulación? Actualiza el estado en tu CRM:`,
      ]
        .filter(Boolean)
        .join('\n');

      await telegram.sendMessage(chatId, text, buildFollowupKeyboard(job.id));
      await markFollowupSent(job.id);
      sentCount += 1;
    } catch (err) {
      console.error(
        `[followup] Failed reminder for job ${job.id}:`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  return sentCount;
}
