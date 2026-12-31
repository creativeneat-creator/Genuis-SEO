-- ==============================================================================
-- GENIUS SEO V4.0 — Migration 004 : Contrats Bridge V1 (Geniis) & Feuille de Route WhatsAds
-- Ajoute les tables explicites de vos documents d'interconnexion avec RLS multi-tenant :
-- 1) WhatsAds : integrated_properties, genuis_analytics_snapshots,
--    genuis_search_rankings, genuis_seo_audits
-- 2) Bridge V1 / Traceur / GEO : sso_nonces, bridge_replay_nonces, seo_alerts_outbox,
--    bot_hits_log, site_settings, auto_heal_events, local_pages, site_faqs, trends_cache
-- ==============================================================================

-- 1. Table des Actifs Externes Synchronisés (WhatsAds & Geniis)
CREATE TABLE IF NOT EXISTS public.integrated_properties (
  id TEXT PRIMARY KEY,
  organization_id UUID NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001',
  canonical_site_id TEXT UNIQUE NOT NULL,
  source_platform TEXT NOT NULL DEFAULT 'whatsads',
  asset_kind TEXT NOT NULL CHECK (asset_kind IN ('local_store', 'website', 'domain', 'landing_page')),
  owner_user_ref TEXT,
  label TEXT NOT NULL,
  url TEXT NOT NULL,
  domain TEXT NOT NULL,
  country_code TEXT NOT NULL DEFAULT 'BJ',
  city TEXT,
  category TEXT,
  whatsapp_phone TEXT,
  schema_jsonld JSONB,
  indexability_ok BOOLEAN NOT NULL DEFAULT TRUE,
  sync_status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Table Genuis Analytics Snapshots (Mesure souveraine & comparateur GA4)
CREATE TABLE IF NOT EXISTS public.genuis_analytics_snapshots (
  id TEXT PRIMARY KEY,
  organization_id UUID NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001',
  property_id TEXT NOT NULL REFERENCES public.integrated_properties(id) ON DELETE CASCADE,
  snapshot_date DATE NOT NULL,
  pageviews INTEGER NOT NULL DEFAULT 0,
  unique_visitors INTEGER NOT NULL DEFAULT 0,
  whatsapp_leads INTEGER NOT NULL DEFAULT 0,
  bounce_rate_pct NUMERIC(5,2) DEFAULT 0,
  avg_time_on_page_sec INTEGER DEFAULT 0,
  adblock_recovery_pct NUMERIC(5,2) DEFAULT 0,
  ga4_discrepancy_delta INTEGER DEFAULT 0,
  p75_lcp_ms INTEGER,
  p75_inp_ms INTEGER,
  p75_cls_score NUMERIC(6,4),
  p75_ttfb_ms INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Table Genuis Search Rankings (Positionnement & Mots-clés)
CREATE TABLE IF NOT EXISTS public.genuis_search_rankings (
  id TEXT PRIMARY KEY,
  organization_id UUID NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001',
  property_id TEXT NOT NULL REFERENCES public.integrated_properties(id) ON DELETE CASCADE,
  keyword TEXT NOT NULL,
  position_google NUMERIC(5,2) NOT NULL,
  search_volume_est INTEGER DEFAULT 0,
  clicks_30d INTEGER DEFAULT 0,
  impressions_30d INTEGER DEFAULT 0,
  ctr_pct NUMERIC(5,2) DEFAULT 0,
  detected_intent TEXT DEFAULT 'commercial',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Table des Audits Techniques et Recommandations (WhatsAds & Geniis)
CREATE TABLE IF NOT EXISTS public.genuis_seo_audits (
  id TEXT PRIMARY KEY,
  organization_id UUID NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001',
  property_id TEXT NOT NULL REFERENCES public.integrated_properties(id) ON DELETE CASCADE,
  overall_score INTEGER NOT NULL,
  mobile_speed_score INTEGER NOT NULL,
  schema_org_valid BOOLEAN NOT NULL DEFAULT FALSE,
  meta_tags_score INTEGER NOT NULL,
  broken_links_count INTEGER DEFAULT 0,
  recommendations_json JSONB NOT NULL DEFAULT '[]',
  audited_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Nonces SSO à usage unique (60s) & Cache anti-rejeu (10 min)
CREATE TABLE IF NOT EXISTS public.sso_nonces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001',
  site_id TEXT NOT NULL,
  code_hash TEXT UNIQUE NOT NULL,
  target_tab TEXT NOT NULL DEFAULT 'analytics',
  external_user_email TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.bridge_replay_nonces (
  nonce_hash TEXT PRIMARY KEY,
  key_id TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Outbox des webhooks sortants signés HMAC (GENUIS_WEBHOOK_URL)
CREATE TABLE IF NOT EXISTS public.seo_alerts_outbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001',
  site_id TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (
    event_type IN ('tracking.verified', 'audit.completed', 'alert.score_drop', 'alert.crawl_errors', 'alert.downtime', 'weekly.digest')
  ),
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  idempotency_key TEXT UNIQUE NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
  next_retry_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Séparation hits bots / crawlers IA (GPTBot, ClaudeBot, PerplexityBot, Googlebot, Bingbot)
CREATE TABLE IF NOT EXISTS public.bot_hits_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001',
  site_id TEXT NOT NULL,
  bot_family TEXT NOT NULL,
  user_agent TEXT NOT NULL,
  path TEXT NOT NULL DEFAULT '/',
  status_code INTEGER NOT NULL DEFAULT 200,
  source TEXT NOT NULL DEFAULT 'cloudflare_worker',
  observed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Paramètres sites, auto-heal, pages locales, FAQs & cache Trends
CREATE TABLE IF NOT EXISTS public.site_settings (
  site_id TEXT PRIMARY KEY,
  organization_id UUID NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001',
  cwv_budget_lcp_ms INTEGER NOT NULL DEFAULT 2500,
  cwv_budget_inp_ms INTEGER NOT NULL DEFAULT 200,
  cwv_budget_cls NUMERIC(5,3) NOT NULL DEFAULT 0.100,
  indexnow_key TEXT,
  llms_txt_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.auto_heal_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001',
  site_id TEXT NOT NULL,
  issue_type TEXT NOT NULL,
  action_taken TEXT NOT NULL,
  human_approved BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'proposed',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.local_pages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001',
  site_id TEXT NOT NULL,
  slug TEXT NOT NULL,
  city TEXT NOT NULL,
  country_code TEXT NOT NULL DEFAULT 'BJ',
  title TEXT NOT NULL,
  schema_jsonld JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.site_faqs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001',
  site_id TEXT NOT NULL,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  schema_jsonld JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.trends_cache (
  cache_key TEXT PRIMARY KEY,
  organization_id UUID NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001',
  query TEXT NOT NULL,
  country_code TEXT NOT NULL DEFAULT 'BJ',
  payload JSONB NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index légers et utiles (sans index superflus coûteux en espace)
CREATE INDEX IF NOT EXISTS idx_integrated_props_org ON public.integrated_properties (organization_id);
CREATE INDEX IF NOT EXISTS idx_genuis_analytics_prop_date ON public.genuis_analytics_snapshots (property_id, snapshot_date DESC);
CREATE INDEX IF NOT EXISTS idx_bot_hits_site_time ON public.bot_hits_log (site_id, observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_seo_alerts_outbox_status ON public.seo_alerts_outbox (status, next_retry_at);

-- RLS multi-tenant sur toutes les nouvelles tables
ALTER TABLE public.integrated_properties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.genuis_analytics_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.genuis_search_rankings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.genuis_seo_audits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sso_nonces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bridge_replay_nonces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seo_alerts_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_hits_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auto_heal_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.local_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_faqs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trends_cache ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  t TEXT;
  org_tables TEXT[] := ARRAY[
    'integrated_properties',
    'genuis_analytics_snapshots',
    'genuis_search_rankings',
    'genuis_seo_audits',
    'bot_hits_log',
    'site_settings',
    'auto_heal_events',
    'local_pages',
    'site_faqs',
    'trends_cache'
  ];
BEGIN
  FOREACH t IN ARRAY org_tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS org_isolation_%I ON public.%I', t, t);
    EXECUTE format(
      'CREATE POLICY org_isolation_%I ON public.%I FOR ALL TO authenticated USING (organization_id IN (SELECT public.genius_user_org_ids())) WITH CHECK (organization_id IN (SELECT public.genius_user_org_ids()))',
      t, t
    );
  END LOOP;
END $$;

DROP POLICY IF EXISTS org_isolation_sso_nonces ON public.sso_nonces;
DROP POLICY IF EXISTS sso_nonces_service_only ON public.sso_nonces;
CREATE POLICY sso_nonces_service_only ON public.sso_nonces
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS org_isolation_seo_alerts_outbox ON public.seo_alerts_outbox;
DROP POLICY IF EXISTS seo_alerts_outbox_service_only ON public.seo_alerts_outbox;
CREATE POLICY seo_alerts_outbox_service_only ON public.seo_alerts_outbox
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS bridge_replay_service_only ON public.bridge_replay_nonces;
CREATE POLICY bridge_replay_service_only ON public.bridge_replay_nonces
  FOR ALL TO service_role USING (true) WITH CHECK (true);

REVOKE ALL ON TABLE public.sso_nonces, public.bridge_replay_nonces, public.seo_alerts_outbox FROM anon, authenticated;
