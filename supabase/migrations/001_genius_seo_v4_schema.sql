-- ==============================================================================
-- GENIUS SEO V4.0 — Schéma PostgreSQL / Supabase (Protection 500 Mo & Egress)
-- Principe directeur :
--   1. AUCUN fichier binaire (image, vidéo, audio, PDF, ZIP) dans Supabase.
--      Tout est stocké sur Backblaze B2 (colonnes b2_object_key + size_bytes).
--   2. AUCUN stockage infini d'événements bruts : rétention 7 jours + rollups.
--   3. Isolation multi-tenant stricte via RLS (Row Level Security).
--   4. Aucune fusion avec les bases WhatsAds ou Geniis (clés externes seules).
--   5. AUCUNE table/colonne liée à l'ancien produit exclu GENUIS REACH.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Organisations (Tenants autonomes GENIUS SEO)
CREATE TABLE IF NOT EXISTS seo_organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  plan_code VARCHAR(24) NOT NULL DEFAULT 'free' CHECK (plan_code IN ('free', 'starter', 'professional', 'agency')),
  credits_balance INTEGER NOT NULL DEFAULT 50 CHECK (credits_balance >= 0),
  data_network_opt_in BOOLEAN NOT NULL DEFAULT false,
  data_network_scopes JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Profils & rôles (liés à Supabase Auth sans dupliquer de mot de passe)
CREATE TABLE IF NOT EXISTS seo_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES seo_organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  role VARCHAR(24) NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'editor', 'analyst', 'viewer')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, user_id)
);

-- 3. Sites & Projets SEO (avec liaisons externes non-destructives WhatsAds/Geniis)
CREATE TABLE IF NOT EXISTS seo_sites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES seo_organizations(id) ON DELETE CASCADE,
  genuis_site_key VARCHAR(64) NOT NULL UNIQUE,
  site_name VARCHAR(140) NOT NULL,
  normalized_domain VARCHAR(255) NOT NULL,
  site_url TEXT NOT NULL,
  asset_kind VARCHAR(24) NOT NULL DEFAULT 'website' CHECK (asset_kind IN ('website', 'local_store', 'landing_page', 'domain')),
  provider VARCHAR(40) DEFAULT 'custom',
  language VARCHAR(12) NOT NULL DEFAULT 'fr',
  country_code VARCHAR(4) NOT NULL DEFAULT 'BJ',
  source_product VARCHAR(24) NOT NULL DEFAULT 'genius_seo' CHECK (source_product IN ('genius_seo', 'whatsads', 'geniis', 'wordpress')),
  external_org_id VARCHAR(120),
  external_site_id VARCHAR(120),
  ownership_verified BOOLEAN NOT NULL DEFAULT false,
  verification_method VARCHAR(24),
  tracking_status VARCHAR(24) NOT NULL DEFAULT 'pending_verification' CHECK (tracking_status IN ('pending_verification', 'tracking_active', 'paused')),
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived', 'revoked')),
  seo_score SMALLINT NOT NULL DEFAULT 0 CHECK (seo_score BETWEEN 0 AND 100),
  critical_issues_count SMALLINT NOT NULL DEFAULT 0,
  estimated_traffic_upside_pct SMALLINT NOT NULL DEFAULT 0,
  last_audit_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, normalized_domain)
);

CREATE INDEX IF NOT EXISTS idx_seo_sites_org ON seo_sites(organization_id) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_seo_sites_ext ON seo_sites(source_product, external_site_id) WHERE external_site_id IS NOT NULL;

-- 4. Rollups journaliers Analytics (clé anti-saturation 500 Mo et anti-egress!)
-- Remplace des millions de lignes d'événements bruts par 1 ligne/jour/site (~250 octets).
CREATE TABLE IF NOT EXISTS analytics_daily_rollups (
  site_id UUID NOT NULL REFERENCES seo_sites(id) ON DELETE CASCADE,
  day DATE NOT NULL,
  pageviews INTEGER NOT NULL DEFAULT 0,
  unique_visitors INTEGER NOT NULL DEFAULT 0,
  sessions INTEGER NOT NULL DEFAULT 0,
  avg_duration_sec SMALLINT NOT NULL DEFAULT 0,
  bounce_rate_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
  conversions INTEGER NOT NULL DEFAULT 0,
  channels JSONB NOT NULL DEFAULT '{}'::jsonb,
  devices JSONB NOT NULL DEFAULT '{}'::jsonb,
  top_pages JSONB NOT NULL DEFAULT '[]'::jsonb,
  PRIMARY KEY (site_id, day)
);

