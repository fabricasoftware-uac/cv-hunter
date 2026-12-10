import { describe, expect, it, vi } from 'vitest';
import type { JobOfferRecord, PipelineSummary } from '../src/db/jobsRepository.js';
import {
  createTelegramUpdateHandler,
  type TelegramHandlerDeps,
} from '../src/telegram/handlers.js';
import { splitTelegramHtml } from '../src/telegram/telegramClient.js';

function makeMockJob(overrides: Partial<JobOfferRecord> = {}): JobOfferRecord {
  const now = new Date();
  return {
    id: '11111111-1111-4111-8111-111111111111',
    externalHash: 'abc123',
    source: 'manual',
    company: 'Vercel',
    roleTitle: 'Junior Software Engineer',
    location: 'Remote',
    isRemote: true,
    language: 'en',
    applyUrl: 'https://vercel.com/careers/123',
    contactEmail: null,
    rawDescription: 'Build Next.js and TypeScript products remotely.',
    matchScore: 90,
    matchSummary: 'Strong match',
    tailoredCv: null,
    coverLetter: 'Hello Vercel',
    recruiterDm: null,
    qaSnippets: [],
    status: 'pending_review',
    telegramMessageId: 42,
    kitSent: false,
    appliedAt: null,
    followupAt: null,
    followupSent: false,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeDeps(overrides: Partial<TelegramHandlerDeps> = {}): TelegramHandlerDeps {
  const summary: PipelineSummary = {
    discovered: 0,
    skipped_low_score: 2,
    pending_review: 3,
    applied: 4,
    interview: 1,
    rejected: 1,
    offer: 0,
    discarded: 1,
    total: 12,
  };

  return {
    allowedChatId: '999888777',
    telegram: {
      sendMessage: vi.fn().mockResolvedValue({ message_id: 1, chat: { id: '999888777' } }),
      sendDocument: vi.fn().mockResolvedValue({ message_id: 2, chat: { id: '999888777' } }),
      answerCallbackQuery: vi.fn().mockResolvedValue(true),
    },
    fetchJobFromUrl: vi.fn().mockResolvedValue({
      url: 'https://example.com/job',
      titleHint: 'Junior Backend Engineer',
      text: 'Remote Junior Backend Engineer using Node.js and PostgreSQL.',
    }),
    processJobCandidate: vi.fn().mockResolvedValue({
      outcome: 'pending_review',
      job: makeMockJob(),
    }),
    reviseJobCv: vi.fn().mockResolvedValue(makeMockJob()),
    runSourcingBatch: vi.fn().mockResolvedValue({
      totalDiscovered: 5,
      duplicates: 1,
      evaluated: 4,
      skippedLowScore: 2,
      pendingReview: 2,
      errors: 0,
    }),
    getLatestPendingReviewJob: vi.fn().mockResolvedValue(makeMockJob()),
    listPendingReviewJobs: vi.fn().mockResolvedValue([makeMockJob()]),
    getPipelineSummary: vi.fn().mockResolvedValue(summary),
    findJobById: vi.fn().mockResolvedValue(makeMockJob()),
    markJobApplied: vi.fn().mockResolvedValue(makeMockJob({ status: 'applied' })),
    updateJobStatus: vi.fn().mockImplementation(async (_id, status) => makeMockJob({ status })),
    ...overrides,
  };
}

describe('Telegram Handlers & Security', () => {
  it('blocks unauthorized chat_id on messages and callbacks', async () => {
    const deps = makeDeps();
    const handle = createTelegramUpdateHandler(deps);

    const msgRes = await handle({
      update_id: 1,
      message: { message_id: 10, chat: { id: 123456 }, text: '/pipeline' },
    });
    expect(msgRes).toEqual({ handled: false, reason: 'unauthorized' });

    const cbRes = await handle({
      update_id: 2,
      callback_query: {
        id: 'cb-1',
        from: { id: 123456 },
        message: { message_id: 11, chat: { id: 123456 } },
        data: 'apply:11111111-1111-4111-8111-111111111111',
      },
    });
    expect(cbRes).toEqual({ handled: false, reason: 'unauthorized' });
    expect(deps.telegram.sendMessage).not.toHaveBeenCalled();
    expect(deps.markJobApplied).not.toHaveBeenCalled();
  });

  it('handles /vacante with raw text', async () => {
    const deps = makeDeps();
    const handle = createTelegramUpdateHandler(deps);

    const res = await handle({
      update_id: 3,
      message: {
        message_id: 12,
        chat: { id: '999888777' },
        text: '/vacante Junior Full-Stack TypeScript Developer Remote at Acme',
      },
    });

    expect(res).toEqual({ handled: true, reason: 'vacante' });
    expect(deps.processJobCandidate).toHaveBeenCalledTimes(1);
    expect(deps.fetchJobFromUrl).not.toHaveBeenCalled();
  });

  it('handles multiline /vacante command and preserves rawDescription', async () => {
    const deps = makeDeps();
    const handle = createTelegramUpdateHandler(deps);

    const res = await handle({
      update_id: 30,
      message: {
        message_id: 120,
        chat: { id: '999888777' },
        text: '/vacante\nJunior Full-Stack Developer at Acme\nRemote LATAM',
      },
    });

    expect(res).toEqual({ handled: true, reason: 'vacante' });
    expect(deps.fetchJobFromUrl).not.toHaveBeenCalled();
    expect(deps.processJobCandidate).toHaveBeenCalledTimes(1);
    expect(deps.processJobCandidate).toHaveBeenCalledWith(
      {
        source: 'manual',
        rawDescription: 'Junior Full-Stack Developer at Acme\nRemote LATAM',
        applyUrl: null,
        roleTitleHint: undefined,
        forceReview: true,
      },
      deps.telegram,
      '999888777',
    );
  });

  it('handles /vacante with URL by fetching page content', async () => {
    const deps = makeDeps();
    const handle = createTelegramUpdateHandler(deps);

    const res = await handle({
      update_id: 4,
      message: {
        message_id: 13,
        chat: { id: '999888777' },
        text: '/vacante https://example.com/job',
      },
    });

    expect(res).toEqual({ handled: true, reason: 'vacante' });
    expect(deps.fetchJobFromUrl).toHaveBeenCalledWith('https://example.com/job');
    expect(deps.processJobCandidate).toHaveBeenCalledTimes(1);
  });

  it('handles /pipeline and prints CRM counts', async () => {
    const deps = makeDeps();
    const handle = createTelegramUpdateHandler(deps);

    const res = await handle({
      update_id: 5,
      message: { message_id: 14, chat: { id: '999888777' }, text: '/pipeline' },
    });

    expect(res).toEqual({ handled: true, reason: 'pipeline' });
    expect(deps.getPipelineSummary).toHaveBeenCalledTimes(1);
    expect(deps.telegram.sendMessage).toHaveBeenCalledWith(
      '999888777',
      expect.stringContaining('Total procesadas: <b>12</b>'),
    );
  });

  it('handles /corregir targeting latest pending review job', async () => {
    const deps = makeDeps();
    const handle = createTelegramUpdateHandler(deps);

    const res = await handle({
      update_id: 6,
      message: {
        message_id: 15,
        chat: { id: '999888777' },
        text: '/corregir destaca más Node.js y Fastify',
      },
    });

    expect(res).toEqual({ handled: true, reason: 'corregir' });
    expect(deps.reviseJobCv).toHaveBeenCalledWith(
      '11111111-1111-4111-8111-111111111111',
      'destaca más Node.js y Fastify',
      deps.telegram,
      '999888777',
    );
  });

  it('handles CRM inline buttons (apply, interview, reject, offer, discard)', async () => {
    const deps = makeDeps();
    const handle = createTelegramUpdateHandler(deps);
    const jobId = '11111111-1111-4111-8111-111111111111';

    const applyRes = await handle({
      update_id: 7,
      callback_query: {
        id: 'cb-apply',
        from: { id: 1 },
        message: { message_id: 20, chat: { id: '999888777' } },
        data: `apply:${jobId}`,
      },
    });
    expect(applyRes).toEqual({ handled: true, reason: 'apply' });
    expect(deps.markJobApplied).toHaveBeenCalledWith(jobId);

    const interviewRes = await handle({
      update_id: 8,
      callback_query: {
        id: 'cb-int',
        from: { id: 1 },
        message: { message_id: 21, chat: { id: '999888777' } },
        data: `interview:${jobId}`,
      },
    });
    expect(interviewRes).toEqual({ handled: true, reason: 'interview' });
    expect(deps.updateJobStatus).toHaveBeenCalledWith(jobId, 'interview');

    const offerRes = await handle({
      update_id: 9,
      callback_query: {
        id: 'cb-offer',
        from: { id: 1 },
        message: { message_id: 22, chat: { id: '999888777' } },
        data: `offer:${jobId}`,
      },
    });
    expect(offerRes).toEqual({ handled: true, reason: 'offer' });
    expect(deps.updateJobStatus).toHaveBeenCalledWith(jobId, 'offer');

    const discardRes = await handle({
      update_id: 10,
      callback_query: {
        id: 'cb-discard',
        from: { id: 1 },
        message: { message_id: 23, chat: { id: '999888777' } },
        data: `discard:${jobId}`,
      },
    });
    expect(discardRes).toEqual({ handled: true, reason: 'discard' });
    expect(deps.updateJobStatus).toHaveBeenCalledWith(jobId, 'discarded');
  });

  it('handles /buscar and reports sourcing summary including LATAM/Worldwide boards', async () => {
    const deps = makeDeps();
    const handle = createTelegramUpdateHandler(deps);

    const res = await handle({
      update_id: 11,
      message: { message_id: 24, chat: { id: '999888777' }, text: '/buscar' },
    });

    expect(res).toEqual({ handled: true, reason: 'buscar' });
    expect(deps.runSourcingBatch).toHaveBeenCalledTimes(1);
    expect(deps.telegram.sendMessage).toHaveBeenCalledWith(
      '999888777',
      expect.stringContaining('Get on Board'),
    );
    expect(deps.telegram.sendMessage).toHaveBeenCalledWith(
      '999888777',
      expect.stringContaining('Pre-filtradas relevantes: <b>5</b>'),
    );
  });

  it('handles revise callback followed by inline revision instructions and /cancel', async () => {
    const deps = makeDeps();
    const handle = createTelegramUpdateHandler(deps);
    const jobId = '11111111-1111-4111-8111-111111111111';

    const reviseCb = await handle({
      update_id: 12,
      callback_query: {
        id: 'cb-revise',
        from: { id: 1 },
        message: { message_id: 25, chat: { id: '999888777' } },
        data: `revise:${jobId}`,
      },
    });
    expect(reviseCb).toEqual({ handled: true, reason: 'revise' });

    const inlineRes = await handle({
      update_id: 13,
      message: {
        message_id: 26,
        chat: { id: '999888777' },
        text: 'Resalta más TransfoEdu y agentes IA',
      },
    });
    expect(inlineRes).toEqual({ handled: true, reason: 'corregir_inline' });
    expect(deps.reviseJobCv).toHaveBeenCalledWith(
      jobId,
      'Resalta más TransfoEdu y agentes IA',
      deps.telegram,
      '999888777',
    );

    const cancelRes = await handle({
      update_id: 14,
      message: { message_id: 27, chat: { id: '999888777' }, text: '/cancel' },
    });
    expect(cancelRes).toEqual({ handled: true, reason: 'cancel' });
  });
});

describe('splitTelegramHtml', () => {
  it('returns short text unchanged in a single chunk', () => {
    const html = '<b>Hola</b> mundo &amp; amigos';
    expect(splitTelegramHtml(html, 50)).toEqual([html]);
  });

  it('splits long HTML across sequential chunks keeping tags balanced', () => {
    const longHtml = `<b>${'x'.repeat(4000)}</b>`;
    const chunks = splitTelegramHtml(longHtml, 1000);

    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(1000);
      expect(chunk.startsWith('<b>')).toBe(true);
      expect(chunk.endsWith('</b>')).toBe(true);
    }

    const reconstructedInner = chunks.map((c) => c.slice(3, -4)).join('');
    expect(reconstructedInner).toBe('x'.repeat(4000));
  });

  it('splits nested HTML tags and preserves HTML entities without breaking them (maxLength: 50)', () => {
    const html = `<b><i>${Array.from({ length: 12 }, (_, i) => `item${i} &amp; val`).join(' ')}</i></b>`;
    const chunks = splitTelegramHtml(html, 50);

    expect(chunks.length).toBeGreaterThan(2);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(50);
      expect(chunk.startsWith('<b><i>')).toBe(true);
      expect(chunk.endsWith('</i></b>')).toBe(true);
      // Ensure no broken &amp; entity (every '&' must be part of '&amp;')
      const ampersands = chunk.match(/&(?:[a-zA-Z0-9#]+;)?/g) ?? [];
      for (const entity of ampersands) {
        expect(entity).toBe('&amp;');
      }
    }

    const totalEntities = chunks.reduce((acc, c) => acc + (c.match(/&amp;/g)?.length ?? 0), 0);
    expect(totalEntities).toBe(12);
  });

  it('never splits an HTML entity when the entity falls right on the chunk boundary', () => {
    // <b> (3) + 'a'.repeat(40) (40) + '&amp;' (5) + </b> (4) = 52 > 50
    // After 40 'a's, remaining space before closing </b> is 3 chars, so '&amp;' must move to chunk 2.
    const html = `<b>${'a'.repeat(40)}&amp;tail</b>`;
    const chunks = splitTelegramHtml(html, 50);

    expect(chunks).toEqual([`<b>${'a'.repeat(40)}</b>`, '<b>&amp;tail</b>']);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(50);
    }
  });
});
