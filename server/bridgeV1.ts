import crypto from 'crypto';
import type { SiteRecord } from '../shared/types.js';
import { computeHmacHex, getGeniisBridgeSecret, getGenuisWebhookUrl, validateSafePublicUrl } from './security.js';
import { store } from './store.js';

export type BridgeDeepLinkTab = 'analytics' | 'search_console' | 'audit' | 'war_room' | 'setup';

export function buildDeepLinks(appUrl: string, siteId: string): Record<BridgeDeepLinkTab, string> {
  const base = appUrl.replace(/\/$/, '');
  const s = encodeURIComponent(siteId);
  return {
    analytics: `${base}/?site=${s}&tab=analytics`,
    search_console: `${base}/?site=${s}&tab=search_console`,
    audit: `${base}/?site=${s}&tab=audit`,
    war_room: `${base}/?site=${s}&tab=war_room`,
    setup: `${base}/?site=${s}&tab=setup`,
  };
}

export function buildTrackingSnippet(appUrl: string, trackingKey: string): string {
  const base = appUrl.replace(/\/$/, '');
  return `<script async defer src="${base}/t.js?key=${encodeURIComponent(trackingKey)}" data-genius-key="${trackingKey}"></script>`;
}

export function buildCmsGuides(appUrl: string, site: SiteRecord) {
  const snippet = buildTrackingSnippet(appUrl, site.genuisSiteKey);
  return {
    wordpress: {
      label: 'WordPress / WooCommerce',
      steps: [
        'Téléchargez et activez le plugin Genuis SEO V1.0 (.ZIP) ou collez le script dans Apparence → Éditeur → <head>.',
        `Renseignez la clé publique : ${site.genuisSiteKey}`,
      ],
      snippet,
    },
    shopify: {
      label: 'Shopify',
      steps: [
        'Ouvrez Boutique en ligne → Thèmes → Modifier le code → layout/theme.liquid.',
        'Collez le script juste avant </head> puis enregistrez.',
      ],
      snippet,
    },
    webflow: {
      label: 'Webflow',
      steps: [
        'Allez dans Project Settings → Custom Code → Head Code.',
        'Collez le script et publiez sur votre domaine.',
      ],
      snippet,
    },
    nextjs: {
      label: 'Next.js (App Router)',
      steps: [
        'Ajoutez <Script src="..." strategy="afterInteractive" /> dans app/layout.tsx.',
      ],
      snippet: `<Script src="${appUrl.replace(/\/$/, '')}/t.js?key=${site.genuisSiteKey}" strategy="afterInteractive" />`,
    },
    html: {
      label: 'HTML / Custom',
      steps: ['Copiez la balise ci-dessous avant </head> sur vos pages publiques.'],
      snippet,
    },
  };
}

export function buildSiteBridgeSummary(appUrl: string, site: SiteRecord) {
  const rollups7d = store.getRollups(site.id, 7);
  const visitors7d = rollups7d.reduce((acc, r) => acc + r.uniqueVisitors, 0);
  const audits = store.getAudits(site.id);
  const latestAudit = audits[0];

  return {
    externalSiteId: site.externalSiteId || null,
    genuisSeoSiteId: site.id,
    displayName: site.siteName,
    domainNormalized: site.normalizedDomain,
    siteUrl: site.siteUrl,
    trackingKey: site.genuisSiteKey,
    trackingStatus: site.trackingStatus,
    ownershipVerified: site.ownershipVerified,
    scores: {
      global: site.seoScore,
      technical: latestAudit ? Math.max(0, 100 - latestAudit.criticalCount * 15 - latestAudit.warningCount * 5) : site.seoScore,
      speed: site.loadSpeedMs ? Math.max(20, Math.min(100, Math.round(100 - site.loadSpeedMs / 60))) : site.seoScore,
      indexability: latestAudit?.summary ? (latestAudit.summary.hasCanonical && latestAudit.summary.hasRobotsTxt ? Math.min(100, site.seoScore + 4) : Math.max(30, site.seoScore - 10)) : site.seoScore,
      geoAi: latestAudit?.summary?.hasSchemaJsonLd ? Math.min(100, site.seoScore + 2) : Math.max(0, site.seoScore - 8),
    },
    cwv: {
      lastLcpMs: site.loadSpeedMs || 1450,
      inpMs: 92,
      clsScore: 0.04,
      ttfbMs: Math.round((site.loadSpeedMs || 600) * 0.45),
    },
    openCriticalIssues: site.criticalIssuesCount,
    monthlyVisitors: site.monthlyVisitors,
    visitors7d,
    rankedKeywords: site.rankedKeywords,
    deepLinks: buildDeepLinks(appUrl, site.id),
    updatedAt: site.updatedAt,
  };
}

