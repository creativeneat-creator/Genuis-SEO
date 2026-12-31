import dns from 'dns/promises';
import net from 'net';

// Comprehensive curated list of disposable, temporary, burner, and anonymous-relay email domains
const DISPOSABLE_DOMAINS = new Set([
  'yopmail.com', 'yopmail.fr', 'yopmail.net', 'cool.fr.nf', 'jetable.fr.nf', 'courriel.fr.nf',
  'moncourrier.fr.nf', 'monemail.fr.nf', 'monmail.fr.nf', 'hide.biz.st', 'mymail.infos.st',
  'tempmail.com', 'temp-mail.org', 'temp-mail.io', 'tempail.com', 'tempr.email', 'tempinbox.com',
  'tmpmail.org', 'tmpmail.net', 'tmpeml.info', 'tmpbox.net', 'dispostable.com', 'discard.email',
  'discardmail.com', 'discardmail.de', '10minutemail.com', '10minutemail.net', '10minutemail.co.uk',
  '10minemail.com', '20minutemail.com', 'guerrillamail.com', 'guerrillamail.net', 'guerrillamail.org',
  'guerrillamail.biz', 'guerrillamail.de', 'guerrillamailblock.com', 'sharklasers.com', 'grr.la',
  'pokemail.net', 'spam4.me', 'mailinator.com', 'mailinator.net', 'mailinator.org', 'mailinator2.com',
  'mailinater.com', 'notmailinator.com', 'binkmail.com', 'bobmail.info', 'chammy.info', 'devnullmail.com',
  'letthemeatspam.com', 'reallymymail.com', 'reconmail.com', 'safetymail.info', 'sendspamhere.com',
  'sogetthis.com', 'suremail.info', 'thisisnotmyrealemail.com', 'veryrealemail.com', 'zippymail.info',
  'trashmail.com', 'trashmail.net', 'trashmail.org', 'trashmail.me', 'trashmail.de', 'trashmailer.com',
  'trash-mail.com', 'trashemail.de', 'mohmal.com', 'mohmal.in', 'mohmal.tech', 'getnada.com', 'nada.email',
  'maildrop.cc', 'harakirimail.com', 'mintemail.com', 'emailondeck.com', 'fakeinbox.com', 'fakemail.net',
  'fakemailgenerator.com', 'generator.email', 'emailfake.com', 'crazymailing.com', 'moakt.com', 'moakt.cc',
  'tmail.ws', 'tmailinator.com', 'dropmail.me', 'burnermail.io', 'inboxkitten.com', 'inboxbear.com',
  'spamgourmet.com', 'spambox.us', 'spamfree24.org', 'spambog.com', 'spambog.de', 'spambog.ru',
  'mailnesia.com', 'mytemp.email', 'mytrashmail.com', 'throwawaymail.com', 'throwam.com', 'wegwerfmail.de',
  'wegwerfmail.net', 'wegwerfmail.org', 'einrot.com', 'cuvox.de', 'fleckens.hu', 'gustr.com', 'jourrapide.com',
  'rhyta.com', 'superrito.com', 'teleworm.us', 'armyspy.com', 'dayrep.com', 'incognitomail.org',
  'incognitomail.com', 'instant-mail.de', 'jetable.org', 'jetable.com', 'jetable.net', 'kasmail.com',
  'koszmail.pl', 'kurzepost.de', 'lackmail.net', 'linshi-email.com', 'lookugly.com', 'mailcatch.com',
  'mailexpire.com', 'mailforspam.com', 'mailfreeonline.com', 'mailmetrash.com', 'mailmoat.com',
  'mailnull.com', 'mailshell.com', 'mailsiphon.com', 'mailtemp.info', 'meltmail.com', 'mintemail.com',
  'mt2014.com', 'mt2015.com', 'neverbox.com', 'no-spam.ws', 'nomail.xl.cx', 'nospam.ze.tc',
  'nospamfor.us', 'nowmymail.com', 'objectmail.com', 'obobbo.com', 'oneoffemail.com', 'onewaymail.com',
  'oopi.org', 'ordinaryamerican.net', 'owlpic.com', 'pookmail.com', 'proxymail.eu', 'rcpt.at',
  'recode.me', 'regbypass.com', 'rmqkr.net', 'safe-mail.net', 'selfdestructingmail.com', 'shitmail.me',
  'skeefmail.com', 'slopsbox.com', 'smellfear.com', 'snakemail.com', 'sneakemail.com', 'snkmail.com',
  'soodonims.com', 'spam.la', 'spamavert.com', 'spamcannon.com', 'spamcannon.net', 'spamcon.org',
  'spamcorptastic.com', 'spamcowboy.com', 'spamday.com', 'spamex.com', 'spamfighter.cf', 'spamfree.eu',
  'spamgoes.in', 'spamherelots.com', 'spamhereplease.com', 'spamhole.com', 'spamify.com', 'spaml.de',
  'spammotel.com', 'spamobox.com', 'spamspot.com', 'spamthis.co.uk', 'speed.1s.fr', 'tempemail.biz',
  'tempemail.com', 'tempemail.net', 'tempomail.fr', 'temporaryemail.net', 'temporaryforwarding.com',
  'temporaryinbox.com', 'thankyou2010.com', 'tilien.com', 'tradermail.info', 'tyldd.com', 'uggsrock.com',
  'upliftnow.com', 'uplipht.com', 'venompen.com', 'veryday.ch', 'viditag.com', 'viewcastmedia.com',
  'wasteland.rfc822.org', 'webm4il.info', 'wh4f.org', 'whyspam.me', 'willselfdestruct.com', 'winemaven.info',
  'wronghead.com', 'wuzupmail.net', 'xoxy.net', 'yapped.net', 'yuurok.com', 'zehnminutenmail.de',
  'zippymail.info', 'zoemail.org', 'mail.tm', 'mail.gw', 'guerillamail.com', 'relay.firefox.com',
  'mozmail.com', 'duck.com', 'simplelogin.co', 'simplelogin.io', 'anonaddy.me', 'addy.io',
]);

