import crypto from 'crypto';

export type FeexPayCountryCode = 'BJ' | 'TG' | 'CI' | 'SN' | 'BF' | 'CG' | 'INTL';

export interface FeexPayOperatorSpec {
  id: string;
  country: FeexPayCountryCode;
  name: string;
  shortName: string;
  endpointSlug: string;
  currency: 'XOF' | 'XAF';
  flow: 'push_ussd' | 'redirect_url';
  dialPrefix: string;
  phoneHint: string;
  minAmount: number;
  maxAmount: number;
  accentHex: string;
  instructionFr: string;
  instructionEn: string;
}

export const FEEXPAY_OPERATORS: FeexPayOperatorSpec[] = [
  // Bénin
  {
    id: 'mtn_bj',
    country: 'BJ',
    name: 'MTN MoMo',
    shortName: 'MTN',
    endpointSlug: 'mtn',
    currency: 'XOF',
    flow: 'push_ussd',
    dialPrefix: '229',
    phoneHint: '2290197000000',
    minAmount: 100,
    maxAmount: 1_000_000,
    accentHex: '#FACC15',
    instructionFr: 'Composez *880# ou validez la notification MTN MoMo sur votre téléphone.',
    instructionEn: 'Dial *880# or approve the MTN MoMo prompt on your phone.',
  },
  {
    id: 'moov_bj',
    country: 'BJ',
    name: 'Moov Money',
    shortName: 'Moov',
    endpointSlug: 'moov',
    currency: 'XOF',
    flow: 'push_ussd',
    dialPrefix: '229',
    phoneHint: '2290194000000',
    minAmount: 100,
    maxAmount: 1_000_000,
    accentHex: '#0284C7',
    instructionFr: 'Validez la demande Moov Money (code PIN) reçue sur votre numéro 22901…',
    instructionEn: 'Approve the Moov Money PIN prompt sent to your 22901… number.',
  },
  {
    id: 'celtiis_bj',
    country: 'BJ',
    name: 'Celtiis Cash',
    shortName: 'Celtiis',
    endpointSlug: 'celtiis_bj',
    currency: 'XOF',
    flow: 'push_ussd',
    dialPrefix: '229',
    phoneHint: '2290140000000',
    minAmount: 100,
    maxAmount: 1_000_000,
    accentHex: '#F97316',
    instructionFr: 'Confirmez la transaction Celtiis Cash sur votre mobile (22901…).',
    instructionEn: 'Confirm the Celtiis Cash prompt on your phone (22901…).',
  },
  // Togo
  {
    id: 'moov_tg',
    country: 'TG',
    name: 'Moov Money Togo',
    shortName: 'Moov',
    endpointSlug: 'moov_tg',
    currency: 'XOF',
    flow: 'push_ussd',
    dialPrefix: '228',
    phoneHint: '22896000000',
    minAmount: 100,
    maxAmount: 1_000_000,
    accentHex: '#0284C7',
    instructionFr: 'Validez le message Flash USSD Moov Money reçu sur votre téléphone.',
    instructionEn: 'Approve the Moov Money USSD prompt on your phone.',
  },
  {
    id: 'togocom_tg',
    country: 'TG',
    name: 'Mixx by Yas (T-Money)',
    shortName: 'Mixx',
    endpointSlug: 'togocom_tg',
    currency: 'XOF',
    flow: 'push_ussd',
    dialPrefix: '228',
    phoneHint: '22890000000',
    minAmount: 100,
    maxAmount: 1_000_000,
    accentHex: '#EAB308',
    instructionFr: 'Confirmez le débit Mixx by Yas / T-Money depuis votre mobile.',
    instructionEn: 'Confirm the Mixx by Yas / T-Money debit on your phone.',
  },
  // Côte d'Ivoire
  {
    id: 'wave_ci',
    country: 'CI',
    name: 'Wave Côte d’Ivoire',
    shortName: 'Wave',
    endpointSlug: 'wave_ci',
    currency: 'XOF',
    flow: 'redirect_url',
    dialPrefix: '225',
    phoneHint: '2250700000000',
    minAmount: 100,
    maxAmount: 1_000_000,
    accentHex: '#06B6D4',
    instructionFr: 'Ouvrez le lien sécurisé Wave pour valider votre paiement en un geste.',
    instructionEn: 'Open the secure Wave link to approve your payment in one tap.',
  },
  {
    id: 'orange_ci',
    country: 'CI',
    name: 'Orange Money CI',
    shortName: 'Orange',
    endpointSlug: 'orange_ci',
    currency: 'XOF',
    flow: 'redirect_url',
    dialPrefix: '225',
    phoneHint: '2250700000000',
    minAmount: 100,
    maxAmount: 1_000_000,
    accentHex: '#F97316',
    instructionFr: 'Suivez le lien sécurisé Orange Money ou saisissez votre code OTP.',
    instructionEn: 'Open the secure Orange Money link or enter your OTP code.',
  },
  {
    id: 'mtn_ci',
    country: 'CI',
    name: 'MTN MoMo CI',
    shortName: 'MTN',
    endpointSlug: 'mtn_ci',
    currency: 'XOF',
    flow: 'push_ussd',
    dialPrefix: '225',
    phoneHint: '2250500000000',
    minAmount: 100,
    maxAmount: 1_000_000,
    accentHex: '#FACC15',
    instructionFr: 'Validez la notification MTN MoMo sur votre téléphone.',
    instructionEn: 'Approve the MTN MoMo prompt on your phone.',
  },
  {
    id: 'moov_ci',
    country: 'CI',
    name: 'Moov Money CI',
    shortName: 'Moov',
    endpointSlug: 'moov_ci',
    currency: 'XOF',
    flow: 'push_ussd',
    dialPrefix: '225',
    phoneHint: '2250100000000',
    minAmount: 100,
    maxAmount: 1_000_000,
    accentHex: '#0284C7',
    instructionFr: 'Validez la demande Moov Money sur votre téléphone.',
    instructionEn: 'Approve the Moov Money prompt on your phone.',
  },
  // Sénégal
  {
    id: 'wave_sn',
    country: 'SN',
    name: 'Wave Sénégal',
    shortName: 'Wave',
    endpointSlug: 'wave_sn',
    currency: 'XOF',
    flow: 'redirect_url',
    dialPrefix: '221',
    phoneHint: '221770000000',
    minAmount: 100,
    maxAmount: 1_000_000,
    accentHex: '#06B6D4',
    instructionFr: 'Validez votre paiement dans l’application Wave.',
    instructionEn: 'Approve your payment inside the Wave app.',
  },
  {
    id: 'orange_sn',
    country: 'SN',
    name: 'Orange Money SN',
    shortName: 'Orange',
    endpointSlug: 'orange_sn',
    currency: 'XOF',
    flow: 'redirect_url',
    dialPrefix: '221',
    phoneHint: '221770000000',
    minAmount: 100,
    maxAmount: 1_000_000,
    accentHex: '#F97316',
    instructionFr: 'Confirmez la transaction Orange Money via le lien ou Max it.',
    instructionEn: 'Confirm the Orange Money transaction via the link or Max it.',
  },
  {
    id: 'free_sn',
    country: 'SN',
    name: 'Free Money (Yas SN)',
    shortName: 'Free',
    endpointSlug: 'free_sn',
    currency: 'XOF',
    flow: 'push_ussd',
    dialPrefix: '221',
    phoneHint: '221760000000',
    minAmount: 100,
    maxAmount: 1_000_000,
    accentHex: '#EF4444',
    instructionFr: 'Validez le message USSD Free Money sur votre mobile.',
    instructionEn: 'Approve the Free Money USSD prompt on your phone.',
  },
  // Burkina Faso
  {
    id: 'orange_bf',
    country: 'BF',
    name: 'Orange Money BF',
    shortName: 'Orange',
    endpointSlug: 'orange_bf',
    currency: 'XOF',
    flow: 'push_ussd',
    dialPrefix: '226',
    phoneHint: '22670000000',
    minAmount: 100,
    maxAmount: 1_000_000,
    accentHex: '#F97316',
    instructionFr: 'Validez la transaction Orange Money sur votre téléphone.',
    instructionEn: 'Approve the Orange Money transaction on your phone.',
  },
  {
    id: 'moov_bf',
    country: 'BF',
    name: 'Moov Money BF',
    shortName: 'Moov',
    endpointSlug: 'moov_bf',
    currency: 'XOF',
    flow: 'push_ussd',
    dialPrefix: '226',
    phoneHint: '22660000000',
    minAmount: 100,
    maxAmount: 1_000_000,
    accentHex: '#0284C7',
    instructionFr: 'Validez la notification Moov Money sur votre mobile.',
    instructionEn: 'Approve the Moov Money prompt on your phone.',
  },
  {
    id: 'coris_bf',
    country: 'BF',
    name: 'Coris Money',
    shortName: 'Coris',
    endpointSlug: 'coris_bf',
    currency: 'XOF',
    flow: 'push_ussd',
    dialPrefix: '226',
    phoneHint: '22670000000',
    minAmount: 100,
    maxAmount: 1_000_000,
    accentHex: '#0EA5E9',
    instructionFr: 'Confirmez la transaction Coris Money avec votre code secret.',
    instructionEn: 'Confirm the Coris Money transaction with your PIN.',
  },
  // Congo Brazzaville
  {
    id: 'mtn_cg',
    country: 'CG',
    name: 'MTN MoMo Congo',
    shortName: 'MTN',
    endpointSlug: 'mtn_cg',
    currency: 'XAF',
    flow: 'push_ussd',
    dialPrefix: '242',
    phoneHint: '242060000000',
    minAmount: 100,
    maxAmount: 1_000_000,
    accentHex: '#FACC15',
    instructionFr: 'Validez le paiement MTN MoMo (XAF) sur votre mobile.',
    instructionEn: 'Approve the MTN MoMo (XAF) payment on your phone.',
  },
  {
    id: 'airtel_cg',
    country: 'CG',
    name: 'Airtel Money Congo',
    shortName: 'Airtel',
    endpointSlug: 'airtel_cg',
    currency: 'XAF',
    flow: 'push_ussd',
    dialPrefix: '242',
    phoneHint: '242050000000',
    minAmount: 100,
    maxAmount: 1_000_000,
    accentHex: '#EF4444',
    instructionFr: 'Confirmez le débit Airtel Money (XAF) sur votre mobile.',
    instructionEn: 'Confirm the Airtel Money (XAF) debit on your phone.',
  },
  // International Card
  {
    id: 'card_intl',
    country: 'INTL',
    name: 'Visa / Mastercard',
    shortName: 'Carte',
    endpointSlug: 'init',
    currency: 'XOF',
    flow: 'redirect_url',
    dialPrefix: '',
    phoneHint: '',
    minAmount: 500,
    maxAmount: 1_000_000,
    accentHex: '#334155',
    instructionFr: 'Ouvrez la page sécurisée FeexPay pour régler par carte bancaire.',
    instructionEn: 'Open the secure FeexPay checkout page to pay by card.',
  },
];