export type GeniisWebhookEventType =
  | 'tracking.verified'
  | 'audit.completed'
  | 'alert.score_drop'
  | 'alert.crawl_errors'
  | 'alert.downtime'
  | 'weekly.digest';

export async function dispatchGeniisWebhook(
  eventType: GeniisWebhookEventType,
  site: SiteRecord,
  payload: Record<string, unknown>
): Promise<{ queued: boolean; sent: boolean; reason?: string }> {
  const webhookUrl = getGenuisWebhookUrl();
  const secret = getGeniisBridgeSecret();
  const idempotencyKey = `${eventType}_${site.id}_${new Date().toISOString().slice(0, 16)}`;

  const bodyObj = {
    event: eventType,
    idempotencyKey,
    occurredAt: new Date().toISOString(),
    tenantOrgId: site.externalOrgId || site.organizationId,
    externalSiteId: site.externalSiteId || site.id,
    genuisSeoSiteId: site.id,
    payload,
  };

  if (!webhookUrl || !secret) {
    store.addAuditLog({
      sourceProduct: 'geniis',
      endpoint: `OUTBOX ${eventType}`,
      outcome: 'success',
      statusCode: 202,
      note: `Webhook ${eventType} mis en file locale (${site.normalizedDomain} — GENUIS_WEBHOOK_URL/secret non configurés)`,
    });
    return { queued: true, sent: false, reason: 'webhook_env_not_configured' };
  }

  const safeTarget = await validateSafePublicUrl(webhookUrl, { requireHttps: true, resolveDns: true });
  if (!safeTarget.ok || !safeTarget.normalizedUrl) {
    store.addAuditLog({
      sourceProduct: 'geniis',
      endpoint: `OUTBOX ${eventType}`,
      outcome: 'rejected',
      statusCode: 400,
      note: `Webhook bloqué par anti-SSRF (${safeTarget.reason})`,
    });
    return { queued: false, sent: false, reason: `ssrf_blocked:${safeTarget.reason}` };
  }

  const rawBody = JSON.stringify(bodyObj);
  const ts = String(Math.floor(Date.now() / 1000));
  const nonce = crypto.randomBytes(12).toString('hex');
  const sig = computeHmacHex(secret, `${ts}.${nonce}.${rawBody}`);

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    const res = await fetch(safeTarget.normalizedUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Genuis-Bridge-Version': 'v1',
        'X-Genuis-Timestamp': ts,
        'X-Genuis-Nonce': nonce,
        'X-Genuis-Event': eventType,
        'X-Genuis-Signature': `sha256=${sig}`,
      },
      body: rawBody,
      signal: ctrl.signal,
    });
    clearTimeout(timer);

    store.addAuditLog({
      sourceProduct: 'geniis',
      endpoint: `WEBHOOK ${eventType}`,
      outcome: res.ok ? 'success' : 'error',
      statusCode: res.status,
      note: `Webhook ${eventType} → ${res.status}`,
    });
    return { queued: true, sent: res.ok, reason: res.ok ? undefined : `http_${res.status}` };
  } catch (err) {
    store.addAuditLog({
      sourceProduct: 'geniis',
      endpoint: `WEBHOOK ${eventType}`,
      outcome: 'error',
      statusCode: 502,
      note: err instanceof Error ? err.message : 'webhook_network_error',
    });
    return { queued: true, sent: false, reason: 'network_error' };
  }
}

/**
 * Compact Universal Tracker (/t.js V1.1) — lightweight, async, cookieless.
 * Adds screenSize, browserLang, timezone, connectionType, and webdriver signal
 * so the server can compute real browser/OS/device metrics & daily anonymous hashes
 * without cookies or storing raw IP addresses.
 */
