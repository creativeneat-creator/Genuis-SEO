-- ==============================================================================
-- GENIUS SEO V4.0 — Migration complète Core, SEO Engines, Ponts & Coûts (002)
-- Compatible Supabase PostgreSQL (Free Tier 500 Mo protégé + RLS stricte)
-- Zéro binaire · Zéro HTML brut · Zéro trace de GENUIS REACH
-- ==============================================================================

-- 1. Projets SEO distincts des sites (seo_project_id)
CREATE TABLE IF NOT EXISTS seo_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES seo_organizations(id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  objective VARCHAR(200),
  autopilot_mode VARCHAR(24) NOT NULL DEFAULT 'assisted' CHECK (autopilot_mode IN ('assisted', 'safe_auto', 'advanced')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Vérification de propriété de site (DNS, HTML, Fichier, WordPress, OAuth)
CREATE TABLE IF NOT EXISTS site_ownership_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES seo_sites(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES seo_organizations(id) ON DELETE CASCADE,
  method VARCHAR(24) NOT NULL CHECK (method IN ('dns', 'html_tag', 'file', 'wordpress', 'oauth')),
  challenge_token VARCHAR(96) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'failed', 'expired')),
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Liaisons externes non-destructives (sans fusion de comptes ni de bases)
CREATE TABLE IF NOT EXISTS external_account_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seo_organization_id UUID NOT NULL REFERENCES seo_organizations(id) ON DELETE CASCADE,
  seo_user_id UUID NOT NULL,
  external_product VARCHAR(24) NOT NULL CHECK (external_product IN ('whatsads', 'geniis', 'ga4', 'gsc', 'bing', 'yandex', 'spotify')),
  external_user_id VARCHAR(160),
  external_org_id VARCHAR(160),
  global_user_id VARCHAR(160),
  status VARCHAR(20) NOT NULL DEFAULT 'linked' CHECK (status IN ('linked', 'unlinked', 'conflict', 'expired', 'revoked')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Connexions & Grants granulaires (pour agents IA Geniis et OAuth)
CREATE TABLE IF NOT EXISTS integration_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES seo_organizations(id) ON DELETE CASCADE,
  product VARCHAR(24) NOT NULL CHECK (product IN ('whatsads', 'geniis', 'ga4', 'gsc', 'bing', 'yandex', 'spotify')),
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'revoked', 'degraded')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS integration_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  connection_id UUID NOT NULL REFERENCES integration_connections(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES seo_organizations(id) ON DELETE CASCADE,
  site_id UUID REFERENCES seo_sites(id) ON DELETE CASCADE,
  subject_id VARCHAR(120) NOT NULL, -- agent_id ou user_id
  scopes JSONB NOT NULL DEFAULT '[]'::jsonb,
  human_approval_required JSONB NOT NULL DEFAULT '[]'::jsonb,
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Dead-Letter Queue (DLQ) & rejeu contrôlé
CREATE TABLE IF NOT EXISTS integration_dlq (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_product VARCHAR(24) NOT NULL,
  event_type VARCHAR(60) NOT NULL,
  idempotency_key VARCHAR(120) NOT NULL UNIQUE,
  payload JSONB NOT NULL,
  error_reason VARCHAR(255) NOT NULL,
  attempts SMALLINT NOT NULL DEFAULT 1,
  replayed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. Search Crawler multi-pages (hash structurel seul — 0 HTML brut en DB !)
CREATE TABLE IF NOT EXISTS crawl_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES seo_sites(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES seo_organizations(id) ON DELETE CASCADE,
  status VARCHAR(20) NOT NULL DEFAULT 'completed' CHECK (status IN ('queued', 'running', 'completed', 'failed')),
  max_urls SMALLINT NOT NULL DEFAULT 10,
  pages_crawled SMALLINT NOT NULL DEFAULT 0,
  orphan_count SMALLINT NOT NULL DEFAULT 0,
  duplicate_titles_count SMALLINT NOT NULL DEFAULT 0,
  thin_content_count SMALLINT NOT NULL DEFAULT 0,
  redirect_chains_count SMALLINT NOT NULL DEFAULT 0,
  robots_txt_ok BOOLEAN NOT NULL DEFAULT false,
  sitemap_urls_found INTEGER NOT NULL DEFAULT 0,
  report_b2_key VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS crawl_pages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES crawl_jobs(id) ON DELETE CASCADE,
  site_id UUID NOT NULL REFERENCES seo_sites(id) ON DELETE CASCADE,
  url VARCHAR(255) NOT NULL,
  http_status SMALLINT NOT NULL,
  content_hash CHAR(64),
  title_length SMALLINT DEFAULT 0,
  meta_length SMALLINT DEFAULT 0,
  h1_count SMALLINT DEFAULT 0,
  word_count INTEGER DEFAULT 0,
  canonical_present BOOLEAN DEFAULT false,
  hreflang_count SMALLINT DEFAULT 0,
  is_orphan BOOLEAN DEFAULT false,
  load_ms INTEGER DEFAULT 0
);

-- 7. Observations SERP datées
CREATE TABLE IF NOT EXISTS serp_observations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES seo_sites(id) ON DELETE CASCADE,
  keyword_id UUID REFERENCES seo_keywords(id) ON DELETE CASCADE,
  engine VARCHAR(20) NOT NULL DEFAULT 'google',
  country_code VARCHAR(4) NOT NULL DEFAULT 'BJ',
  language VARCHAR(8) NOT NULL DEFAULT 'fr',
  device VARCHAR(12) NOT NULL DEFAULT 'mobile' CHECK (device IN ('mobile', 'desktop')),
  position_observed SMALLINT,
  url_ranked VARCHAR(255),
  provider VARCHAR(40) NOT NULL DEFAULT 'internal_adapter',
  observed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. Analytics avancés (Cohorts, Funnels, Anomalies)
CREATE TABLE IF NOT EXISTS analytics_anomalies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES seo_sites(id) ON DELETE CASCADE,
  metric VARCHAR(40) NOT NULL,
  severity VARCHAR(16) NOT NULL CHECK (severity IN ('low', 'medium', 'high')),
  delta_pct NUMERIC(6,2) NOT NULL,
  description VARCHAR(240) NOT NULL,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 9. Médias dérivés (WebP/AVIF sur B2) & Transcriptions méta
CREATE TABLE IF NOT EXISTS media_variants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id UUID NOT NULL REFERENCES b2_media_assets(id) ON DELETE CASCADE,
  format VARCHAR(12) NOT NULL CHECK (format IN ('original', 'webp', 'avif', 'thumbnail')),
  b2_object_key VARCHAR(255) NOT NULL,
  size_bytes BIGINT NOT NULL,
  width SMALLINT,
  height SMALLINT,
  protected_woocommerce BOOLEAN NOT NULL DEFAULT false
);

-- 10. Idea Intelligence & Versions Content Studio
CREATE TABLE IF NOT EXISTS idea_analyses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES seo_sites(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES seo_organizations(id) ON DELETE CASCADE,
  input_kind VARCHAR(20) NOT NULL CHECK (input_kind IN ('text', 'question', 'topic', 'url', 'offer', 'document', 'image', 'video')),
  input_preview VARCHAR(240) NOT NULL,
  audience VARCHAR(200),
  search_intent VARCHAR(120),
  differentiation VARCHAR(240),
  potential_label VARCHAR(40),
  cannibalization_risk VARCHAR(20),
  brief_summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS content_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES seo_organizations(id) ON DELETE CASCADE,
  site_id UUID NOT NULL REFERENCES seo_sites(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  content_kind VARCHAR(24) NOT NULL,
  target_keyword VARCHAR(140),
  version_number SMALLINT NOT NULL DEFAULT 1,
  status VARCHAR(24) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_validation', 'approved', 'rejected')),
  duplication_score_pct SMALLINT DEFAULT 0,
  b2_body_key VARCHAR(255), -- Corps long archivé sur B2 si volumineux
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 11. Veille concurrentielle & Recovery Center
CREATE TABLE IF NOT EXISTS competitors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES seo_sites(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES seo_organizations(id) ON DELETE CASCADE,
  domain VARCHAR(255) NOT NULL,
  visibility_score SMALLINT DEFAULT 0,
  last_checked_at TIMESTAMPTZ,
  change_summary VARCHAR(255),
  UNIQUE (site_id, domain)
);

CREATE TABLE IF NOT EXISTS recovery_incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES seo_sites(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES seo_organizations(id) ON DELETE CASCADE,
  title VARCHAR(180) NOT NULL,
  drop_pct NUMERIC(5,2) NOT NULL,
  probable_cause VARCHAR(240) NOT NULL,
  causality_status VARCHAR(24) NOT NULL DEFAULT 'hypothesis',
  status VARCHAR(20) NOT NULL DEFAULT 'investigating' CHECK (status IN ('investigating', 'mitigating', 'verified', 'closed')),
  detected_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 12. Autopilot runs (11 étapes) & Tâches IA (coût tokens réel)
CREATE TABLE IF NOT EXISTS autopilot_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES seo_sites(id) ON DELETE CASCADE,
  issue_id UUID REFERENCES seo_issues(id) ON DELETE SET NULL,
  mode VARCHAR(24) NOT NULL CHECK (mode IN ('assisted', 'safe_auto', 'advanced')),
  current_step VARCHAR(32) NOT NULL,
  actor VARCHAR(80) NOT NULL,
  snapshot_before JSONB,
  verified_after JSONB,
  rolled_back_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ai_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES seo_organizations(id) ON DELETE CASCADE,
  site_id UUID REFERENCES seo_sites(id) ON DELETE SET NULL,
  task_type VARCHAR(40) NOT NULL,
  provider VARCHAR(24) NOT NULL DEFAULT 'gemini',
  model VARCHAR(48) NOT NULL DEFAULT 'gemini-helium',
  tokens_in INTEGER DEFAULT 0,
  tokens_out INTEGER DEFAULT 0,
  credits_charged SMALLINT DEFAULT 0,
  refunded BOOLEAN NOT NULL DEFAULT false,
  confidence VARCHAR(16) DEFAULT 'medium',
  status VARCHAR(20) NOT NULL DEFAULT 'completed',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 13. Agency multi-clients & Resource Control Center (16 métriques de coût)
CREATE TABLE IF NOT EXISTS agency_clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_org_id UUID NOT NULL REFERENCES seo_organizations(id) ON DELETE CASCADE,
  client_name VARCHAR(140) NOT NULL,
  contact_email VARCHAR(160),
  sites_quota SMALLINT NOT NULL DEFAULT 3,
  credits_quota INTEGER NOT NULL DEFAULT 100,
  white_label_enabled BOOLEAN NOT NULL DEFAULT false,
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS cost_metrics_daily (
  day DATE PRIMARY KEY,
  cost_per_1k_events_usd NUMERIC(8,4) DEFAULT 0,
  cost_per_1k_crawls_usd NUMERIC(8,4) DEFAULT 0,
  cost_per_serp_query_usd NUMERIC(8,4) DEFAULT 0,
  cost_per_ai_task_usd NUMERIC(8,4) DEFAULT 0,
  compute_usd NUMERIC(8,4) DEFAULT 0,
  storage_b2_usd NUMERIC(8,4) DEFAULT 0,
  bandwidth_usd NUMERIC(8,4) DEFAULT 0,
  provider_total_usd NUMERIC(8,4) DEFAULT 0,
  revenue_usd NUMERIC(8,4) DEFAULT 0
);

-- 14. Plans versionnés (zéro prix définitif codé en dur) & Logs Admin
CREATE TABLE IF NOT EXISTS plan_definitions (
  code VARCHAR(24) NOT NULL,
  version SMALLINT NOT NULL DEFAULT 1,
  name VARCHAR(60) NOT NULL,
  audience VARCHAR(140) NOT NULL,
  price_monthly_cents INTEGER NOT NULL DEFAULT 0,
  quotas JSONB NOT NULL DEFAULT '{}'::jsonb,
  active BOOLEAN NOT NULL DEFAULT true,
  PRIMARY KEY (code, version)
);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id VARCHAR(120) NOT NULL,
  action VARCHAR(80) NOT NULL,
  target_type VARCHAR(40) NOT NULL,
  target_id VARCHAR(120),
  diff_summary VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Activation RLS sur les nouvelles tables multi-tenant
ALTER TABLE seo_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE site_ownership_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE external_account_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE integration_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE integration_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE crawl_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE idea_analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE content_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE competitors ENABLE ROW LEVEL SECURITY;
ALTER TABLE recovery_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE agency_clients ENABLE ROW LEVEL SECURITY;

-- Mise à jour de la fonction anti-saturation 500 Mo
CREATE OR REPLACE FUNCTION prune_genius_seo_storage() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM tracking_events_buffer WHERE occurred_at < now() - INTERVAL '7 days';
  DELETE FROM bridge_sso_tokens WHERE expires_at < now() - INTERVAL '1 hour';
  DELETE FROM integration_audit_logs WHERE created_at < now() - INTERVAL '30 days';
  DELETE FROM integration_outbox WHERE status = 'sent' AND updated_at < now() - INTERVAL '14 days';
  DELETE FROM crawl_pages WHERE job_id IN (SELECT id FROM crawl_jobs WHERE created_at < now() - INTERVAL '30 days');
  DELETE FROM serp_observations WHERE observed_at < now() - INTERVAL '90 days';
  DELETE FROM ai_tasks WHERE created_at < now() - INTERVAL '90 days';
  DELETE FROM analytics_daily_rollups WHERE day < current_date - INTERVAL '365 days';
END;
$$;
