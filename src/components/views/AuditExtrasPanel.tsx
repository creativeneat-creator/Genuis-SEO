import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Gauge,
  Image as ImageIcon,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Zap,
} from 'lucide-react';
import type {
  ImageAuditReport,
  Lang,
  PageSpeedStrategyResult,
  ScheduledAuditFrequency,
  ScheduledAuditKind,
  ScheduledAuditRecord,
  SiteRecord,
} from '../../../shared/types';
import { api } from '../../lib/api';

interface AuditExtrasPanelProps {
  site: SiteRecord;
  mode: 'pagespeed' | 'images' | 'scheduled';
  initialScheduled?: ScheduledAuditRecord[];
  onRefreshBootstrap?: () => void;
  lang?: Lang;
}

const scoreTone = (n: number | null) => {
  if (n === null) return 'text-slate-400 border-slate-200 dark:border-slate-800';
  if (n >= 90) return 'text-emerald-600 border-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/30';
  if (n >= 50) return 'text-amber-600 border-amber-400 bg-amber-50/60 dark:bg-amber-950/30';
  return 'text-rose-600 border-rose-400 bg-rose-50/60 dark:bg-rose-950/30';
};

export const AuditExtrasPanel: React.FC<AuditExtrasPanelProps> = ({
  site,
  mode,
  initialScheduled = [],
  onRefreshBootstrap,
  lang = 'fr',
}) => {
  // PageSpeed state
  const [psiUrl, setPsiUrl] = useState(site.siteUrl);
  const [psiBusy, setPsiBusy] = useState(false);
  const [psiMobile, setPsiMobile] = useState<PageSpeedStrategyResult | null>(null);
  const [psiDesktop, setPsiDesktop] = useState<PageSpeedStrategyResult | null>(null);
  const [psiError, setPsiError] = useState('');

  // Image Audit state
  const [imgUrl, setImgUrl] = useState(site.siteUrl);
  const [imgBusy, setImgBusy] = useState(false);
  const [imgReport, setImgReport] = useState<ImageAuditReport | null>(null);
  const [imgFilter, setImgFilter] = useState<'all' | 'critical' | 'warning' | 'good'>('all');
  const [imgError, setImgError] = useState('');

  // Scheduled Audits state
  const [schedules, setSchedules] = useState<ScheduledAuditRecord[]>(initialScheduled);
  const [schLabel, setSchLabel] = useState(`Suivi hebdomadaire — ${site.siteName}`);
  const [schKind, setSchKind] = useState<ScheduledAuditKind>('deep');
  const [schStrategy, setSchStrategy] = useState<'mobile' | 'desktop' | 'both'>('both');
  const [schFreq, setSchFreq] = useState<ScheduledAuditFrequency>('weekly');
  const [schWhen, setSchWhen] = useState(() => {
    const d = new Date(Date.now() + 60 * 60_000);
    return d.toISOString().slice(0, 16);
  });
  const [schThreshold, setSchThreshold] = useState(5);
  const [schBusy, setSchBusy] = useState(false);
  const [schNotice, setSchNotice] = useState('');
  const [schError, setSchError] = useState('');

  useEffect(() => {
    setPsiUrl(site.siteUrl);
    setImgUrl(site.siteUrl);
    setSchLabel(`Suivi hebdomadaire — ${site.siteName}`);
  }, [site.id, site.siteName, site.siteUrl]);

  const reloadSchedules = useCallback(async () => {
    setSchError('');
    try {
      const res = await api.getScheduledAudits(site.id);
      setSchedules(res.scheduledAudits);
    } catch (e) {
      setSchError(e instanceof Error ? e.message : 'Impossible de charger les audits programmés.');
    }
  }, [site.id]);

  useEffect(() => {
    if (mode === 'scheduled') reloadSchedules();
  }, [mode, reloadSchedules]);

  const launchPageSpeed = async () => {
    setPsiBusy(true);
    setPsiError('');
    try {
      const res = await api.runPageSpeedAudit({ siteId: site.id, url: psiUrl, strategy: 'both' });
      setPsiMobile(res.mobile);
      setPsiDesktop(res.desktop);
    } catch (e) {
      setPsiError(e instanceof Error ? e.message : 'Erreur PageSpeed Insights');
    } finally {
      setPsiBusy(false);
    }
  };

  const launchImageAudit = async () => {
    setImgBusy(true);
    setImgError('');
    try {
      const res = await api.runImageAudit({ siteId: site.id, url: imgUrl });
      setImgReport(res.report);
    } catch (e) {
      setImgError(e instanceof Error ? e.message : 'Erreur Audit Images');
    } finally {
      setImgBusy(false);
    }
  };

  const createSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSchBusy(true);
    setSchNotice('');
    setSchError('');
    try {
      const iso = new Date(schWhen).toISOString();
      await api.createScheduledAudit({
        siteId: site.id,
        label: schLabel,
        kind: schKind,
        strategy: schStrategy,
        frequency: schFreq,
        scheduledAt: iso,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        alertDropThresholdPts: schThreshold,
      });
      setSchNotice('Audit programmé enregistré ! Le moteur serveur l’exécutera automatiquement à l’heure prévue.');
      await reloadSchedules();
      onRefreshBootstrap?.();
    } catch (err) {
      setSchError(err instanceof Error ? err.message : 'Erreur lors de la programmation');
    } finally {
      setSchBusy(false);
    }
  };

  // ==================== PAGESPEED OFFICIEL ====================
  if (mode === 'pagespeed') {
    const renderBlock = (title: string, data: PageSpeedStrategyResult | null) => {
      if (!data) return null;
      return (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
              <p className="text-[11px] text-slate-500">
                Source :{' '}
                <strong className={data.source === 'google_psi_official' ? 'text-emerald-600' : 'text-amber-600'}>
                  {data.source === 'google_psi_official'
                    ? 'API Officielle Google PageSpeed Insights v5 (Lighthouse + CrUX)'
                    : 'Indisponible temporairement'}
                </strong>
              </p>
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              {new Date(data.fetchedAt).toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US')}
            </span>
          </div>

          {data.notice && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-900/50 p-3 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{data.notice}</span>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Performance', val: data.scores.performance },
              { label: 'Accessibilité', val: data.scores.accessibility },
              { label: 'Bonnes pratiques', val: data.scores.bestPractices },
              { label: 'SEO Google', val: data.scores.seo },
            ].map((s) => (
              <div key={s.label} className={`rounded-2xl border p-3 text-center ${scoreTone(s.val)}`}>
                <div className="text-2xl font-extrabold font-mono">{s.val ?? '—'}</div>
                <div className="text-[11px] font-medium mt-0.5 text-slate-600 dark:text-slate-300">{s.label}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-2.5"><span className="text-slate-400 block">LCP</span><strong>{data.labMetrics.lcpMs !== null ? `${(data.labMetrics.lcpMs / 1000).toFixed(2)} s` : '—'}</strong></div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-2.5"><span className="text-slate-400 block">CLS</span><strong>{data.labMetrics.cls ?? '—'}</strong></div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-2.5"><span className="text-slate-400 block">INP / FID</span><strong>{data.labMetrics.inpMs !== null ? `${data.labMetrics.inpMs} ms` : '—'}</strong></div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-2.5"><span className="text-slate-400 block">{lang === 'fr' ? 'Réponse serveur' : 'Server response'}</span><strong>{data.labMetrics.ttfbMs !== null ? `${data.labMetrics.ttfbMs} ms` : '—'}</strong></div>
          </div>

          {data.fieldCrux && (
            <div className="rounded-xl border border-indigo-200 dark:border-indigo-900/50 bg-indigo-50/50 dark:bg-indigo-950/20 p-3 text-xs">
              <strong>Données réelles utilisateurs Chrome (CrUX) :</strong>{' '}
              Catégorie <b>{data.fieldCrux.overallCategory || '—'}</b> · LCP {data.fieldCrux.lcpMs ?? '—'} ms · INP {data.fieldCrux.inpMs ?? '—'} ms · CLS {data.fieldCrux.cls ?? '—'}
            </div>
          )}

          {data.opportunities.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-300">Opportunités d’accélération ({data.opportunities.length})</div>
              <div className="gseo-scroll max-h-[260px] pr-1.5 space-y-1.5">
                {data.opportunities.map((o) => (
                  <div key={o.id} className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-800 dark:text-slate-200">{o.title}</span>
                    <span className="font-mono text-amber-600 shrink-0">{o.displayValue || (o.savingsMs ? `-${o.savingsMs} ms` : '')}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      );
    };

    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Gauge className="w-5 h-5 text-indigo-600" />
                Google PageSpeed Insights v5 (Officiel Mobile & Desktop)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Interroge directement le même moteur Lighthouse et les données Chrome CrUX que Google PageSpeed. Aucune note inventée.
              </p>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input value={psiUrl} onChange={(e) => setPsiUrl(e.target.value)} className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs" placeholder="https://votre-site.com" />
            <button type="button" disabled={psiBusy} onClick={launchPageSpeed} className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-xs font-bold disabled:opacity-60">
              {psiBusy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
              {psiBusy ? 'Analyse Google en cours...' : 'Analyser avec Google PageSpeed'}
            </button>
          </div>
          {psiError && <div className="text-xs text-rose-600 font-medium">{psiError}</div>}
        </div>
        <div className="grid lg:grid-cols-2 gap-4">
          {renderBlock('Rapport Mobile (priorité Google)', psiMobile)}
          {renderBlock('Rapport Desktop', psiDesktop)}
        </div>
      </div>
    );
  }

  // ==================== AUDIT IMAGES ====================
  if (mode === 'images') {
    const filtered = (imgReport?.items || []).filter((it) => imgFilter === 'all' || it.severity === imgFilter);
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ImageIcon className="w-5 h-5 text-teal-600" />
            Audit Approfondi des Images (Indexation, LCP, CLS & Poids)
          </h2>
          <p className="text-xs text-slate-500">
            Détecte les images cassées (404/403), bloquées par robots.txt, trop lourdes, sans ALT/dimensions, au mauvais format (vs WebP/AVIF) ou ralentissant l’affichage principal.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input value={imgUrl} onChange={(e) => setImgUrl(e.target.value)} className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs" placeholder="https://votre-site.com" />
            <button type="button" disabled={imgBusy} onClick={launchImageAudit} className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 text-xs font-bold disabled:opacity-60">
              {imgBusy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ImageIcon className="w-4 h-4" />}
              {imgBusy ? 'Scan en cours...' : 'Auditer les images'}
            </button>
          </div>
          {imgError && <div className="text-xs text-rose-600">{imgError}</div>}
        </div>

        {imgReport && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 text-center text-xs">
              <div className={`rounded-xl border p-3 ${scoreTone(imgReport.healthScore)}`}><div className="text-xl font-extrabold font-mono">{imgReport.healthScore}</div><div>Santé /100</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-3"><div className="text-xl font-extrabold font-mono">{imgReport.totalImages}</div><div className="text-slate-500">Images</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-3"><div className="text-xl font-extrabold font-mono text-rose-600">{imgReport.brokenCount}</div><div className="text-slate-500">Cassées</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-3"><div className="text-xl font-extrabold font-mono text-amber-600">{imgReport.missingAltCount}</div><div className="text-slate-500">Sans ALT</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-3"><div className="text-xl font-extrabold font-mono text-orange-600">{imgReport.nonModernCount}</div><div className="text-slate-500">Non WebP/AVIF</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-3"><div className="text-xl font-extrabold font-mono text-emerald-600">-{imgReport.estimatedSavingsKb} Ko</div><div className="text-slate-500">Gain estimé</div></div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex gap-1.5">
                  {(['all', 'critical', 'warning', 'good'] as const).map((f) => (
                    <button key={f} type="button" onClick={() => setImgFilter(f)} className={`px-2.5 py-1 rounded-lg border font-semibold ${imgFilter === f ? 'bg-slate-900 text-white dark:bg-indigo-600' : 'border-slate-200 dark:border-slate-700'}`}>
                      {f === 'all' ? 'Toutes' : f === 'critical' ? 'Critiques' : f === 'warning' ? 'À améliorer' : 'OK'}
                    </button>
                  ))}
                </div>
                <span className={imgReport.hasOgImage ? 'text-emerald-600 font-semibold' : 'text-amber-600 font-semibold'}>
                  {imgReport.hasOgImage ? 'og:image présent' : 'og:image manquant'}
                  {imgReport.robotsDisallowsImages ? ' · ⚠ robots.txt bloque des images' : ''}
                </span>
              </div>

              <div className="gseo-scroll max-h-[420px] pr-1.5 space-y-2">
                {filtered.map((it) => (
                  <div key={it.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-mono font-bold truncate max-w-[420px]">{it.filename}</div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[10px]">{it.format}</span>
                        {it.httpStatus !== null && <span className={`font-mono text-[10px] font-bold ${it.httpStatus >= 400 ? 'text-rose-600' : 'text-emerald-600'}`}>HTTP {it.httpStatus}</span>}
                        {it.contentLengthBytes !== null && <span className="font-mono text-[10px] text-slate-500">{Math.round(it.contentLengthBytes / 1024)} Ko</span>}
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${it.severity === 'critical' ? 'bg-rose-100 text-rose-700' : it.severity === 'warning' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>
                          {it.severity === 'critical' ? 'Critique' : it.severity === 'warning' ? 'Avertissement' : 'OK'}
                        </span>
                      </div>
                    </div>
                    {it.seoIssues.length > 0 ? (
                      <ul className="list-disc list-inside text-[11px] text-slate-600 dark:text-slate-300">
                        {it.seoIssues.map((iss) => <li key={iss}>{iss}</li>)}
                      </ul>
                    ) : (
                      <div className="text-[11px] text-emerald-600 inline-flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Conforme SEO & performance</div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== AUDITS PROGRAMMÉS ====================
  return (
    <div className="space-y-4">
      <form onSubmit={createSchedule} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
        <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <CalendarClock className="w-5 h-5 text-indigo-600" />
          Programmer un Audit Automatique
        </h2>
        <p className="text-xs text-slate-500">
          Les audits programmés se lancent automatiquement côté serveur à la date et heure choisies, avec alerte si le score chute.
        </p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <input value={schLabel} onChange={(e) => setSchLabel(e.target.value)} placeholder="Libellé de la programmation" className="rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2" />
          <select value={schKind} onChange={(e) => setSchKind(e.target.value as ScheduledAuditKind)} className="rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2">
            <option value="deep">Audit SEO approfondi</option>
            <option value="express">Audit SEO express</option>
            <option value="pagespeed">Google PageSpeed Officiel</option>
            <option value="images">Audit Images complet</option>
          </select>
          <select value={schFreq} onChange={(e) => setSchFreq(e.target.value as ScheduledAuditFrequency)} className="rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2">
            <option value="once">Une seule fois</option>
            <option value="daily">Quotidien</option>
            <option value="weekly">Hebdomadaire</option>
            <option value="monthly">Mensuel</option>
          </select>
          <input type="datetime-local" value={schWhen} onChange={(e) => setSchWhen(e.target.value)} className="rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2" />
          <select value={schStrategy} onChange={(e) => setSchStrategy(e.target.value as 'mobile' | 'desktop' | 'both')} className="rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2">
            <option value="both">Mobile + Desktop</option>
            <option value="mobile">Mobile uniquement</option>
            <option value="desktop">Desktop uniquement</option>
          </select>
          <label className="flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2">
            <span className="text-slate-500">Alerte si chute ≥</span>
            <input type="number" min={1} max={50} value={schThreshold} onChange={(e) => setSchThreshold(Number(e.target.value))} className="w-12 bg-transparent font-bold outline-none" />
            <span>pts</span>
          </label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-medium">
            {schNotice && <span className="text-emerald-600">{schNotice}</span>}
            {schError && <span className="text-rose-600">{schError}</span>}
          </div>
          <button type="submit" disabled={schBusy} className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-xs font-bold disabled:opacity-60">
            <Plus className="w-4 h-4" /> Programmer
          </button>
        </div>
      </form>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">Audits programmés ({schedules.length})</h3>
        <div className="gseo-scroll max-h-[380px] pr-1.5 space-y-2.5">
          {schedules.length === 0 ? (
            <div className="text-xs text-slate-500 py-6 text-center">Aucun audit programmé pour ce site.</div>
          ) : (
            schedules.map((s) => (
              <div key={s.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 text-xs flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="font-bold text-slate-900 dark:text-white">{s.label}</div>
                  <div className="text-[11px] text-slate-500">
                    Type : <b>{s.kind}</b> · Fréquence : <b>{s.frequency}</b> · Prochain lancement : <b>{new Date(s.scheduledAt).toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US')}</b> ({s.timezone})
                  </div>
                  {s.lastRunAt && (
                    <div className={`text-[11px] ${s.lastStatus === 'regression_alert' ? 'text-rose-600 font-semibold' : 'text-emerald-600'}`}>
                      Dernier run ({s.runCount}) : {s.lastScore !== undefined ? `${s.lastScore}/100 · ` : ''}{s.lastNote}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      setSchError('');
                      try {
                        await api.runScheduledAuditNow(s.id);
                        reloadSchedules();
                        onRefreshBootstrap?.();
                      } catch (err) {
                        setSchError(err instanceof Error ? err.message : 'Impossible de lancer cet audit.');
                      }
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold"
                  >
                    Lancer maintenant
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      setSchError('');
                      try {
                        await api.updateScheduledAudit(s.id, { status: s.status === 'active' ? 'paused' : 'active' });
                        reloadSchedules();
                      } catch (err) {
                        setSchError(err instanceof Error ? err.message : 'Impossible de modifier cet audit.');
                      }
                    }}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
                    title={s.status === 'active' ? 'Mettre en pause' : 'Reprendre'}
                  >
                    {s.status === 'active' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      setSchError('');
                      try {
                        await api.deleteScheduledAudit(s.id);
                        reloadSchedules();
                      } catch (err) {
                        setSchError(err instanceof Error ? err.message : 'Impossible de supprimer cet audit.');
                      }
                    }}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