-- 5. Tampon événements bruts temporaires (purgé automatiquement après 7 jours)
CREATE TABLE IF NOT EXISTS tracking_events_buffer (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_id VARCHAR(64) NOT NULL,
  site_id UUID NOT NULL REFERENCES seo_sites(id) ON DELETE CASCADE,
  event_name VARCHAR(40) NOT NULL,
  path VARCHAR(255) NOT NULL,
  referrer_host VARCHAR(120),
  device_type VARCHAR(16),
  country_code VARCHAR(4),
  deduplication_key VARCHAR(96) NOT NULL UNIQUE,
  consent_state VARCHAR(24) NOT NULL DEFAULT 'minimal_rgpd',
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_events_buffer_occurred ON tracking_events_buffer(occurred_at);

-- 6. Audits SEO compacts (HTML brut JAMAIS stocké en DB — export PDF sur Backblaze B2)
CREATE TABLE IF NOT EXISTS seo_audits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES seo_sites(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES seo_organizations(id) ON DELETE CASCADE,
  audit_type VARCHAR(20) NOT NULL DEFAULT 'express' CHECK (audit_type IN ('express', 'deep', 'bridge')),
  seo_score SMALLINT NOT NULL CHECK (seo_score BETWEEN 0 AND 100),
  load_speed_ms INTEGER,
  indexed_pages_count INTEGER DEFAULT 0,
  critical_count SMALLINT NOT NULL DEFAULT 0,
  warning_count SMALLINT NOT NULL DEFAULT 0,
  passed_count SMALLINT NOT NULL DEFAULT 0,
  summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  report_b2_key VARCHAR(255), -- Export PDF/HTML archivé sur Backblaze B2
  source VARCHAR(32) NOT NULL DEFAULT 'crawler_live',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. Problèmes techniques & Autopilot Snapshots (avec rollback)
CREATE TABLE IF NOT EXISTS seo_issues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  audit_id UUID NOT NULL REFERENCES seo_audits(id) ON DELETE CASCADE,
  site_id UUID NOT NULL REFERENCES seo_sites(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES seo_organizations(id) ON DELETE CASCADE,
  category VARCHAR(32) NOT NULL,
  severity VARCHAR(16) NOT NULL CHECK (severity IN ('critical', 'warning', 'info')),
  title VARCHAR(180) NOT NULL,
  target_url VARCHAR(255) NOT NULL,
  evidence VARCHAR(320),
  consequence VARCHAR(320),
  recommendation VARCHAR(400),
  fix_status VARCHAR(24) NOT NULL DEFAULT 'detected' CHECK (fix_status IN ('detected', 'previewed', 'pending_approval', 'applied', 'rolled_back')),
  requires_human_approval BOOLEAN NOT NULL DEFAULT false,
  snapshot_before JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. Mots-clés & Observations SERP datées
CREATE TABLE IF NOT EXISTS seo_keywords (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES seo_sites(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES seo_organizations(id) ON DELETE CASCADE,
  term VARCHAR(140) NOT NULL,
  intent VARCHAR(24) NOT NULL DEFAULT 'informational',
  cluster VARCHAR(80),
  target_url VARCHAR(255),
  volume_est INTEGER,
  difficulty SMALLINT,
  cpc_usd NUMERIC(6,2),
  position_observed SMALLINT,
  position_delta SMALLINT DEFAULT 0,
  data_status VARCHAR(16) NOT NULL DEFAULT 'estimated' CHECK (data_status IN ('measured', 'official', 'observed', 'estimated')),
  source VARCHAR(40) NOT NULL DEFAULT 'keyword_engine',
  observed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (site_id, term)
);

-- 9. Métadonnées médias (fichiers réels dans Backblaze B2 uniquement!)
CREATE TABLE IF NOT EXISTS b2_media_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES seo_organizations(id) ON DELETE CASCADE,
  site_id UUID REFERENCES seo_sites(id) ON DELETE SET NULL,
  b2_bucket VARCHAR(80) NOT NULL,
  b2_object_key VARCHAR(255) NOT NULL UNIQUE,
  filename VARCHAR(180) NOT NULL,
  mime_type VARCHAR(80) NOT NULL,
  media_kind VARCHAR(20) NOT NULL CHECK (media_kind IN ('image', 'video', 'audio', 'pdf', 'zip', 'other')),
  size_bytes BIGINT NOT NULL CHECK (size_bytes > 0),
  sha256_hash CHAR(64) NOT NULL,
  alt_text VARCHAR(255),
  seo_status VARCHAR(24) NOT NULL DEFAULT 'pending_review',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_b2_media_hash ON b2_media_assets(organization_id, sha256_hash);

-- 10. Jetons SSO à usage unique (60 secondes max, purge automatique)
CREATE TABLE IF NOT EXISTS bridge_sso_tokens (
  token_hash CHAR(64) PRIMARY KEY,
  source_product VARCHAR(24) NOT NULL,
  organization_id UUID NOT NULL REFERENCES seo_organizations(id) ON DELETE CASCADE,
  site_id UUID NOT NULL REFERENCES seo_sites(id) ON DELETE CASCADE,
  external_user_email VARCHAR(160),
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ
);

-- 11. Outbox transactionnelle (Webhooks sortants vers WhatsAds & Geniis + Retry)
CREATE TABLE IF NOT EXISTS integration_outbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_product VARCHAR(24) NOT NULL CHECK (target_product IN ('whatsads', 'geniis')),
  event_type VARCHAR(60) NOT NULL,
  canonical_asset_id VARCHAR(120) NOT NULL,
  idempotency_key VARCHAR(120) NOT NULL UNIQUE,
  payload JSONB NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed', 'dead_letter')),
  attempts SMALLINT NOT NULL DEFAULT 0,
  last_error VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 12. Journal d'audit minimal (AUCUN jeton ni signature en clair !)
CREATE TABLE IF NOT EXISTS integration_audit_logs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  source_product VARCHAR(24) NOT NULL,
  endpoint VARCHAR(140) NOT NULL,
  outcome VARCHAR(20) NOT NULL CHECK (outcome IN ('success', 'rejected', 'error', 'rate_limited')),
  status_code SMALLINT NOT NULL,
  note VARCHAR(200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ==============================================================================
-- RLS (Row Level Security) — Isolation multi-tenant stricte
-- ==============================================================================
ALTER TABLE seo_organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE seo_sites ENABLE ROW LEVEL SECURITY;
ALTER TABLE analytics_daily_rollups ENABLE ROW LEVEL SECURITY;
ALTER TABLE seo_audits ENABLE ROW LEVEL SECURITY;
ALTER TABLE seo_issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE seo_keywords ENABLE ROW LEVEL SECURITY;
ALTER TABLE b2_media_assets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_sites ON seo_sites;
CREATE POLICY tenant_isolation_sites ON seo_sites
  USING (organization_id IN (SELECT organization_id FROM seo_memberships WHERE user_id = auth.uid()));

DROP POLICY IF EXISTS tenant_isolation_audits ON seo_audits;
CREATE POLICY tenant_isolation_audits ON seo_audits
  USING (organization_id IN (SELECT organization_id FROM seo_memberships WHERE user_id = auth.uid()));

DROP POLICY IF EXISTS tenant_isolation_media ON b2_media_assets;
CREATE POLICY tenant_isolation_media ON b2_media_assets
  USING (organization_id IN (SELECT organization_id FROM seo_memberships WHERE user_id = auth.uid()));

-- ==============================================================================
-- FONCTION ANTI-SATURATION 500 Mo (Planification pg_cron quotidienne à 03:00 UTC)
-- SELECT cron.schedule('genius-seo-prune', '0 3 * * *', $$SELECT prune_genius_seo_storage();$$);
-- ==============================================================================
CREATE OR REPLACE FUNCTION prune_genius_seo_storage() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  -- 1. Purge des événements bruts > 7 jours (déjà agrégés en rollups)
  DELETE FROM tracking_events_buffer WHERE occurred_at < now() - INTERVAL '7 days';
  -- 2. Purge des jetons SSO expirés > 1 heure
  DELETE FROM bridge_sso_tokens WHERE expires_at < now() - INTERVAL '1 hour';
  -- 3. Purge des logs d'intégration > 30 jours
  DELETE FROM integration_audit_logs WHERE created_at < now() - INTERVAL '30 days';
  -- 4. Purge de l'outbox envoyée > 14 jours
  DELETE FROM integration_outbox WHERE status = 'sent' AND updated_at < now() - INTERVAL '14 days';
  -- 5. Purge des rollups > 365 jours
  DELETE FROM analytics_daily_rollups WHERE day < current_date - INTERVAL '365 days';
END;
$$;
