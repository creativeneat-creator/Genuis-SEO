-- ==============================================================================
-- GENUIS SEO V4.1 — Migration 005 : Authentification OTP Souveraine, Anti-Faux Mails,
-- Utilisateurs Gérés, Agence Pro Marque Blanche & SEO Local Autonome
-- Zéro binaire / zéro base64 dans PostgreSQL (médias strictement sur Backblaze B2).
-- ==============================================================================

-- 1. Moteur OTP 6 chiffres souverain (zéro code en clair : HMAC-SHA256 salé uniquement)
CREATE TABLE IF NOT EXISTS public.auth_otp_challenges (
  id TEXT PRIMARY KEY,
  organization_id UUID NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001',
  email_canonical TEXT NOT NULL,
  email_raw TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('signup', 'login_2fa', 'password_reset')),
  salt_hex TEXT NOT NULL,
  otp_hmac_hex TEXT NOT NULL,
  pending_payload JSONB,
  ip_hash TEXT,
  user_agent_hash TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  resend_count INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_auth_otp_email_purpose ON public.auth_otp_challenges (email_canonical, purpose, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_auth_otp_expires ON public.auth_otp_challenges (expires_at);

-- 2. Liste dynamique des domaines jetables / frauduleux bloqués
CREATE TABLE IF NOT EXISTS public.blocked_email_domains (
  domain TEXT PRIMARY KEY,
  reason TEXT NOT NULL DEFAULT 'disposable',
  added_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Utilisateurs gérés & profils complets (synchronisation auth + RBAC + suspend/ban)
CREATE TABLE IF NOT EXISTS public.managed_users (
  id TEXT PRIMARY KEY,
  organization_id UUID NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001',
  email TEXT NOT NULL UNIQUE,
  canonical_email TEXT,
  full_name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'editor',
  status TEXT NOT NULL DEFAULT 'active',
  plan_code TEXT NOT NULL DEFAULT 'free',
  country_code TEXT NOT NULL DEFAULT 'FR',
  auth_provider TEXT NOT NULL DEFAULT 'email',
  email_verified BOOLEAN NOT NULL DEFAULT false,
  otp_verified_at TIMESTAMPTZ,
  password_hash TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_managed_users_canonical ON public.managed_users (canonical_email);

-- 4. Espace Agence Pro (Marque blanche, devis, factures, équipe — strictement non-admin)
CREATE TABLE IF NOT EXISTS public.agency_profiles (
  organization_id UUID PRIMARY KEY DEFAULT '00000000-0000-4000-8000-000000000001',
  agency_name TEXT NOT NULL,
  default_currency TEXT NOT NULL DEFAULT 'EUR',
  default_markup_pct NUMERIC(8,2) NOT NULL DEFAULT 35,
  admin_wholesale_discount_pct NUMERIC(8,2) NOT NULL DEFAULT 25,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.agency_quotes (
  id TEXT PRIMARY KEY,
  organization_id UUID NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001',
  number TEXT NOT NULL,
  client_id TEXT NOT NULL,
  client_name TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'EUR',
  status TEXT NOT NULL DEFAULT 'draft',
  total NUMERIC(14,2) NOT NULL DEFAULT 0,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.agency_invoices (
  id TEXT PRIMARY KEY,
  organization_id UUID NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001',
  number TEXT NOT NULL,
  client_id TEXT NOT NULL,
  client_name TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'EUR',
  status TEXT NOT NULL DEFAULT 'draft',
  total NUMERIC(14,2) NOT NULL DEFAULT 0,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.agency_team (
  id TEXT PRIMARY KEY,
  organization_id UUID NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001',
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'seo_lead',
  status TEXT NOT NULL DEFAULT 'active',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. SEO Local Autonome (indépendant de Google Business) & Audits Programmés
CREATE TABLE IF NOT EXISTS public.local_branches (
  id TEXT PRIMARY KEY,
  organization_id UUID NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001',
  site_id TEXT NOT NULL,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  country_code TEXT NOT NULL DEFAULT 'BJ',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.local_seo_pages (
  id TEXT PRIMARY KEY,
  organization_id UUID NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001',
  site_id TEXT NOT NULL,
  slug TEXT NOT NULL,
  city TEXT NOT NULL,
  target_keyword TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.local_reviews (
  id TEXT PRIMARY KEY,
  organization_id UUID NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001',
  site_id TEXT NOT NULL,
  branch_id TEXT NOT NULL,
  rating SMALLINT NOT NULL DEFAULT 5,
  source TEXT NOT NULL DEFAULT 'direct_site',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.local_citations (
  id TEXT PRIMARY KEY,
  organization_id UUID NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001',
  site_id TEXT NOT NULL,
  branch_id TEXT NOT NULL,
  directory_name TEXT NOT NULL,
  nap_match_status TEXT NOT NULL DEFAULT 'missing',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_checked_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.scheduled_audits (
  id TEXT PRIMARY KEY,
  organization_id UUID NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001',
  site_id TEXT NOT NULL,
  frequency TEXT NOT NULL DEFAULT 'weekly',
  status TEXT NOT NULL DEFAULT 'active',
  next_run_at TIMESTAMPTZ NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. Jetons OAuth Google persistants (stockés chiffrés AES-256-GCM côté serveur)
CREATE TABLE IF NOT EXISTS public.google_oauth_tokens (
  service TEXT PRIMARY KEY,
  organization_id UUID NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001',
  encrypted_payload TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. Activation RLS stricte sur toutes les nouvelles tables (service_role contourne RLS)
ALTER TABLE public.auth_otp_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocked_email_domains ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.managed_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agency_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agency_quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agency_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agency_team ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.local_branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.local_seo_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.local_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.local_citations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scheduled_audits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.google_oauth_tokens ENABLE ROW LEVEL SECURITY;

-- Policies d'isolation par organisation (authenticated uniquement ; anon refusé)
DROP POLICY IF EXISTS tenant_isolation_managed_users ON public.managed_users;
CREATE POLICY tenant_isolation_managed_users ON public.managed_users
  FOR SELECT TO authenticated
  USING (organization_id IN (SELECT public.genius_user_org_ids()));

DROP POLICY IF EXISTS tenant_isolation_agency_profiles ON public.agency_profiles;
CREATE POLICY tenant_isolation_agency_profiles ON public.agency_profiles
  FOR ALL TO authenticated
  USING (organization_id IN (SELECT public.genius_user_org_ids()))
  WITH CHECK (organization_id IN (SELECT public.genius_user_org_ids()));

DROP POLICY IF EXISTS tenant_isolation_agency_quotes ON public.agency_quotes;
CREATE POLICY tenant_isolation_agency_quotes ON public.agency_quotes
  FOR ALL TO authenticated
  USING (organization_id IN (SELECT public.genius_user_org_ids()))
  WITH CHECK (organization_id IN (SELECT public.genius_user_org_ids()));

DROP POLICY IF EXISTS tenant_isolation_agency_invoices ON public.agency_invoices;
CREATE POLICY tenant_isolation_agency_invoices ON public.agency_invoices
  FOR ALL TO authenticated
  USING (organization_id IN (SELECT public.genius_user_org_ids()))
  WITH CHECK (organization_id IN (SELECT public.genius_user_org_ids()));

DROP POLICY IF EXISTS tenant_isolation_agency_team ON public.agency_team;
CREATE POLICY tenant_isolation_agency_team ON public.agency_team
  FOR ALL TO authenticated
  USING (organization_id IN (SELECT public.genius_user_org_ids()))
  WITH CHECK (organization_id IN (SELECT public.genius_user_org_ids()));

DROP POLICY IF EXISTS tenant_isolation_local_branches ON public.local_branches;
CREATE POLICY tenant_isolation_local_branches ON public.local_branches
  FOR ALL TO authenticated
  USING (organization_id IN (SELECT public.genius_user_org_ids()))
  WITH CHECK (organization_id IN (SELECT public.genius_user_org_ids()));

DROP POLICY IF EXISTS tenant_isolation_local_seo_pages ON public.local_seo_pages;
CREATE POLICY tenant_isolation_local_seo_pages ON public.local_seo_pages
  FOR ALL TO authenticated
  USING (organization_id IN (SELECT public.genius_user_org_ids()))
  WITH CHECK (organization_id IN (SELECT public.genius_user_org_ids()));

DROP POLICY IF EXISTS tenant_isolation_local_reviews ON public.local_reviews;
CREATE POLICY tenant_isolation_local_reviews ON public.local_reviews
  FOR ALL TO authenticated
  USING (organization_id IN (SELECT public.genius_user_org_ids()))
  WITH CHECK (organization_id IN (SELECT public.genius_user_org_ids()));

DROP POLICY IF EXISTS tenant_isolation_local_citations ON public.local_citations;
CREATE POLICY tenant_isolation_local_citations ON public.local_citations
  FOR ALL TO authenticated
  USING (organization_id IN (SELECT public.genius_user_org_ids()))
  WITH CHECK (organization_id IN (SELECT public.genius_user_org_ids()));

DROP POLICY IF EXISTS tenant_isolation_scheduled_audits ON public.scheduled_audits;
CREATE POLICY tenant_isolation_scheduled_audits ON public.scheduled_audits
  FOR ALL TO authenticated
  USING (organization_id IN (SELECT public.genius_user_org_ids()))
  WITH CHECK (organization_id IN (SELECT public.genius_user_org_ids()));
