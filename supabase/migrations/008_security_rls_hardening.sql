-- ==============================================================================
-- GENUIS SEO — Migration 008 : Durcissement RLS & Moindre Privilège (Idempotent)
-- Corrige les déploiements existants (004, 005, 007) et ajoute le suivi last_sent_at
-- sur auth_otp_challenges pour dissocier les tentatives erronées du cooldown de renvoi.
-- ==============================================================================

-- 1. Colonne dédiée last_sent_at sur auth_otp_challenges
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'auth_otp_challenges'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'auth_otp_challenges' AND column_name = 'last_sent_at'
  ) THEN
    ALTER TABLE public.auth_otp_challenges ADD COLUMN last_sent_at TIMESTAMPTZ NOT NULL DEFAULT now();
    UPDATE public.auth_otp_challenges SET last_sent_at = COALESCE(created_at, now());
  END IF;
END $$;

-- 2. Helper RBAC par rôle d'organisation
CREATE OR REPLACE FUNCTION public.genius_user_has_org_role(target_org UUID, allowed_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.seo_memberships
    WHERE user_id = auth.uid()
      AND organization_id = target_org
      AND role = ANY(allowed_roles)
  );
$$;

REVOKE ALL ON FUNCTION public.genius_user_has_org_role(UUID, TEXT[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.genius_user_has_org_role(UUID, TEXT[]) TO authenticated, service_role;

-- 3. Verrouillage strict service_role sur les tables sensibles
DO $$
DECLARE
  tbl TEXT;
  server_only_tables TEXT[] := ARRAY[
    'genius_copilot_threads',
    'managed_users',
    'auth_otp_challenges',
    'blocked_email_domains',
    'google_oauth_tokens',
    'sso_nonces',
    'bridge_replay_nonces',
    'seo_alerts_outbox'
  ];
BEGIN
  FOREACH tbl IN ARRAY server_only_tables LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = tbl
    ) THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', tbl);
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', tbl || '_service_only', tbl);
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true)',
        tbl || '_service_only', tbl
      );
    END IF;
  END LOOP;
END $$;

-- Nettoyage des anciennes policies trop permissives
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'genius_copilot_threads') THEN
    DROP POLICY IF EXISTS genius_copilot_threads_service_all ON public.genius_copilot_threads;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'managed_users') THEN
    DROP POLICY IF EXISTS tenant_isolation_managed_users ON public.managed_users;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'sso_nonces') THEN
    DROP POLICY IF EXISTS org_isolation_sso_nonces ON public.sso_nonces;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'seo_alerts_outbox') THEN
    DROP POLICY IF EXISTS org_isolation_seo_alerts_outbox ON public.seo_alerts_outbox;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'bridge_replay_nonces') THEN
    DROP POLICY IF EXISTS bridge_replay_service_only ON public.bridge_replay_nonces;
  END IF;
END $$;

-- 4. Isolation TO authenticated sur les tables Bridge V1 non sensibles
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
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = t) THEN
      EXECUTE format('DROP POLICY IF EXISTS org_isolation_%I ON public.%I', t, t);
      EXECUTE format(
        'CREATE POLICY org_isolation_%I ON public.%I FOR ALL TO authenticated USING (organization_id IN (SELECT public.genius_user_org_ids())) WITH CHECK (organization_id IN (SELECT public.genius_user_org_ids()))',
        t, t
      );
    END IF;
  END LOOP;
END $$;

-- 5. Séparation lecture / écriture par rôle sur les tables Agence Pro & SEO Local
DO $$
DECLARE
  t TEXT;
  agency_tables TEXT[] := ARRAY['agency_profiles', 'agency_quotes', 'agency_invoices', 'agency_team'];
  local_tables TEXT[] := ARRAY['local_branches', 'local_seo_pages', 'local_reviews', 'local_citations', 'scheduled_audits'];
BEGIN
  FOREACH t IN ARRAY agency_tables LOOP
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = t) THEN
      EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_%I ON public.%I', t, t);
      EXECUTE format('DROP POLICY IF EXISTS tenant_read_%I ON public.%I', t, t);
      EXECUTE format('DROP POLICY IF EXISTS tenant_write_%I ON public.%I', t, t);
      EXECUTE format(
        'CREATE POLICY tenant_read_%I ON public.%I FOR SELECT TO authenticated USING (organization_id IN (SELECT public.genius_user_org_ids()))',
        t, t
      );
      EXECUTE format(
        'CREATE POLICY tenant_write_%I ON public.%I FOR ALL TO authenticated USING (public.genius_user_has_org_role(organization_id, ARRAY[''owner'', ''admin'', ''agency''])) WITH CHECK (public.genius_user_has_org_role(organization_id, ARRAY[''owner'', ''admin'', ''agency'']))',
        t, t
      );
    END IF;
  END LOOP;

  FOREACH t IN ARRAY local_tables LOOP
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = t) THEN
      EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_%I ON public.%I', t, t);
      EXECUTE format('DROP POLICY IF EXISTS tenant_read_%I ON public.%I', t, t);
      EXECUTE format('DROP POLICY IF EXISTS tenant_write_%I ON public.%I', t, t);
      EXECUTE format(
        'CREATE POLICY tenant_read_%I ON public.%I FOR SELECT TO authenticated USING (organization_id IN (SELECT public.genius_user_org_ids()))',
        t, t
      );
      EXECUTE format(
        'CREATE POLICY tenant_write_%I ON public.%I FOR ALL TO authenticated USING (public.genius_user_has_org_role(organization_id, ARRAY[''owner'', ''admin'', ''agency'', ''editor''])) WITH CHECK (public.genius_user_has_org_role(organization_id, ARRAY[''owner'', ''admin'', ''agency'', ''editor'']))',
        t, t
      );
    END IF;
  END LOOP;
END $$;

-- 6. Protection supplémentaire de payment_transactions
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'payment_transactions') THEN
    REVOKE ALL ON TABLE public.payment_transactions FROM anon, authenticated;
    DROP POLICY IF EXISTS payment_transactions_service_only ON public.payment_transactions;
    CREATE POLICY payment_transactions_service_only ON public.payment_transactions
      FOR ALL TO service_role USING (true) WITH CHECK (true);
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
