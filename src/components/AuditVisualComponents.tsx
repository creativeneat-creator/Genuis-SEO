import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Check,
  ExternalLink,
  Globe,
  Languages,
  Maximize2,
  Monitor,
  Play,
  Share2,
  Smartphone,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import type {
  AuditEntityKind,
  AuditIssue,
  InsightRadarAxis,
  KeywordProminenceItem,
  QuickChecklistItem,
  ReportLang,
  SiteLanguageProfile,
  SiteVisualPreview,
  YouTubeAuditResult,
} from '../../shared/types';
import { api } from '../lib/api';

const REPORT_DICT: Record<
  ReportLang,
  {
    dir: 'ltr' | 'rtl';
    label: string;
    previewTitle: string;
    desktop: string;
    mobile: string;
    googleCard: string;
    socialCard: string;
    liveCapture: string;
    ogPreview: string;
    minimalCard: string;
    loadingCapture: string;
    siteLanguage: string;
    reportLanguage: string;
    originalNote: string;
    radarTitle: string;
    quickWins: string;
    checklistTitle: string;
    prominenceTitle: string;
    copySnippet: string;
    copied: string;
    axes: Record<InsightRadarAxis['id'], string>;
    entities: Record<AuditEntityKind, string>;
  }
> = {
  fr: {
    dir: 'ltr',
    label: 'Français',
    previewTitle: 'Aperçu Miroir Live',
    desktop: 'Bureau',
    mobile: 'Mobile',
    googleCard: 'Google',
    socialCard: 'Réseaux',
    liveCapture: 'Capture réelle',
    ogPreview: 'Aperçu OpenGraph',
    minimalCard: 'Aperçu métadonnées',
    loadingCapture: 'Capture en cours…',
    siteLanguage: 'Langue du site',
    reportLanguage: 'Langue du rapport',
    originalNote: 'Les extraits du site restent dans leur langue d’origine.',
    radarTitle: 'Radar de santé 6 axes',
    quickWins: 'Gains rapides (fort impact / effort faible)',
    checklistTitle: 'Diagnostic rapide pas-à-pas',
    prominenceTitle: 'Proéminence des termes détectés',
    copySnippet: 'Copier',
    copied: 'Copié',
    axes: {
      technical: 'Technique',
      content: 'Contenu',
      speed: 'Vitesse',
      ux_a11y: 'UX & A11y',
      security: 'Sécurité',
      ai_geo: 'IA / GEO',
    },
    entities: {
      website: 'Site web',
      webapp_pwa: 'Application PWA',
      youtube_video: 'Vidéo YouTube',
      youtube_channel: 'Chaîne YouTube',
      ecommerce_product: 'Page produit',
      local_business: 'Commerce local',
    },
  },
  en: {
    dir: 'ltr',
    label: 'English',
    previewTitle: 'Live Mirror Preview',
    desktop: 'Desktop',
    mobile: 'Mobile',
    googleCard: 'Google',
    socialCard: 'Social',
    liveCapture: 'Live capture',
    ogPreview: 'OpenGraph preview',
    minimalCard: 'Metadata preview',
    loadingCapture: 'Capturing…',
    siteLanguage: 'Site language',
    reportLanguage: 'Report language',
    originalNote: 'Quoted site extracts remain in their original language.',
    radarTitle: '6-Axis Health Radar',
    quickWins: 'Quick wins (high impact / low effort)',
    checklistTitle: 'Step-by-step quick checklist',
    prominenceTitle: 'Detected keyword prominence',
    copySnippet: 'Copy',
    copied: 'Copied',
    axes: {
      technical: 'Technical',
      content: 'Content',
      speed: 'Speed',
      ux_a11y: 'UX & A11y',
      security: 'Security',
      ai_geo: 'AI / GEO',
    },
    entities: {
      website: 'Website',
      webapp_pwa: 'PWA App',
      youtube_video: 'YouTube Video',
      youtube_channel: 'YouTube Channel',
      ecommerce_product: 'Product Page',
      local_business: 'Local Business',
    },
  },
  es: {
    dir: 'ltr',
    label: 'Español',
    previewTitle: 'Vista Previa Espejo',
    desktop: 'Escritorio',
    mobile: 'Móvil',
    googleCard: 'Google',
    socialCard: 'Redes',
    liveCapture: 'Captura real',
    ogPreview: 'Vista OpenGraph',
    minimalCard: 'Vista de metadatos',
    loadingCapture: 'Capturando…',
    siteLanguage: 'Idioma del sitio',
    reportLanguage: 'Idioma del informe',
    originalNote: 'Los extractos citados permanecen en su idioma original.',
    radarTitle: 'Radar de salud 6 ejes',
    quickWins: 'Victorias rápidas',
    checklistTitle: 'Lista de verificación rápida',
    prominenceTitle: 'Prominencia de términos clave',
    copySnippet: 'Copiar',
    copied: 'Copiado',
    axes: {
      technical: 'Técnico',
      content: 'Contenido',
      speed: 'Velocidad',
      ux_a11y: 'UX y A11y',
      security: 'Seguridad',
      ai_geo: 'IA / GEO',
    },
    entities: {
      website: 'Sitio web',
      webapp_pwa: 'App PWA',
      youtube_video: 'Video YouTube',
      youtube_channel: 'Canal YouTube',
      ecommerce_product: 'Producto',
      local_business: 'Negocio local',
    },
  },
  pt: {
    dir: 'ltr',
    label: 'Português',
    previewTitle: 'Prévia Espelho ao Vivo',
    desktop: 'Desktop',
    mobile: 'Celular',
    googleCard: 'Google',
    socialCard: 'Redes',
    liveCapture: 'Captura real',
    ogPreview: 'Prévia OpenGraph',
    minimalCard: 'Prévia de metadados',
    loadingCapture: 'Capturando…',
    siteLanguage: 'Idioma do site',
    reportLanguage: 'Idioma do relatório',
    originalNote: 'Os trechos do site permanecem no idioma original.',
    radarTitle: 'Radar de saúde 6 eixos',
    quickWins: 'Ganhos rápidos',
    checklistTitle: 'Checklist rápido passo a passo',
    prominenceTitle: 'Proeminência de termos',
    copySnippet: 'Copiar',
    copied: 'Copiado',
    axes: {
      technical: 'Técnico',
      content: 'Conteúdo',
      speed: 'Velocidade',
      ux_a11y: 'UX & A11y',
      security: 'Segurança',
      ai_geo: 'IA / GEO',
    },
    entities: {
      website: 'Site',
      webapp_pwa: 'App PWA',
      youtube_video: 'Vídeo YouTube',
      youtube_channel: 'Canal YouTube',
      ecommerce_product: 'Produto',
      local_business: 'Negócio local',
    },
  },
  ar: {
    dir: 'rtl',
    label: 'العربية',
    previewTitle: 'معاينة المرآة المباشرة',
    desktop: 'سطح المكتب',
    mobile: 'الهاتف',
    googleCard: 'Google',
    socialCard: 'التواصل',
    liveCapture: 'لقطة فعلية',
    ogPreview: 'معاينة OpenGraph',
    minimalCard: 'معاينة البيانات',
    loadingCapture: 'جاري الالتقاط…',
    siteLanguage: 'لغة الموقع',
    reportLanguage: 'لغة التقرير',
    originalNote: 'تبقى المقتطفات المقتبسة من الموقع بلغتها الأصلية.',
    radarTitle: 'رادار الصحة (6 محاور)',
    quickWins: 'مكاسب سريعة',
    checklistTitle: 'قائمة الفحص السريع',
    prominenceTitle: 'أبرز الكلمات المكتشفة',
    copySnippet: 'نسخ',
    copied: 'تم النسخ',
    axes: {
      technical: 'تقني',
      content: 'المحتوى',
      speed: 'السرعة',
      ux_a11y: 'تجربة المستخدم',
      security: 'الأمان',
      ai_geo: 'الذكاء الاصطناعي',
    },
    entities: {
      website: 'موقع ويب',
      webapp_pwa: 'تطبيق PWA',
      youtube_video: 'فيديو يوتيوب',
      youtube_channel: 'قناة يوتيوب',
      ecommerce_product: 'صفحة منتج',
      local_business: 'نشاط محلي',
    },
  },
};

