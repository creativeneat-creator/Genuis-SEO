import React, { useState } from 'react';
import { Check, CheckCircle2, Copy, Download, KeyRound, Play, RefreshCw, RotateCw, Send, ShieldAlert, Trash2, Wrench } from 'lucide-react';
import type {
  DlqItem,
  InfrastructureMetrics,
  IntegrationAuditLog,
  IntegrationOutboxItem,
  Lang,
  SiteRecord,
} from '../../../shared/types';
import { api } from '../../lib/api';
import { UniversalDeployPanel } from './UniversalDeployPanel';

interface IntegrationsViewProps {
  lang: Lang;
  site?: SiteRecord;
  latestIssueId?: string;
  outbox: IntegrationOutboxItem[];
  dlq: DlqItem[];
  auditLogs: IntegrationAuditLog[];
  geniisExposedTools: string[];
  whatsadsOAuthSpecs: {
    clientId: string;
    authorizeEndpoint: string;
    tokenEndpoint: string;
    pkceRequired: boolean;
    scopes: string[];
  };
  infra: InfrastructureMetrics;
  appUrl: string;
  onRefresh: () => void;
}

export const IntegrationsView: React.FC<IntegrationsViewProps> = ({
  lang,
  site,
  latestIssueId,
  outbox,
  dlq,
  auditLogs,
  geniisExposedTools,
  whatsadsOAuthSpecs,
  infra,
  appUrl,
  onRefresh,
}) => {
  const [sandboxOut, setSandboxOut] = useState<string>('');
  const [pullMsg, setPullMsg] = useState<string>('');
  const [busy, setBusy] = useState(false);

  // 10 Geniis Tools interactive tester
  const [selectedTool, setSelectedTool] = useState<string>('get_seo_summary');
  const [humanApproved, setHumanApproved] = useState(false);
  const [toolOutput, setToolOutput] = useState<string>('');

  const runGeniisTest = async () => {
    setBusy(true);
    try {
      const res = await api.geniisSandboxTest('upsert');
      setSandboxOut(JSON.stringify(res, null, 2));
      onRefresh();
    } catch (err) {
      setSandboxOut(err instanceof Error ? err.message : 'Erreur test HMAC');
    } finally {
      setBusy(false);
    }
  };

  const runTool = async () => {
    setBusy(true);
    try {
      const res = await api.executeGeniisTool(selectedTool, {
        siteId: site?.id,
        humanApproved,
        payload: {
          targetKeyword: site?.siteName || 'seo local',
          ...(latestIssueId ? { issueId: latestIssueId } : {}),
        },
      });
      setToolOutput(JSON.stringify(res, null, 2));
      onRefresh();
    } catch (err) {
      setToolOutput(`BLOQUÉ / ERREUR : ${err instanceof Error ? err.message : 'refusé'}`);
      onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const runWhatsAdsPull = async () => {
    setBusy(true);
    setPullMsg('');
    try {
      const res = await api.whatsadsPull();
      setPullMsg(`Synchronisation WhatsAds : ${res.pulled} actif(s) récupéré(s) (${res.mode}).`);
      onRefresh();
    } catch (err) {
      setPullMsg(err instanceof Error ? err.message : 'Erreur pull');
    } finally {
      setBusy(false);
    }
  };

  const sendWhatsAdsFeedback = async () => {
    if (!site) return;
    setBusy(true);
    try {
      const res = await api.whatsadsDispatchEvent(site.id);
      setPullMsg(
        res.sent
          ? 'Événement seo.audit.completed envoyé vers WhatsAds.'
          : `Événement mis en outbox transactionnelle (${res.reason || 'standby autonome'}).`
      );
      onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleReplayDlq = async (id: string) => {
    await api.replayDlqItem(id);
    onRefresh();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white">
          {lang === 'fr' ? 'WordPress, Connecteurs Geniis & WhatsAds' : 'WordPress, Geniis & WhatsAds Connectors'}
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
          {lang === 'fr'
            ? 'Reliez vos trois plateformes autonomes en toute sécurité, testez les assistants Geniis et suivez l’état de synchronisation.'
            : 'Securely connect your three autonomous platforms, test Geniis assistants, and monitor synchronization health.'}
        </p>
      </div>

      {/* Geniis Bridge */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Connexion sécurisée Geniis (Synchronisation & accès direct)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Échanges signés et protégés contre la réutilisation ·{' '}
              {infra.bridges.geniisConfigured ? 'Liaison active et vérifiée' : 'Activation à finaliser par votre administrateur'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href="/api/bridge/v1/openapi.json"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <span>OpenAPI JSON</span>
            </a>
            <button
              onClick={runGeniisTest}
              disabled={busy}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Tester la liaison sécurisée</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {[
            { m: 'POST', p: '/api/bridge/v1/sync-site', d: 'Synchronisation idempotente upsert/disconnect + Audit Express asynchrone' },
            { m: 'POST', p: '/api/bridge/v1/sync-batch', d: 'Rattrapage batch jusqu’à 100 sites + POST /sites-summaries anti-N+1' },
            { m: 'POST', p: '/api/bridge/v1/launch-token', d: 'Code SSO 60s → GET /auth/geniis-sso?code=… (cookie HttpOnly signé)' },
            { m: 'GET', p: '/t.js · POST /v1/collect', d: 'Traceur universel < 4 Ko cookie-less + CWV + webhook tracking.verified' },
          ].map((ep) => (
            <div key={ep.p} className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 p-3.5">
              <p className="font-mono text-teal-600 dark:text-teal-400 font-medium break-all">
                {ep.m} {ep.p}
              </p>
              <p className="text-slate-600 dark:text-slate-400 mt-1">{ep.d}</p>
            </div>
          ))}
        </div>

        {site && (
          <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 p-3.5 text-xs space-y-1">
            <p className="font-medium text-slate-800 dark:text-slate-200">Traceur universel /t.js (site actif : {site.siteName})</p>
            <p className="font-mono text-[11px] text-teal-600 dark:text-teal-400 break-all">
              {`<script async defer src="${appUrl}/t.js?key=${site.genuisSiteKey}" data-genius-key="${site.genuisSiteKey}"></script>`}
            </p>
          </div>
        )}

        {sandboxOut && (
          <pre className="p-3.5 rounded-xl bg-slate-950 text-teal-300 text-[11px] font-mono overflow-x-auto">
            {sandboxOut}
          </pre>
        )}
      </section>

      {/* 10 Geniis Structured Agent Tools Gateway */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Wrench className="w-4 h-4 text-teal-500" />
            <span>Passerelle des 10 outils structurés Geniis AI (§14.3)</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Aucun accès DB direct accordé aux agents. L’outil <code className="font-mono">apply_approved_seo_fix</code> renvoie HTTP 403 sans validation humaine explicite.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <select
            value={selectedTool}
            onChange={(e) => setSelectedTool(e.target.value)}
            className="flex-1 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs font-mono"
          >
            {geniisExposedTools.map((tool) => (
              <option key={tool} value={tool}>{tool}</option>
            ))}
          </select>
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 min-h-[44px] px-2 cursor-pointer whitespace-nowrap">
            <input
              type="checkbox"
              checked={humanApproved}
              onChange={(e) => setHumanApproved(e.target.checked)}
              className="w-4 h-4 accent-teal-600"
            />
            <span>Validation humaine</span>
          </label>
          <button
            onClick={runTool}
            disabled={busy}
            className="min-h-[44px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium whitespace-nowrap"
          >
            Exécuter l’outil
          </button>
        </div>

        {toolOutput && (
          <pre className="p-3.5 rounded-xl bg-slate-950 text-teal-300 text-[11px] font-mono overflow-x-auto max-h-64">
            {toolOutput}
          </pre>
        )}
      </section>

      {/* WhatsAds Bridge + OAuth 2.0 PKCE Specs */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Liaison WhatsAds (vitrines locales & connexion sécurisée)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Synchronisation automatique toutes les 6 h · Échanges chiffrés et autorisations validées par l’utilisateur
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={runWhatsAdsPull}
              disabled={busy}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Pull actifs</span>
            </button>
            <button
              onClick={sendWhatsAdsFeedback}
              disabled={busy || !site?.externalSiteId}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-slate-900 dark:bg-teal-600 text-white text-xs font-medium disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Envoyer score SEO</span>
            </button>
          </div>
        </div>

        <details className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 p-3.5 text-xs">
          <summary className="cursor-pointer font-medium text-slate-700 dark:text-slate-300">
            {lang === 'fr' ? 'Paramètres techniques (réservés à votre équipe technique)' : 'Technical details (for developers)'}
          </summary>
          <div className="mt-2.5 space-y-1 font-mono text-[11px]">
            <p className="text-slate-500">Client ID : <span className="text-slate-900 dark:text-white">{whatsadsOAuthSpecs.clientId}</span></p>
            <p className="text-slate-500">Authorize : <span className="text-slate-900 dark:text-white break-all">{whatsadsOAuthSpecs.authorizeEndpoint}</span></p>
            <p className="text-slate-500">Token : <span className="text-slate-900 dark:text-white break-all">{whatsadsOAuthSpecs.tokenEndpoint}</span></p>
            <p className="text-slate-500">Autorisations : {whatsadsOAuthSpecs.scopes.join(', ')}</p>
          </div>
        </details>

        {pullMsg && <p className="text-xs text-teal-600 dark:text-teal-400">{pullMsg}</p>}

        <div className="overflow-x-auto gseo-scroll max-h-[420px]">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="py-2 pr-4 font-medium">Événement</th>
                <th className="py-2 px-3 font-medium">Actif</th>
                <th className="py-2 px-3 font-medium">Idempotency Key</th>
                <th className="py-2 pl-3 font-medium text-right">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {outbox.slice(0, 6).map((ob) => (
                <tr key={ob.id}>
                  <td className="py-2.5 pr-4 font-mono text-slate-900 dark:text-white">{ob.eventType}</td>
                  <td className="py-2.5 px-3 font-mono text-slate-500">{ob.canonicalAssetId}</td>
                  <td className="py-2.5 px-3 font-mono text-slate-500 truncate max-w-[180px]">{ob.idempotencyKey}</td>
                  <td className="py-2.5 pl-3 text-right text-slate-700 dark:text-slate-300">{ob.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Failed Sync Queue */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-500" />
            <span>{lang === 'fr' ? 'Synchronisations en attente de reprise' : 'Sync items awaiting retry'}</span>
          </h2>
          <span className="font-mono text-xs text-slate-500">{dlq.length}</span>
        </div>
        {dlq.length === 0 ? (
          <p className="text-xs text-slate-500">{lang === 'fr' ? 'Aucune synchronisation en échec actuellement.' : 'No failed sync items right now.'}</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs gseo-scroll max-h-[380px] pr-1">
            {dlq.map((item) => (
              <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-slate-900 dark:text-white">{item.eventType} · {item.sourceProduct}</p>
                  <p className="text-slate-500 truncate">{item.errorReason}</p>
                </div>
                <button
                  onClick={() => handleReplayDlq(item.id)}
                  className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1.5 shrink-0"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Rejouer</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* WordPress Plugin & Laravel/Composer SDK ZIP Downloads */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">Plugin WordPress Rank Math Pro+ (.ZIP)</h2>
              {site?.wpBridgeSecretConfigured && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" /> HMAC actif
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Suite SEO complète : Sitemaps XML, <code className="font-mono">/llms.txt</code>, Score 0–100 & Anti-Cannibalisation, Schema Graph, Breadcrumbs, OpenGraph, Redirections Regex/404, IndexNow, WooCommerce, Rôles & hreflang. Traceur <code className="font-mono">/t.js</code> préconfiguré pour{' '}
              <span className="font-mono">{site?.genuisSiteKey || 'votre site'}</span>.
            </p>
            {site && (
              <WpBridgeCredentialsBox site={site} lang={lang} onRefresh={onRefresh} />
            )}
          </div>
          <a
            href={`/api/wordpress/download?siteKey=${encodeURIComponent(site?.genuisSiteKey || '')}`}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium whitespace-nowrap w-fit"
          >
            <Download className="w-4 h-4" />
            <span>Télécharger WordPress (.ZIP)</span>
          </a>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 flex flex-col justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Package Laravel / Composer SDK V1.0 (.ZIP)</h2>
            <p className="text-xs text-slate-500 mt-1">
              Client PHP 8.1+ (<code className="font-mono">GeniusSeoClient</code>, signature HMAC-SHA256 Bridge V1, middleware <code className="font-mono">TrackAiBots</code> vers <code className="font-mono">/v1/collect/bot</code>).
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              api.downloadProtectedFile(
                `/api/sdk/laravel/download?siteKey=${encodeURIComponent(site?.genuisSiteKey || '')}`,
                'genius-seo-laravel-sdk-1.0.0.zip'
              )
            }
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl border border-teal-500/40 text-teal-700 dark:text-teal-300 hover:bg-teal-500/10 text-sm font-medium whitespace-nowrap w-fit"
          >
            <Download className="w-4 h-4" />
            <span>Télécharger SDK Laravel (.ZIP)</span>
          </button>
        </div>
      </section>

      {/* Universal Multi-Technology Deploy Hub (Cloudflare, Shopify, Webflow, Next.js, Nginx, Apache, HTML/GTM, JSON) */}
      <UniversalDeployPanel site={site} lang={lang} />

      {/* Sanitized Integration Audit Logs */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Journal d’audit des ponts (jetons & signatures jamais journalisés)
          </h2>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs gseo-scroll max-h-[380px] pr-1">
          {auditLogs.slice(0, 10).map((log) => (
            <div key={log.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <div className="min-w-0">
                <span className="font-mono text-slate-900 dark:text-white">{log.endpoint}</span>
                <span className="text-slate-400 mx-1.5">·</span>
                <span className="text-slate-600 dark:text-slate-400">{log.note}</span>
              </div>
              <span className="font-mono tabular-nums text-slate-500 shrink-0">
                HTTP {log.statusCode} · {log.outcome}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

const WpBridgeCredentialsBox: React.FC<{ site: SiteRecord; lang: Lang; onRefresh: () => void }> = ({
  site,
  lang,
  onRefresh,
}) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<{ siteKey: string; keyId: string; secret: string } | null>(null);

  const handleCopy = (label: string, val: string) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedKey(label);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleRotate = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await api.rotateWordPressCredentials(site.id);
      setRevealed({ siteKey: res.siteKey, keyId: res.keyId, secret: res.secret });
      onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erreur de génération.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.revokeWordPressCredentials(site.id);
      setRevealed(null);
      onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erreur de révocation.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 p-3.5 space-y-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
          <KeyRound className="w-3.5 h-3.5 text-teal-600" />
          {lang === 'fr' ? 'Identifiants Bridge V1 HMAC (par site)' : 'Bridge V1 HMAC credentials (per site)'}
        </span>
        {site.wpBridgeKeyId && (
          <span className="font-mono text-[11px] text-slate-500">Key ID : {site.wpBridgeKeyId}</span>
        )}
      </div>
      <p className="text-[11px] text-slate-600 dark:text-slate-400">
        {lang === 'fr'
          ? '1) Installez le ZIP dans WordPress · 2) Générez un secret HMAC dédié ici · 3) Collez Site Key, Key ID et Secret dans Genuis SEO → Réglages & Test HMAC.'
          : '1) Upload ZIP to WordPress · 2) Generate a per-site HMAC secret here · 3) Paste Site Key, Key ID, and Secret in Genuis SEO → Settings & HMAC Test.'}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={handleRotate}
          className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-semibold disabled:opacity-50"
        >
          <KeyRound className="w-3 h-3" />
          <span>{site.wpBridgeSecretConfigured ? 'Renouveler le secret HMAC' : 'Générer un secret HMAC'}</span>
        </button>
        {site.wpBridgeSecretConfigured && (
          <button
            type="button"
            disabled={busy}
            onClick={handleRevoke}
            className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-400 text-[11px] font-semibold disabled:opacity-50"
          >
            <Trash2 className="w-3 h-3" />
            <span>Révoquer</span>
          </button>
        )}
      </div>
      {error && <p className="text-[11px] text-rose-600">{error}</p>}
      {revealed && (
        <div className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 p-3 space-y-2">
          <p className="text-[11px] font-semibold text-amber-900 dark:text-amber-200">
            Copiez ces valeurs maintenant — le secret HMAC ne sera plus réaffiché.
          </p>
          {[
            ['Site Key', revealed.siteKey],
            ['Key ID', revealed.keyId],
            ['Secret HMAC', revealed.secret],
          ].map(([label, val]) => (
            <div key={label} className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 rounded-md px-2.5 py-1.5 border border-amber-200/70 dark:border-amber-800/50">
              <div className="min-w-0">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 block">{label}</span>
                <code className="font-mono text-[11px] text-slate-900 dark:text-white break-all">{val}</code>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(label, val)}
                className="shrink-0 p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
                title="Copier"
              >
                {copiedKey === label ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-500" />}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
