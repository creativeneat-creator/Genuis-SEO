-- ==============================================================================
-- GENIUS SEO V4.0 — Migration 003 : RLS complet multi-tenant + Snapshot état
-- Protège 100 % des tables (001 + 002) contre toute fuite inter-tenant
-- Ajoute une table compacte genius_seo_state_snapshot pour persistance atomique
-- sans binaire ni HTML brut (budget Supabase 500 Mo strictement respecté).
-- ==============================================================================

-- 1. Fonction helper SECURITY DEFINER (évite toute récursion infinie dans les policies)
CREATE OR REPLACE FUNCTION public.genius_user_org_ids()
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT organization_id
  FROM public.seo_memberships
  WHERE user_id = auth.uid();
$$;

REVOKE ALL ON FUNCTION public.genius_user_org_ids() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.genius_user_org_ids() TO authenticated;

-- 2. Table de persistance compacte pour synchronisation atomique du moteur Node/Render
-- (1 ligne JSONB par organisation, sans binaire ni HTML brut, < 100 Ko par tenant)
CREATE TABLE IF NOT EXISTS public.genius_seo_state_snapshot (
  organization_id UUID PRIMARY KEY,
  state_version INTEGER NOT NULL DEFAULT 1,
  payload JSONB NOT NULL,
  approx_bytes INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Table de journaux de crédits Genuis (idempotence & remboursements)
CREATE TABLE IF NOT EXISTS public.credit_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES seo_organizations(id) ON DELETE CASCADE,
  task_type VARCHAR(60) NOT NULL,
  amount INTEGER NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'charged' CHECK (status IN ('charged', 'refunded')),
  idempotency_key VARCHAR(120) UNIQUE,
  note VARCHAR(240),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Table des feature flags globaux (administrables, sans secret)
CREATE TABLE IF NOT EXISTS public.feature_flags (
  flag_key VARCHAR(80) PRIMARY KEY,
  enabled BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Activation RLS sur TOUTES les tables (001 + 002 + 003)
ALTER TABLE seo_organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE seo_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE seo_sites ENABLE ROW LEVEL SECURITY;
ALTER TABLE analytics_daily_rollups ENABLE ROW LEVEL SECURITY;
ALTER TABLE tracking_events_buffer ENABLE ROW LEVEL SECURITY;
ALTER TABLE seo_audits ENABLE ROW LEVEL SECURITY;
ALTER TABLE seo_issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE seo_keywords ENABLE ROW LEVEL SECURITY;
ALTER TABLE b2_media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE bridge_sso_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE integration_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE integration_audit_logs ENABLE ROW LEVEL SECURITY;

ALTER TABLE seo_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE site_ownership_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE external_account_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE integration_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE integration_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE integration_dlq ENABLE ROW LEVEL SECURITY;
ALTER TABLE crawl_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE crawl_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE serp_observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE analytics_anomalies ENABLE ROW LEVEL SECURITY;
ALTER TABLE media_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE idea_analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE content_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE competitors ENABLE ROW LEVEL SECURITY;
ALTER TABLE recovery_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE autopilot_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE agency_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE cost_metrics_daily ENABLE ROW LEVEL SECURITY;
ALTER TABLE plan_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_audit_logs ENABLE ROW LEVEL SECURITY;

ALTER TABLE genius_seo_state_snapshot ENABLE ROW LEVEL SECURITY;
ALTER TABLE credit_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE feature_flags ENABLE ROW LEVEL SECURITY;

-- 6. Policies idempotentes multi-tenant (authenticated uniquement ; anon refusé par défaut)
-- Note : service_role (backend Render) contourne RLS automatiquement.

DROP POLICY IF EXISTS tenant_isolation_orgs ON seo_organizations;
CREATE POLICY tenant_isolation_orgs ON seo_organizations
  FOR ALL TO authenticated
  USING (id IN (SELECT public.genius_user_org_ids()))
  WITH CHECK (id IN (SELECT public.genius_user_org_ids()));

DROP POLICY IF EXISTS tenant_isolation_memberships ON seo_memberships;
CREATE POLICY tenant_isolation_memberships ON seo_memberships
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR organization_id IN (SELECT public.genius_user_org_ids()));

DROP POLICY IF EXISTS tenant_isolation_sites ON seo_sites;
CREATE POLICY tenant_isolation_sites ON seo_sites
  FOR ALL TO authenticated
  USING (organization_id IN (SELECT public.genius_user_org_ids()))
  WITH CHECK (organization_id IN (SELECT public.genius_user_org_ids()));

DROP POLICY IF EXISTS tenant_isolation_rollups ON analytics_daily_rollups;
CREATE POLICY tenant_isolation_rollups ON analytics_daily_rollups
  FOR SELECT TO authenticated
  USING (site_id IN (SELECT id FROM seo_sites WHERE organization_id IN (SELECT public.genius_user_org_ids())));

DROP POLICY IF EXISTS tenant_isolation_events_buffer ON tracking_events_buffer;
CREATE POLICY tenant_isolation_events_buffer ON tracking_events_buffer
  FOR SELECT TO authenticated
  USING (site_id IN (SELECT id FROM seo_sites WHERE organization_id IN (SELECT public.genius_user_org_ids())));

DROP POLICY IF EXISTS tenant_isolation_audits ON seo_audits;
CREATE POLICY tenant_isolation_audits ON seo_audits
  FOR ALL TO authenticated
  USING (organization_id IN (SELECT public.genius_user_org_ids()))
  WITH CHECK (organization_id IN (SELECT public.genius_user_org_ids()));

DROP POLICY IF EXISTS tenant_isolation_issues ON seo_issues;
CREATE POLICY tenant_isolation_issues ON seo_issues
  FOR ALL TO authenticated
  USING (organization_id IN (SELECT public.genius_user_org_ids()))
  WITH CHECK (organization_id IN (SELECT public.genius_user_org_ids()));

DROP POLICY IF EXISTS tenant_isolation_keywords ON seo_keywords;
CREATE POLICY tenant_isolation_keywords ON seo_keywords
  FOR ALL TO authenticated
  USING (organization_id IN (SELECT public.genius_user_org_ids()))
  WITH CHECK (organization_id IN (SELECT public.genius_user_org_ids()));

DROP POLICY IF EXISTS tenant_isolation_media ON b2_media_assets;
CREATE POLICY tenant_isolation_media ON b2_media_assets
  FOR ALL TO authenticated
  USING (organization_id IN (SELECT public.genius_user_org_ids()))
  WITH CHECK (organization_id IN (SELECT public.genius_user_org_ids()));

DROP POLICY IF EXISTS tenant_isolation_projects ON seo_projects;
CREATE POLICY tenant_isolation_projects ON seo_projects
  FOR ALL TO authenticated
  USING (organization_id IN (SELECT public.genius_user_org_ids()))
  WITH CHECK (organization_id IN (SELECT public.genius_user_org_ids()));

DROP POLICY IF EXISTS tenant_isolation_ownership ON site_ownership_verifications;
CREATE POLICY tenant_isolation_ownership ON site_ownership_verifications
  FOR ALL TO authenticated
  USING (organization_id IN (SELECT public.genius_user_org_ids()))
  WITH CHECK (organization_id IN (SELECT public.genius_user_org_ids()));

DROP POLICY IF EXISTS tenant_isolation_ext_links ON external_account_links;
CREATE POLICY tenant_isolation_ext_links ON external_account_links
  FOR ALL TO authenticated
  USING (seo_organization_id IN (SELECT public.genius_user_org_ids()))
  WITH CHECK (seo_organization_id IN (SELECT public.genius_user_org_ids()));

DROP POLICY IF EXISTS tenant_isolation_connections ON integration_connections;
CREATE POLICY tenant_isolation_connections ON integration_connections
  FOR ALL TO authenticated
  USING (organization_id IN (SELECT public.genius_user_org_ids()))
  WITH CHECK (organization_id IN (SELECT public.genius_user_org_ids()));

DROP POLICY IF EXISTS tenant_isolation_grants ON integration_grants;
CREATE POLICY tenant_isolation_grants ON integration_grants
  FOR ALL TO authenticated
  USING (organization_id IN (SELECT public.genius_user_org_ids()))
  WITH CHECK (organization_id IN (SELECT public.genius_user_org_ids()));

DROP POLICY IF EXISTS tenant_isolation_crawl_jobs ON crawl_jobs;
CREATE POLICY tenant_isolation_crawl_jobs ON crawl_jobs
  FOR ALL TO authenticated
  USING (organization_id IN (SELECT public.genius_user_org_ids()))
  WITH CHECK (organization_id IN (SELECT public.genius_user_org_ids()));

DROP POLICY IF EXISTS tenant_isolation_crawl_pages ON crawl_pages;
CREATE POLICY tenant_isolation_crawl_pages ON crawl_pages
  FOR SELECT TO authenticated
  USING (site_id IN (SELECT id FROM seo_sites WHERE organization_id IN (SELECT public.genius_user_org_ids())));

DROP POLICY IF EXISTS tenant_isolation_serp_obs ON serp_observations;
CREATE POLICY tenant_isolation_serp_obs ON serp_observations
  FOR SELECT TO authenticated
  USING (site_id IN (SELECT id FROM seo_sites WHERE organization_id IN (SELECT public.genius_user_org_ids())));

DROP POLICY IF EXISTS tenant_isolation_anomalies ON analytics_anomalies;
CREATE POLICY tenant_isolation_anomalies ON analytics_anomalies
  FOR SELECT TO authenticated
  USING (site_id IN (SELECT id FROM seo_sites WHERE organization_id IN (SELECT public.genius_user_org_ids())));

DROP POLICY IF EXISTS tenant_isolation_media_variants ON media_variants;
CREATE POLICY tenant_isolation_media_variants ON media_variants
  FOR SELECT TO authenticated
  USING (asset_id IN (SELECT id FROM b2_media_assets WHERE organization_id IN (SELECT public.genius_user_org_ids())));

DROP POLICY IF EXISTS tenant_isolation_ideas ON idea_analyses;
CREATE POLICY tenant_isolation_ideas ON idea_analyses
  FOR ALL TO authenticated
  USING (organization_id IN (SELECT public.genius_user_org_ids()))
  WITH CHECK (organization_id IN (SELECT public.genius_user_org_ids()));

DROP POLICY IF EXISTS tenant_isolation_content ON content_versions;
CREATE POLICY tenant_isolation_content ON content_versions
  FOR ALL TO authenticated
  USING (organization_id IN (SELECT public.genius_user_org_ids()))
  WITH CHECK (organization_id IN (SELECT public.genius_user_org_ids()));

DROP POLICY IF EXISTS tenant_isolation_competitors ON competitors;
CREATE POLICY tenant_isolation_competitors ON competitors
  FOR ALL TO authenticated
  USING (organization_id IN (SELECT public.genius_user_org_ids()))
  WITH CHECK (organization_id IN (SELECT public.genius_user_org_ids()));

DROP POLICY IF EXISTS tenant_isolation_incidents ON recovery_incidents;
CREATE POLICY tenant_isolation_incidents ON recovery_incidents
  FOR ALL TO authenticated
  USING (organization_id IN (SELECT public.genius_user_org_ids()))
  WITH CHECK (organization_id IN (SELECT public.genius_user_org_ids()));

DROP POLICY IF EXISTS tenant_isolation_autopilot ON autopilot_runs;
CREATE POLICY tenant_isolation_autopilot ON autopilot_runs
  FOR SELECT TO authenticated
  USING (site_id IN (SELECT id FROM seo_sites WHERE organization_id IN (SELECT public.genius_user_org_ids())));

DROP POLICY IF EXISTS tenant_isolation_ai_tasks ON ai_tasks;
CREATE POLICY tenant_isolation_ai_tasks ON ai_tasks
  FOR SELECT TO authenticated
  USING (organization_id IN (SELECT public.genius_user_org_ids()));

DROP POLICY IF EXISTS tenant_isolation_agency_clients ON agency_clients;
CREATE POLICY tenant_isolation_agency_clients ON agency_clients
  FOR ALL TO authenticated
  USING (agency_org_id IN (SELECT public.genius_user_org_ids()))
  WITH CHECK (agency_org_id IN (SELECT public.genius_user_org_ids()));

DROP POLICY IF EXISTS tenant_isolation_snapshot ON genius_seo_state_snapshot;
CREATE POLICY tenant_isolation_snapshot ON genius_seo_state_snapshot
  FOR SELECT TO authenticated
  USING (organization_id IN (SELECT public.genius_user_org_ids()));

DROP POLICY IF EXISTS tenant_isolation_credit_tx ON credit_transactions;
CREATE POLICY tenant_isolation_credit_tx ON credit_transactions
  FOR SELECT TO authenticated
  USING (organization_id IN (SELECT public.genius_user_org_ids()));

-- Plans publics en lecture seule pour utilisateurs authentifiés
DROP POLICY IF EXISTS plans_read_authenticated ON plan_definitions;
CREATE POLICY plans_read_authenticated ON plan_definitions
  FOR SELECT TO authenticated
  USING (active = true);

-- Feature flags en lecture seule pour utilisateurs authentifiés
DROP POLICY IF EXISTS feature_flags_read_authenticated ON feature_flags;
CREATE POLICY feature_flags_read_authenticated ON feature_flags
  FOR SELECT TO authenticated
  USING (true);

-- Tables strictement serveur (service_role uniquement : bridge_sso_tokens,
-- integration_outbox, integration_audit_logs, integration_dlq,
-- cost_metrics_daily, admin_audit_logs) -> aucune policy publique = refus total côté client.

-- 7. Fonction d'observation réelle de la taille disque PostgreSQL (pour le monitoring 500 Mo)
CREATE OR REPLACE FUNCTION public.genius_seo_db_metrics()
RETURNS TABLE(db_bytes BIGINT, events_count BIGINT, rollups_count BIGINT, sites_count BIGINT, media_meta_count BIGINT)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    pg_database_size(current_database())::bigint,
    (SELECT count(*) FROM public.tracking_events_buffer)::bigint,
    (SELECT count(*) FROM public.analytics_daily_rollups)::bigint,
    (SELECT count(*) FROM public.seo_sites)::bigint,
    (SELECT count(*) FROM public.b2_media_assets)::bigint;
$$;

REVOKE ALL ON FUNCTION public.genius_seo_db_metrics() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.genius_seo_db_metrics() TO service_role;

-- 7b. Droits SQL explicites (moindre privilège : anon refusé, service_role backend, authenticated soumis à RLS)
GRANT USAGE ON SCHEMA public TO service_role, authenticated;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
REVOKE ALL ON TABLE
  public.bridge_sso_tokens,
  public.integration_outbox,
  public.integration_audit_logs,
  public.integration_dlq,
  public.cost_metrics_daily,
  public.admin_audit_logs
FROM authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- 8. Tentative de planification pg_cron quotidienne (silencieuse si l'extension n'est pas activée)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'genius-seo-prune') THEN
      PERFORM cron.schedule('genius-seo-prune', '0 3 * * *', $job$SELECT public.prune_genius_seo_storage();$job$);
    END IF;
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_cron skipped: %', SQLERRM;
END $$;
