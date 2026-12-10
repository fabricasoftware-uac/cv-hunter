-- 001_initial_schema.sql
-- PostgreSQL 17 idempotent initial schema for cv-hunter

-- Enum: application_status
DO $$
BEGIN
  CREATE TYPE application_status AS ENUM (
    'discovered',
    'skipped_low_score',
    'pending_review',
    'applied',
    'interview',
    'rejected',
    'offer',
    'discarded'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

-- Table: schema_migrations
CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Table: job_offers
CREATE TABLE IF NOT EXISTS job_offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_hash TEXT NOT NULL UNIQUE,
  source TEXT NOT NULL CHECK (source IN ('remotive', 'remoteok', 'arbeitnow', 'greenhouse', 'manual')),
  company TEXT NOT NULL,
  role_title TEXT NOT NULL,
  location TEXT,
  is_remote BOOLEAN NOT NULL DEFAULT true,
  language TEXT NOT NULL DEFAULT 'es' CHECK (language IN ('es', 'en')),
  apply_url TEXT,
  contact_email TEXT,
  raw_description TEXT NOT NULL,
  match_score INTEGER CHECK (match_score IS NULL OR (match_score >= 0 AND match_score <= 100)),
  match_summary TEXT,
  tailored_cv JSONB,
  cover_letter TEXT,
  qa_snippets JSONB NOT NULL DEFAULT '[]'::jsonb,
  status application_status NOT NULL DEFAULT 'discovered',
  telegram_message_id BIGINT,
  applied_at TIMESTAMPTZ,
  followup_at TIMESTAMPTZ,
  followup_sent BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes on job_offers
CREATE INDEX IF NOT EXISTS idx_job_offers_status
  ON job_offers (status);

CREATE INDEX IF NOT EXISTS idx_job_offers_created_at
  ON job_offers (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_job_offers_followup
  ON job_offers (followup_at)
  WHERE status = 'applied' AND followup_sent = false;

-- Trigger function: set_updated_at()
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Idempotent trigger on job_offers
DROP TRIGGER IF EXISTS trg_job_offers_set_updated_at ON job_offers;
CREATE TRIGGER trg_job_offers_set_updated_at
  BEFORE UPDATE ON job_offers
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();
