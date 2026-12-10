-- 002_latam_and_dm.sql
-- PostgreSQL 17 idempotent migration: add recruiter_dm, kit_sent, and expand job_offers.source CHECK constraint

-- Add recruiter_dm column for recruiter outreach DMs
ALTER TABLE job_offers
  ADD COLUMN IF NOT EXISTS recruiter_dm TEXT;

-- Track whether the Telegram application kit text message was delivered
ALTER TABLE job_offers
  ADD COLUMN IF NOT EXISTS kit_sent BOOLEAN NOT NULL DEFAULT false;

-- Idempotently replace any CHECK constraint on job_offers referencing source
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT c.conname
    FROM pg_constraint AS c
    WHERE c.conrelid = 'job_offers'::regclass
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ~ '\msource\M'
  LOOP
    EXECUTE format('ALTER TABLE job_offers DROP CONSTRAINT %I', r.conname);
  END LOOP;

  ALTER TABLE job_offers
    ADD CONSTRAINT job_offers_source_check
    CHECK (source IN (
      'remotive',
      'remoteok',
      'arbeitnow',
      'getonboard',
      'greenhouse',
      'lever',
      'ashby',
      'manual'
    ));
END
$$;
