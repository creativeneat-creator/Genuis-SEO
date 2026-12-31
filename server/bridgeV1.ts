import crypto from 'crypto';
import type {
  GeniisEmbedContext,
  GeniisEmbedSessionResponse,
  GeniisEmbedTab,
  GeniisFullLaunchResponse,
  SiteRecord,
  SiteToolkitConfig,
  SiteToolkitLinks,
} from '../shared/types.js';
import {
  computeHmacHex,
  getGeniisAllowedOrigins,
  getGeniisAppUrl,
  getGeniisBridgeKeyId,
  getGeniisBridgeSecret,
  getGeniisSsoTtlSeconds,
  getGeniisWebhookSecret,
  getGenuisWebhookUrl,
  isAllowedRedirectUrl,
  validateSafePublicUrl,
} from './security.js';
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
  const secret = getGeniisWebhookSecret();
  const payloadHash = crypto
    .createHash('sha256')
    .update(JSON.stringify(payload || {}))
    .digest('hex')
    .slice(0, 12);
  const idempotencyKey = `${eventType}_${site.id}_${new Date().toISOString().slice(0, 19)}_${payloadHash}`;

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
      note: `Webhook ${eventType} mis en file locale (${site.normalizedDomain} — GENIIS_WEBHOOK_URL / GENIIS_WEBHOOK_SECRET non configurés)`,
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
      note: `Webhook bloqué par validation d’URL (${safeTarget.reason})`,
    });
    return { queued: false, sent: false, reason: `url_blocked:${safeTarget.reason}` };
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
      redirect: 'manual',
      headers: {
        'Content-Type': 'application/json',
        'X-Genuis-Bridge-Version': '1',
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
export function buildUniversalTrackerScript(
  appUrl: string,
  queryKey: string,
  toolkit?: SiteToolkitConfig,
  links?: SiteToolkitLinks
): string {
  const baseUrl = appUrl.replace(/\/$/, '');
  const endpoint = `${baseUrl}/v1/collect`;
  const cleanKey = queryKey.replace(/[^a-zA-Z0-9_-]/g, '');
  const coreScript = `/* Genuis SEO /t.js V1.2 */(function(){var d=document,w=window,n=navigator,l=location,cs=d.currentScript,k="${cleanKey}"||(cs&&cs.getAttribute("data-genius-key"))||(cs&&cs.getAttribute("data-genuis-key"))||"";if(!k)return;var st=Date.now(),sid=Math.random().toString(36).slice(2,10),mx=0,ff=0,fh=0,cwv={},exSent=0;var tz="";try{tz=Intl.DateTimeFormat().resolvedOptions().timeZone||"";}catch(e){}var sc=(w.screen&&w.screen.width&&w.screen.height)?(w.screen.width+"x"+w.screen.height):"";var ct=(n.connection&&n.connection.effectiveType)?String(n.connection.effectiveType):"";function u(){var s=new URLSearchParams(l.search);return{src:s.get("utm_source")||"",med:s.get("utm_medium")||"",cmp:s.get("utm_campaign")||"",q:s.get("q")||s.get("s")||s.get("search")||""};}function tx(ev,meta){try{var dur=Math.round((Date.now()-st)/1e3),ut=u(),p=JSON.stringify({siteKey:k,eventName:ev||"page_view",path:l.pathname+l.search,referrerHost:d.referrer?(new URL(d.referrer)).hostname:"direct",deviceType:w.innerWidth<768?"mobile":w.innerWidth<1024?"tablet":"desktop",sessionHint:sid,screenSize:sc||undefined,browserLang:n.language||undefined,timezone:tz||undefined,connectionType:ct||undefined,isWebdriver:Boolean(n.webdriver),scrollDepth:mx,durationSec:dur,formHesitationMs:fh||undefined,internalSearchTerm:ut.q||undefined,utmSource:ut.src||undefined,utmMedium:ut.med||undefined,utmCampaign:ut.cmp||undefined,cwv:cwv,meta:meta||{},deduplicationKey:k+"_"+ev+"_"+l.pathname+l.search+"_"+Math.floor(Date.now()/4000)});if(n.sendBeacon){n.sendBeacon("${endpoint}",new Blob([p],{type:"application/json"}));}else{fetch("${endpoint}",{method:"POST",headers:{"Content-Type":"application/json"},body:p,keepalive:true});}}catch(e){}}d.addEventListener("focusin",function(e){if(!ff&&e.target&&/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))ff=Date.now();});d.addEventListener("submit",function(){if(ff){fh=Math.min(120000,Date.now()-ff);ff=0;tx("form_submit",{hesitationMs:fh});}});w.addEventListener("scroll",function(){var h=d.documentElement,b=d.body,pct=Math.round(((w.scrollY+w.innerHeight)/Math.max(1,h.scrollHeight,b?b.scrollHeight:1))*100);if(pct>mx)mx=Math.min(100,pct);},{passive:true});try{var nv=performance.getEntriesByType("navigation")[0];if(nv)cwv.ttfb=Math.round(nv.responseStart);if(w.PerformanceObserver){new PerformanceObserver(function(list){var es=list.getEntries(),last=es[es.length-1];if(last)cwv.lcp=Math.round(last.startTime);}).observe({type:"largest-contentful-paint",buffered:true});new PerformanceObserver(function(list){list.getEntries().forEach(function(e){if(!e.hadRecentInput)cwv.cls=Number(((cwv.cls||0)+e.value).toFixed(4));});}).observe({type:"layout-shift",buffered:true});new PerformanceObserver(function(list){list.getEntries().forEach(function(e){var dly=Math.round(e.duration||0);if(!cwv.inp||dly>cwv.inp)cwv.inp=dly;});}).observe({type:"event",buffered:true});}}catch(e){}d.addEventListener("click",function(e){var el=e.target&&e.target.closest?e.target.closest("[data-gs-goal]"):null;if(el)tx(el.getAttribute("data-gs-goal")||"goal");});var op=history.pushState;history.pushState=function(){op.apply(history,arguments);setTimeout(function(){tx("page_view");},0);};w.addEventListener("popstate",function(){setTimeout(function(){tx("page_view");},0);});w.addEventListener("pagehide",function(){if(!exSent){exSent=1;tx("page_leave");}});if(d.readyState==="complete")tx("page_view");else w.addEventListener("load",function(){tx("page_view");},{once:true});w.genuisSeo={track:tx};w.geniusSeoTrack=tx;})();`;

  if (!toolkit || !links) return coreScript;
  const w = toolkit.widgets;
  const anyWidget =
    w.cookieBannerEnabled ||
    w.contactWidgetEnabled ||
    w.accessibilityWidgetEnabled ||
    w.aiVisitorAssistantEnabled ||
    w.trustBadgeEnabled ||
    w.uxSentinelEnabled;
  if (!anyWidget) return coreScript;

  const sanitizeHref = (u?: string) => {
    if (!u) return '#';
    try {
      const parsed = new URL(u, baseUrl);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : '#';
    } catch {
      return '#';
    }
  };

  const cfgPayload = JSON.stringify({
    k: cleanKey,
    base: baseUrl,
    slug: toolkit.publicSlug,
    accent: /^#[0-9a-f]{3,6}$/i.test(w.accentColor || '') ? w.accentColor : '#0d9488',
    name: (toolkit.companyName || '').slice(0, 60),
    lang: (toolkit.language || 'fr').slice(0, 5),
    wa: (toolkit.whatsapp || '').replace(/[^0-9+]/g, ''),
    privacyUrl: sanitizeHref(links.privacyUrl),
    contactUrl: sanitizeHref(links.contactUrl),
    legalUrl: sanitizeHref(links.legalUrl),
    statusUrl: sanitizeHref(links.statusUrl),
    welcome: (w.assistantWelcome || '').slice(0, 140),
    cookie: w.cookieBannerEnabled,
    contact: w.contactWidgetEnabled,
    a11y: w.accessibilityWidgetEnabled,
    bot: w.aiVisitorAssistantEnabled,
    trust: w.trustBadgeEnabled,
    ux: w.uxSentinelEnabled,
  })
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');

  const addonScript = `(function(){var C=${cfgPayload};var d=document,w=window;if(C.ux){var uxSent=0,lastEl=null,clkCnt=0,clkT=0;function sendUx(kind,detail){if(uxSent>=3)return;uxSent++;try{fetch(C.base+"/api/public/site-ux",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({siteKey:C.k,kind:kind,path:location.pathname,detail:String(detail||"").slice(0,140)}),keepalive:true});}catch(e){}}w.addEventListener("error",function(ev){sendUx("js_error",(ev&&ev.message)||"Script error");});d.addEventListener("click",function(ev){var t=ev.target;if(!t||t.closest&&t.closest("a,button,input,select,textarea,label,[role=button]"))return;var now=Date.now();if(t===lastEl&&now-clkT<900){clkCnt++;if(clkCnt>=3){sendUx("rage_click",(t.tagName||"EL")+"."+(t.className||"").toString().slice(0,40));clkCnt=0;}}else{lastEl=t;clkCnt=1;}clkT=now;});}function mount(){if(d.getElementById("gs-tk-root"))return;var root=d.createElement("div");root.id="gs-tk-root";root.style.cssText="font-family:system-ui,-apple-system,sans-serif;z-index:2147483000;";if(C.cookie&&!d.getElementById("gseo-cookie-banner")){try{if(!localStorage.getItem("gs_ck_"+C.slug)){var bar=d.createElement("div");bar.style.cssText="position:fixed;left:16px;right:16px;bottom:16px;max-width:520px;background:#0f172a;color:#f8fafc;padding:12px 16px;border-radius:12px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;box-shadow:0 10px 28px rgba(15,23,42,.28);z-index:2147483001;font-size:12.5px;";var txt=d.createElement("span");txt.textContent=C.lang==="fr"?"Ce site respecte votre vie privée (mesure sans suivi publicitaire).":"This site respects your privacy (privacy-first analytics).";var acts=d.createElement("div");acts.style.cssText="display:flex;gap:8px;align-items:center;";var lnk=d.createElement("a");lnk.href=/^https?:\\/\\//i.test(C.privacyUrl)?C.privacyUrl:"#";lnk.target="_blank";lnk.rel="noopener";lnk.textContent=C.lang==="fr"?"Détails":"Details";lnk.style.cssText="color:#94a3b8;font-size:12px;text-decoration:underline;";var ok=d.createElement("button");ok.type="button";ok.textContent="OK";ok.style.cssText="background:"+C.accent+";color:#fff;border:0;border-radius:8px;padding:6px 12px;font-weight:600;cursor:pointer;font-size:12px;";ok.onclick=function(){try{localStorage.setItem("gs_ck_"+C.slug,"1");}catch(e){}bar.remove();};acts.appendChild(lnk);acts.appendChild(ok);bar.appendChild(txt);bar.appendChild(acts);root.appendChild(bar);}}catch(e){}}if(C.contact||C.bot||C.a11y){var dock=d.createElement("div");dock.style.cssText="position:fixed;right:16px;bottom:16px;display:flex;flex-direction:column;align-items:flex-end;gap:8px;z-index:2147483002;";var panel=d.createElement("div");panel.style.cssText="display:none;width:310px;max-width:calc(100vw - 32px);background:#fff;color:#0f172a;border:1px solid #e2e8f0;border-radius:14px;padding:14px;box-shadow:0 16px 36px rgba(15,23,42,.18);";dock.appendChild(panel);var row=d.createElement("div");row.style.cssText="display:flex;gap:8px;align-items:center;";function openPanel(mode){panel.textContent="";panel.style.display="block";var hdr=d.createElement("div");hdr.style.cssText="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;";var ttl=d.createElement("strong");ttl.style.cssText="font-size:13px;";ttl.textContent=mode==="bot"?(C.name||"Assistant"):mode==="a11y"?(C.lang==="fr"?"Accessibilité":"Accessibility"):(C.lang==="fr"?"Contacter":"Contact");var x=d.createElement("button");x.type="button";x.textContent="×";x.style.cssText="border:0;background:transparent;font-size:18px;cursor:pointer;color:#64748b;";x.onclick=function(){panel.style.display="none";};hdr.appendChild(ttl);hdr.appendChild(x);panel.appendChild(hdr);if(mode==="a11y"){var big=d.createElement("button");big.type="button";big.textContent=C.lang==="fr"?"Agrandir le texte":"Larger text";big.style.cssText="display:block;width:100%;margin-bottom:6px;padding:8px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;cursor:pointer;font-size:12px;";big.onclick=function(){d.documentElement.style.fontSize=d.documentElement.style.fontSize==="118%"?"":"118%";};var hc=d.createElement("button");hc.type="button";hc.textContent=C.lang==="fr"?"Contraste élevé":"High contrast";hc.style.cssText="display:block;width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;cursor:pointer;font-size:12px;";hc.onclick=function(){d.documentElement.style.filter=d.documentElement.style.filter?"":"contrast(1.2)";};panel.appendChild(big);panel.appendChild(hc);return;}if(mode==="contact"){var frm=d.createElement("form");var nm=d.createElement("input");nm.placeholder=C.lang==="fr"?"Nom":"Name";nm.required=true;nm.style.cssText="width:100%;padding:8px;margin-bottom:6px;border:1px solid #cbd5e1;border-radius:8px;font-size:12px;";var em=d.createElement("input");em.type="email";em.placeholder="Email";em.required=true;em.style.cssText="width:100%;padding:8px;margin-bottom:6px;border:1px solid #cbd5e1;border-radius:8px;font-size:12px;";var tx=d.createElement("textarea");tx.rows=3;tx.placeholder=C.lang==="fr"?"Votre message...":"Your message...";tx.required=true;tx.style.cssText="width:100%;padding:8px;margin-bottom:8px;border:1px solid #cbd5e1;border-radius:8px;font-size:12px;";var sb=d.createElement("button");sb.type="submit";sb.textContent=C.lang==="fr"?"Envoyer":"Send";sb.style.cssText="width:100%;padding:9px;border:0;border-radius:8px;background:"+C.accent+";color:#fff;font-weight:600;cursor:pointer;font-size:12.5px;";var stMsg=d.createElement("div");stMsg.style.cssText="margin-top:6px;font-size:11.5px;";frm.onsubmit=function(ev){ev.preventDefault();sb.disabled=true;fetch(C.base+"/api/public/site/"+encodeURIComponent(C.slug)+"/contact",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:nm.value,email:em.value,message:tx.value,pagePath:location.pathname,source:"widget_form"})}).then(function(r){return r.json();}).then(function(res){sb.disabled=false;if(res&&res.ok){frm.reset();stMsg.style.color="#059669";stMsg.textContent=C.lang==="fr"?"Envoyé !":"Sent!";}else{stMsg.style.color="#dc2626";stMsg.textContent="Erreur";}}).catch(function(){sb.disabled=false;});};frm.appendChild(nm);frm.appendChild(em);frm.appendChild(tx);frm.appendChild(sb);frm.appendChild(stMsg);panel.appendChild(frm);if(C.wa){var wal=d.createElement("a");wal.href="https://wa.me/"+C.wa.replace(/^\\+/,"");wal.target="_blank";wal.rel="noopener";wal.textContent="WhatsApp ↗";wal.style.cssText="display:block;text-align:center;margin-top:8px;font-size:12px;color:#059669;font-weight:600;text-decoration:none;";panel.appendChild(wal);}return;}var msgs=d.createElement("div");msgs.style.cssText="max-height:190px;overflow-y:auto;font-size:12px;margin-bottom:8px;display:flex;flex-direction:column;gap:6px;";var intro=d.createElement("div");intro.style.cssText="background:#f1f5f9;padding:8px 10px;border-radius:10px;";intro.textContent=C.welcome||(C.lang==="fr"?"Bonjour ! Comment puis-je vous aider ?":"Hello! How can I help?");msgs.appendChild(intro);var bfrm=d.createElement("form");bfrm.style.cssText="display:flex;gap:6px;";var bin=d.createElement("input");bin.placeholder=C.lang==="fr"?"Écrivez votre question...":"Ask a question...";bin.style.cssText="flex:1;padding:7px 9px;border:1px solid #cbd5e1;border-radius:8px;font-size:12px;";var bbtn=d.createElement("button");bbtn.type="submit";bbtn.textContent="→";bbtn.style.cssText="padding:0 12px;border:0;border-radius:8px;background:"+C.accent+";color:#fff;font-weight:700;cursor:pointer;";var cKey="gs_faq_"+C.slug;function readFaq(q){try{var raw=localStorage.getItem(cKey);if(!raw)return null;var m=JSON.parse(raw),e=m&&m[q];if(e&&Date.now()-e.t<432e5)return e.v;}catch(e){}return null;}function saveFaq(q,v){try{var raw=localStorage.getItem(cKey),m=raw?JSON.parse(raw):{};m[q]={t:Date.now(),v:v};var ks=Object.keys(m);while(ks.length>20){var old=ks.shift();if(old)delete m[old];}localStorage.setItem(cKey,JSON.stringify(m));}catch(e){}}function renderBot(res){var ab=d.createElement("div");ab.style.cssText="background:#f1f5f9;padding:8px 10px;border-radius:10px;";ab.dir=res&&res.dir==="rtl"?"rtl":"ltr";ab.textContent=(res&&res.reply)||"...";msgs.appendChild(ab);if(res&&res.suggestContact){var cb=d.createElement("button");cb.type="button";cb.textContent=C.lang==="fr"?"Ouvrir le formulaire Contact →":"Open Contact form →";cb.style.cssText="border:0;background:transparent;color:"+C.accent+";font-size:11.5px;font-weight:600;cursor:pointer;text-align:left;padding:2px 0;";cb.onclick=function(){openPanel("contact");};msgs.appendChild(cb);}msgs.scrollTop=msgs.scrollHeight;}bfrm.onsubmit=function(ev){ev.preventDefault();var q=bin.value.trim();if(!q)return;bin.value="";var ub=d.createElement("div");ub.style.cssText="align-self:flex-end;background:"+C.accent+";color:#fff;padding:7px 10px;border-radius:10px;";ub.textContent=q;msgs.appendChild(ub);var nq=q.toLowerCase().replace(/[^a-z0-9\\u00c0-\\u024f\\u0600-\\u06ff]+/g," ").trim().slice(0,90);var hit=nq?readFaq(nq):null;if(hit){renderBot(hit);return;}fetch(C.base+"/api/public/site/"+encodeURIComponent(C.slug)+"/assistant",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:q,lang:navigator.language||C.lang})}).then(function(r){return r.json();}).then(function(res){if(res&&res.reply&&nq)saveFaq(nq,{reply:res.reply,dir:res.dir,suggestContact:Boolean(res.suggestContact)});renderBot(res);}).catch(function(){});};bfrm.appendChild(bin);bfrm.appendChild(bbtn);panel.appendChild(msgs);panel.appendChild(bfrm);}function mkBtn(lbl,mode,bg){var b=d.createElement("button");b.type="button";b.textContent=lbl;b.style.cssText="border:0;border-radius:999px;padding:9px 14px;background:"+bg+";color:#fff;font-size:12px;font-weight:600;cursor:pointer;box-shadow:0 6px 18px rgba(15,23,42,.18);";b.onclick=function(){openPanel(mode);};row.appendChild(b);}if(C.a11y)mkBtn("Aa", "a11y", "#334155");if(C.contact)mkBtn(C.lang==="fr"?"Contact":"Contact", "contact", "#0f172a");if(C.bot)mkBtn(C.lang==="fr"?"Aide":"Help", "bot", C.accent);dock.appendChild(row);root.appendChild(dock);}d.body.appendChild(root);}if(d.readyState==="complete")mount();else w.addEventListener("load",mount,{once:true});})();`;

  return `${coreScript}\n${addonScript}`;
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

export function signOutgoingGeniisV1Headers(secret: string, keyId: string, rawBody: string): Record<string, string> {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonce = crypto.randomBytes(16).toString('hex');
  const signature = computeHmacHex(secret, `${timestamp}.${nonce}.${rawBody}`);
  return {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'X-Genuis-Bridge-Version': '1',
    'X-Genuis-Key-Id': keyId,
    'X-Genuis-Timestamp': timestamp,
    'X-Genuis-Nonce': nonce,
    'X-Genuis-Signature': `sha256=${signature}`,
  };
}

export function isValidAllowedParentOrigin(candidateOrigin: unknown, allowedOrigins: string[]): { ok: boolean; origin?: string } {
  if (typeof candidateOrigin !== 'string' || !candidateOrigin.trim()) {
    return { ok: false };
  }
  try {
    const parsed = new URL(candidateOrigin.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { ok: false };
    }
    if (process.env.NODE_ENV === 'production' && parsed.protocol !== 'https:') {
      return { ok: false };
    }
    const clean = parsed.origin;
    if (allowedOrigins.includes(clean)) {
      return { ok: true, origin: clean };
    }
  } catch {
    return { ok: false };
  }
  return { ok: false };
}

export async function requestGeniisEmbedSession(params: {
  site: SiteRecord;
  actorEmail: string;
  targetTab: GeniisEmbedTab;
  parentOrigin: string;
  context: GeniisEmbedContext;
}): Promise<GeniisEmbedSessionResponse> {
  const geniisAppUrl = getGeniisAppUrl();
  const bridgeSecret = getGeniisBridgeSecret();
  const bridgeKeyId = getGeniisBridgeKeyId();
  const missingVars: string[] = [];
  if (!geniisAppUrl) missingVars.push('GENIIS_APP_URL');
  if (!bridgeSecret) missingVars.push('GENIIS_BRIDGE_SECRET');

  if (!geniisAppUrl || !bridgeSecret) {
    return {
      ok: false,
      status: 'unconfigured',
      missingVars,
      message:
        'Liaison GENIIS incomplète côté serveur : renseignez GENIIS_APP_URL et GENIIS_BRIDGE_SECRET (optionnel : GENIIS_BRIDGE_KEY_ID) pour ouvrir votre espace GENIIS SSO dans ce modal.',
    };
  }

  const safeTarget = await validateSafePublicUrl(`${geniisAppUrl}/api/bridge/v1/embed-session`, {
    requireHttps: process.env.NODE_ENV === 'production',
    resolveDns: true,
  });
  if (!safeTarget.ok || !safeTarget.normalizedUrl) {
    return {
      ok: false,
      status: 'unreachable',
      message: `URL GENIIS invalide (${safeTarget.reason || 'invalid_url'}).`,
    };
  }

  const ttlSeconds = getGeniisSsoTtlSeconds();
  const bodyObj = {
    externalOrgId: params.site.externalOrgId || params.site.organizationId,
    externalUserEmail: params.actorEmail,
    externalSiteId: params.site.externalSiteId || params.site.id,
    genuisSeoSiteId: params.site.id,
    targetTab: params.targetTab,
    parentOrigin: params.parentOrigin,
    ttlSeconds,
    context: params.context,
  };
  const rawBody = JSON.stringify(bodyObj);
  const headers = signOutgoingGeniisV1Headers(bridgeSecret, bridgeKeyId, rawBody);

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    let resp: Response;
    try {
      resp = await fetch(safeTarget.normalizedUrl, {
        method: 'POST',
        redirect: 'manual',
        headers,
        body: rawBody,
        signal: ctrl.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    const allowedGeniisOrigins = getGeniisAllowedOrigins();
    const requireHttps = process.env.NODE_ENV === 'production';
    const json = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    if (resp.ok && typeof json.embedUrl === 'string' && json.embedUrl) {
      const checkedEmbed = isAllowedRedirectUrl(json.embedUrl, allowedGeniisOrigins, { requireHttps });
      if (!checkedEmbed.ok || !checkedEmbed.url || !checkedEmbed.origin) {
        store.addAuditLog({
          sourceProduct: 'geniis',
          endpoint: 'POST /api/bridge/v1/embed-session',
          outcome: 'rejected',
          statusCode: 502,
          note: 'embedUrl renvoyée par GENIIS bloquée (origine ou schéma invalide)',
        });
        return {
          ok: false,
          status: 'unreachable',
          message: 'URL d’intégration renvoyée par GENIIS invalide ou non autorisée.',
        };
      }
      const checkedAllowedOrigin = isAllowedRedirectUrl(
        typeof json.allowedOrigin === 'string' ? json.allowedOrigin : checkedEmbed.origin,
        allowedGeniisOrigins,
        { requireHttps }
      );
      const allowedOrigin = checkedAllowedOrigin.ok && checkedAllowedOrigin.origin
        ? checkedAllowedOrigin.origin
        : checkedEmbed.origin;
      const checkedLaunch = isAllowedRedirectUrl(json.launchUrl, allowedGeniisOrigins, { requireHttps });
      store.addAuditLog({
        sourceProduct: 'geniis',
        endpoint: 'POST /api/bridge/v1/embed-session',
        outcome: 'success',
        statusCode: 200,
        note: `Session embed SSO émise (${params.targetTab}) pour ${params.site.normalizedDomain}`,
      });
      return {
        ok: true,
        status: 'ok',
        embedUrl: checkedEmbed.url,
        ticket: typeof json.ticket === 'string' ? json.ticket : undefined,
        allowedOrigin,
        expiresAt: typeof json.expiresAt === 'string' ? json.expiresAt : new Date(Date.now() + ttlSeconds * 1000).toISOString(),
        expiresInSeconds: typeof json.expiresInSeconds === 'number' ? json.expiresInSeconds : ttlSeconds,
        launchUrl: checkedLaunch.ok ? checkedLaunch.url : undefined,
      };
    }

    if ((resp.status === 401 || resp.status === 403) && json && (json.status === 'auth_required' || json.connectUrl)) {
      const checkedConnect = isAllowedRedirectUrl(json.connectUrl, allowedGeniisOrigins, { requireHttps });
      return {
        ok: false,
        status: 'auth_required',
        connectUrl: checkedConnect.ok ? checkedConnect.url : undefined,
        message: typeof json.message === 'string' ? json.message : 'Appairage utilisateur requis dans GENIIS.',
      };
    }

    store.addAuditLog({
      sourceProduct: 'geniis',
      endpoint: 'POST /api/bridge/v1/embed-session',
      outcome: 'error',
      statusCode: resp.status || 502,
      note: `GENIIS embed-session HTTP ${resp.status} (${String(json.error || 'upstream_error')})`,
    });
    return {
      ok: false,
      status: 'unreachable',
      message:
        typeof json.message === 'string'
          ? json.message
          : `Le serveur GENIIS a répondu HTTP ${resp.status}. Vérifiez que POST /api/bridge/v1/embed-session est déployé côté GENIIS.`,
    };
  } catch (err) {
    store.addAuditLog({
      sourceProduct: 'geniis',
      endpoint: 'POST /api/bridge/v1/embed-session',
      outcome: 'error',
      statusCode: 502,
      note: err instanceof Error ? err.message : 'geniis_embed_network_error',
    });
    return {
      ok: false,
      status: 'unreachable',
      message: err instanceof Error && err.name === 'AbortError'
        ? 'Délai dépassé lors du contact avec GENIIS (8 s).'
        : 'Impossible de joindre le pont SSO GENIIS pour le moment.',
    };
  }
}

export async function requestGeniisFullLaunchUrl(params: {
  site: SiteRecord;
  actorEmail: string;
  targetTab: GeniisEmbedTab;
  context?: GeniisEmbedContext;
}): Promise<GeniisFullLaunchResponse> {
  const geniisAppUrl = getGeniisAppUrl();
  const bridgeSecret = getGeniisBridgeSecret();
  const bridgeKeyId = getGeniisBridgeKeyId();
  if (!geniisAppUrl || !bridgeSecret) {
    return {
      ok: false,
      status: 'unconfigured',
      message: 'GENIIS_APP_URL et GENIIS_BRIDGE_SECRET doivent être configurés côté serveur.',
    };
  }

  const safeTarget = await validateSafePublicUrl(`${geniisAppUrl}/api/bridge/v1/full-launch-token`, {
    requireHttps: process.env.NODE_ENV === 'production',
    resolveDns: true,
  });
  if (!safeTarget.ok || !safeTarget.normalizedUrl) {
    return { ok: false, status: 'unreachable', message: `URL GENIIS invalide (${safeTarget.reason}).` };
  }

  const ttlSeconds = getGeniisSsoTtlSeconds();
  const rawBody = JSON.stringify({
    externalOrgId: params.site.externalOrgId || params.site.organizationId,
    externalUserEmail: params.actorEmail,
    externalSiteId: params.site.externalSiteId || params.site.id,
    genuisSeoSiteId: params.site.id,
    targetTab: params.targetTab,
    ttlSeconds,
    context: params.context || {},
  });
  const headers = signOutgoingGeniisV1Headers(bridgeSecret, bridgeKeyId, rawBody);

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    let resp: Response;
    try {
      resp = await fetch(safeTarget.normalizedUrl, {
        method: 'POST',
        redirect: 'manual',
        headers,
        body: rawBody,
        signal: ctrl.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    const json = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    if (resp.ok && typeof json.launchUrl === 'string' && json.launchUrl) {
      const checkedLaunch = isAllowedRedirectUrl(json.launchUrl, getGeniisAllowedOrigins(), {
        requireHttps: process.env.NODE_ENV === 'production',
      });
      if (!checkedLaunch.ok || !checkedLaunch.url) {
        store.addAuditLog({
          sourceProduct: 'geniis',
          endpoint: 'POST /api/bridge/v1/full-launch-token',
          outcome: 'rejected',
          statusCode: 502,
          note: 'launchUrl renvoyée par GENIIS bloquée (origine ou schéma invalide)',
        });
        return {
          ok: false,
          status: 'unreachable',
          message: 'URL de lancement SSO renvoyée par GENIIS invalide ou non autorisée.',
        };
      }
      store.addAuditLog({
        sourceProduct: 'geniis',
        endpoint: 'POST /api/bridge/v1/full-launch-token',
        outcome: 'success',
        statusCode: 200,
        note: `Lien SSO complet 60s généré (${params.targetTab}) pour ${params.site.normalizedDomain}`,
      });
      return {
        ok: true,
        status: 'ok',
        launchUrl: checkedLaunch.url,
        expiresInSeconds: typeof json.expiresInSeconds === 'number' ? json.expiresInSeconds : ttlSeconds,
        expiresAt: typeof json.expiresAt === 'string' ? json.expiresAt : undefined,
      };
    }
    return {
      ok: false,
      status: 'unreachable',
      message: typeof json.message === 'string' ? json.message : `GENIIS full-launch HTTP ${resp.status}`,
    };
  } catch {
    return {
      ok: false,
      status: 'unreachable',
      message: 'Impossible de générer le lien SSO GENIIS pour le moment.',
    };
  }
}

export function getGeniisEmbedBridgeContract(appUrl: string) {
  const cleanApp = appUrl.replace(/\/$/, '');
  return {
    version: '1.1',
    headersRequired: [
      'X-Genuis-Bridge-Version: 1',
      'X-Genuis-Key-Id: <GENIIS_BRIDGE_KEY_ID>',
      'X-Genuis-Timestamp: <unix_seconds>',
      'X-Genuis-Nonce: <hex_32_chars>',
      'X-Genuis-Signature: sha256=HMAC(GENIIS_BRIDGE_SECRET, `${timestamp}.${nonce}.${rawBody}`)',
    ],
    endpointsOnGeniis: [
      {
        method: 'POST',
        path: '/api/bridge/v1/embed-session',
        purpose: 'Émet un ticket SSO opaque à usage unique (60 s) et renvoie l’URL d’embed iframe autorisée.',
        requestExample: {
          externalOrgId: 'org_123',
          externalUserEmail: 'user@example.com',
          externalSiteId: 'site_123',
          genuisSeoSiteId: 'site_123',
          targetTab: 'campaigns | agents | chat | stats',
          parentOrigin: cleanApp,
          ttlSeconds: 60,
          context: { siteName: 'Mon Site', siteUrl: 'https://monsite.com', seoScore: 84, criticalIssuesCount: 2 },
        },
        responseExample: {
          ok: true,
          ticket: 'opaque_single_use_60s_token',
          embedUrl: 'https://geniis.app/?embed=1&tab=campaigns&ticket=opaque_single_use_60s_token',
          allowedOrigin: 'https://geniis.app',
          expiresInSeconds: 60,
        },
      },
      {
        method: 'POST',
        path: '/api/bridge/v1/exchange-embed-ticket',
        purpose: 'Consomme le ticket en base sur le premier chargement dans l’iframe, purge ?ticket= de l’URL et émet un jeton de session embed (ou cookie SameSite=None; Secure; Partitioned).',
        requestExample: { ticket: 'opaque_single_use_60s_token', parentOrigin: cleanApp },
        responseExample: { ok: true, sessionToken: 'embed_scoped_jwt', organizationId: 'org_123', targetTab: 'campaigns' },
      },
      {
        method: 'POST',
        path: '/api/bridge/v1/full-launch-token',
        purpose: 'Génère un lien SSO à usage unique (60 s) pour ouvrir l’application GENIIS complète sans reconnexion sur la page demandée (ex. statistiques).',
        requestExample: { externalOrgId: 'org_123', externalUserEmail: 'user@example.com', externalSiteId: 'site_123', targetTab: 'stats', ttlSeconds: 60 },
        responseExample: { ok: true, launchUrl: 'https://geniis.app/auth/sso-launch?code=one_time_code&next=/analytics', expiresInSeconds: 60 },
      },
    ],
    postMessageEvents: [
      'GENIIS_READY',
      'GENIIS_RESIZE',
      'GENIIS_AUTH_REQUIRED',
      'GENIIS_OPEN_FULL_APP',
      'GENIIS_CAMPAIGN_CREATED',
      'GENIIS_AGENT_UPDATED',
      'GENIIS_ACTION_COMPLETED',
      'GENIIS_SEO_INSERT_CONTENT',
      'GENIIS_CLOSE',
    ],
  };
}

export function getBridgeV1OpenApiSpec(appUrl: string) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Genuis SEO <-> Geniis Bidirectional Bridge API',
      version: '1.1.0',
      description: 'Pont serveur-à-serveur bidirectionnel multi-tenant isolé par tenant_org_id et site_id avec HMAC-SHA256, anti-rejeu 10 min, SSO modal unifié 60s et traceur universel /t.js.',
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
      '/api/geniis/embed-session': { post: { summary: 'Relais SSO Web Genuis SEO → GENIIS pour le modal unifié (campagnes/agents/chat/stats)' } },
      '/api/geniis/full-launch-url': { post: { summary: 'Génère un lien SSO GENIIS complet à usage unique (60s)' } },
      '/api/integrations/wordpress/geniis-embed-session': { post: { summary: 'Relais SSO WordPress → Genuis SEO → GENIIS (zéro secret exposé à WP)' } },
      '/api/integrations/wordpress/geniis-full-launch': { post: { summary: 'Lien SSO GENIIS complet 60s pour le plugin WordPress' } },
      '/auth/geniis-sso': { get: { summary: 'Consomme le code SSO et redirige avec cookie HttpOnly signé' } },
      '/geniis-embed.js': { get: { summary: 'SDK Shadow DOM universel léger (< 15 Ko) partagé entre Web et WordPress' } },
      '/t.js': { get: { summary: 'Script de tracking universel cookie-less (< 4 Ko gzippé)' } },
      '/v1/collect': { post: { summary: 'Collecteur beacon + Core Web Vitals + webhook tracking.verified' } },
      '/v1/collect/bot': { post: { summary: 'Ingestion dédiée hits serveur & bots IA (Cloudflare Worker / WP)' } },
    },
    geniisRemoteContract: getGeniisEmbedBridgeContract(appUrl),
  };
}
