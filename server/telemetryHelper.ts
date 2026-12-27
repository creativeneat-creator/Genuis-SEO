import crypto from 'crypto';

export type TrafficKind = 'human' | 'bot_search' | 'bot_ai' | 'bot_social' | 'bot_suspect';

export interface ParsedClientSignals {
  browser: string;
  os: string;
  deviceType: 'mobile' | 'tablet' | 'desktop';
  deviceModel: string;
  trafficKind: TrafficKind;
  botName?: string;
}

const AI_BOT_PATTERNS: Array<[RegExp, string]> = [
  [/gptbot/i, 'GPTBot'],
  [/oai-searchbot/i, 'OAI-SearchBot'],
  [/chatgpt-user/i, 'ChatGPT-User'],
  [/claudebot|claude-web|anthropic-ai/i, 'ClaudeBot'],
  [/perplexitybot|perplexity/i, 'PerplexityBot'],
  [/google-extended/i, 'Google-Extended'],
  [/ccbot/i, 'CCBot'],
  [/bytespider/i, 'Bytespider'],
  [/cohere-ai/i, 'CohereBot'],
];

const SEARCH_BOT_PATTERNS: Array<[RegExp, string]> = [
  [/googlebot|google-inspectiontool|adsbot-google/i, 'Googlebot'],
  [/bingbot|msnbot|adidxbot/i, 'Bingbot'],
  [/yandexbot|yandeximages/i, 'YandexBot'],
  [/duckduckbot/i, 'DuckDuckBot'],
  [/applebot/i, 'Applebot'],
  [/baiduspider/i, 'Baiduspider'],
  [/slurp/i, 'Yahoo Slurp'],
];

const SOCIAL_BOT_PATTERNS: Array<[RegExp, string]> = [
  [/whatsapp/i, 'WhatsApp Preview'],
  [/facebookexternalhit|facebot|meta-externalagent/i, 'Meta / Facebook'],
  [/twitterbot/i, 'X / Twitter'],
  [/linkedinbot/i, 'LinkedIn'],
  [/telegrambot/i, 'Telegram'],
  [/slackbot/i, 'Slack'],
  [/discordbot/i, 'Discord'],
  [/pinterest/i, 'Pinterest'],
];