const SUSPICIOUS_DOMAIN_KEYWORDS = [
  'tempmail', 'temp-mail', 'tmpmail', 'trashmail', 'throwaway', 'guerrilla',
  'mailinator', 'yopmail', '10min', '20min', 'disposable', 'burnermail',
  'fakeinbox', 'fakemail', 'maildrop', 'jetable', 'spambox', 'wegwerf',
];

const COMMON_DOMAIN_TYPOS: Record<string, string> = {
  'gamil.com': 'gmail.com',
  'gmial.com': 'gmail.com',
  'gmal.com': 'gmail.com',
  'gnail.com': 'gmail.com',
  'gmaill.com': 'gmail.com',
  'gmail.co': 'gmail.com',
  'hotmal.com': 'hotmail.com',
  'hotmial.com': 'hotmail.com',
  'homail.com': 'hotmail.com',
  'hotmai.com': 'hotmail.com',
  'outlok.com': 'outlook.com',
  'outllok.com': 'outlook.com',
  'yaho.com': 'yahoo.com',
  'yahooo.com': 'yahoo.com',
  'yhoo.com': 'yahoo.com',
  'icoud.com': 'icloud.com',
  'iclould.com': 'icloud.com',
  'protonmial.com': 'protonmail.com',
};

const BLOCKED_ROLE_LOCAL_PARTS = new Set([
  'noreply', 'no-reply', 'mailer-daemon', 'postmaster', 'hostmaster',
  'abuse', 'spam', 'test', 'null', 'void', 'bounce', 'bounces', 'do-not-reply',
]);

