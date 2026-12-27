import crypto from 'crypto';
import zlib from 'zlib';
import JSZip from 'jszip';

export type ExtensionBrowserTarget = 'chromium' | 'firefox';

export const EXTENSION_VERSION = '1.1.0';
export const EXTENSION_RELEASED_AT = '2026-12-26';

function sanitizeBaseUrl(url: string): string {
  const cleaned = String(url || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\//i.test(cleaned)) return cleaned;
  return 'http://localhost:3000';
}

function makeSvgIcon(size: number): string {
  const rx = Math.round(size * 0.22);
  const strokeW = Math.max(2, Math.round(size * 0.09));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0d9488"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
  </defs>
  <rect width="${size}" height="${size}" rx="${rx}" fill="url(#g)"/>
  <circle cx="${size * 0.44}" cy="${size * 0.44}" r="${size * 0.22}" fill="none" stroke="#ffffff" stroke-width="${strokeW}"/>
  <line x1="${size * 0.6}" y1="${size * 0.6}" x2="${size * 0.78}" y2="${size * 0.78}" stroke="#2dd4bf" stroke-width="${strokeW}" stroke-linecap="round"/>
</svg>`;
}

// Generates a minimal valid solid-color RGBA PNG buffer so Chrome/Edge/Firefox accept icons cleanly without external assets
function makePngIcon(size: number): Buffer {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const cx = size * 0.44;
  const cy = size * 0.44;
  const rOuter = size * 0.25;
  const rInner = size * 0.16;
  const corner = size * 0.22;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;
      // Rounded rect mask
      const dx = Math.max(corner - x, 0, x - (size - 1 - corner));
      const dy = Math.max(corner - y, 0, y - (size - 1 - corner));
      if (dx * dx + dy * dy > corner * corner) {
        raw[idx] = 0;
        raw[idx + 1] = 0;
        raw[idx + 2] = 0;
        raw[idx + 3] = 0;
        continue;
      }
      // Teal -> slate gradient background
      const t = (x + y) / (2 * Math.max(1, size - 1));
      let r = Math.round(13 * (1 - t) + 15 * t);
      let g = Math.round(148 * (1 - t) + 23 * t);
      let b = Math.round(136 * (1 - t) + 42 * t);

      // Magnifying glass ring
      const dist = Math.hypot(x - cx, y - cy);
      if (dist >= rInner && dist <= rOuter) {
        r = 255;
        g = 255;
        b = 255;
      }
      // Magnifying glass handle
      const lx = x - size * 0.6;
      const ly = y - size * 0.6;
      const proj = (lx + ly) / 2;
      const perp = Math.abs(lx - ly) / Math.SQRT2;
      if (proj >= -size * 0.02 && proj <= size * 0.22 && perp <= Math.max(1.2, size * 0.055)) {
        r = 45;
        g = 212;
        b = 191;
      }
      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = 255;
    }
  }

  function crc32(buf: Buffer): number {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      crc ^= buf[i];
      for (let k = 0; k < 8; k++) {
        crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function chunk(type: string, data: Buffer): Buffer {
    const typeBuf = Buffer.from(type, 'ascii');
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([signature, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

export async function generateBrowserExtensionZip(params: {
  appUrl: string;
  browser?: ExtensionBrowserTarget;
  userEmail?: string;
}): Promise<Buffer> {
  const browserTarget: ExtensionBrowserTarget = params.browser === 'firefox' ? 'firefox' : 'chromium';
  const safeAppUrl = sanitizeBaseUrl(params.appUrl);
  const safeEmail = String(params.userEmail || '').trim().slice(0, 120);

  const zip = new JSZip();

  const manifestBase: Record<string, unknown> = {
    manifest_version: 3,
    name: 'Genuis SEO — Audit Express & Studio Vidéo',
    version: EXTENSION_VERSION,
    description:
      'Audit SEO instantané en 1 clic sur n’importe quelle page web, aperçu Google & réseaux, détection de langue et mode Studio Vidéo.',
    permissions: ['activeTab', 'storage', 'scripting'],
    host_permissions: [`${safeAppUrl}/*`],
    action: {
      default_popup: 'popup.html',
      default_title: 'Genuis SEO Audit',
      default_icon: {
        '16': 'icons/icon16.png',
        '48': 'icons/icon48.png',
        '128': 'icons/icon128.png',
      },
    },
    icons: {
      '16': 'icons/icon16.png',
      '48': 'icons/icon48.png',
      '128': 'icons/icon128.png',
    },
    options_ui: {
      page: 'options.html',
      open_in_tab: false,
    },
  };

  if (browserTarget === 'firefox') {
    manifestBase.background = { scripts: ['background.js'] };
    manifestBase.browser_specific_settings = {
      gecko: {
        id: 'genuis-seo@genuisbox.local',
        strict_min_version: '109.0',
      },
    };
  } else {
    manifestBase.background = { service_worker: 'background.js' };
  }

  const configJs = `// Configuration générée automatiquement par Genuis SEO
window.GSEO_CONFIG = {
  appUrl: ${JSON.stringify(safeAppUrl)},
  version: ${JSON.stringify(EXTENSION_VERSION)},
  targetBuild: ${JSON.stringify(browserTarget)},
  linkedEmail: ${JSON.stringify(safeEmail)}
};
`;

  const backgroundJs = `const GSEO_APP_URL = ${JSON.stringify(safeAppUrl)};
const GSEO_VERSION = ${JSON.stringify(EXTENSION_VERSION)};
const GSEO_BUILD = ${JSON.stringify(browserTarget)};
const api = typeof browser !== 'undefined' ? browser : chrome;

function detectBrowserName() {
  const ua = (typeof navigator !== 'undefined' && navigator.userAgent) ? navigator.userAgent : '';
  if (/Edg\\//i.test(ua)) return 'edge';
  if (/OPR\\/|Opera/i.test(ua)) return 'opera';
  if (/Firefox\\//i.test(ua)) return 'firefox';
  if (/Safari\\//i.test(ua) && !/Chrome\\//i.test(ua)) return 'safari';
  if (/Brave/i.test(ua) || (typeof navigator !== 'undefined' && navigator.brave)) return 'brave';
  if (/Chrome\\//i.test(ua)) return 'chrome';
  return GSEO_BUILD === 'firefox' ? 'firefox' : 'other';
}

function makeInstanceId() {
  const arr = new Uint8Array(10);
  crypto.getRandomValues(arr);
  return 'ext_' + Array.from(arr, b => b.toString(16).padStart(2, '0')).join('');
}

function getOrCreateMeta(cb) {
  api.storage.local.get(['gseo_instance_id', 'gseo_email'], (res) => {
    const instanceId = res.gseo_instance_id || makeInstanceId();
    const browserName = detectBrowserName();
    const linkedEmail = res.gseo_email || ${JSON.stringify(safeEmail)} || '';
    if (!res.gseo_instance_id) {
      api.storage.local.set({ gseo_instance_id: instanceId, gseo_email: linkedEmail });
    }
    cb({ instanceId, browserName, linkedEmail });
  });
}

function configureUninstallUrl(meta) {
  try {
    const u = new URL(GSEO_APP_URL + '/?page=extension-feedback');
    u.searchParams.set('extId', meta.instanceId);
    u.searchParams.set('browser', meta.browserName);
    u.searchParams.set('v', GSEO_VERSION);
    if (meta.linkedEmail) u.searchParams.set('email', meta.linkedEmail);
    if (api.runtime && api.runtime.setUninstallURL) {
      api.runtime.setUninstallURL(u.toString());
    }
  } catch (_) {}
}

function sendLifecycle(payload) {
  fetch(GSEO_APP_URL + '/api/telemetry/lifecycle', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  }).catch(() => {});
}

api.runtime.onInstalled.addListener((details) => {
  getOrCreateMeta((meta) => {
    configureUninstallUrl(meta);
    if (details.reason === 'install') {
      api.storage.local.set({ gseo_show_activate_feedback: true });
      sendLifecycle({
        product: 'browser_extension',
        eventType: 'install',
        instanceId: meta.instanceId,
        userEmail: meta.linkedEmail || undefined,
        browser: meta.browserName,
        pluginVersion: GSEO_VERSION,
        source: 'browser_ext',
        actionName: 'extension_installed'
      });
    } else if (details.reason === 'update') {
      sendLifecycle({
        product: 'browser_extension',
        eventType: 'update',
        instanceId: meta.instanceId,
        userEmail: meta.linkedEmail || undefined,
        browser: meta.browserName,
        pluginVersion: GSEO_VERSION,
        source: 'browser_ext',
        actionName: 'extension_updated'
      });
    }
  });
});

if (api.runtime.onStartup) {
  api.runtime.onStartup.addListener(() => {
    getOrCreateMeta(configureUninstallUrl);
  });
}
`;

  const popupHtml = `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Genuis SEO</title>
  <link rel="stylesheet" href="popup.css" />
</head>
<body>
  <div class="gseo-app">
    <header class="gseo-header">
      <div class="gseo-brand">
        <img src="icons/icon48.png" alt="Genuis SEO" width="26" height="26" class="gseo-logo" />
        <div>
          <div class="gseo-title">Genuis SEO</div>
          <div class="gseo-sub" id="gseo-host">Analyse en direct</div>
        </div>
      </div>
      <div class="gseo-header-actions">
        <select id="gseo-lang" aria-label="Langue du rapport" class="gseo-select-sm">
          <option value="fr">FR</option>
          <option value="en">EN</option>
          <option value="es">ES</option>
          <option value="pt">PT</option>
          <option value="ar">AR</option>
        </select>
        <button id="gseo-refresh" class="gseo-icon-btn" title="Réanalyser">↻</button>
      </div>
    </header>

    <section id="gseo-activate-card" class="gseo-feedback-card" hidden>
      <div class="gseo-fb-head">
        <strong>Bienvenue ! Pourquoi installez-vous Genuis SEO ?</strong>
        <button id="gseo-fb-skip" class="gseo-link-btn">Passer</button>
      </div>
      <p class="gseo-muted">Facultatif — nous aide à améliorer l’extension.</p>
      <div class="gseo-reason-list">
        <label><input type="radio" name="gseo_reason" value="optimize_site" /> Optimiser mon site / blog</label>
        <label><input type="radio" name="gseo_reason" value="local_business" /> SEO d’un commerce local</label>
        <label><input type="radio" name="gseo_reason" value="agency_clients" /> Suivre mes clients (Agence)</label>
        <label><input type="radio" name="gseo_reason" value="youtube_video" /> Analyser mes vidéos YouTube</label>
        <label><input type="radio" name="gseo_reason" value="replace_tool" /> Remplacer mon outil actuel</label>
        <label><input type="radio" name="gseo_reason" value="just_testing" /> Juste tester / découvrir</label>
        <label><input type="radio" name="gseo_reason" value="other" /> Autre</label>
      </div>
      <textarea id="gseo-fb-text" rows="2" placeholder="Précisez si vous le souhaitez (facultatif)…"></textarea>
      <button id="gseo-fb-send" class="gseo-btn-primary">Envoyer</button>
    </section>

    <nav class="gseo-tabs" role="tablist">
      <button class="gseo-tab active" data-tab="overview">Résumé</button>
      <button class="gseo-tab" data-tab="structure">Structure</button>
      <button class="gseo-tab" data-tab="links">Liens</button>
      <button class="gseo-tab" data-tab="preview">Aperçu</button>
    </nav>

    <main id="gseo-content" class="gseo-content">
      <div id="gseo-loading" class="gseo-loading">Analyse de la page active…</div>
      <div id="gseo-error" class="gseo-error" hidden></div>

      <div id="tab-overview" class="gseo-pane" hidden>
        <div class="gseo-score-card">
          <div class="gseo-score-ring" id="gseo-score-ring">
            <span id="gseo-score-val">—</span>
          </div>
          <div class="gseo-score-info">
            <div class="gseo-badge-row">
              <span id="gseo-kind-badge" class="gseo-badge">Site web</span>
              <span id="gseo-page-lang" class="gseo-badge subtle">—</span>
            </div>
            <div id="gseo-score-label" class="gseo-score-label">Score SEO Express</div>
            <div id="gseo-speed-label" class="gseo-muted">Temps : —</div>
          </div>
        </div>
        <div id="gseo-checks" class="gseo-checks"></div>
      </div>

      <div id="tab-structure" class="gseo-pane" hidden>
        <div class="gseo-kpi-grid" id="gseo-headings-grid"></div>
        <div class="gseo-box">
          <div class="gseo-box-title">Données structurées &amp; Social</div>
          <div id="gseo-meta-details" class="gseo-detail-list"></div>
        </div>
      </div>

      <div id="tab-links" class="gseo-pane" hidden>
        <div class="gseo-kpi-grid" id="gseo-links-grid"></div>
        <div class="gseo-box">
          <div class="gseo-box-title">Images &amp; accessibilité</div>
          <div id="gseo-images-details" class="gseo-detail-list"></div>
        </div>
      </div>

      <div id="tab-preview" class="gseo-pane" hidden>
        <div class="gseo-serp-card">
          <div class="gseo-serp-url" id="gseo-serp-url">—</div>
          <div class="gseo-serp-title" id="gseo-serp-title">—</div>
          <div class="gseo-serp-desc" id="gseo-serp-desc">—</div>
        </div>
        <div id="gseo-yt-box" class="gseo-box" hidden>
          <div class="gseo-box-title">Studio Vidéo YouTube détecté</div>
          <p id="gseo-yt-info" class="gseo-muted"></p>
        </div>
      </div>
    </main>

    <div class="gseo-xray-bar">
      <button id="gseo-xray-toggle" class="gseo-xray-btn" type="button">
        <span class="gseo-xray-dot"></span>
        <span id="gseo-xray-toggle-label">Activer Rayons X sur la page</span>
      </button>
      <button id="gseo-xray-sync" class="gseo-xray-sync" type="button" title="Capturer l’écran et envoyer les coordonnées vers Genuis SEO">
        Sync
      </button>
    </div>
    <div id="gseo-xray-status" class="gseo-xray-status" hidden></div>

    <footer class="gseo-footer">
      <button id="gseo-open-saas" class="gseo-btn-primary">Ouvrir l’audit complet</button>
      <button id="gseo-copy-json" class="gseo-btn-ghost">Copier JSON</button>
    </footer>
  </div>
  <script src="config.js"></script>
  <script src="popup.js"></script>
</body>
</html>`;

  const popupCss = `:root {
  color-scheme: light dark;
  --bg: #f8fafc;
  --card: #ffffff;
  --text: #0f172a;
  --muted: #64748b;
  --border: #e2e8f0;
  --accent: #0d9488;
  --accent-dark: #0f766e;
  --ok: #059669;
  --warn: #d97706;
  --bad: #e11d48;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #0b0f19;
    --card: #0f1623;
    --text: #f1f5f9;
    --muted: #94a3b8;
    --border: #1e293b;
  }
}
* { box-sizing: border-box; }
body {
  margin: 0;
  width: 390px;
  max-width: 100vw;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background: var(--bg);
  color: var(--text);
  font-size: 13px;
}
.gseo-app { display: flex; flex-direction: column; min-height: 460px; max-height: 590px; }
.gseo-header {
  display: flex; align-items: center; justify-content: space-between;
  padding: 12px 14px; background: var(--card); border-bottom: 1px solid var(--border);
}
.gseo-brand { display: flex; align-items: center; gap: 9px; min-width: 0; }
.gseo-logo { border-radius: 7px; flex-shrink: 0; }
.gseo-title { font-weight: 700; font-size: 13.5px; line-height: 1.2; }
.gseo-sub { font-size: 11px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 185px; }
.gseo-header-actions { display: flex; align-items: center; gap: 6px; }
.gseo-select-sm {
  border: 1px solid var(--border); background: var(--bg); color: var(--text);
  border-radius: 8px; padding: 4px 6px; font-size: 11px; font-weight: 600;
}
.gseo-icon-btn {
  border: 1px solid var(--border); background: var(--bg); color: var(--text);
  border-radius: 8px; width: 28px; height: 28px; cursor: pointer; font-size: 14px;
}
.gseo-feedback-card {
  margin: 10px 12px 0; padding: 10px 12px; border-radius: 12px;
  background: var(--card); border: 1px solid var(--accent);
}
.gseo-fb-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; }
.gseo-link-btn { background: none; border: none; color: var(--muted); font-size: 11px; cursor: pointer; text-decoration: underline; }
.gseo-reason-list { display: grid; grid-template-columns: 1fr; gap: 4px; margin: 6px 0; font-size: 11.5px; }
.gseo-reason-list label { display: flex; align-items: center; gap: 6px; cursor: pointer; }
.gseo-feedback-card textarea {
  width: 100%; border: 1px solid var(--border); border-radius: 8px; padding: 6px 8px;
  font-size: 11.5px; background: var(--bg); color: var(--text); margin-bottom: 6px; resize: vertical;
}
.gseo-tabs {
  display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px;
  padding: 8px 12px 0;
}
.gseo-tab {
  border: 1px solid transparent; background: transparent; color: var(--muted);
  padding: 7px 6px; border-radius: 9px; font-size: 11.5px; font-weight: 600; cursor: pointer;
}
.gseo-tab.active { background: var(--card); color: var(--accent); border-color: var(--border); }
.gseo-content { flex: 1; overflow-y: auto; padding: 10px 12px; display: flex; flex-direction: column; gap: 10px; }
.gseo-loading, .gseo-error {
  padding: 16px; text-align: center; border-radius: 12px; background: var(--card); border: 1px solid var(--border);
}
.gseo-error { color: var(--bad); }
.gseo-score-card {
  display: flex; align-items: center; gap: 12px; padding: 12px;
  background: var(--card); border: 1px solid var(--border); border-radius: 12px; margin-bottom: 8px;
}
.gseo-score-ring {
  width: 58px; height: 58px; border-radius: 50%; border: 5px solid var(--accent);
  display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 18px; flex-shrink: 0;
}
.gseo-badge-row { display: flex; gap: 5px; flex-wrap: wrap; margin-bottom: 3px; }
.gseo-badge {
  font-size: 10px; font-weight: 700; padding: 2px 7px; border-radius: 99px;
  background: rgba(13, 148, 136, 0.14); color: var(--accent);
}
.gseo-badge.subtle { background: var(--bg); color: var(--muted); border: 1px solid var(--border); }
.gseo-score-label { font-weight: 700; font-size: 13px; }
.gseo-muted { font-size: 11px; color: var(--muted); margin: 2px 0 0; }
.gseo-checks { display: flex; flex-direction: column; gap: 6px; }
.gseo-check-row {
  display: flex; align-items: flex-start; justify-content: space-between; gap: 8px;
  padding: 8px 10px; border-radius: 10px; background: var(--card); border: 1px solid var(--border);
}
.gseo-check-title { font-weight: 600; font-size: 12px; }
.gseo-check-desc { font-size: 11px; color: var(--muted); margin-top: 2px; word-break: break-word; }
.gseo-pill { font-size: 10.5px; font-weight: 700; white-space: nowrap; }
.gseo-pill.ok { color: var(--ok); }
.gseo-pill.warn { color: var(--warn); }
.gseo-pill.bad { color: var(--bad); }
.gseo-kpi-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-bottom: 8px; }
.gseo-kpi {
  background: var(--card); border: 1px solid var(--border); border-radius: 10px;
  padding: 8px; text-align: center;
}
.gseo-kpi-num { font-size: 17px; font-weight: 800; }
.gseo-kpi-lbl { font-size: 10.5px; color: var(--muted); }
.gseo-box { background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 10px 12px; }
.gseo-box-title { font-weight: 700; font-size: 12px; margin-bottom: 6px; }
.gseo-detail-list { display: flex; flex-direction: column; gap: 5px; font-size: 11.5px; }
.gseo-detail-row { display: flex; justify-content: space-between; gap: 8px; }
.gseo-detail-row span:first-child { color: var(--muted); }
.gseo-serp-card {
  background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 12px; margin-bottom: 8px;
}
.gseo-serp-url { font-size: 11px; color: var(--ok); word-break: break-all; }
.gseo-serp-title { font-size: 14px; font-weight: 700; color: #2563eb; margin: 3px 0; }
.gseo-serp-desc { font-size: 11.5px; color: var(--muted); line-height: 1.4; }
.gseo-footer {
  display: flex; gap: 8px; padding: 10px 12px; background: var(--card); border-top: 1px solid var(--border);
}
.gseo-btn-primary {
  flex: 1; border: none; border-radius: 10px; background: var(--accent); color: #fff;
  padding: 9px 12px; font-weight: 700; font-size: 12px; cursor: pointer;
}
.gseo-btn-primary:hover { background: var(--accent-dark); }
.gseo-btn-ghost {
  border: 1px solid var(--border); border-radius: 10px; background: var(--bg); color: var(--text);
  padding: 9px 11px; font-weight: 600; font-size: 12px; cursor: pointer;
}
.gseo-xray-bar {
  display: flex; gap: 6px; padding: 8px 12px; background: var(--card); border-top: 1px solid var(--border);
}
.gseo-xray-btn {
  flex: 1; display: flex; align-items: center; justify-content: center; gap: 7px;
  border: 1px solid #0d9488; background: rgba(13, 148, 136, 0.08); color: var(--accent);
  border-radius: 9px; padding: 7px 10px; font-size: 11.5px; font-weight: 700; cursor: pointer;
}
.gseo-xray-btn.active { background: #0d9488; color: #fff; }
.gseo-xray-dot {
  width: 7px; height: 7px; border-radius: 50%; background: currentColor; flex-shrink: 0;
}
.gseo-xray-sync {
  border: 1px solid var(--border); background: var(--bg); color: var(--text);
  border-radius: 9px; padding: 7px 10px; font-size: 11px; font-weight: 700; cursor: pointer;
}
.gseo-xray-sync:disabled { opacity: 0.55; cursor: wait; }
.gseo-xray-status {
  padding: 4px 12px 7px; font-size: 11px; color: var(--accent); background: var(--card);
  text-align: center; font-weight: 600;
}`;

  const popupJs = `const api = typeof browser !== 'undefined' ? browser : chrome;
const cfg = window.GSEO_CONFIG || { appUrl: 'http://localhost:3000', version: '1.0.0', targetBuild: 'chromium' };

const LABELS = {
  fr: {
    dir: 'ltr', scoreLabel: 'Score SEO Express', time: 'Temps', website: 'Site web', youtube: 'Vidéo YouTube',
    title: 'Titre', meta: 'Meta Description', h1: 'Balise H1', canonical: 'Canonical',
    robots: 'Indexation', og: 'OpenGraph', schema: 'Schema JSON-LD', images: 'Images alt',
    ok: 'OK', warn: 'À optimiser', bad: 'Critique', copied: 'JSON copié !',
    open: 'Ouvrir l’audit complet', copy: 'Copier JSON'
  },
  en: {
    dir: 'ltr', scoreLabel: 'Express SEO Score', time: 'Load', website: 'Website', youtube: 'YouTube Video',
    title: 'Title', meta: 'Meta Description', h1: 'H1 Tag', canonical: 'Canonical',
    robots: 'Indexing', og: 'OpenGraph', schema: 'Schema JSON-LD', images: 'Image alt',
    ok: 'OK', warn: 'Optimize', bad: 'Critical', copied: 'JSON copied!',
    open: 'Open full audit', copy: 'Copy JSON'
  },
  es: {
    dir: 'ltr', scoreLabel: 'Puntuación SEO', time: 'Carga', website: 'Sitio web', youtube: 'Vídeo YouTube',
    title: 'Título', meta: 'Meta Descripción', h1: 'Etiqueta H1', canonical: 'Canonical',
    robots: 'Indexación', og: 'OpenGraph', schema: 'Schema JSON-LD', images: 'Imágenes alt',
    ok: 'OK', warn: 'Mejorar', bad: 'Crítico', copied: '¡JSON copiado!',
    open: 'Abrir auditoría completa', copy: 'Copiar JSON'
  },
  pt: {
    dir: 'ltr', scoreLabel: 'Pontuação SEO', time: 'Tempo', website: 'Site', youtube: 'Vídeo YouTube',
    title: 'Título', meta: 'Meta Descrição', h1: 'Tag H1', canonical: 'Canonical',
    robots: 'Indexação', og: 'OpenGraph', schema: 'Schema JSON-LD', images: 'Imagens alt',
    ok: 'OK', warn: 'Otimizar', bad: 'Crítico', copied: 'JSON copiado!',
    open: 'Abrir auditoria completa', copy: 'Copiar JSON'
  },
  ar: {
    dir: 'rtl', scoreLabel: 'نتيجة SEO السريعة', time: 'السرعة', website: 'موقع ويب', youtube: 'فيديو يوتيوب',
    title: 'العنوان', meta: 'الوصف التعريفي', h1: 'وسم H1', canonical: 'الرابط الأساسي',
    robots: 'الفهرسة', og: 'OpenGraph', schema: 'Schema JSON-LD', images: 'نصوص alt',
    ok: 'جيد', warn: 'تحسين', bad: 'حرج', copied: 'تم نسخ JSON',
    open: 'فتح التدقيق الكامل', copy: 'نسخ JSON'
  }
};

let lastData = null;
let currentLang = 'fr';
let extMeta = { instanceId: 'ext_local', browserName: cfg.targetBuild || 'chrome', linkedEmail: cfg.linkedEmail || '' };

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function sendTelemetry(eventType, extra) {
  fetch(cfg.appUrl + '/api/telemetry/lifecycle', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(Object.assign({
      product: 'browser_extension',
      eventType,
      instanceId: extMeta.instanceId,
      userEmail: extMeta.linkedEmail || undefined,
      browser: extMeta.browserName,
      pluginVersion: cfg.version,
      source: 'browser_ext'
    }, extra || {}))
  }).catch(() => {});
}

function loadMeta() {
  return new Promise((resolve) => {
    api.storage.local.get(['gseo_instance_id', 'gseo_email', 'gseo_lang', 'gseo_show_activate_feedback'], (res) => {
      if (res.gseo_instance_id) extMeta.instanceId = res.gseo_instance_id;
      if (res.gseo_email) extMeta.linkedEmail = res.gseo_email;
      const ua = navigator.userAgent || '';
      if (/Edg\\//i.test(ua)) extMeta.browserName = 'edge';
      else if (/OPR\\/|Opera/i.test(ua)) extMeta.browserName = 'opera';
      else if (/Firefox\\//i.test(ua)) extMeta.browserName = 'firefox';
      else if (/Chrome\\//i.test(ua)) extMeta.browserName = 'chrome';
      if (res.gseo_lang && LABELS[res.gseo_lang]) {
        currentLang = res.gseo_lang;
        document.getElementById('gseo-lang').value = currentLang;
      }
      if (res.gseo_show_activate_feedback) {
        document.getElementById('gseo-activate-card').hidden = false;
      }
      resolve();
    });
  });
}

function inspectActiveDom() {
  const title = (document.title || '').trim();
  const metaDesc = (document.querySelector('meta[name="description"]')?.getAttribute('content') || '').trim();
  const canonical = (document.querySelector('link[rel="canonical"]')?.getAttribute('href') || '').trim();
  const robots = (document.querySelector('meta[name="robots"]')?.getAttribute('content') || '').trim();
  const ogTitle = (document.querySelector('meta[property="og:title"]')?.getAttribute('content') || '').trim();
  const ogImage = (document.querySelector('meta[property="og:image"]')?.getAttribute('content') || '').trim();
  const langAttr = (document.documentElement.getAttribute('lang') || '').trim();
  const h1Count = document.querySelectorAll('h1').length;
  const h2Count = document.querySelectorAll('h2').length;
  const h3Count = document.querySelectorAll('h3').length;
  const jsonLdScripts = Array.from(document.querySelectorAll('script[type="application/ld+json"]')).length;
  const imgs = Array.from(document.querySelectorAll('img'));
  const missingAlt = imgs.filter(i => !i.getAttribute('alt') || !i.getAttribute('alt').trim()).length;
  const links = Array.from(document.querySelectorAll('a[href]'));
  const host = location.hostname;
  let internal = 0, external = 0, nofollow = 0;
  for (const a of links) {
    try {
      const u = new URL(a.href, location.href);
      if (u.hostname === host) internal++; else if (/^https?:/.test(u.protocol)) external++;
      if ((a.getAttribute('rel') || '').toLowerCase().includes('nofollow')) nofollow++;
    } catch (_) {}
  }
  const textWords = (document.body?.innerText || '').trim().split(/\\s+/).filter(Boolean).length;
  let loadMs = 0;
  try {
    const nav = performance.getEntriesByType('navigation')[0];
    if (nav && nav.loadEventEnd) loadMs = Math.round(nav.loadEventEnd);
    else if (nav && nav.domContentLoadedEventEnd) loadMs = Math.round(nav.domContentLoadedEventEnd);
  } catch (_) {}
  const isYouTube = /(^|\\.)youtube\\.com$/i.test(host) || /(^|\\.)youtu\\.be$/i.test(host);
  return {
    url: location.href,
    host,
    title,
    metaDesc,
    canonical,
    robots,
    ogTitle,
    ogImage,
    langAttr: langAttr || 'non détectée',
    h1Count,
    h2Count,
    h3Count,
    jsonLdScripts,
    totalImages: imgs.length,
    missingAlt,
    internalLinks: internal,
    externalLinks: external,
    nofollowLinks: nofollow,
    wordCount: textWords,
    loadMs,
    isYouTube
  };
}

function computeScore(d) {
  let score = 100;
  const L = LABELS[currentLang] || LABELS.fr;
  const checks = [];
  const push = (label, status, detail, penalty) => {
    if (status === 'warn') score -= Math.round(penalty * 0.5);
    if (status === 'bad') score -= penalty;
    checks.push({ label, status, detail, badge: status === 'ok' ? L.ok : status === 'warn' ? L.warn : L.bad });
  };

  push(L.title, !d.title ? 'bad' : d.title.length >= 25 && d.title.length <= 65 ? 'ok' : 'warn', d.title ? d.title.length + ' car.' : 'Absent', 16);
  push(L.meta, !d.metaDesc ? 'bad' : d.metaDesc.length >= 70 && d.metaDesc.length <= 165 ? 'ok' : 'warn', d.metaDesc ? d.metaDesc.length + ' car.' : 'Absente', 14);
  push(L.h1, d.h1Count === 1 ? 'ok' : d.h1Count === 0 ? 'bad' : 'warn', d.h1Count + ' balise(s)', 14);
  push(L.canonical, d.canonical ? 'ok' : 'warn', d.canonical ? 'Présente' : 'Absente', 10);
  push(L.robots, /noindex/i.test(d.robots) ? 'bad' : 'ok', d.robots || 'index, follow', 15);
  push(L.og, d.ogTitle && d.ogImage ? 'ok' : d.ogTitle || d.ogImage ? 'warn' : 'bad', d.ogImage ? 'Titre + Image' : 'Incomplet', 10);
  push(L.schema, d.jsonLdScripts > 0 ? 'ok' : 'warn', d.jsonLdScripts + ' bloc(s)', 10);
  push(L.images, d.missingAlt === 0 ? 'ok' : d.missingAlt <= 2 ? 'warn' : 'bad', d.missingAlt + '/' + d.totalImages + ' sans alt', 11);

  return { score: Math.max(0, Math.min(100, score)), checks };
}

function render(d) {
  const L = LABELS[currentLang] || LABELS.fr;
  document.documentElement.dir = L.dir;
  document.getElementById('gseo-host').textContent = d.host || 'Page';
  document.getElementById('gseo-open-saas').textContent = L.open;
  document.getElementById('gseo-copy-json').textContent = L.copy;

  const { score, checks } = computeScore(d);
  document.getElementById('gseo-score-val').textContent = score;
  const ring = document.getElementById('gseo-score-ring');
  ring.style.borderColor = score >= 80 ? '#059669' : score >= 55 ? '#d97706' : '#e11d48';
  document.getElementById('gseo-score-label').textContent = L.scoreLabel;
  document.getElementById('gseo-speed-label').textContent = L.time + ' : ' + (d.loadMs ? d.loadMs + ' ms' : 'N/A') + ' · ' + d.wordCount + ' mots';
  document.getElementById('gseo-kind-badge').textContent = d.isYouTube ? L.youtube : L.website;
  document.getElementById('gseo-page-lang').textContent = 'Langue : ' + d.langAttr;

  const checksWrap = document.getElementById('gseo-checks');
  checksWrap.innerHTML = '';
  checks.forEach(c => {
    const row = el('div', 'gseo-check-row');
    const left = el('div');
    left.appendChild(el('div', 'gseo-check-title', c.label));
    left.appendChild(el('div', 'gseo-check-desc', c.detail));
    row.appendChild(left);
    row.appendChild(el('span', 'gseo-pill ' + c.status, c.badge));
    checksWrap.appendChild(row);
  });

  const hGrid = document.getElementById('gseo-headings-grid');
  hGrid.innerHTML = '';
  [['H1', d.h1Count], ['H2', d.h2Count], ['H3', d.h3Count]].forEach(([lbl, num]) => {
    const k = el('div', 'gseo-kpi');
    k.appendChild(el('div', 'gseo-kpi-num', num));
    k.appendChild(el('div', 'gseo-kpi-lbl', lbl));
    hGrid.appendChild(k);
  });

  const metaBox = document.getElementById('gseo-meta-details');
  metaBox.innerHTML = '';
  [
    ['Canonical', d.canonical ? 'OK' : 'Absent'],
    ['Robots', d.robots || 'index, follow'],
    ['OpenGraph Image', d.ogImage ? 'Présente' : 'Absente'],
    ['Schema JSON-LD', d.jsonLdScripts + ' bloc(s)'],
    ['Mots', d.wordCount]
  ].forEach(([k, v]) => {
    const r = el('div', 'gseo-detail-row');
    r.appendChild(el('span', '', k));
    r.appendChild(el('strong', '', v));
    metaBox.appendChild(r);
  });

  const lGrid = document.getElementById('gseo-links-grid');
  lGrid.innerHTML = '';
  [['Internes', d.internalLinks], ['Externes', d.externalLinks], ['Nofollow', d.nofollowLinks]].forEach(([lbl, num]) => {
    const k = el('div', 'gseo-kpi');
    k.appendChild(el('div', 'gseo-kpi-num', num));
    k.appendChild(el('div', 'gseo-kpi-lbl', lbl));
    lGrid.appendChild(k);
  });

  const iBox = document.getElementById('gseo-images-details');
  iBox.innerHTML = '';
  [
    ['Total images', d.totalImages],
    ['Images sans alt', d.missingAlt]
  ].forEach(([k, v]) => {
    const r = el('div', 'gseo-detail-row');
    r.appendChild(el('span', '', k));
    r.appendChild(el('strong', '', v));
    iBox.appendChild(r);
  });

  document.getElementById('gseo-serp-url').textContent = d.url;
  document.getElementById('gseo-serp-title').textContent = d.title || '(Titre manquant)';
  document.getElementById('gseo-serp-desc').textContent = d.metaDesc || '(Meta description absente)';

  const ytBox = document.getElementById('gseo-yt-box');
  if (d.isYouTube) {
    ytBox.hidden = false;
    document.getElementById('gseo-yt-info').textContent =
      'Cliquez sur « Ouvrir l’audit complet » pour lancer le diagnostic Studio Vidéo avancé sur cette page YouTube.';
  } else {
    ytBox.hidden = true;
  }

  document.getElementById('gseo-loading').hidden = true;
  document.getElementById('gseo-error').hidden = true;
  showTab(document.querySelector('.gseo-tab.active')?.dataset.tab || 'overview');
}

function showTab(id) {
  document.querySelectorAll('.gseo-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === id));
  document.querySelectorAll('.gseo-pane').forEach(p => { p.hidden = p.id !== 'tab-' + id; });
}

async function runAudit(trackAction) {
  document.getElementById('gseo-loading').hidden = false;
  document.getElementById('gseo-error').hidden = true;
  document.querySelectorAll('.gseo-pane').forEach(p => { p.hidden = true; });
  try {
    const tabs = await api.tabs.query({ active: true, currentWindow: true });
    const tab = tabs[0];
    if (!tab || !tab.id || !/^https?:/.test(tab.url || '')) {
      throw new Error('Ouvrez une page web http(s) pour lancer l’audit.');
    }
    const results = await api.scripting.executeScript({
      target: { tabId: tab.id },
      func: inspectActiveDom
    });
    const data = results && results[0] && results[0].result;
    if (!data) throw new Error('Impossible de lire la page active.');
    lastData = data;
    render(data);
    if (trackAction) {
      sendTelemetry('action', {
        siteDomain: data.host,
        language: currentLang,
        actionName: data.isYouTube ? 'youtube_quick_audit' : 'tab_quick_audit',
        actionTarget: data.host
      });
    }
  } catch (err) {
    document.getElementById('gseo-loading').hidden = true;
    const e = document.getElementById('gseo-error');
    e.hidden = false;
    e.textContent = err && err.message ? err.message : 'Erreur d’analyse.';
  }
}

// Pixel-exact live on-page Visual X-Ray overlay injected into the active tab (safe DOM only, zero innerHTML from page content)
function togglePageXrayOverlay(mode) {
  const ROOT_ID = '__gseo_xray_root__';
  const existing = document.getElementById(ROOT_ID);
  if (mode === 'off' || (mode === 'toggle' && existing)) {
    if (existing) existing.remove();
    return { active: false, count: 0, annotations: [], viewportWidth: window.innerWidth, viewportHeight: window.innerHeight };
  }
  if (existing) existing.remove();

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const isMobile = vw <= 768;
  const annotations = [];

  const getSelector = (el) => {
    const id = el.id ? '#' + el.id : '';
    const cls = typeof el.className === 'string' && el.className.trim()
      ? '.' + el.className.trim().split(/\\s+/).slice(0, 2).join('.')
      : '';
    return (el.tagName.toLowerCase() + id + cls).slice(0, 90);
  };

  const pushDefect = (el, category, severity, label, detail, fixHint, metric) => {
    if (annotations.length >= 45) return;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    if (r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) return;
    const cs = window.getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return;
    annotations.push({
      id: 'ext_' + annotations.length + '_' + category,
      category,
      severity,
      viewport: isMobile ? 'mobile' : 'desktop',
      x: Math.round(r.left),
      y: Math.round(r.top),
      width: Math.round(r.width),
      height: Math.round(r.height),
      viewportWidth: vw,
      viewportHeight: vh,
      selector: getSelector(el),
      label,
      detail,
      fixHint,
      metric: metric || (Math.round(r.width) + '×' + Math.round(r.height) + ' px')
    });
  };

  document.querySelectorAll('img').forEach((img) => {
    const alt = img.getAttribute('alt');
    const r = img.getBoundingClientRect();
    if (r.width < 12 || r.height < 12) return;
    if (!img.complete || img.naturalWidth === 0) {
      pushDefect(img, 'image', 'critical', 'Image cassée', 'Ce média ne parvient pas à se charger.', 'Vérifiez l’URL ou remplacez le fichier image.', 'broken');
    } else if (alt === null || !alt.trim()) {
      pushDefect(img, 'image', 'warning', 'Image sans alt', 'Attribut alt manquant pour Google et l’accessibilité.', 'Ajoutez un texte alt court et descriptif.', Math.round(r.width) + '×' + Math.round(r.height) + ' px');
    } else if (/\\.(png|jpe?g)(\\?|$)/i.test(img.currentSrc || img.src || '') && r.width > 300) {
      pushDefect(img, 'image', 'info', 'Format optimisable', 'Cette grande image utilise encore PNG/JPG.', 'Convertissez-la en WebP ou AVIF pour accélérer le chargement.', 'PNG/JPG');
    }
  });

  document.querySelectorAll('a, button').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return;
    if (el.tagName === 'A') {
      const href = (el.getAttribute('href') || '').trim();
      if (!href || href === '#' || href.toLowerCase().startsWith('javascript:')) {
        pushDefect(el, 'link', 'warning', 'Lien vide / inactif', 'Ce lien ne redirige vers aucune destination valide.', 'Remplacez href="#" par une URL réelle ou utilisez un <button>.', 'href=#');
      }
    }
    if (r.width < 44 || r.height < 44) {
      pushDefect(el, 'tap_target', 'warning', 'Bouton trop petit', 'Zone tactile inférieure au seuil recommandé (44×44 px).', 'Augmentez le padding ou min-height à 44 px.', Math.round(r.width) + '×' + Math.round(r.height) + ' px');
    }
  });

  const h1List = Array.from(document.querySelectorAll('h1'));
  if (h1List.length > 1) {
    h1List.slice(1).forEach((h) => {
      pushDefect(h, 'heading', 'warning', 'H1 multiple (' + h1List.length + ')', 'Une page devrait idéalement avoir un seul titre H1 principal.', 'Passez les titres secondaires en H2.', 'H1 ×' + h1List.length);
    });
  }

  document.querySelectorAll('p, span, a, li').forEach((el) => {
    if (!el.textContent || !el.textContent.trim() || el.children.length > 0) return;
    const fs = parseFloat(window.getComputedStyle(el).fontSize || '16');
    if (fs > 0 && fs < 11.5) {
      pushDefect(el, 'font', 'info', 'Texte minuscule', 'Taille de police détectée : ' + fs.toFixed(1) + ' px (< 12 px).', 'Relevez la taille minimale à 12–14 px pour le confort mobile.', fs.toFixed(1) + ' px');
    }
  });

  if (mode === 'scan_only') {
    return { active: false, count: annotations.length, annotations, viewportWidth: vw, viewportHeight: vh };
  }

  const root = document.createElement('div');
  root.id = ROOT_ID;
  root.style.cssText = 'position:fixed;inset:0;z-index:2147483646;pointer-events:none;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;';

  const colors = {
    critical: '#e11d48',
    warning: '#d97706',
    info: '#0d9488'
  };

  let activeFilter = 'all';
  const boxLayer = document.createElement('div');
  boxLayer.style.cssText = 'position:fixed;inset:0;pointer-events:none;';
  root.appendChild(boxLayer);

  const card = document.createElement('div');
  card.style.cssText = 'position:fixed;bottom:56px;right:16px;width:300px;max-width:calc(100vw - 32px);background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:12px;padding:12px;box-shadow:0 16px 40px rgba(0,0,0,0.45);pointer-events:auto;display:none;font-size:12px;line-height:1.4;';
  root.appendChild(card);

  const showDetail = (item) => {
    card.textContent = '';
    card.style.display = 'block';
    const top = document.createElement('div');
    top.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;';
    const title = document.createElement('strong');
    title.textContent = item.label + (item.metric ? ' · ' + item.metric : '');
    title.style.color = colors[item.severity] || '#2dd4bf';
    const xBtn = document.createElement('button');
    xBtn.textContent = '×';
    xBtn.style.cssText = 'background:none;border:none;color:#94a3b8;font-size:16px;cursor:pointer;padding:0 4px;';
    xBtn.onclick = () => { card.style.display = 'none'; };
    top.appendChild(title);
    top.appendChild(xBtn);
    const sel = document.createElement('div');
    sel.textContent = item.selector;
    sel.style.cssText = 'font-family:monospace;font-size:10px;color:#94a3b8;margin-bottom:5px;word-break:break-all;';
    const det = document.createElement('div');
    det.textContent = item.detail;
    det.style.marginBottom = '5px';
    const fix = document.createElement('div');
    fix.textContent = 'Correction : ' + item.fixHint;
    fix.style.cssText = 'color:#5eead4;font-weight:600;';
    card.appendChild(top);
    card.appendChild(sel);
    card.appendChild(det);
    card.appendChild(fix);
  };

  const renderBoxes = () => {
    boxLayer.textContent = '';
    annotations.forEach((a) => {
      if (activeFilter !== 'all' && a.category !== activeFilter) return;
      const col = colors[a.severity] || '#d97706';
      const box = document.createElement('div');
      box.style.cssText =
        'position:fixed;left:' + a.x + 'px;top:' + a.y + 'px;width:' + a.width + 'px;height:' + a.height +
        'px;border:2px dashed ' + col + ';background:' + col + '18;border-radius:4px;pointer-events:auto;cursor:pointer;box-sizing:border-box;';
      const badge = document.createElement('span');
      badge.textContent = a.metric || a.label;
      badge.style.cssText =
        'position:absolute;top:-18px;left:0;background:' + col + ';color:#fff;font-size:9px;font-weight:700;padding:1px 5px;border-radius:4px;white-space:nowrap;pointer-events:none;line-height:1.4;';
      box.appendChild(badge);
      box.onclick = (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        showDetail(a);
      };
      boxLayer.appendChild(box);
    });
  };

  const hud = document.createElement('div');
  hud.style.cssText = 'position:fixed;bottom:12px;left:50%;transform:translateX(-50%);background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:999px;padding:6px 12px;display:flex;align-items:center;gap:6px;pointer-events:auto;box-shadow:0 10px 30px rgba(0,0,0,0.4);font-size:11px;max-width:calc(100vw - 24px);overflow-x:auto;';
  const hudTitle = document.createElement('strong');
  hudTitle.textContent = 'Rayons X · ' + annotations.length;
  hudTitle.style.cssText = 'color:#2dd4bf;white-space:nowrap;margin-right:2px;';
  hud.appendChild(hudTitle);

  const filters = [
    ['all', 'Tous'],
    ['image', 'Images'],
    ['tap_target', 'Boutons'],
    ['link', 'Liens'],
    ['heading', 'Titres'],
    ['font', 'Texte']
  ];
  filters.forEach(([key, label]) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText = 'border:none;border-radius:999px;padding:3px 8px;font-size:10.5px;font-weight:600;cursor:pointer;white-space:nowrap;background:' + (key === 'all' ? '#0d9488' : '#1e293b') + ';color:#f8fafc;';
    b.onclick = () => {
      activeFilter = key;
      hud.querySelectorAll('[data-f]').forEach((el) => { el.style.background = '#1e293b'; });
      b.style.background = '#0d9488';
      renderBoxes();
    };
    b.setAttribute('data-f', key);
    hud.appendChild(b);
  });

  const closeBtn = document.createElement('button');
  closeBtn.textContent = 'Fermer';
  closeBtn.style.cssText = 'border:1px solid #475569;background:transparent;color:#cbd5e1;border-radius:999px;padding:3px 8px;font-size:10.5px;font-weight:600;cursor:pointer;margin-left:4px;white-space:nowrap;';
  closeBtn.onclick = () => root.remove();
  hud.appendChild(closeBtn);

  root.appendChild(hud);
  document.documentElement.appendChild(root);
  renderBoxes();

  return { active: true, count: annotations.length, annotations, viewportWidth: vw, viewportHeight: vh };
}

document.addEventListener('DOMContentLoaded', async () => {
  await loadMeta();
  document.querySelectorAll('.gseo-tab').forEach(btn => {
    btn.addEventListener('click', () => showTab(btn.dataset.tab));
  });
  document.getElementById('gseo-lang').addEventListener('change', (e) => {
    currentLang = e.target.value;
    api.storage.local.set({ gseo_lang: currentLang });
    if (lastData) render(lastData);
  });
  document.getElementById('gseo-refresh').addEventListener('click', () => runAudit(true));

  const xrayBtn = document.getElementById('gseo-xray-toggle');
  const xrayLbl = document.getElementById('gseo-xray-toggle-label');
  const xraySyncBtn = document.getElementById('gseo-xray-sync');
  const xrayStatus = document.getElementById('gseo-xray-status');

  const showXrayMsg = (msg) => {
    xrayStatus.hidden = false;
    xrayStatus.textContent = msg;
  };

  xrayBtn.addEventListener('click', async () => {
    try {
      const tabs = await api.tabs.query({ active: true, currentWindow: true });
      const tab = tabs[0];
      if (!tab || !tab.id || !/^https?:/.test(tab.url || '')) {
        showXrayMsg('Ouvrez une page http(s) pour activer Rayons X.');
        return;
      }
      const res = await api.scripting.executeScript({
        target: { tabId: tab.id },
        func: togglePageXrayOverlay,
        args: ['toggle']
      });
      const out = res && res[0] && res[0].result;
      if (out && out.active) {
        xrayBtn.classList.add('active');
        xrayLbl.textContent = 'Rayons X actif (' + out.count + ' points)';
        showXrayMsg(out.count + ' élément(s) encadré(s) sur la page.');
        sendTelemetry('action', { siteDomain: lastData ? lastData.host : undefined, actionName: 'xray_overlay_on' });
      } else {
        xrayBtn.classList.remove('active');
        xrayLbl.textContent = 'Activer Rayons X sur la page';
        showXrayMsg('Calque Rayons X désactivé.');
      }
    } catch (_) {
      showXrayMsg('Impossible d’injecter Rayons X sur cet onglet.');
    }
  });

  xraySyncBtn.addEventListener('click', async () => {
    xraySyncBtn.disabled = true;
    showXrayMsg('Capture & mesure au pixel près…');
    try {
      const tabs = await api.tabs.query({ active: true, currentWindow: true });
      const tab = tabs[0];
      if (!tab || !tab.id || !/^https?:/.test(tab.url || '')) {
        throw new Error('Page non compatible.');
      }
      // Remove overlay momentarily so the captured screenshot is clean
      const scanRes = await api.scripting.executeScript({
        target: { tabId: tab.id },
        func: togglePageXrayOverlay,
        args: ['scan_only']
      });
      const scan = scanRes && scanRes[0] && scanRes[0].result;
      let screenshotDataUrl = undefined;
      try {
        screenshotDataUrl = await api.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 72 });
      } catch (_) {}
      const payload = {
        url: tab.url,
        viewport: (scan && scan.viewportWidth <= 768) ? 'mobile' : 'desktop',
        viewportWidth: (scan && scan.viewportWidth) || 1440,
        viewportHeight: (scan && scan.viewportHeight) || 900,
        annotations: (scan && scan.annotations) || [],
        screenshotDataUrl
      };
      const resp = await fetch(cfg.appUrl + '/api/audit/visual-xray/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!resp.ok) throw new Error('Échec de synchronisation.');
      const data = await resp.json();
      showXrayMsg(
        'Envoyé (' + payload.annotations.length + ' repères' + (data.storedInB2 ? ' · stocké B2' : '') + ').'
      );
      sendTelemetry('action', { siteDomain: lastData ? lastData.host : undefined, actionName: 'xray_sync_sent' });
    } catch (err) {
      showXrayMsg(err && err.message ? err.message : 'Erreur lors de la synchronisation.');
    } finally {
      xraySyncBtn.disabled = false;
    }
  });

  document.getElementById('gseo-open-saas').addEventListener('click', () => {
    const targetUrl = lastData ? lastData.url : '';
    sendTelemetry('action', {
      siteDomain: lastData ? lastData.host : undefined,
      actionName: 'open_full_audit',
      actionTarget: lastData ? lastData.host : undefined
    });
    const u = new URL(cfg.appUrl);
    if (targetUrl) u.searchParams.set('auditUrl', targetUrl);
    api.tabs.create({ url: u.toString() });
  });
  document.getElementById('gseo-copy-json').addEventListener('click', async () => {
    if (!lastData) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(lastData, null, 2));
      const btn = document.getElementById('gseo-copy-json');
      const old = btn.textContent;
      btn.textContent = (LABELS[currentLang] || LABELS.fr).copied;
      sendTelemetry('action', { siteDomain: lastData.host, actionName: 'export_json' });
      setTimeout(() => { btn.textContent = old; }, 1400);
    } catch (_) {}
  });
  document.getElementById('gseo-fb-skip').addEventListener('click', () => {
    document.getElementById('gseo-activate-card').hidden = true;
    api.storage.local.set({ gseo_show_activate_feedback: false });
  });
  document.getElementById('gseo-fb-send').addEventListener('click', () => {
    const checked = document.querySelector('input[name="gseo_reason"]:checked');
    const txt = (document.getElementById('gseo-fb-text').value || '').trim();
    sendTelemetry('activate', {
      reasonPhase: 'activate',
      reasonCode: checked ? checked.value : undefined,
      reasonText: txt || undefined,
      actionName: 'activation_feedback'
    });
    document.getElementById('gseo-activate-card').hidden = true;
    api.storage.local.set({ gseo_show_activate_feedback: false });
  });

  runAudit(true);
});`;

  const optionsHtml = `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <title>Options — Genuis SEO</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; padding: 20px; max-width: 460px; color: #0f172a; }
    label { display: block; font-size: 12px; font-weight: 600; margin-top: 12px; }
    input { width: 100%; padding: 8px 10px; border: 1px solid #cbd5e1; border-radius: 8px; margin-top: 4px; box-sizing: border-box; }
    button { margin-top: 14px; padding: 9px 14px; border: none; border-radius: 8px; background: #0d9488; color: #fff; font-weight: 600; cursor: pointer; }
    p { font-size: 12px; color: #64748b; }
  </style>
</head>
<body>
  <h2>Genuis SEO — Options de l’extension</h2>
  <p>Liez optionnellement votre e-mail de compte pour retrouver vos actions dans le tableau de bord.</p>
  <label for="gseo-opt-email">E-mail de compte (facultatif)</label>
  <input id="gseo-opt-email" type="email" placeholder="vous@domaine.com" />
  <button id="gseo-opt-save">Enregistrer</button>
  <p id="gseo-opt-status"></p>
  <script src="options.js"></script>
</body>
</html>`;

  const optionsJs = `const api = typeof browser !== 'undefined' ? browser : chrome;
document.addEventListener('DOMContentLoaded', () => {
  api.storage.local.get(['gseo_email'], (res) => {
    document.getElementById('gseo-opt-email').value = res.gseo_email || '';
  });
  document.getElementById('gseo-opt-save').addEventListener('click', () => {
    const email = document.getElementById('gseo-opt-email').value.trim();
    api.storage.local.set({ gseo_email: email }, () => {
      document.getElementById('gseo-opt-status').textContent = 'Enregistré.';
    });
  });
});`;

  const readmeTxt = `=== Genuis SEO — Extension Navigateur (${browserTarget === 'firefox' ? 'Firefox' : 'Chrome, Edge, Brave, Opera, Vivaldi, Arc'}) ===
Version : ${EXTENSION_VERSION}
Serveur : ${safeAppUrl}

INSTALLATION (3 étapes) :
1. Décompressez ce fichier ZIP dans un dossier permanent.
${
  browserTarget === 'firefox'
    ? `2. Ouvrez about:debugging#/runtime/this-firefox dans Firefox.
3. Cliquez sur « Charger un module complémentaire temporaire… » puis sélectionnez manifest.json.`
    : `2. Ouvrez chrome://extensions (ou edge://extensions, brave://extensions, opera://extensions).
3. Activez le « Mode développeur », cliquez sur « Charger l'extension non empaquetée » et sélectionnez le dossier décompressé.`
}

CONFIDENTIALITÉ :
L’extension analyse uniquement la page active lorsque vous cliquez sur son icône.
Aucun historique de navigation privé n’est collecté.
`;

  zip.file('manifest.json', JSON.stringify(manifestBase, null, 2));
  zip.file('config.js', configJs);
  zip.file('background.js', backgroundJs);
  zip.file('popup.html', popupHtml);
  zip.file('popup.css', popupCss);
  zip.file('popup.js', popupJs);
  zip.file('options.html', optionsHtml);
  zip.file('options.js', optionsJs);
  zip.file('icons/icon.svg', makeSvgIcon(128));
  zip.file('icons/icon16.png', makePngIcon(16));
  zip.file('icons/icon48.png', makePngIcon(48));
  zip.file('icons/icon128.png', makePngIcon(128));
  zip.file('README.txt', readmeTxt);

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

export async function getBrowserExtensionInfo(params: { appUrl: string }) {
  const chromiumZip = await generateBrowserExtensionZip({ appUrl: params.appUrl, browser: 'chromium' });
  const firefoxZip = await generateBrowserExtensionZip({ appUrl: params.appUrl, browser: 'firefox' });
  return {
    version: EXTENSION_VERSION,
    releasedAt: EXTENSION_RELEASED_AT,
    browsers: ['Chrome', 'Edge', 'Brave', 'Opera', 'Vivaldi', 'Arc', 'Firefox'],
    chromium: {
      filename: `genuis-seo-extension-chromium-${EXTENSION_VERSION}.zip`,
      sizeBytes: chromiumZip.byteLength,
      sha256: crypto.createHash('sha256').update(chromiumZip).digest('hex'),
      downloadUrl: '/api/extension/download?browser=chromium',
    },
    firefox: {
      filename: `genuis-seo-extension-firefox-${EXTENSION_VERSION}.zip`,
      sizeBytes: firefoxZip.byteLength,
      sha256: crypto.createHash('sha256').update(firefoxZip).digest('hex'),
      downloadUrl: '/api/extension/download?browser=firefox',
    },
    features: [
      'Mode Rayons X en direct sur la page : encadre au pixel près les boutons trop petits (< 44 px), images sans alt/cassées, liens vides et titres H1 multiples',
      'Capture & synchronisation directe vers Genuis SEO (capture stockée dans Backblaze B2 + coordonnées pixel)',
      'Audit SEO instantané en 1 clic sur l’onglet actif (Title, Meta, H1–H3, Canonical, Robots, OpenGraph, Schema)',
      'Détection automatique de la langue de la page et rapport multilingue (FR, EN, ES, PT, AR)',
      'Inspecteur de liens internes, externes, nofollow et audit d’accessibilité images',
      'Aperçu Google SERP intégré & mode Studio Vidéo automatique sur YouTube',
    ],
  };
}
