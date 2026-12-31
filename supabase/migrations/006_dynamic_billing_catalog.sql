-- Dynamic billing catalog & transactions persistence (Supabase PostgreSQL)
CREATE TABLE IF NOT EXISTS public.billing_credit_packs (
  id TEXT PRIMARY KEY,
  credits INTEGER NOT NULL CHECK (credits > 0),
  price_usd NUMERIC(10, 2) NOT NULL CHECK (price_usd >= 0),
  bonus_label TEXT,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  highlighted BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.billing_paid_services (
  id TEXT PRIMARY KEY,
  label_fr TEXT NOT NULL,
  label_en TEXT NOT NULL,
  description_fr TEXT,
  description_en TEXT,
  category TEXT NOT NULL CHECK (category IN ('expert_mission', 'studio_ai', 'feature_addon')),
  billing_mode TEXT NOT NULL CHECK (billing_mode IN ('included', 'credits', 'direct_payment')),
  price_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  credits_cost INTEGER NOT NULL DEFAULT 0,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.payment_transactions (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  kind TEXT NOT NULL,
  plan_code TEXT,
  billing_cycle TEXT,
  service_id TEXT,
  credits_amount INTEGER,
  amount_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  amount_xof INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  reference_code TEXT NOT NULL,
  external_reference TEXT,
  operator_id TEXT,
  phone_masked TEXT,
  feexpay_mode TEXT,
  status TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  failure_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payment_tx_org ON public.payment_transactions (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_tx_ref ON public.payment_transactions (reference_code);

ALTER TABLE public.billing_credit_packs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_paid_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS billing_credit_packs_read ON public.billing_credit_packs;
CREATE POLICY billing_credit_packs_read ON public.billing_credit_packs
  FOR SELECT USING (true);

DROP POLICY IF EXISTS billing_paid_services_read ON public.billing_paid_services;
CREATE POLICY billing_paid_services_read ON public.billing_paid_services
  FOR SELECT USING (true);

REVOKE ALL ON TABLE public.payment_transactions FROM anon, authenticated;
DROP POLICY IF EXISTS payment_transactions_service_only ON public.payment_transactions;
CREATE POLICY payment_transactions_service_only ON public.payment_transactions
  FOR ALL TO service_role USING (true) WITH CHECK (true);