const PLUS_STRIP_PROVIDERS = new Set([
  'gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'live.com',
  'msn.com', 'yahoo.com', 'icloud.com', 'me.com', 'mac.com', 'proton.me', 'protonmail.com',
]);

const COMMON_WEAK_PASSWORDS = new Set([
  '12345678', '123456789', '1234567890', 'password', 'password123', 'azerty123',
  'qwerty123', 'admin123', 'welcome1', 'motdepasse', 'genuis123', '00000000',
  '11111111', 'abcdefgh', 'letmein1', 'iloveyou', 'iloveyou1',
]);

interface MxCacheEntry {
  ok: boolean;
  reason?: string;
  mxHosts: string[];
  expiresAt: number;
}

const mxCache = new Map<string, MxCacheEntry>();
const MX_CACHE_MAX_ENTRIES = 500;

function setMxCache(domain: string, entry: MxCacheEntry) {
  const now = Date.now();
  if (mxCache.size >= MX_CACHE_MAX_ENTRIES) {
    for (const [k, v] of mxCache) {
      if (v.expiresAt <= now) mxCache.delete(k);
    }
  }
  while (mxCache.size >= MX_CACHE_MAX_ENTRIES && !mxCache.has(domain)) {
    const oldestKey = mxCache.keys().next().value;
    if (oldestKey === undefined) break;
    mxCache.delete(oldestKey);
  }
  mxCache.delete(domain);
  mxCache.set(domain, entry);
}

function isPrivateOrLoopbackIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 0 || parts[0] === 10 || parts[0] === 127) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    return lower === '::1' || lower === '::' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80');
  }
  return false;
}

export function normalizeCanonicalEmail(rawEmail: string): {
  raw: string;
  normalized: string;
  canonical: string;
  localPart: string;
  domain: string;
  hasSubAddress: boolean;
} {
  const raw = String(rawEmail || '').trim();
  const normalized = raw.toLowerCase();
  const atIdx = normalized.lastIndexOf('@');
  if (atIdx <= 0) {
    return { raw, normalized, canonical: normalized, localPart: '', domain: '', hasSubAddress: false };
  }
  const localPart = normalized.slice(0, atIdx);
  let domain = normalized.slice(atIdx + 1);
  if (domain === 'googlemail.com') domain = 'gmail.com';

  const plusIdx = localPart.indexOf('+');
  const hasSubAddress = plusIdx >= 0;
  let canonicalLocal = localPart;
  if (PLUS_STRIP_PROVIDERS.has(domain)) {
    if (plusIdx > 0) canonicalLocal = canonicalLocal.slice(0, plusIdx);
    if (domain === 'gmail.com') {
      canonicalLocal = canonicalLocal.replace(/\./g, '');
    }
  } else if (plusIdx > 0) {
    canonicalLocal = canonicalLocal.slice(0, plusIdx);
  }
  return {
    raw,
    normalized,
    canonical: `${canonicalLocal}@${domain}`,
    localPart,
    domain,
    hasSubAddress,
  };
}

export function isDisposableEmailDomain(domain: string, extraBlockedDomains: string[] = []): boolean {
  const clean = domain.trim().toLowerCase();
  if (!clean) return true;
  if (DISPOSABLE_DOMAINS.has(clean)) return true;
  if (extraBlockedDomains.some((d) => clean === d.toLowerCase() || clean.endsWith(`.${d.toLowerCase()}`))) {
    return true;
  }
  // Check parent domains for multi-level disposable subdomains
  const labels = clean.split('.');
  for (let i = 1; i < labels.length - 1; i++) {
    const parent = labels.slice(i).join('.');
    if (DISPOSABLE_DOMAINS.has(parent)) return true;
  }
  return SUSPICIOUS_DOMAIN_KEYWORDS.some((kw) => clean.includes(kw));
}