const SUSPECT_BOT_PATTERNS: Array<[RegExp, string]> = [
  [/headlesschrome/i, 'HeadlessChrome'],
  [/playwright/i, 'Playwright'],
  [/puppeteer/i, 'Puppeteer'],
  [/selenium|webdriver/i, 'Selenium'],
  [/phantomjs/i, 'PhantomJS'],
  [/curl\//i, 'cURL'],
  [/python-requests|python-urllib|httpx|aiohttp/i, 'Python Script'],
  [/go-http-client/i, 'Go HTTP'],
  [/ahrefsbot|semrushbot|mj12bot|dotbot|screaming frog/i, 'SEO Crawler'],
  [/wget\//i, 'Wget'],
];

function cleanHeader(raw?: string | string[]): string {
  if (Array.isArray(raw)) return raw.join(', ').trim();
  return String(raw || '').trim();
}

export function parseUserAgentAndHints(input: {
  userAgent?: string | string[];
  secChUa?: string | string[];
  secChUaPlatform?: string | string[];
  secChUaMobile?: string | string[];
  reportedDeviceType?: string;
  isWebdriver?: boolean;
}): ParsedClientSignals {
  const ua = cleanHeader(input.userAgent);
  const uaLower = ua.toLowerCase();
  const chUa = cleanHeader(input.secChUa);
  const chPlatform = cleanHeader(input.secChUaPlatform).replace(/^"|"$/g, '');
  const chMobile = cleanHeader(input.secChUaMobile);

  let trafficKind: TrafficKind = 'human';
  let botName: string | undefined;

  for (const [rx, label] of AI_BOT_PATTERNS) {
    if (rx.test(ua)) {
      trafficKind = 'bot_ai';
      botName = label;
      break;
    }
  }
  if (!botName) {
    for (const [rx, label] of SEARCH_BOT_PATTERNS) {
      if (rx.test(ua)) {
        trafficKind = 'bot_search';
        botName = label;
        break;
      }
    }
  }
  if (!botName) {
    for (const [rx, label] of SOCIAL_BOT_PATTERNS) {
      if (rx.test(ua)) {
        trafficKind = 'bot_social';
        botName = label;
        break;
      }
    }
  }
  if (!botName) {
    for (const [rx, label] of SUSPECT_BOT_PATTERNS) {
      if (rx.test(ua)) {
        trafficKind = 'bot_suspect';
        botName = label;
        break;
      }
    }
  }
  if (!botName && input.isWebdriver) {
    trafficKind = 'bot_suspect';
    botName = 'WebDriver / Automatisé';
  }

  // Browser detection (order matters: Opera/Edge/Samsung before Chrome/Safari)
  let browser = 'Inconnu';
  if (botName) {
    browser = botName;
  } else if (/opr\/|opera|opios/i.test(ua) || /opera/i.test(chUa)) {
    browser = 'Opera';
  } else if (/edg\/|edga\/|edgios/i.test(ua) || /microsoft edge/i.test(chUa)) {
    browser = 'Edge';
  } else if (/samsungbrowser/i.test(ua)) {
    browser = 'Samsung Internet';
  } else if (/ucbrowser/i.test(ua)) {
    browser = 'UC Browser';
  } else if (/firefox\/|fxios/i.test(ua) || /firefox/i.test(chUa)) {
    browser = 'Firefox';
  } else if (/brave/i.test(chUa)) {
    browser = 'Brave';
  } else if (/crios|chrome\//i.test(ua) || /google chrome/i.test(chUa)) {
    browser = 'Chrome';
  } else if (/safari\//i.test(ua) && !/chrome|chromium|android/i.test(ua)) {
    browser = 'Safari';
  } else if (/chromium/i.test(ua) || /chromium/i.test(chUa)) {
    browser = 'Chromium';
  }

  // OS detection
  let os = 'Inconnu';
  if (/android/i.test(ua) || /android/i.test(chPlatform)) {
    os = 'Android';
  } else if (/iphone|ipad|ipod/i.test(ua) || /^ios$/i.test(chPlatform)) {
    os = /ipad/i.test(ua) ? 'iPadOS' : 'iOS';
  } else if (/windows/i.test(ua) || /windows/i.test(chPlatform)) {
    os = 'Windows';
  } else if (/mac os x|macintosh/i.test(ua) || /macos/i.test(chPlatform)) {
    os = 'macOS';
  } else if (/cros/i.test(ua) || /chrome os/i.test(chPlatform)) {
    os = 'ChromeOS';
  } else if (/linux/i.test(ua) || /linux/i.test(chPlatform)) {
    os = 'Linux';
  }

  // Device type
  let deviceType: 'mobile' | 'tablet' | 'desktop' = 'desktop';
  if (input.reportedDeviceType === 'mobile' || input.reportedDeviceType === 'tablet' || input.reportedDeviceType === 'desktop') {
    deviceType = input.reportedDeviceType;
  } else if (/ipad|tablet|playbook|silk/i.test(ua)) {
    deviceType = 'tablet';
  } else if (chMobile === '?1' || /mobile|iphone|ipod|android.*mobile/i.test(ua)) {
    deviceType = 'mobile';
  }

  // Coarse non-PII device family/model
  let deviceModel = deviceType === 'mobile' ? 'Smartphone' : deviceType === 'tablet' ? 'Tablette' : 'Ordinateur';
  if (/iphone/i.test(ua)) deviceModel = 'iPhone';
  else if (/ipad/i.test(ua)) deviceModel = 'iPad';
  else if (/sm-[a-z0-9]+|samsung/i.test(ua)) deviceModel = 'Samsung Galaxy';
  else if (/pixel\s?\d?/i.test(ua)) deviceModel = 'Google Pixel';
  else if (/tecno/i.test(ua)) deviceModel = 'Tecno';
  else if (/infinix/i.test(ua)) deviceModel = 'Infinix';
  else if (/redmi|xiaomi|poco/i.test(ua)) deviceModel = 'Xiaomi / Redmi';
  else if (/huawei|honor/i.test(ua)) deviceModel = 'Huawei / Honor';
  else if (/macintosh/i.test(ua)) deviceModel = 'Mac';
  else if (/windows/i.test(uaLower)) deviceModel = 'PC Windows';
  else if (os === 'Linux' && deviceType === 'desktop') deviceModel = 'PC Linux';

  return {
    browser,
    os,
    deviceType,
    deviceModel,
    trafficKind,
    botName,
  };
}

/**
 * Generates a daily-rotating anonymous 12-char hash.
 * Raw IP is NEVER stored or returned anywhere.
 */
export function computeDailyFingerprintHash(params: {
  ip?: string;
  userAgent?: string;
  browserLang?: string;
  timezone?: string;
  siteId: string;
}): string {
  const day = new Date().toISOString().slice(0, 10);
  const secretSalt = process.env.TRACKER_HASH_SALT || process.env.SESSION_SECRET || 'genuis_daily_salt_v1';
  const material = [
    secretSalt,
    day,
    params.siteId,
    (params.ip || 'no_ip').trim(),
    (params.userAgent || '').slice(0, 180),
    (params.browserLang || '').slice(0, 16),
    (params.timezone || '').slice(0, 48),
  ].join('|');
  return crypto.createHash('sha256').update(material).digest('hex').slice(0, 12);
}

export function extractCountryHeader(headers: Record<string, string | string[] | undefined>): string | undefined {
  const candidates = [
    headers['cf-ipcountry'],
    headers['x-vercel-ip-country'],
    headers['x-appengine-country'],
    headers['x-country-code'],
  ];
  for (const c of candidates) {
    const val = cleanHeader(c).toUpperCase();
    if (/^[A-Z]{2}$/.test(val) && val !== 'XX' && val !== 'ZZ') {
      return val;
    }
  }
  return undefined;
}
