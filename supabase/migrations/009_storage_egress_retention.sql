-- ==============================================================================
-- GENUIS SEO — Migration 009 : Rétention disque & réduction d'egress (Idempotent)
-- Étend la purge automatique aux tables à forte croissance non couvertes par 001/002.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.prune_genius_seo_storage()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Tables cœur (001/002)
  IF to_regclass('public.tracking_events_buffer') IS NOT NULL THEN
    DELETE FROM public.tracking_events_buffer WHERE occurred_at < now() - INTERVAL '7 days';
  END IF;
  IF to_regclass('public.bridge_sso_tokens') IS NOT NULL THEN
    DELETE FROM public.bridge_sso_tokens WHERE expires_at < now() - INTERVAL '1 hour';
  END IF;
  IF to_regclass('public.integration_audit_logs') IS NOT NULL THEN
    DELETE FROM public.integration_audit_logs WHERE created_at < now() - INTERVAL '30 days';
  END IF;
  IF to_regclass('public.integration_outbox') IS NOT NULL THEN
    DELETE FROM public.integration_outbox WHERE status = 'sent' AND updated_at < now() - INTERVAL '14 days';
  END IF;
  IF to_regclass('public.analytics_daily_rollups') IS NOT NULL THEN
    DELETE FROM public.analytics_daily_rollups WHERE day < current_date - INTERVAL '365 days';
  END IF;

  -- Tables Bridge V1 & sécurité à forte croissance (004/005)
  IF to_regclass('public.bot_hits_log') IS NOT NULL THEN
    DELETE FROM public.bot_hits_log WHERE observed_at < now() - INTERVAL '14 days';
  END IF;
  IF to_regclass('public.sso_nonces') IS NOT NULL THEN
    DELETE FROM public.sso_nonces WHERE expires_at < now() - INTERVAL '1 hour';
  END IF;
  IF to_regclass('public.bridge_replay_nonces') IS NOT NULL THEN
    DELETE FROM public.bridge_replay_nonces WHERE expires_at < now() - INTERVAL '1 hour';
  END IF;
  IF to_regclass('public.auth_otp_challenges') IS NOT NULL THEN
    DELETE FROM public.auth_otp_challenges WHERE expires_at < now() - INTERVAL '1 day';
  END IF;
  IF to_regclass('public.seo_alerts_outbox') IS NOT NULL THEN
    DELETE FROM public.seo_alerts_outbox WHERE status = 'sent' AND created_at < now() - INTERVAL '14 days';
  END IF;
  IF to_regclass('public.auto_heal_events') IS NOT NULL THEN
    DELETE FROM public.auto_heal_events WHERE created_at < now() - INTERVAL '30 days';
  END IF;
  IF to_regclass('public.trends_cache') IS NOT NULL THEN
    DELETE FROM public.trends_cache WHERE expires_at < now();
  END IF;

  -- Fils Copilot isolés (007)
  IF to_regclass('public.genius_copilot_threads') IS NOT NULL THEN
    DELETE FROM public.genius_copilot_threads WHERE updated_at < now() - INTERVAL '45 days';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.prune_genius_seo_storage() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.prune_genius_seo_storage() TO service_role;

-- Index de purge pour éviter les sequential scans lors des suppressions quotidiennes
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='bot_hits_log' AND column_name='observed_at') THEN
    CREATE INDEX IF NOT EXISTS idx_bot_hits_log_observed_at ON public.bot_hits_log (observed_at);
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='auth_otp_challenges' AND column_name='expires_at') THEN
    CREATE INDEX IF NOT EXISTS idx_auth_otp_challenges_expires_at ON public.auth_otp_challenges (expires_at);
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='trends_cache' AND column_name='expires_at') THEN
    CREATE INDEX IF NOT EXISTS idx_trends_cache_expires_at ON public.trends_cache (expires_at);
  END IF;
END $$;
