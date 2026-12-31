-- ==============================================================================
-- GENUIS SEO — Migration 011 : Rétention étendue & estimations sans scan complet
-- Idempotente : complète 009/010 pour les tables de logs/audits/crawl/IA et
-- fournit une RPC d'estimation des lignes via pg_class.reltuples (0 seq scan).
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.prune_genius_seo_storage()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- 1. Tables cœur & temps réel (001/002)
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
  IF to_regclass('public.integration_dlq') IS NOT NULL THEN
    DELETE FROM public.integration_dlq WHERE created_at < now() - INTERVAL '30 days';
  END IF;
  IF to_regclass('public.analytics_daily_rollups') IS NOT NULL THEN
    DELETE FROM public.analytics_daily_rollups WHERE day < current_date - INTERVAL '365 days';
  END IF;

  -- 2. Tables Bridge V1 & sécurité (004/005)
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

  -- 3. Fils Copilot isolés (007)
  IF to_regclass('public.genius_copilot_threads') IS NOT NULL THEN
    DELETE FROM public.genius_copilot_threads WHERE updated_at < now() - INTERVAL '45 days';
  END IF;

  -- 4. Tables historiques d'audits, crawl, SERP, IA & journaux admin (001/002/003/004)
  -- (payment_transactions et credit_transactions sont volontairement conservées pour traçabilité comptable)
  IF to_regclass('public.admin_audit_logs') IS NOT NULL THEN
    DELETE FROM public.admin_audit_logs WHERE created_at < now() - INTERVAL '90 days';
  END IF;
  IF to_regclass('public.ai_tasks') IS NOT NULL THEN
    DELETE FROM public.ai_tasks WHERE created_at < now() - INTERVAL '60 days';
  END IF;
  IF to_regclass('public.autopilot_runs') IS NOT NULL THEN
    DELETE FROM public.autopilot_runs WHERE created_at < now() - INTERVAL '60 days';
  END IF;
  IF to_regclass('public.analytics_anomalies') IS NOT NULL THEN
    DELETE FROM public.analytics_anomalies WHERE detected_at < now() - INTERVAL '90 days';
  END IF;
  IF to_regclass('public.serp_observations') IS NOT NULL THEN
    DELETE FROM public.serp_observations WHERE observed_at < now() - INTERVAL '180 days';
  END IF;
  IF to_regclass('public.crawl_jobs') IS NOT NULL THEN
    IF to_regclass('public.crawl_pages') IS NOT NULL THEN
      DELETE FROM public.crawl_pages
      WHERE job_id IN (SELECT id FROM public.crawl_jobs WHERE created_at < now() - INTERVAL '60 days');
    END IF;
    DELETE FROM public.crawl_jobs WHERE created_at < now() - INTERVAL '60 days';
  END IF;
  IF to_regclass('public.seo_audits') IS NOT NULL THEN
    IF to_regclass('public.seo_issues') IS NOT NULL THEN
      DELETE FROM public.seo_issues
      WHERE audit_id IN (SELECT id FROM public.seo_audits WHERE created_at < now() - INTERVAL '180 days');
    END IF;
    DELETE FROM public.seo_audits WHERE created_at < now() - INTERVAL '180 days';
  END IF;
  IF to_regclass('public.genuis_analytics_snapshots') IS NOT NULL THEN
    DELETE FROM public.genuis_analytics_snapshots WHERE created_at < now() - INTERVAL '180 days';
  END IF;
  IF to_regclass('public.genuis_seo_audits') IS NOT NULL THEN
    DELETE FROM public.genuis_seo_audits WHERE audited_at < now() - INTERVAL '180 days';
  END IF;
  IF to_regclass('public.genuis_search_rankings') IS NOT NULL THEN
    DELETE FROM public.genuis_search_rankings WHERE updated_at < now() - INTERVAL '180 days';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.prune_genius_seo_storage() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.prune_genius_seo_storage() TO service_role;

-- Estimation instantanée des lignes par table sans scan complet (remplace 15 count: 'exact')
CREATE OR REPLACE FUNCTION public.genius_seo_table_row_estimates()
RETURNS TABLE(table_name text, row_estimate bigint)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
  SELECT c.relname::text AS table_name,
         GREATEST(0, c.reltuples::bigint) AS row_estimate
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind = 'r';
$$;

REVOKE ALL ON FUNCTION public.genius_seo_table_row_estimates() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.genius_seo_table_row_estimates() TO service_role;

-- Index de purge complémentaires (évite les sequential scans quotidiens)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='admin_audit_logs' AND column_name='created_at') THEN
    CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created_at ON public.admin_audit_logs (created_at);
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='ai_tasks' AND column_name='created_at') THEN
    CREATE INDEX IF NOT EXISTS idx_ai_tasks_created_at ON public.ai_tasks (created_at);
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='serp_observations' AND column_name='observed_at') THEN
    CREATE INDEX IF NOT EXISTS idx_serp_observations_observed_at ON public.serp_observations (observed_at);
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='crawl_jobs' AND column_name='created_at') THEN
    CREATE INDEX IF NOT EXISTS idx_crawl_jobs_created_at ON public.crawl_jobs (created_at);
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='seo_audits' AND column_name='created_at') THEN
    CREATE INDEX IF NOT EXISTS idx_seo_audits_created_at ON public.seo_audits (created_at);
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='genuis_analytics_snapshots' AND column_name='created_at') THEN
    CREATE INDEX IF NOT EXISTS idx_genuis_analytics_snapshots_created_at ON public.genuis_analytics_snapshots (created_at);
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='genuis_seo_audits' AND column_name='audited_at') THEN
    CREATE INDEX IF NOT EXISTS idx_genuis_seo_audits_audited_at ON public.genuis_seo_audits (audited_at);
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='genuis_search_rankings' AND column_name='updated_at') THEN
    CREATE INDEX IF NOT EXISTS idx_genuis_search_rankings_updated_at ON public.genuis_search_rankings (updated_at);
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