function proxyImg(url?: string): string | undefined {
  if (!url) return undefined;
  if (url.startsWith('data:image/')) return url;
  return `/api/proxy/image?url=${encodeURIComponent(url)}`;
}

export const ReportLanguageBar: React.FC<{
  reportLang: ReportLang;
  onChangeReportLang: (l: ReportLang) => void;
  languageProfile?: SiteLanguageProfile;
}> = ({ reportLang, onChangeReportLang, languageProfile }) => {
  const dict = REPORT_DICT[reportLang];
  return (
    <div
      dir={dict.dir}
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 px-4 py-2.5 text-xs"
    >
      <div className="flex flex-wrap items-center gap-3">
        {languageProfile && (
          <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
            <Globe className="w-3.5 h-3.5 text-teal-600" />
            <span className="text-slate-500">{dict.siteLanguage} :</span>
            <strong className="font-semibold text-slate-900 dark:text-white">
              {languageProfile.languageLabel}
            </strong>
            <span className="font-mono text-[10px] uppercase text-slate-500">
              {languageProfile.direction}
              {languageProfile.hreflangs.length > 0 ? ` · ${languageProfile.hreflangs.length} hreflang` : ''}
            </span>
          </div>
        )}
        <span className="text-[11px] text-slate-500 hidden sm:inline">{dict.originalNote}</span>
      </div>

      <label className="inline-flex items-center gap-2 shrink-0">
        <Languages className="w-3.5 h-3.5 text-indigo-500" />
        <span className="text-slate-500">{dict.reportLanguage} :</span>
        <select
          value={reportLang}
          onChange={(e) => onChangeReportLang(e.target.value as ReportLang)}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs font-medium text-slate-900 dark:text-white"
        >
          {(Object.keys(REPORT_DICT) as ReportLang[]).map((k) => (
            <option key={k} value={k}>
              {REPORT_DICT[k].label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
};

export const MiroirLiveCard: React.FC<{
  preview: SiteVisualPreview;
  languageProfile?: SiteLanguageProfile;
  reportLang: ReportLang;
  autoFetchScreenshot?: boolean;
}> = ({ preview, languageProfile, reportLang, autoFetchScreenshot = true }) => {
  const dict = REPORT_DICT[reportLang];
  const [mode, setMode] = useState<'desktop' | 'mobile' | 'google' | 'social'>('desktop');
  const [shots, setShots] = useState<{ desktop?: string; mobile?: string; loading: boolean; live: boolean }>({
    desktop: preview.desktopScreenshotDataUrl,
    mobile: preview.mobileScreenshotDataUrl,
    loading: false,
    live: Boolean(preview.desktopScreenshotDataUrl || preview.mobileScreenshotDataUrl),
  });
  const [zoomImg, setZoomImg] = useState<string | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    setLogoFailed(false);
    setShots({
      desktop: preview.desktopScreenshotDataUrl,
      mobile: preview.mobileScreenshotDataUrl,
      loading: false,
      live: Boolean(preview.desktopScreenshotDataUrl || preview.mobileScreenshotDataUrl),
    });
    if (!autoFetchScreenshot || preview.desktopScreenshotDataUrl || preview.mobileScreenshotDataUrl) return;
    let cancelled = false;
    setShots((s) => ({ ...s, loading: true }));
    api
      .fetchAuditScreenshots(preview.finalUrl)
      .then((res) => {
        if (cancelled) return;
        setShots({
          desktop: res.desktopScreenshotDataUrl,
          mobile: res.mobileScreenshotDataUrl,
          loading: false,
          live: res.source === 'pagespeed_live' && Boolean(res.desktopScreenshotDataUrl || res.mobileScreenshotDataUrl),
        });
      })
      .catch(() => {
        if (!cancelled) setShots((s) => ({ ...s, loading: false }));
      });
    return () => {
      cancelled = true;
    };
  }, [preview.finalUrl, preview.desktopScreenshotDataUrl, preview.mobileScreenshotDataUrl, autoFetchScreenshot]);

  const activeDesktopImg = shots.desktop || proxyImg(preview.ogImageUrl);
  const activeMobileImg = shots.mobile || shots.desktop || proxyImg(preview.ogImageUrl);
  const badgeText = shots.loading
    ? dict.loadingCapture
    : shots.live
      ? dict.liveCapture
      : preview.ogImageUrl
        ? dict.ogPreview
        : dict.minimalCard;

  return (
    <div
      dir={dict.dir}
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden"
    >
      {/* Top identity strip */}
      <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {preview.logoUrl && !logoFailed ? (
            <img
              src={proxyImg(preview.logoUrl)}
              alt={preview.siteName}
              onError={() => setLogoFailed(true)}
              className="w-9 h-9 rounded-lg object-contain bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-1 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-lg bg-teal-500/10 text-teal-700 dark:text-teal-300 flex items-center justify-center font-bold text-sm shrink-0">
              {(preview.siteName || 'G').slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <strong className="text-sm font-semibold text-slate-900 dark:text-white truncate max-w-[260px]">
                {preview.siteName}
              </strong>
              <span className="text-[11px] font-medium text-teal-700 dark:text-teal-300">
                {dict.entities[preview.entityKind] || preview.entityKind}
              </span>
            </div>
            <a
              href={preview.finalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-mono text-slate-500 hover:text-teal-600 inline-flex items-center gap-1 truncate max-w-[320px]"
            >
              <span className="truncate">{preview.finalUrl}</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[11px] font-medium text-slate-500 mr-2">{badgeText}</span>
          {([
            ['desktop', dict.desktop, Monitor],
            ['mobile', dict.mobile, Smartphone],
            ['google', dict.googleCard, Globe],
            ['social', dict.socialCard, Share2],
          ] as const).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setMode(key)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
                mode === key
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3 h-3" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Preview stage */}
      <div className="p-4 bg-slate-50/70 dark:bg-slate-950/40">
        {mode === 'desktop' && (
          <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 max-w-2xl mx-auto">
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
              <span className="w-2 h-2 rounded-full bg-rose-400" />
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <span className="ml-2 text-[10px] font-mono text-slate-500 truncate">{preview.finalUrl}</span>
              {activeDesktopImg && (
                <button
                  type="button"
                  onClick={() => setZoomImg(activeDesktopImg)}
                  className="ml-auto p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  title="Agrandir"
                >
                  <Maximize2 className="w-3 h-3" />
                </button>
              )}
            </div>
            {activeDesktopImg ? (
              <img
                src={activeDesktopImg}
                alt={preview.title}
                className="w-full max-h-[300px] object-cover object-top"
              />
            ) : (
              <div className="p-8 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{preview.title}</p>
                {preview.description && <p className="text-xs text-slate-500 max-w-md mx-auto">{preview.description}</p>}
              </div>
            )}
          </div>
        )}

        {mode === 'mobile' && (
          <div className="w-[220px] mx-auto rounded-[28px] border-4 border-slate-800 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden shadow-lg">
            <div className="h-4 bg-slate-800 dark:bg-slate-700 flex items-center justify-center">
              <span className="w-10 h-1 rounded-full bg-slate-600" />
            </div>
            {activeMobileImg ? (
              <img
                src={activeMobileImg}
                alt={preview.title}
                onClick={() => setZoomImg(activeMobileImg)}
                className="w-full h-[320px] object-cover object-top cursor-zoom-in"
              />
            ) : (
              <div className="p-5 h-[240px] flex flex-col justify-center text-center space-y-2">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">{preview.title}</p>
                <p className="text-[11px] text-slate-500 line-clamp-4">{preview.description}</p>
              </div>
            )}
          </div>
        )}

        {mode === 'google' && (
          <div
            dir={languageProfile?.direction || 'ltr'}
            className="max-w-xl mx-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1"
          >
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              {preview.faviconUrl && !logoFailed && (
                <img src={proxyImg(preview.faviconUrl)} alt="" className="w-4 h-4 rounded-sm" />
              )}
              <span className="font-medium">{preview.siteName}</span>
              <span className="text-slate-400 truncate">{preview.finalUrl}</span>
            </div>
            <p className="text-base font-medium text-blue-700 dark:text-blue-400 leading-snug">{preview.title}</p>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
              {preview.description || 'Aucune meta description définie sur la page.'}
            </p>
          </div>
        )}

        {mode === 'social' && (
          <div className="max-w-md mx-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {preview.ogImageUrl ? (
              <img src={proxyImg(preview.ogImageUrl)} alt={preview.title} className="w-full h-44 object-cover" />
            ) : (
              <div className="w-full h-28 bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-xs text-slate-500">
                Image og:image non définie
              </div>
            )}
            <div className="p-3.5 space-y-1" dir={languageProfile?.direction || 'ltr'}>
              <span className="text-[10px] uppercase tracking-wider text-slate-400">{preview.siteName}</span>
              <p className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">{preview.title}</p>
              <p className="text-xs text-slate-500 line-clamp-2">{preview.description}</p>
            </div>
          </div>
        )}

        {languageProfile?.mismatchWarning && (
          <div className="mt-3 flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-lg px-3 py-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{languageProfile.mismatchWarning}</span>
          </div>
        )}
      </div>

      {zoomImg && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setZoomImg(null)}
        >
          <div className="relative max-w-4xl w-full max-h-[90vh] overflow-auto rounded-2xl bg-white dark:bg-slate-900 p-2">
            <button
              type="button"
              onClick={() => setZoomImg(null)}
              className="absolute top-3 right-3 p-2 rounded-full bg-slate-900/70 text-white hover:bg-slate-900"
            >
              <X className="w-4 h-4" />
            </button>
            <img src={zoomImg} alt={preview.title} className="w-full h-auto rounded-xl" />
          </div>
        </div>
      )}
    </div>
  );
};

export const InsightRadarCard: React.FC<{
  axes: InsightRadarAxis[];
  issues?: AuditIssue[];
  reportLang: ReportLang;
}> = ({ axes, issues = [], reportLang }) => {
  const dict = REPORT_DICT[reportLang];
  const chartData = axes.map((a) => ({
    axis: dict.axes[a.id] || a.label,
    score: a.score,
    fullMark: 100,
  }));
  const quickWins = issues
    .filter((i) => (i.impactScore ?? 0) >= 55 && i.effortLevel === 'low')
    .slice(0, 5);

  return (
    <div dir={dict.dir} className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-2 flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-teal-600" />
          <span>{dict.radarTitle}</span>
        </h3>
        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={chartData}>
              <PolarGrid stroke="#334155" strokeOpacity={0.25} />
              <PolarAngleAxis dataKey="axis" tick={{ fontSize: 11, fill: '#64748b' }} />
              <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fontSize: 9, fill: '#94a3b8' }} />
              <Radar name="Score" dataKey="score" stroke="#0d9488" fill="#0d9488" fillOpacity={0.28} />
              <Tooltip />
            </RadarChart>
          </ResponsiveContainer>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-2">
          {axes.map((a) => (
            <div key={a.id} className="rounded-lg bg-slate-50 dark:bg-slate-900/60 px-2.5 py-1.5 flex items-center justify-between text-xs">
              <span className="text-slate-600 dark:text-slate-400 truncate">{dict.axes[a.id] || a.label}</span>
              <strong
                className={`font-mono ${
                  a.status === 'good'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : a.status === 'warn'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {a.score}
              </strong>
            </div>
          ))}
        </div>
      </div>

      <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{dict.quickWins}</h3>
        {quickWins.length === 0 ? (
          <p className="text-xs text-slate-500 py-8 text-center">
            Aucune action rapide critique restante sur cette page.
          </p>
        ) : (
          <div className="space-y-2.5">
            {quickWins.map((i) => (
              <div key={i.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <strong className="text-xs text-slate-900 dark:text-white">{i.title}</strong>
                  <span className="font-mono text-[11px] font-bold text-teal-600 shrink-0">
                    Impact {i.impactScore}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">{i.recommendation}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const QuickChecklistPanel: React.FC<{
  items: QuickChecklistItem[];
  prominence?: KeywordProminenceItem[];
  reportLang: ReportLang;
}> = ({ items, prominence = [], reportLang }) => {
  const dict = REPORT_DICT[reportLang];
  const [group, setGroup] = useState<'all' | QuickChecklistItem['group']>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const visible = group === 'all' ? items : items.filter((i) => i.group === group);
  const copyCode = (id: string, code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  return (
    <div dir={dict.dir} className="space-y-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{dict.checklistTitle}</h3>
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'metadata', 'structure', 'keywords', 'media', 'technical', 'multilingual'] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGroup(g)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium ${
                  group === g
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {g === 'all' ? 'Tout' : g}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {visible.map((item) => (
            <div key={item.id} className="py-3 flex items-start gap-3">
              {item.status === 'pass' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              ) : item.status === 'warn' ? (
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
              )}
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-xs text-slate-900 dark:text-white">{item.label}</strong>
                  <span className="text-[11px] text-slate-500">{item.detail}</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">{item.actionHint}</p>
                {item.codeSnippet && (
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3 py-1.5 mt-1">
                    <code className="font-mono text-[11px] text-slate-800 dark:text-slate-200 truncate">{item.codeSnippet}</code>
                    <button
                      type="button"
                      onClick={() => copyCode(item.id, item.codeSnippet!)}
                      className="inline-flex items-center gap-1 text-[11px] text-teal-600 shrink-0"
                    >
                      {copiedId === item.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedId === item.id ? dict.copied : dict.copySnippet}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {prominence.length > 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3 overflow-x-auto">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{dict.prominenceTitle}</h3>
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 pr-3">Terme</th>
                <th className="py-2 px-2">Occurrences</th>
                <th className="py-2 px-2">Densité</th>
                <th className="py-2 px-2">Title</th>
                <th className="py-2 px-2">H1</th>
                <th className="py-2 px-2">Intro</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {prominence.map((k) => (
                <tr key={k.term}>
                  <td className="py-2 pr-3 font-medium text-slate-900 dark:text-white">{k.term}</td>
                  <td className="py-2 px-2 font-mono">{k.count}</td>
                  <td className="py-2 px-2 font-mono">{k.densityPct}%</td>
                  <td className="py-2 px-2">{k.inTitle ? '✓' : '—'}</td>
                  <td className="py-2 px-2">{k.inH1 ? '✓' : '—'}</td>
                  <td className="py-2 px-2">{k.inIntro ? '✓' : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export const YouTubeStudioCard: React.FC<{ report: YouTubeAuditResult }> = ({ report }) => {
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
      <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 space-y-2">
          <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 aspect-video">
            {report.thumbnailUrl ? (
              <img src={proxyImg(report.thumbnailUrl)} alt={report.title} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-slate-400">
                <Play className="w-10 h-10" />
              </div>
            )}
          </div>
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{report.authorName || 'Chaîne YouTube'}</span>
            <a href={report.url} target="_blank" rel="noopener noreferrer" className="text-teal-600 inline-flex items-center gap-1">
              Ouvrir <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-rose-600">
                Studio Vidéo · {report.kind === 'video' ? 'Vidéo' : 'Chaîne'}
              </span>
              <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">{report.title}</h3>
            </div>
            <div className="text-right shrink-0">
              <span className="font-mono text-2xl font-extrabold text-teal-600">{report.score}</span>
              <span className="text-xs text-slate-400 block">/100</span>
            </div>
          </div>

          {report.apiEnriched && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="rounded-lg bg-slate-50 dark:bg-slate-900 p-2.5">
                <span className="text-slate-400 block text-[10px]">Vues</span>
                <strong className="font-mono">{report.viewCount?.toLocaleString('fr-FR') ?? '—'}</strong>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-slate-900 p-2.5">
                <span className="text-slate-400 block text-[10px]">Likes</span>
                <strong className="font-mono">{report.likeCount?.toLocaleString('fr-FR') ?? '—'}</strong>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-slate-900 p-2.5">
                <span className="text-slate-400 block text-[10px]">Commentaires</span>
                <strong className="font-mono">{report.commentCount?.toLocaleString('fr-FR') ?? '—'}</strong>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-slate-900 p-2.5">
                <span className="text-slate-400 block text-[10px]">Vues / heure</span>
                <strong className="font-mono text-teal-600">{report.viewsPerHour?.toLocaleString('fr-FR') ?? '—'}</strong>
              </div>
            </div>
          )}

          {report.notice && (
            <p className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 rounded-lg px-3 py-2">
              {report.notice}
            </p>
          )}

          <div className="space-y-1.5">
            {report.checks.map((c) => (
              <div key={c.id} className="flex items-start gap-2 text-xs">
                {c.status === 'pass' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" />
                ) : c.status === 'warn' ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-500 mt-0.5 shrink-0" />
                ) : (
                  <XCircle className="w-3.5 h-3.5 text-rose-500 mt-0.5 shrink-0" />
                )}
                <span>
                  <strong className="text-slate-900 dark:text-white">{c.label}</strong> —{' '}
                  <span className="text-slate-500">{c.detail}</span>
                </span>
              </div>
            ))}
          </div>

          {report.tags.length > 0 && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <span className="text-[11px] text-slate-400 block mb-1">Tags détectés ({report.tags.length})</span>
              <p className="text-xs text-slate-700 dark:text-slate-300">{report.tags.slice(0, 15).join(' · ')}</p>
            </div>
          )}

          {report.chapters.length > 0 && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <span className="text-[11px] text-slate-400 block mb-1">Chapitres détectés</span>
              <div className="space-y-0.5 text-xs text-slate-600 dark:text-slate-300">
                {report.chapters.slice(0, 6).map((ch) => (
                  <div key={`${ch.time}-${ch.label}`}>
                    <span className="font-mono text-teal-600 mr-2">{ch.time}</span>
                    {ch.label}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
