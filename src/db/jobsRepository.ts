import { createHash } from 'node:crypto';
import type {
  ApplicationStatus,
  JobLanguage,
  JobSource,
  QaSnippet,
  TailoredCv,
} from '../ai/schemas.js';
import { getPool } from './pool.js';

export interface JobOfferRecord {
  id: string;
  externalHash: string;
  source: JobSource;
  company: string;
  roleTitle: string;
  location: string | null;
  isRemote: boolean;
  language: JobLanguage;
  applyUrl: string | null;
  contactEmail: string | null;
  rawDescription: string;
  matchScore: number | null;
  matchSummary: string | null;
  tailoredCv: TailoredCv | null;
  coverLetter: string | null;
  qaSnippets: QaSnippet[];
  recruiterDm: string | null;
  status: ApplicationStatus;
  telegramMessageId: number | null;
  kitSent: boolean;
  appliedAt: Date | null;
  followupAt: Date | null;
  followupSent: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface JobOfferRow {
  id: string;
  external_hash: string;
  source: JobSource;
  company: string;
  role_title: string;
  location: string | null;
  is_remote: boolean;
  language: JobLanguage;
  apply_url: string | null;
  contact_email: string | null;
  raw_description: string;
  match_score: number | null;
  match_summary: string | null;
  tailored_cv: TailoredCv | null;
  cover_letter: string | null;
  qa_snippets: QaSnippet[] | null;
  recruiter_dm: string | null;
  status: ApplicationStatus;
  telegram_message_id: string | number | null;
  kit_sent: boolean;
  applied_at: Date | null;
  followup_at: Date | null;
  followup_sent: boolean;
  created_at: Date;
  updated_at: Date;
}

function mapRow(row: JobOfferRow): JobOfferRecord {
  return {
    id: row.id,
    externalHash: row.external_hash,
    source: row.source,
    company: row.company,
    roleTitle: row.role_title,
    location: row.location,
    isRemote: row.is_remote,
    language: row.language,
    applyUrl: row.apply_url,
    contactEmail: row.contact_email,
    rawDescription: row.raw_description,
    matchScore: row.match_score,
    matchSummary: row.match_summary,
    tailoredCv: row.tailored_cv,
    coverLetter: row.cover_letter,
    qaSnippets: Array.isArray(row.qa_snippets) ? row.qa_snippets : [],
    recruiterDm: row.recruiter_dm,
    status: row.status,
    telegramMessageId:
      row.telegram_message_id !== null ? Number(row.telegram_message_id) : null,
    kitSent: row.kit_sent,
    appliedAt: row.applied_at,
    followupAt: row.followup_at,
    followupSent: row.followup_sent,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function normalizeApplyUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  try {
    const parsed = new URL(trimmed);
    const authority = parsed.host ? `//${parsed.host.toLowerCase()}` : '';
    return `${parsed.protocol.toLowerCase()}${authority}${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return trimmed;
  }
}

export function computeExternalHash(input: {
  source: JobSource;
  applyUrl?: string | null;
  company: string;
  roleTitle: string;
  rawDescription?: string;
}): string {
  const trimmedApplyUrl = input.applyUrl?.trim();
  const normalizedKey = trimmedApplyUrl
    ? `${input.source}|url|${normalizeApplyUrl(trimmedApplyUrl)}`
    : `${input.source}|${input.company.trim().toLowerCase()}|${input.roleTitle.trim().toLowerCase()}|${(input.rawDescription ?? '').slice(0, 300).trim().toLowerCase()}`;
  return createHash('sha256').update(normalizedKey).digest('hex');
}

export interface CreateJobOfferInput {
  externalHash: string;
  source: JobSource;
  company: string;
  roleTitle: string;
  location?: string | null;
  isRemote?: boolean;
  language?: JobLanguage;
  applyUrl?: string | null;
  contactEmail?: string | null;
  rawDescription: string;
  matchScore?: number | null;
  matchSummary?: string | null;
  tailoredCv?: TailoredCv | null;
  coverLetter?: string | null;
  qaSnippets?: QaSnippet[];
  recruiterDm?: string | null;
  status?: ApplicationStatus;
}

export interface PipelineSummary {
  discovered: number;
  skipped_low_score: number;
  pending_review: number;
  applied: number;
  interview: number;
  rejected: number;
  offer: number;
  discarded: number;
  total: number;
}

export async function findJobByExternalHash(externalHash: string): Promise<JobOfferRecord | null> {
  const pool = getPool();
  const res = await pool.query<JobOfferRow>(
    'SELECT * FROM job_offers WHERE external_hash = $1 LIMIT 1',
    [externalHash],
  );
  const row = res.rows[0];
  return row ? mapRow(row) : null;
}

export async function findJobById(id: string): Promise<JobOfferRecord | null> {
  const pool = getPool();
  const res = await pool.query<JobOfferRow>('SELECT * FROM job_offers WHERE id = $1 LIMIT 1', [id]);
  const row = res.rows[0];
  return row ? mapRow(row) : null;
}

export async function createJobOffer(input: CreateJobOfferInput): Promise<JobOfferRecord> {
  const pool = getPool();
  const res = await pool.query<JobOfferRow>(
    `
    INSERT INTO job_offers (
      external_hash, source, company, role_title, location, is_remote, language,
      apply_url, contact_email, raw_description, match_score, match_summary,
      tailored_cv, cover_letter, qa_snippets, recruiter_dm, status
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7,
      $8, $9, $10, $11, $12,
      $13::jsonb, $14, $15::jsonb, $16, $17
    )
    RETURNING *
    `,
    [
      input.externalHash,
      input.source,
      input.company,
      input.roleTitle,
      input.location ?? 'Remote',
      input.isRemote ?? true,
      input.language ?? 'en',
      input.applyUrl ?? null,
      input.contactEmail ?? null,
      input.rawDescription,
      input.matchScore ?? null,
      input.matchSummary ?? null,
      input.tailoredCv ? JSON.stringify(input.tailoredCv) : null,
      input.coverLetter ?? null,
      JSON.stringify(input.qaSnippets ?? []),
      input.recruiterDm ?? null,
      input.status ?? 'discovered',
    ],
  );
  const row = res.rows[0];
  if (!row) {
    throw new Error('Failed to insert job_offers record');
  }
  return mapRow(row);
}

export async function updateJobTailoring(
  id: string,
  data: {
    tailoredCv: TailoredCv;
    coverLetter: string;
    qaSnippets: QaSnippet[];
    recruiterDm?: string | null;
    status?: ApplicationStatus;
    resetDelivery?: boolean;
  },
): Promise<JobOfferRecord | null> {
  const pool = getPool();
  const res = await pool.query<JobOfferRow>(
    `
    UPDATE job_offers
    SET tailored_cv = $2::jsonb,
        cover_letter = $3,
        qa_snippets = $4::jsonb,
        recruiter_dm = COALESCE($5, recruiter_dm),
        status = COALESCE($6, status),
        telegram_message_id = CASE WHEN $7 THEN NULL ELSE telegram_message_id END,
        kit_sent = CASE WHEN $7 THEN false ELSE kit_sent END
    WHERE id = $1
    RETURNING *
    `,
    [
      id,
      JSON.stringify(data.tailoredCv),
      data.coverLetter,
      JSON.stringify(data.qaSnippets),
      data.recruiterDm ?? null,
      data.status ?? null,
      data.resetDelivery ?? false,
    ],
  );
  const row = res.rows[0];
  return row ? mapRow(row) : null;
}

export async function updateTelegramMessageId(id: string, messageId: number): Promise<void> {
  const pool = getPool();
  await pool.query('UPDATE job_offers SET telegram_message_id = $2 WHERE id = $1', [id, messageId]);
}

export async function markKitSent(id: string): Promise<void> {
  const pool = getPool();
  await pool.query('UPDATE job_offers SET kit_sent = true WHERE id = $1', [id]);
}

export async function updateJobStatus(
  id: string,
  status: ApplicationStatus,
): Promise<JobOfferRecord | null> {
  const pool = getPool();
  const res = await pool.query<JobOfferRow>(
    'UPDATE job_offers SET status = $2 WHERE id = $1 RETURNING *',
    [id, status],
  );
  const row = res.rows[0];
  return row ? mapRow(row) : null;
}

export async function markJobApplied(id: string): Promise<JobOfferRecord | null> {
  const pool = getPool();
  const res = await pool.query<JobOfferRow>(
    `
    UPDATE job_offers
    SET status = 'applied',
        applied_at = COALESCE(applied_at, now()),
        followup_at = COALESCE(followup_at, now() + interval '5 days'),
        followup_sent = CASE WHEN applied_at IS NULL THEN false ELSE followup_sent END
    WHERE id = $1
    RETURNING *
    `,
    [id],
  );
  const row = res.rows[0];
  return row ? mapRow(row) : null;
}

export async function getLatestPendingReviewJob(): Promise<JobOfferRecord | null> {
  const pool = getPool();
  const res = await pool.query<JobOfferRow>(
    `
    SELECT * FROM job_offers
    WHERE status = 'pending_review'
    ORDER BY updated_at DESC, created_at DESC
    LIMIT 1
    `,
  );
  const row = res.rows[0];
  return row ? mapRow(row) : null;
}

export async function listPendingReviewJobs(limit = 10): Promise<JobOfferRecord[]> {
  const pool = getPool();
  const res = await pool.query<JobOfferRow>(
    `
    SELECT * FROM job_offers
    WHERE status = 'pending_review'
    ORDER BY match_score DESC NULLS LAST, created_at DESC
    LIMIT $1
    `,
    [limit],
  );
  return res.rows.map(mapRow);
}

export async function getDueFollowups(limit = 20): Promise<JobOfferRecord[]> {
  const pool = getPool();
  const res = await pool.query<JobOfferRow>(
    `
    SELECT * FROM job_offers
    WHERE status = 'applied'
      AND followup_sent = false
      AND followup_at IS NOT NULL
      AND followup_at <= now()
    ORDER BY followup_at ASC
    LIMIT $1
    `,
    [limit],
  );
  return res.rows.map(mapRow);
}

export async function markFollowupSent(id: string): Promise<void> {
  const pool = getPool();
  await pool.query('UPDATE job_offers SET followup_sent = true WHERE id = $1', [id]);
}

export async function getPipelineSummary(): Promise<PipelineSummary> {
  const pool = getPool();
  const res = await pool.query<{ status: ApplicationStatus; count: string }>(
    'SELECT status, COUNT(*)::text AS count FROM job_offers GROUP BY status',
  );

  const summary: PipelineSummary = {
    discovered: 0,
    skipped_low_score: 0,
    pending_review: 0,
    applied: 0,
    interview: 0,
    rejected: 0,
    offer: 0,
    discarded: 0,
    total: 0,
  };

  for (const row of res.rows) {
    const count = Number(row.count);
    summary[row.status] = count;
    summary.total += count;
  }

  return summary;
}
