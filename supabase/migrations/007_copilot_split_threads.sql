-- Isolated Split Chat Persistence for Genuis Copilot (Zero-Egress Optimization)
-- Decouples high-frequency chat threads from monolithic genius_seo_state_snapshot JSONB row
-- and enables per-owner delta upsert & cold message compaction.

CREATE TABLE IF NOT EXISTS public.genius_copilot_threads (
  owner_key TEXT PRIMARY KEY,
  sessions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  permissions_json JSONB,
  payload_hash TEXT NOT NULL,
  approx_bytes INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_copilot_threads_updated
  ON public.genius_copilot_threads (updated_at DESC);

ALTER TABLE public.genius_copilot_threads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS genius_copilot_threads_service_all ON public.genius_copilot_threads;
CREATE POLICY genius_copilot_threads_service_all ON public.genius_copilot_threads
  FOR ALL TO service_role USING (true) WITH CHECK (true);

REVOKE ALL ON TABLE public.genius_copilot_threads FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.prune_copilot_split_threads()
RETURNS INTEGER
LANGUAGE plpgsql
AS $$
DECLARE
  deleted_count INTEGER := 0;
BEGIN
  DELETE FROM public.genius_copilot_threads
  WHERE updated_at < NOW() - INTERVAL '45 days';
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;
