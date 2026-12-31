-- ==============================================================================
-- GENUIS SEO — Migration 010 : Correctif prune_genius_seo_storage() (Idempotent)
-- Corrige seo_alerts_outbox (created_at au lieu de updated_at inexistante) pour
-- éviter le rollback complet de la purge quotidienne.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.prune_genius_seo_storage()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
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
  IF to_regclass('public.genius_copilot_threads') IS NOT NULL THEN
    DELETE FROM public.genius_copilot_threads WHERE updated_at < now() - INTERVAL '45 days';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.prune_genius_seo_storage() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.prune_genius_seo_storage() TO service_role;