async function resolveWithTimeout<T>(promise: Promise<T>, ms = 3500): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error('dns_timeout')), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function verifyDomainMxHealth(domain: string): Promise<{
  ok: boolean;
  reason?: string;
  mxHosts: string[];
}> {
  const clean = domain.trim().toLowerCase();
  const cached = mxCache.get(clean);
  if (cached && cached.expiresAt > Date.now()) {
    return { ok: cached.ok, reason: cached.reason, mxHosts: cached.mxHosts };
  }

  let result: MxCacheEntry = {
    ok: false,
    reason: 'mx_lookup_failed',
    mxHosts: [],
    expiresAt: Date.now() + 10 * 60_000,
  };

  try {
    const records = await resolveWithTimeout(dns.resolveMx(clean), 3500);
    const sorted = [...records].sort((a, b) => a.priority - b.priority);
    // RFC 7505 Null MX check: priority 0 and empty or '.' exchange explicitly means domain rejects mail
    if (sorted.length === 1 && (!sorted[0].exchange || sorted[0].exchange === '.')) {
      result = { ok: false, reason: 'null_mx_domain', mxHosts: [], expiresAt: Date.now() + 10 * 60_000 };
      setMxCache(clean, result);
      return result;
    }
    const hosts = sorted.map((r) => String(r.exchange || '').replace(/\.$/, '').toLowerCase()).filter(Boolean);
    if (hosts.length > 0) {
      // Check first MX exchange does not point to private/loopback IP
      try {
        const ips = await resolveWithTimeout(dns.resolve4(hosts[0]), 2500);
        if (ips.some(isPrivateOrLoopbackIp)) {
          result = { ok: false, reason: 'mx_private_ip', mxHosts: hosts, expiresAt: Date.now() + 10 * 60_000 };
          setMxCache(clean, result);
          return result;
        }
      } catch {
        // IPv4 optional if IPv6 or external hostname resolves cleanly
      }
      if (isDisposableEmailDomain(hosts[0])) {
        result = { ok: false, reason: 'disposable_mx_relay', mxHosts: hosts, expiresAt: Date.now() + 10 * 60_000 };
        setMxCache(clean, result);
        return result;
      }
      result = { ok: true, mxHosts: hosts.slice(0, 5), expiresAt: Date.now() + 10 * 60_000 };
      setMxCache(clean, result);
      return result;
    }
  } catch {
    // Fallback to A/AAAA check only for valid public domains with no MX record per RFC 5321
    try {
      const ips = await resolveWithTimeout(dns.resolve4(clean), 2500);
      if (ips.length > 0 && !ips.some(isPrivateOrLoopbackIp)) {
        result = { ok: true, mxHosts: [clean], expiresAt: Date.now() + 5 * 60_000 };
        setMxCache(clean, result);
        return result;
      }
    } catch {
      // Domain does not exist / NXDOMAIN / no mail server
    }
  }

  result = { ok: false, reason: 'mx_missing_or_unreachable', mxHosts: [], expiresAt: Date.now() + 5 * 60_000 };
  setMxCache(clean, result);
  return result;
}

export interface EmailSecurityVerdict {
  valid: boolean;
  code:
    | 'ok'
    | 'syntax_invalid'
    | 'disposable_domain'
    | 'domain_typo'
    | 'role_address_blocked'
    | 'mx_missing_or_unreachable'
    | 'mx_private_ip'
    | 'null_mx_domain'
    | 'disposable_mx_relay';
  messageFr: string;
  messageEn: string;
  suggestedEmail?: string;
  canonicalEmail: string;
  normalizedEmail: string;
  domain: string;
  mxHosts: string[];
  riskScore: number; // 0 (trusted) .. 100 (high risk)
}

