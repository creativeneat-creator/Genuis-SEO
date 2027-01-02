-- ==============================================================================
-- GENIUS SEO x GENIUS EXPLORER — Migration 013 (Hardening P0–P2)
-- Tables additives isolées : audit_logs, processed_events (idempotence),
-- price_history (Price Watch §38), demand_alerts (opt-in par utilisateur §22/24).
-- Aucune table métier existante n'est modifiée ou fusionnée.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.explorer_processed_events (
  event_id text PRIMARY KEY,
  namespaced_id text NOT NULL,
  event_type text NOT NULL,
  occurred_at timestamptz NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_explorer_processed_ns
  ON public.explorer_processed_events (namespaced_id, occurred_at DESC);

CREATE TABLE IF NOT EXISTS public.explorer_audit_logs (
  id text PRIMARY KEY,
  explorer_id text NOT NULL,
  namespaced_id text,
  action text NOT NULL,
  actor_id text NOT NULL,
  from_status text,
  to_status text,
  note text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_explorer_audit_res
  ON public.explorer_audit_logs (explorer_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.explorer_price_history (
  id text PRIMARY KEY,
  explorer_id text NOT NULL,
  price numeric(14, 2) NOT NULL,
  currency text NOT NULL DEFAULT 'XOF',
  observed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_explorer_price_hist_res
  ON public.explorer_price_history (explorer_id, observed_at DESC);

CREATE TABLE IF NOT EXISTS public.explorer_demand_alerts (
  id text PRIMARY KEY,
  demand_id text NOT NULL,
  user_id text NOT NULL,
  organization_id text,
  consent_granted boolean NOT NULL DEFAULT true,
  notified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (demand_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_explorer_demand_alerts_user
  ON public.explorer_demand_alerts (user_id, created_at DESC);

-- RLS stricte (service_role uniquement pour logs/events/alerts sensibles)
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'explorer_processed_events',
    'explorer_audit_logs',
    'explorer_price_history',
    'explorer_demand_alerts'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS service_all_%I ON public.%I', t, t);
    EXECUTE format('CREATE POLICY service_all_%I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true)', t, t);
  END LOOP;
END $$;

-- Les utilisateurs authentifiés ne peuvent lire que leurs propres alertes de demande
DROP POLICY IF EXISTS explorer_demand_alerts_own_read ON public.explorer_demand_alerts;
CREATE POLICY explorer_demand_alerts_own_read ON public.explorer_demand_alerts
  FOR SELECT TO authenticated
  USING (user_id = auth.uid()::text);

-- Durcissement RLS explorer_resources : s'assurer qu'aucune fiche suspendue/archivée/privée tiers n'est lisible
DROP POLICY IF EXISTS explorer_resources_auth_read ON public.explorer_resources;
CREATE POLICY explorer_resources_auth_read ON public.explorer_resources
  FOR SELECT TO authenticated
  USING (
    (visibility = 'public' AND index_authorized = true AND status IN ('public', 'claimed', 'verified'))
    OR organization_id IN (SELECT public.genius_user_org_ids())
  );

NOTIFY pgrst, 'reload schema';
