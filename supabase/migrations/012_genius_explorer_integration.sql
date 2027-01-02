-- ==============================================================================
-- GENIUS SEO x GENIUS EXPLORER — Migration 012 (Additive, isolée & réversible)
-- Aucune table métier existante n'est modifiée ou fusionnée.
-- Conçue pour un egress Supabase minimal et une rétention bornée.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.explorer_resources (
  id text PRIMARY KEY,
  namespaced_id text NOT NULL UNIQUE,
  source_platform text NOT NULL CHECK (source_platform IN ('genius-seo', 'whatsads', 'geniis')),
  source_id text NOT NULL,
  organization_id text NOT NULL,
  owner_user_id text,
  resource_type text NOT NULL,
  category text NOT NULL,
  title text NOT NULL,
  visibility text NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'unlisted', 'private')),
  status text NOT NULL DEFAULT 'public',
  availability text NOT NULL DEFAULT 'available',
  index_authorized boolean NOT NULL DEFAULT true,
  country_code text,
  city text,
  lat double precision,
  lng double precision,
  completeness_score integer NOT NULL DEFAULT 0,
  rating_avg numeric(3, 2) NOT NULL DEFAULT 0,
  reviews_count integer NOT NULL DEFAULT 0,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_explorer_resources_pub_search
  ON public.explorer_resources (visibility, status, index_authorized, source_platform);
CREATE INDEX IF NOT EXISTS idx_explorer_resources_org
  ON public.explorer_resources (organization_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_explorer_resources_geo
  ON public.explorer_resources (country_code, city, category);

CREATE TABLE IF NOT EXISTS public.explorer_profile_claims (
  id text PRIMARY KEY,
  explorer_id text NOT NULL REFERENCES public.explorer_resources(id) ON DELETE CASCADE,
  namespaced_id text NOT NULL,
  organization_id text NOT NULL,
  claimant_user_id text NOT NULL,
  claimant_email text NOT NULL,
  verification_method text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  evidence_note text NOT NULL DEFAULT '',
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_explorer_claims_status
  ON public.explorer_profile_claims (status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.explorer_reviews (
  id text PRIMARY KEY,
  explorer_id text NOT NULL REFERENCES public.explorer_resources(id) ON DELETE CASCADE,
  author_user_id text NOT NULL,
  rating numeric(2, 1) NOT NULL CHECK (rating >= 1 AND rating <= 5),
  verification_tier text NOT NULL DEFAULT 'classic' CHECK (verification_tier IN ('classic', 'interaction', 'verified_experience')),
  moderation_status text NOT NULL DEFAULT 'visible' CHECK (moderation_status IN ('visible', 'flagged', 'hidden')),
  abuse_reports_count integer NOT NULL DEFAULT 0,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_explorer_reviews_res
  ON public.explorer_reviews (explorer_id, moderation_status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.explorer_demand_requests (
  id text PRIMARY KEY,
  query_normalized text NOT NULL,
  category text NOT NULL,
  resource_type text,
  country_code text NOT NULL,
  city text,
  district text,
  needs_delivery boolean NOT NULL DEFAULT false,
  occurrences_count integer NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'open',
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_explorer_demands_geo
  ON public.explorer_demand_requests (country_code, city, category, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.explorer_watchlist (
  id text PRIMARY KEY,
  user_id text NOT NULL,
  organization_id text NOT NULL,
  kind text NOT NULL,
  target_explorer_id text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_explorer_watchlist_user
  ON public.explorer_watchlist (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.explorer_sync_outbox (
  id text PRIMARY KEY,
  event_id text NOT NULL UNIQUE,
  event_type text NOT NULL,
  namespaced_id text NOT NULL,
  organization_id text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed', 'dlq')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz,
  last_error text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_explorer_outbox_status
  ON public.explorer_sync_outbox (status, next_attempt_at);

CREATE TABLE IF NOT EXISTS public.explorer_moderation_cases (
  id text PRIMARY KEY,
  explorer_id text NOT NULL,
  namespaced_id text NOT NULL,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'open',
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_explorer_moderation_status
  ON public.explorer_moderation_cases (status, updated_at DESC);

-- RLS & isolation stricte
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'explorer_resources',
    'explorer_profile_claims',
    'explorer_reviews',
    'explorer_demand_requests',
    'explorer_watchlist',
    'explorer_sync_outbox',
    'explorer_moderation_cases'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS service_all_%I ON public.%I', t, t);
    EXECUTE format('CREATE POLICY service_all_%I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true)', t, t);
  END LOOP;
END $$;

-- Accès lecture sécurisé authentifié uniquement aux fiches publiques autorisées ou appartenant à l'organisation
DROP POLICY IF EXISTS explorer_resources_auth_read ON public.explorer_resources;
CREATE POLICY explorer_resources_auth_read ON public.explorer_resources
  FOR SELECT TO authenticated
  USING (
    (visibility = 'public' AND index_authorized = true AND status IN ('public', 'claimed', 'verified'))
    OR organization_id IN (SELECT public.genius_user_org_ids())
  );

DROP POLICY IF EXISTS explorer_reviews_auth_read ON public.explorer_reviews;
CREATE POLICY explorer_reviews_auth_read ON public.explorer_reviews
  FOR SELECT TO authenticated
  USING (moderation_status = 'visible');

NOTIFY pgrst, 'reload schema';