export async function validateEmailSecurity(
  rawEmail: string,
  options: { checkMx?: boolean; allowRoleAddress?: boolean; extraBlockedDomains?: string[] } = {}
): Promise<EmailSecurityVerdict> {
  const { checkMx = true, allowRoleAddress = false, extraBlockedDomains = [] } = options;
  const info = normalizeCanonicalEmail(rawEmail);

  // 1. Strict syntax & length validation
  const emailRegex = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
  if (
    !info.normalized ||
    info.normalized.length > 254 ||
    !emailRegex.test(info.normalized) ||
    info.localPart.length > 64 ||
    info.localPart.startsWith('.') ||
    info.localPart.endsWith('.') ||
    info.localPart.includes('..') ||
    info.domain.includes('..')
  ) {
    return {
      valid: false,
      code: 'syntax_invalid',
      messageFr: 'Format d’adresse e-mail invalide.',
      messageEn: 'Invalid email address format.',
      canonicalEmail: info.canonical,
      normalizedEmail: info.normalized,
      domain: info.domain,
      mxHosts: [],
      riskScore: 95,
    };
  }

  const tld = info.domain.split('.').pop() || '';
  const testDomainsAllowed =
    process.env.NODE_ENV !== 'production' || process.env.ALLOW_TEST_ACCOUNTS === 'true';
  const isPredefinedTestDomain =
    testDomainsAllowed && (info.domain === 'genuis-seo.test' || info.domain === 'test.local');
  if (!isPredefinedTestDomain && (tld.length < 2 || /^\d+$/.test(tld) || ['local', 'localhost', 'internal', 'invalid', 'test'].includes(tld))) {
    return {
      valid: false,
      code: 'syntax_invalid',
      messageFr: 'Nom de domaine réservé ou invalide.',
      messageEn: 'Reserved or invalid domain name.',
      canonicalEmail: info.canonical,
      normalizedEmail: info.normalized,
      domain: info.domain,
      mxHosts: [],
      riskScore: 95,
    };
  }

  // 2. Typo / spoofed domain protection
  if (COMMON_DOMAIN_TYPOS[info.domain]) {
    const fixed = `${info.localPart}@${COMMON_DOMAIN_TYPOS[info.domain]}`;
    return {
      valid: false,
      code: 'domain_typo',
      messageFr: `Faute de frappe probable détectée (${info.domain}). Vouliez-vous dire ${fixed} ?`,
      messageEn: `Likely domain typo (${info.domain}). Did you mean ${fixed}?`,
      suggestedEmail: fixed,
      canonicalEmail: info.canonical,
      normalizedEmail: info.normalized,
      domain: info.domain,
      mxHosts: [],
      riskScore: 70,
    };
  }

  // 3. Disposable / burner / relay domain shield
  if (isDisposableEmailDomain(info.domain, extraBlockedDomains)) {
    return {
      valid: false,
      code: 'disposable_domain',
      messageFr: 'Les adresses e-mail jetables, temporaires ou anonymisées sont bloquées par notre sécurité.',
      messageEn: 'Disposable, temporary, or anonymous relay emails are blocked.',
      canonicalEmail: info.canonical,
      normalizedEmail: info.normalized,
      domain: info.domain,
      mxHosts: [],
      riskScore: 100,
    };
  }

  // 4. Generic / automated role addresses blocked on sign-up
  if (!allowRoleAddress && BLOCKED_ROLE_LOCAL_PARTS.has(info.localPart.split('+')[0])) {
    return {
      valid: false,
      code: 'role_address_blocked',
      messageFr: 'Utilisez une adresse nominative ou professionnelle réelle (adresses génériques refusées).',
      messageEn: 'Please use a personal or company inbox (system role addresses are blocked).',
      canonicalEmail: info.canonical,
      normalizedEmail: info.normalized,
      domain: info.domain,
      mxHosts: [],
      riskScore: 85,
    };
  }

  // 5. Real DNS MX / Null-MX / private-IP guard
  let mxHosts: string[] = [];
  if (checkMx && !isPredefinedTestDomain) {
    const mx = await verifyDomainMxHealth(info.domain);
    mxHosts = mx.mxHosts;
    if (!mx.ok) {
      const code =
        mx.reason === 'null_mx_domain'
          ? 'null_mx_domain'
          : mx.reason === 'mx_private_ip'
            ? 'mx_private_ip'
            : mx.reason === 'disposable_mx_relay'
              ? 'disposable_mx_relay'
              : 'mx_missing_or_unreachable';
      return {
        valid: false,
        code,
        messageFr:
          code === 'disposable_mx_relay'
            ? 'Cette adresse provient d’un service temporaire non autorisé.'
            : 'Cette adresse e-mail ne semble pas pouvoir recevoir de messages. Vérifiez le domaine saisi.',
        messageEn:
          code === 'disposable_mx_relay'
            ? 'This address uses a blocked temporary email provider.'
            : 'This email address cannot receive messages. Please check the domain.',
        canonicalEmail: info.canonical,
        normalizedEmail: info.normalized,
        domain: info.domain,
        mxHosts,
        riskScore: 95,
      };
    }
  }

  return {
    valid: true,
    code: 'ok',
    messageFr: 'Adresse e-mail valide et prête à recevoir votre code.',
    messageEn: 'Valid email address ready to receive your code.',
    canonicalEmail: info.canonical,
    normalizedEmail: info.normalized,
    domain: info.domain,
    mxHosts,
    riskScore: info.hasSubAddress ? 20 : 5,
  };
}

