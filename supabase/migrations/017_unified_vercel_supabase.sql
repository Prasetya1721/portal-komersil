-- Konfigurasi runtime Portal Perusahaan pada database Supabase terpadu (persisten untuk Vercel)

CREATE TABLE IF NOT EXISTS public.portal_runtime_config (
  id INTEGER PRIMARY KEY,
  config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by TEXT NULL
);

CREATE TABLE IF NOT EXISTS public.company_change_requests (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  requested_by TEXT NOT NULL,
  changes JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'MENUNGGU',
  review_note TEXT NULL,
  reviewed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