export const FEEXPAY_COUNTRIES: Array<{
  code: FeexPayCountryCode;
  flag: string;
  labelFr: string;
  labelEn: string;
  dialPrefix: string;
  currency: 'XOF' | 'XAF';
}> = [
  { code: 'BJ', flag: 'BJ', labelFr: 'Bénin', labelEn: 'Benin', dialPrefix: '229', currency: 'XOF' },
  { code: 'TG', flag: 'TG', labelFr: 'Togo', labelEn: 'Togo', dialPrefix: '228', currency: 'XOF' },
  { code: 'CI', flag: 'CI', labelFr: 'Côte d’Ivoire', labelEn: 'Ivory Coast', dialPrefix: '225', currency: 'XOF' },
  { code: 'SN', flag: 'SN', labelFr: 'Sénégal', labelEn: 'Senegal', dialPrefix: '221', currency: 'XOF' },
  { code: 'BF', flag: 'BF', labelFr: 'Burkina Faso', labelEn: 'Burkina Faso', dialPrefix: '226', currency: 'XOF' },
  { code: 'CG', flag: 'CG', labelFr: 'Congo', labelEn: 'Congo', dialPrefix: '242', currency: 'XAF' },
  { code: 'INTL', flag: 'INTL', labelFr: 'Carte Visa / Mastercard', labelEn: 'Visa / Mastercard Card', dialPrefix: '', currency: 'XOF' },
];