export interface PasswordPolicyOptions {
  minLength?: number;
  minClasses?: number;
  blockCommonWeak?: boolean;
  blockEmailSubstring?: boolean;
}

export function validatePasswordStrength(
  password: string,
  email?: string,
  policy?: PasswordPolicyOptions
): { valid: boolean; score: number; reasonFr?: string; reasonEn?: string } {
  const minLen = Math.max(8, Math.min(24, Math.floor(policy?.minLength ?? 8)));
  const minClasses = Math.max(2, Math.min(4, Math.floor(policy?.minClasses ?? 3)));
  const blockWeak = policy?.blockCommonWeak !== false;
  const blockEmail = policy?.blockEmailSubstring !== false;

  const pwd = String(password || '');
  if (pwd.length < minLen || pwd.length > 128) {
    return {
      valid: false,
      score: 1,
      reasonFr: `Le mot de passe doit contenir entre ${minLen} et 128 caractères.`,
      reasonEn: `Password must be between ${minLen} and 128 characters.`,
    };
  }
  const lower = pwd.toLowerCase();
  if (blockWeak && COMMON_WEAK_PASSWORDS.has(lower)) {
    return {
      valid: false,
      score: 1,
      reasonFr: 'Ce mot de passe est trop courant et facilement piratable.',
      reasonEn: 'This password is too common and easily guessed.',
    };
  }
  if (blockEmail && email) {
    const local = email.split('@')[0]?.toLowerCase() || '';
    if (local.length >= 4 && lower.includes(local)) {
      return {
        valid: false,
        score: 1,
        reasonFr: 'Le mot de passe ne doit pas contenir votre adresse e-mail.',
        reasonEn: 'Password must not contain your email address.',
      };
    }
  }

  let classes = 0;
  if (/[a-z]/.test(pwd)) classes++;
  if (/[A-Z]/.test(pwd)) classes++;
  if (/\d/.test(pwd)) classes++;
  if (/[^a-zA-Z0-9]/.test(pwd)) classes++;

  const score = Math.min(4, classes + (pwd.length >= 12 ? 1 : 0) - 1);
  if (classes < minClasses) {
    return {
      valid: false,
      score: Math.max(1, score),
      reasonFr: `Incluez au moins ${minClasses} types parmi : majuscules, minuscules, chiffres et caractères spéciaux.`,
      reasonEn: `Include at least ${minClasses} of: uppercase, lowercase, numbers, and special characters.`,
    };
  }
  return { valid: true, score: Math.max(3, score) };
}
