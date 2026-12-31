-- ==============================================================================
-- GENUIS SEO V4.2 — Migration 005b : Élargissement des défis OTP (Coffre Admin & Tests)
-- et horodatage dynamique updated_at pour auth_otp_challenges
-- ==============================================================================

-- 1. Ajout de la colonne updated_at si elle n'existe pas encore
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
      AND table_name = 'auth_otp_challenges' 
      AND column_name = 'updated_at'
  ) THEN
    ALTER TABLE public.auth_otp_challenges ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
  END IF;
END $$;

-- 2. Mise à jour de la contrainte CHECK sur le champ purpose
DO $$
DECLARE
  v_constraint_name text;
BEGIN
  SELECT conname INTO v_constraint_name
  FROM pg_constraint
  WHERE conrelid = 'public.auth_otp_challenges'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%purpose%';

  IF v_constraint_name IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.auth_otp_challenges DROP CONSTRAINT ' || quote_ident(v_constraint_name);
  END IF;

  ALTER TABLE public.auth_otp_challenges 
    ADD CONSTRAINT auth_otp_challenges_purpose_check 
    CHECK (purpose IN ('signup', 'login_2fa', 'password_reset', 'admin_servers_unlock', 'admin_security_test'));
END $$;

-- 3. Trigger d'actualisation automatique de updated_at
CREATE OR REPLACE FUNCTION public.tg_set_otp_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_auth_otp_updated_at ON public.auth_otp_challenges;
CREATE TRIGGER trg_auth_otp_updated_at
  BEFORE UPDATE ON public.auth_otp_challenges
  FOR EACH ROW
  EXECUTE FUNCTION public.tg_set_otp_updated_at();

-- 4. Rechargement du cache de schéma PostgREST / Supabase
NOTIFY pgrst, 'reload schema';