function cleanEnv(raw?: string): string {
  return String(raw || '').trim().replace(/^['"]|['"]$/g, '');
}

export function getFeexPayConfig() {
  const apiKey = cleanEnv(process.env.FEEXPAY_API_KEY);
  const shopId = cleanEnv(process.env.FEEXPAY_SHOP_ID);
  const rawMode = cleanEnv(process.env.FEEXPAY_MODE).toLowerCase();
  const mode: 'sandbox' | 'live' =
    rawMode === 'sandbox'
      ? 'sandbox'
      : rawMode === 'live'
        ? 'live'
        : apiKey.startsWith('test_key_')
          ? 'sandbox'
          : 'live';
  const baseUrl =
    mode === 'sandbox'
      ? 'https://sandbox-api.feexpay.me'
      : 'https://api-v2.feexpay.me';
  const webhookSecret = cleanEnv(process.env.FEEXPAY_WEBHOOK_SECRET);

  return {
    configured: Boolean(apiKey && shopId),
    apiKeyConfigured: Boolean(apiKey),
    shopIdConfigured: Boolean(shopId),
    webhookSecretConfigured: Boolean(webhookSecret),
    mode,
    baseUrl,
    apiKey,
    shopId,
    webhookSecret,
  };
}

export function getFeexPayFxRate(currency: 'XOF' | 'XAF' = 'XOF'): number {
  const specific = Number(
    currency === 'XAF' ? process.env.FEEXPAY_USD_TO_XAF_RATE : process.env.FEEXPAY_USD_TO_XOF_RATE
  );
  if (Number.isFinite(specific) && specific >= 100 && specific <= 2000) {
    return specific;
  }
  const shared = Number(process.env.FEEXPAY_USD_TO_XOF_RATE);
  if (Number.isFinite(shared) && shared >= 100 && shared <= 2000) {
    return shared;
  }
  return 610;
}

export function getFeexPayPublicConfig() {
  const cfg = getFeexPayConfig();
  return {
    configured: cfg.configured,
    mode: cfg.mode,
    apiKeyConfigured: cfg.apiKeyConfigured,
    shopIdConfigured: cfg.shopIdConfigured,
    webhookSecretConfigured: cfg.webhookSecretConfigured,
    fxRateXof: getFeexPayFxRate('XOF'),
    fxRateXaf: getFeexPayFxRate('XAF'),
    requiredEnvVars: ['FEEXPAY_API_KEY', 'FEEXPAY_SHOP_ID', 'FEEXPAY_MODE', 'FEEXPAY_WEBHOOK_SECRET'],
    countries: FEEXPAY_COUNTRIES,
    operators: FEEXPAY_OPERATORS,
  };
}

export function findFeexPayOperator(operatorId: string): FeexPayOperatorSpec | undefined {
  return FEEXPAY_OPERATORS.find((op) => op.id === operatorId);
}

export function sanitizePhoneDigits(raw: string): string {
  return String(raw || '').replace(/\D/g, '').slice(0, 15);
}

export function maskPhoneNumber(raw?: string): string | undefined {
  const digits = sanitizePhoneDigits(raw || '');
  if (digits.length < 6) return undefined;
  return `${digits.slice(0, 3)}••••${digits.slice(-3)}`;
}

function isSafeHttpsUrl(raw?: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && parsed.hostname === 'localhost')) {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export interface FeexPayInitiateResult {
  ok: boolean;
  configured: boolean;
  mode: 'sandbox' | 'live';
  reference?: string;
  remoteStatus?: 'PENDING' | 'SUCCESSFUL' | 'FAILED' | 'CANCELLED';
  paymentUrl?: string;
  message?: string;
  error?: string;
  rawCode?: string;
}

export async function initiateFeexPayPayment(params: {
  operator: FeexPayOperatorSpec;
  amountXof: number;
  phoneNumber?: string;
  description: string;
  orderId: string;
  returnUrl: string;
  cancelUrl: string;
  firstName?: string;
  lastName?: string;
  customerEmail?: string;
  customerName?: string;
  otp?: string;
  company?: string;
}): Promise<FeexPayInitiateResult> {
  const cfg = getFeexPayConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      configured: false,
      mode: cfg.mode,
      error: 'feexpay_not_configured',
      message: 'Ajoutez FEEXPAY_API_KEY et FEEXPAY_SHOP_ID dans les variables serveur pour activer le paiement en direct.',
    };
  }

  if (!Number.isFinite(params.amountXof)) {
    return {
      ok: false,
      configured: true,
      mode: cfg.mode,
      error: 'invalid_amount',
      message: 'Montant de paiement invalide.',
    };
  }
  const amountInt = Math.round(params.amountXof);
  if (amountInt < params.operator.minAmount || amountInt > params.operator.maxAmount) {
    return {
      ok: false,
      configured: true,
      mode: cfg.mode,
      error: 'amount_out_of_range',
      message: `Montant hors limites pour ${params.operator.name} (${params.operator.minAmount}–${params.operator.maxAmount} ${params.operator.currency}).`,
    };
  }
  const safeDesc = params.description.replace(/[\r\n]/g, ' ').trim().slice(0, 40);
  const phoneDigits = sanitizePhoneDigits(params.phoneNumber || '');
  const cleanEmail = params.customerEmail?.trim().slice(0, 120) || undefined;
  const nameParts = String(params.customerName || '').trim().split(/\s+/).filter(Boolean);
  const resolvedFirstName = (params.firstName?.trim() || nameParts[0] || '').slice(0, 60);
  const resolvedLastName = (
    params.lastName?.trim() ||
    (nameParts.length > 1 ? nameParts.slice(1).join(' ') : '') ||
    resolvedFirstName
  ).slice(0, 60);
  const cleanOtp = String(params.otp || '').replace(/\D/g, '').slice(0, 10) || undefined;
  const cleanCompany = params.company?.trim().slice(0, 80) || undefined;

  // Strict allowlist endpoint slug (no user-controlled URL path)
  const slug = params.operator.endpointSlug;
  const url = `${cfg.baseUrl}/api/transactions/public/requesttopay/${encodeURIComponent(slug)}`;

  const payload: Record<string, unknown> = {
    amount: amountInt,
    currency: params.operator.currency || 'XOF',
    shop: cfg.shopId,
    description: safeDesc,
    custom_id: params.orderId,
    callback_info: {
      order_id: params.orderId,
      operator: params.operator.id,
      source: 'genuis_seo',
      ...(cleanCompany ? { company: cleanCompany } : {}),
    },
  };

  if (resolvedFirstName) payload.first_name = resolvedFirstName;
  if (resolvedLastName) payload.last_name = resolvedLastName;
  if (cleanEmail) payload.email = cleanEmail;

  if (params.operator.id === 'card_intl') {
    payload.return_url = params.returnUrl;
    payload.cancel_url = params.cancelUrl;
    if (phoneDigits.length >= 8) {
      payload.phoneNumber = phoneDigits;
    }
  } else {
    if (!phoneDigits || phoneDigits.length < 8) {
      return {
        ok: false,
        configured: true,
        mode: cfg.mode,
        error: 'invalid_phone',
        message: 'Numéro Mobile Money invalide (indicatif + numéro requis).',
      };
    }
    payload.phoneNumber = phoneDigits;
    if (cleanOtp) {
      payload.otp = cleanOtp;
    }
    if (params.operator.flow === 'redirect_url') {
      payload.return_url = params.returnUrl;
      payload.cancel_url = params.cancelUrl;
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 18_000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const errMsg =
        (typeof data.message === 'string' && data.message) ||
        (typeof data.error === 'string' && data.error) ||
        `Erreur FeexPay HTTP ${res.status}`;
      return {
        ok: false,
        configured: true,
        mode: cfg.mode,
        error: 'feexpay_api_error',
        rawCode: String(res.status),
        message: errMsg.slice(0, 220),
      };
    }

    const reference =
      (typeof data.reference === 'string' && data.reference) ||
      (typeof (data.data as Record<string, unknown> | undefined)?.reference === 'string'
        ? String((data.data as Record<string, unknown>).reference)
        : undefined);
    const paymentUrl = isSafeHttpsUrl(
      data.payment_url ||
        data.url ||
        (data.data as Record<string, unknown> | undefined)?.payment_url
    );
    const rawStatus = String(data.status || 'PENDING').toUpperCase();
    const normalizedStatus: FeexPayInitiateResult['remoteStatus'] =
      rawStatus === 'SUCCESSFUL' || rawStatus === 'SUCCESS'
        ? 'SUCCESSFUL'
        : rawStatus === 'FAILED'
          ? 'FAILED'
          : rawStatus === 'CANCELLED' || rawStatus === 'CANCELED'
            ? 'CANCELLED'
            : 'PENDING';

    return {
      ok: true,
      configured: true,
      mode: cfg.mode,
      reference,
      remoteStatus: normalizedStatus,
      paymentUrl,
      message: typeof data.message === 'string' ? data.message.slice(0, 180) : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      mode: cfg.mode,
      error: 'feexpay_network_error',
      message: err instanceof Error ? err.message.slice(0, 180) : 'Délai réseau dépassé vers FeexPay.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface FeexPayStatusResult {
  ok: boolean;
  configured: boolean;
  status: 'PENDING' | 'SUCCESSFUL' | 'FAILED' | 'CANCELLED' | 'UNKNOWN';
  reason?: string;
  amount?: number;
  rawStatus?: string;
}

export async function checkFeexPayStatus(reference: string): Promise<FeexPayStatusResult> {
  const cfg = getFeexPayConfig();
  if (!cfg.configured) {
    return { ok: false, configured: false, status: 'UNKNOWN', reason: 'feexpay_not_configured' };
  }
  const cleanRef = String(reference || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanRef || cleanRef.length < 4) {
    return { ok: false, configured: true, status: 'UNKNOWN', reason: 'invalid_reference' };
  }

  const url = `${cfg.baseUrl}/api/transactions/public/single/status/${encodeURIComponent(cleanRef)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      return {
        ok: false,
        configured: true,
        status: 'UNKNOWN',
        reason: typeof data.message === 'string' ? data.message.slice(0, 160) : `HTTP ${res.status}`,
      };
    }
    const rawStatus = String(
      data.status || (data.data as Record<string, unknown> | undefined)?.status || 'PENDING'
    ).toUpperCase();
    const mapped: FeexPayStatusResult['status'] =
      rawStatus === 'SUCCESSFUL' || rawStatus === 'SUCCESS'
        ? 'SUCCESSFUL'
        : rawStatus === 'FAILED'
          ? 'FAILED'
          : rawStatus === 'CANCELLED' || rawStatus === 'CANCELED'
            ? 'CANCELLED'
            : rawStatus === 'PENDING' || rawStatus === 'PROCESSING'
              ? 'PENDING'
              : 'UNKNOWN';
    const reason =
      (typeof data.reason === 'string' && data.reason) ||
      (typeof data.message === 'string' && data.message) ||
      undefined;
    const amt = typeof data.amount === 'number' ? data.amount : Number(data.amount);
    return {
      ok: true,
      configured: true,
      status: mapped,
      rawStatus,
      reason: reason ? reason.slice(0, 180) : undefined,
      amount: Number.isFinite(amt) ? amt : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      status: 'UNKNOWN',
      reason: err instanceof Error ? err.message.slice(0, 160) : 'network_error',
    };
  } finally {
    clearTimeout(timer);
  }
}

export function verifyFeexPayWebhookSignature(params: {
  secret: string;
  rawBody: string;
  signatureHeader?: string;
  timestampHeader?: string;
}): boolean {
  if (!params.secret || !params.signatureHeader) return false;
  const sig = params.signatureHeader.trim().replace(/^sha256=/i, '').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(sig)) return false;

  const ts = String(params.timestampHeader || '').trim();
  const candidates: string[] = [];
  if (ts) {
    const tsNum = Number(ts);
    const parsedMs = Number.isFinite(tsNum) ? (tsNum < 1e12 ? tsNum * 1000 : tsNum) : Date.parse(ts);
    if (!Number.isFinite(parsedMs) || Math.abs(Date.now() - parsedMs) > 5 * 60 * 1000) {
      return false;
    }
    candidates.push(
      crypto.createHmac('sha256', params.secret).update(`${ts}.${params.rawBody}`).digest('hex').toLowerCase()
    );
  } else {
    candidates.push(
      crypto.createHmac('sha256', params.secret).update(params.rawBody).digest('hex').toLowerCase()
    );
  }

  const sigBuf = Buffer.from(sig, 'hex');
  return candidates.some((expected) => {
    const expBuf = Buffer.from(expected, 'hex');
    return sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);
  });
}