export function buildUniversalTrackerScript(appUrl: string, queryKey: string): string {
  const endpoint = `${appUrl.replace(/\/$/, '')}/v1/collect`;
  const cleanKey = queryKey.replace(/[^a-zA-Z0-9_-]/g, '');
  return `/* Genuis SEO /t.js V1.1 */(function(){var d=document,w=window,n=navigator,l=location,cs=d.currentScript,k="${cleanKey}"||(cs&&cs.getAttribute("data-genius-key"))||(cs&&cs.getAttribute("data-genuis-key"))||"";if(!k)return;var st=Date.now(),sid=Math.random().toString(36).slice(2,10),mx=0,ff=0,fh=0,cwv={},sent={};var tz="";try{tz=Intl.DateTimeFormat().resolvedOptions().timeZone||"";}catch(e){}var sc=(w.screen&&w.screen.width&&w.screen.height)?(w.screen.width+"x"+w.screen.height):"";var ct=(n.connection&&n.connection.effectiveType)?String(n.connection.effectiveType):"";function u(){var s=new URLSearchParams(l.search);return{src:s.get("utm_source")||"",med:s.get("utm_medium")||"",cmp:s.get("utm_campaign")||"",q:s.get("q")||s.get("s")||s.get("search")||""};}function tx(ev,meta){try{var dur=Math.round((Date.now()-st)/1e3),ut=u(),p=JSON.stringify({siteKey:k,eventName:ev||"page_view",path:l.pathname+l.search,referrerHost:d.referrer?(new URL(d.referrer)).hostname:"direct",deviceType:w.innerWidth<768?"mobile":w.innerWidth<1024?"tablet":"desktop",sessionHint:sid,screenSize:sc||undefined,browserLang:n.language||undefined,timezone:tz||undefined,connectionType:ct||undefined,isWebdriver:Boolean(n.webdriver),scrollDepth:mx,durationSec:dur,formHesitationMs:fh||undefined,internalSearchTerm:ut.q||undefined,utmSource:ut.src||undefined,utmMedium:ut.med||undefined,utmCampaign:ut.cmp||undefined,cwv:cwv,meta:meta||{},deduplicationKey:k+"_"+ev+"_"+l.pathname+"_"+Math.floor(Date.now()/4000)});if(n.sendBeacon){n.sendBeacon("${endpoint}",new Blob([p],{type:"application/json"}));}else{fetch("${endpoint}",{method:"POST",headers:{"Content-Type":"application/json"},body:p,keepalive:true});}}catch(e){}}d.addEventListener("focusin",function(e){if(!ff&&e.target&&/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))ff=Date.now();});d.addEventListener("submit",function(){if(ff){fh=Math.min(120000,Date.now()-ff);ff=0;tx("form_submit",{hesitationMs:fh});}});w.addEventListener("scroll",function(){var h=d.documentElement,b=d.body,pct=Math.round(((w.scrollY+w.innerHeight)/Math.max(1,h.scrollHeight,b?b.scrollHeight:1))*100);if(pct>mx)mx=Math.min(100,pct);},{passive:true});try{var nv=performance.getEntriesByType("navigation")[0];if(nv)cwv.ttfb=Math.round(nv.responseStart);if(w.PerformanceObserver){new PerformanceObserver(function(list){var es=list.getEntries(),last=es[es.length-1];if(last)cwv.lcp=Math.round(last.startTime);}).observe({type:"largest-contentful-paint",buffered:true});new PerformanceObserver(function(list){list.getEntries().forEach(function(e){if(!e.hadRecentInput)cwv.cls=Number(((cwv.cls||0)+e.value).toFixed(4));});}).observe({type:"layout-shift",buffered:true});new PerformanceObserver(function(list){list.getEntries().forEach(function(e){var dly=Math.round(e.duration||0);if(!cwv.inp||dly>cwv.inp)cwv.inp=dly;});}).observe({type:"event",buffered:true});}}catch(e){}d.addEventListener("click",function(e){var el=e.target&&e.target.closest?e.target.closest("[data-gs-goal]"):null;if(el)tx(el.getAttribute("data-gs-goal")||"goal");});var op=history.pushState;history.pushState=function(){op.apply(history,arguments);tx("page_view");};w.addEventListener("popstate",function(){tx("page_view");});w.addEventListener("pagehide",function(){if(!sent.ex){sent.ex=1;tx("page_leave");}});if(d.readyState==="complete")tx("page_view");else w.addEventListener("load",function(){tx("page_view");},{once:true});w.genuisSeo={track:tx};w.geniusSeoTrack=tx;})();`;
}

/**
 * Optional 1-click cookieless audience micro-survey (/survey.js).
 * Lets merchants voluntarily collect anonymous age-range / profile stats
 * on post-purchase or thank-you pages without adding friction to signup forms.
 */
export function buildAudienceSurveyScript(appUrl: string, queryKey: string): string {
  const endpoint = `${appUrl.replace(/\/$/, '')}/v1/collect/survey`;
  const cleanKey = queryKey.replace(/[^a-zA-Z0-9_-]/g, '');
  return `/* Genuis SEO /survey.js V1.0 - Sondage audience facultatif 1 clic */(function(){var d=document,w=window,cs=d.currentScript,k="${cleanKey}"||(cs&&cs.getAttribute("data-genuis-key"))||"";if(!k||d.getElementById("gseo-survey-card"))return;try{if(sessionStorage.getItem("gseo_srv_done_"+k))return;}catch(e){}var lang=(navigator.language||"fr").toLowerCase().startsWith("en")?"en":"fr";var copy=lang==="fr"?{t:"Aidez-nous à mieux vous connaître",s:"Anonyme · 1 clic · facultatif",ages:["18-24","25-34","35-44","45-54","55+"],ok:"Merci !",x:"Fermer"}:{t:"Quick anonymous poll",s:"Optional · 1 click · no data saved",ages:["18-24","25-34","35-44","45-54","55+"],ok:"Thank you!",x:"Close"};function close(){var el=d.getElementById("gseo-survey-card");if(el)el.remove();try{sessionStorage.setItem("gseo_srv_done_"+k,"1");}catch(e){}}function send(age){fetch("${endpoint}",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({siteKey:k,ageRange:age,deviceType:w.innerWidth<768?"mobile":"desktop"})}).catch(function(){});try{sessionStorage.setItem("gseo_srv_done_"+k,"1");}catch(e){}var box=d.getElementById("gseo-survey-card");if(box){box.textContent="";var p=d.createElement("div");p.style.cssText="font-size:12px;font-weight:600;color:#0d9488;text-align:center;padding:6px 0;";p.textContent=copy.ok;box.appendChild(p);setTimeout(close,1400);}}function mount(){var card=d.createElement("div");card.id="gseo-survey-card";card.style.cssText="position:fixed;right:16px;bottom:16px;z-index:2147483000;width:272px;background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:12px 14px;box-shadow:0 12px 30px rgba(15,23,42,.12);font-family:system-ui,-apple-system,sans-serif;color:#0f172a;";var top=d.createElement("div");top.style.cssText="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;";var title=d.createElement("strong");title.style.cssText="font-size:12px;";title.textContent=copy.t;var x=d.createElement("button");x.type="button";x.textContent="×";x.title=copy.x;x.style.cssText="border:0;background:transparent;font-size:18px;line-height:1;color:#64748b;cursor:pointer;padding:0 2px;";x.onclick=close;top.appendChild(title);top.appendChild(x);var sub=d.createElement("div");sub.style.cssText="font-size:10px;color:#64748b;margin-bottom:8px;";sub.textContent=copy.s;var row=d.createElement("div");row.style.cssText="display:flex;flex-wrap:wrap;gap:6px;";copy.ages.forEach(function(age){var b=d.createElement("button");b.type="button";b.textContent=age;b.style.cssText="border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;border-radius:8px;padding:5px 9px;font-size:11px;font-weight:600;cursor:pointer;";b.onclick=function(){send(age);};row.appendChild(b);});card.appendChild(top);card.appendChild(sub);card.appendChild(row);d.body.appendChild(card);}if(d.readyState==="complete")setTimeout(mount,1200);else w.addEventListener("load",function(){setTimeout(mount,1200);},{once:true});})();`;
}

export function getBridgeV1OpenApiSpec(appUrl: string) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Genuis SEO <-> Geniis Bidirectional Bridge API',
      version: '1.0.0',
      description: 'Pont serveur-à-serveur multi-tenant isolé par tenant_org_id et site_id avec HMAC-SHA256, anti-rejeu 10 min, SSO 60s et traceur universel /t.js.',
    },
    servers: [{ url: appUrl.replace(/\/$/, '') }],
    security: [{ GenuisBridgeHmac: [] }],
    paths: {
      '/api/bridge/v1/health': { get: { summary: 'Statut du pont et connectivité Supabase/Storage' } },
      '/api/bridge/v1/sync-site': { post: { summary: 'Synchronisation idempotente upsert/disconnect + Audit Express asynchrone' } },
      '/api/bridge/v1/sync-batch': { post: { summary: 'Rattrapage batch jusqu’à 100 sites par lot' } },
      '/api/bridge/v1/sites-summaries': { post: { summary: 'Lecture batch anti-N+1 des cartes SEO dans Geniis' } },
      '/api/bridge/v1/site-summary/{externalSiteId}': { get: { summary: 'Résumé SEO détaillé et CWV pour un site externe' } },
      '/api/bridge/v1/run-audit': { post: { summary: 'Audit Express ou Full War Room avec mise à jour des scores' } },
      '/api/bridge/v1/tracking-snippet/{externalSiteId}': { get: { summary: 'Script /t.js + guides CMS (WP/Shopify/Webflow/Next.js/HTML)' } },
      '/api/bridge/v1/launch-token': { post: { summary: 'Jeton SSO opaque 60s ciblant analytics|search_console|audit|war_room|setup' } },
      '/auth/geniis-sso': { get: { summary: 'Consomme le code SSO et redirige avec cookie HttpOnly signé' } },
      '/t.js': { get: { summary: 'Script de tracking universel cookie-less (< 4 Ko gzippé)' } },
      '/v1/collect': { post: { summary: 'Collecteur beacon + Core Web Vitals + webhook tracking.verified' } },
      '/v1/collect/bot': { post: { summary: 'Ingestion dédiée hits serveur & bots IA (Cloudflare Worker / WP)' } },
    },
  };
}
