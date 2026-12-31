import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crosshair,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Image as ImageIcon,
  Languages,
  Maximize2,
  Monitor,
  Play,
  RefreshCw,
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
  AuditedImageIssueTag,
  AuditEntityKind,
  AuditIssue,
  InsightRadarAxis,
  KeywordProminenceItem,
  QuickChecklistItem,
  ReportLang,
  SiteLanguageProfile,
  SiteVisualPreview,
  VisualXrayAnnotation,
  VisualXrayCategory,
  VisualXrayEngineStatus,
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
    imagesTab: string;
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
    xrayOn: string;
    xrayOff: string;
    xrayAll: string;
    xrayCategories: Record<VisualXrayCategory, string>;
    engineCloud: string;
    engineExt: string;
    enginePsi: string;
    engineNone: string;
    b2Stored: string;
    refreshCapture: string;
    downloadExtCta: string;
    pixelNoteFallback: string;
    noImages: string;
    altMissing: string;
    altEmpty: string;
    noDim: string;
    noMetaDesc: string;
    ogMissing: string;
    zoomLabel: string;
    closeLabel: string;
    selectorLabel: string;
    fixLabel: string;
    severityLabel: Record<'critical' | 'warning' | 'info', string>;
    imgIssueTags: Record<AuditedImageIssueTag, string>;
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
    imagesTab: 'Images',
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
    xrayOn: 'Rayons X actifs',
    xrayOff: 'Rayons X masqués',
    xrayAll: 'Tous',
    xrayCategories: {
      image: 'Images',
      tap_target: 'Boutons',
      link: 'Liens',
      heading: 'Titres',
      contrast: 'Contraste',
      font: 'Texte',
    },
    engineCloud: 'Cloud Browser · Coordonnées au pixel',
    engineExt: 'Extension Rayons X · Capture en direct',
    enginePsi: 'Google PageSpeed + Images réelles',
    engineNone: 'Aperçu OpenGraph (aucune capture live)',
    b2Stored: 'Stocké dans le cloud',
    refreshCapture: 'Actualiser',
    downloadExtCta: 'Extension v1.1.0',
    pixelNoteFallback: 'Activez l’extension ou un moteur cloud pour entourer chaque bouton au pixel.',
    noImages: 'Aucune balise image exploitable détectée sur cette page.',
    altMissing: 'Alt absent',
    altEmpty: 'Alt vide',
    noDim: 'Sans dimensions',
    noMetaDesc: 'Aucune meta description définie sur la page.',
    ogMissing: 'Image og:image non définie',
    zoomLabel: 'Agrandir',
    closeLabel: 'Fermer',
    selectorLabel: 'Élément',
    fixLabel: 'Correction recommandée',
    severityLabel: { critical: 'Critique', warning: 'À vérifier', info: 'Info' },
    imgIssueTags: {
      missing_alt: 'Alt absent',
      empty_alt: 'Alt vide',
      legacy_format: 'Format ancien',
      missing_dimensions: 'Dimensions manquantes',
      non_descriptive_name: 'Nom générique',
      no_lazy: 'Sans lazy-load',
    },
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
    imagesTab: 'Images',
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
    xrayOn: 'X-Ray on',
    xrayOff: 'X-Ray hidden',
    xrayAll: 'All',
    xrayCategories: {
      image: 'Images',
      tap_target: 'Buttons',
      link: 'Links',
      heading: 'Headings',
      contrast: 'Contrast',
      font: 'Text',
    },
    engineCloud: 'Cloud Browser · Pixel-exact',
    engineExt: 'Extension X-Ray · Live capture',
    enginePsi: 'Google PageSpeed + Real images',
    engineNone: 'OpenGraph preview (no live capture)',
    b2Stored: 'Stored in cloud',
    refreshCapture: 'Refresh',
    downloadExtCta: 'Extension v1.1.0',
    pixelNoteFallback: 'Use the extension or a cloud browser to outline every button to the pixel.',
    noImages: 'No inspectable image tags detected on this page.',
    altMissing: 'Missing alt',
    altEmpty: 'Empty alt',
    noDim: 'No dimensions',
    noMetaDesc: 'No meta description set on this page.',
    ogMissing: 'No og:image set',
    zoomLabel: 'Expand',
    closeLabel: 'Close',
    selectorLabel: 'Selector',
    fixLabel: 'Recommended fix',
    severityLabel: { critical: 'Critical', warning: 'Warning', info: 'Info' },
    imgIssueTags: {
      missing_alt: 'Missing alt',
      empty_alt: 'Empty alt',
      legacy_format: 'Legacy format',
      missing_dimensions: 'No dimensions',
      non_descriptive_name: 'Generic filename',
      no_lazy: 'No lazy-load',
    },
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
    imagesTab: 'Imágenes',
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
    xrayOn: 'Rayos X activos',
    xrayOff: 'Rayos X ocultos',
    xrayAll: 'Todos',
    xrayCategories: {
      image: 'Imágenes',
      tap_target: 'Botones',
      link: 'Enlaces',
      heading: 'Títulos',
      contrast: 'Contraste',
      font: 'Texto',
    },
    engineCloud: 'Navegador Cloud · Precisión al píxel',
    engineExt: 'Extensión Rayos X · Captura en vivo',
    enginePsi: 'Google PageSpeed + Imágenes reales',
    engineNone: 'Vista OpenGraph (sin captura en vivo)',
    b2Stored: 'Guardado en la nube',
    refreshCapture: 'Actualizar',
    downloadExtCta: 'Extensión v1.1.0',
    pixelNoteFallback: 'Usa la extensión o un navegador cloud para marcar cada botón al píxel.',
    noImages: 'No se detectaron imágenes analizables en esta página.',
    altMissing: 'Sin alt',
    altEmpty: 'Alt vacío',
    noDim: 'Sin dimensiones',
    noMetaDesc: 'No hay meta descripción definida.',
    ogMissing: 'Imagen og:image no definida',
    zoomLabel: 'Ampliar',
    closeLabel: 'Cerrar',
    selectorLabel: 'Elemento',
    fixLabel: 'Corrección recomendada',
    severityLabel: { critical: 'Crítico', warning: 'Revisar', info: 'Info' },
    imgIssueTags: {
      missing_alt: 'Sin alt',
      empty_alt: 'Alt vacío',
      legacy_format: 'Formato antiguo',
      missing_dimensions: 'Sin dimensiones',
      non_descriptive_name: 'Nombre genérico',
      no_lazy: 'Sin lazy-load',
    },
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
    imagesTab: 'Imagens',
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
    xrayOn: 'Raio-X ativo',
    xrayOff: 'Raio-X oculto',
    xrayAll: 'Todos',
    xrayCategories: {
      image: 'Imagens',
      tap_target: 'Botões',
      link: 'Links',
      heading: 'Títulos',
      contrast: 'Contraste',
      font: 'Texto',
    },
    engineCloud: 'Navegador Cloud · Precisão ao pixel',
    engineExt: 'Extensão Raio-X · Captura ao vivo',
    enginePsi: 'Google PageSpeed + Imagens reais',
    engineNone: 'Prévia OpenGraph (sem captura ao vivo)',
    b2Stored: 'Salvo na nuvem',
    refreshCapture: 'Atualizar',
    downloadExtCta: 'Extensão v1.1.0',
    pixelNoteFallback: 'Use a extensão ou navegador cloud para destacar cada botão ao pixel.',
    noImages: 'Nenhuma imagem analisável encontrada nesta página.',
    altMissing: 'Sem alt',
    altEmpty: 'Alt vazio',
    noDim: 'Sem dimensões',
    noMetaDesc: 'Nenhuma meta descrição definida.',
    ogMissing: 'Imagem og:image não definida',
    zoomLabel: 'Ampliar',
    closeLabel: 'Fechar',
    selectorLabel: 'Elemento',
    fixLabel: 'Correção recomendada',
    severityLabel: { critical: 'Crítico', warning: 'Atenção', info: 'Info' },
    imgIssueTags: {
      missing_alt: 'Sem alt',
      empty_alt: 'Alt vazio',
      legacy_format: 'Formato antigo',
      missing_dimensions: 'Sem dimensões',
      non_descriptive_name: 'Nome genérico',
      no_lazy: 'Sem lazy-load',
    },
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
    imagesTab: 'الصور',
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
    xrayOn: 'الأشعة مفعّلة',
    xrayOff: 'الأشعة مخفية',
    xrayAll: 'الكل',
    xrayCategories: {
      image: 'الصور',
      tap_target: 'الأزرار',
      link: 'الروابط',
      heading: 'العناوين',
      contrast: 'التباين',
      font: 'النص',
    },
    engineCloud: 'متصفح سحابي · دقة بالبكسل',
    engineExt: 'إضافة الأشعة · التقاط مباشر',
    enginePsi: 'Google PageSpeed + صور حقيقية',
    engineNone: 'معاينة OpenGraph (بدون لقطة مباشرة)',
    b2Stored: 'محفوظ في السحابة',
    refreshCapture: 'تحديث',
    downloadExtCta: 'الإضافة v1.1.0',
    pixelNoteFallback: 'استخدم الإضافة أو المتصفح السحابي لتحديد كل زر بالبكسل.',
    noImages: 'لم يتم العثور على صور قابلة للفحص في هذه الصفحة.',
    altMissing: 'بدون alt',
    altEmpty: 'alt فارغ',
    noDim: 'بدون أبعاد',
    noMetaDesc: 'لا يوجد وصف تعريفي لهذه الصفحة.',
    ogMissing: 'لم يتم تعيين og:image',
    zoomLabel: 'تكبير',
    closeLabel: 'إغلاق',
    selectorLabel: 'العنصر',
    fixLabel: 'الإصلاح الموصى به',
    severityLabel: { critical: 'حرج', warning: 'تنبيه', info: 'معلومة' },
    imgIssueTags: {
      missing_alt: 'بدون alt',
      empty_alt: 'alt فارغ',
      legacy_format: 'صيغة قديمة',
      missing_dimensions: 'بدون أبعاد',
      non_descriptive_name: 'اسم عام',
      no_lazy: 'بدون lazy-load',
    },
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
  if (url.startsWith('data:image/') || url.startsWith('/api/')) return url;
  return `/api/proxy/image?url=${encodeURIComponent(url)}`;
}

function getFileLabel(url: string): string {
  try {
    const parsed = new URL(url);
    const seg = parsed.pathname.split('/').filter(Boolean).pop();
    return seg ? decodeURIComponent(seg).slice(0, 40) : parsed.hostname;
  } catch {
    return url.slice(0, 40);
  }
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

interface ShotState {
  desktopUrl?: string;
  mobileUrl?: string;
  desktop?: string;
  mobile?: string;
  desktopViewport?: { width: number; height: number };
  mobileViewport?: { width: number; height: number };
  annotations: VisualXrayAnnotation[];
  xraySource: 'cloud_browser' | 'extension_dom' | 'pagespeed_only' | 'none';
  engineStatus?: VisualXrayEngineStatus;
  loading: boolean;
  live: boolean;
}

function buildInitialShots(preview: SiteVisualPreview): ShotState {
  const hasDesktop = Boolean(preview.desktopScreenshotUrl || preview.desktopScreenshotDataUrl);
  const hasMobile = Boolean(preview.mobileScreenshotUrl || preview.mobileScreenshotDataUrl);
  const source: ShotState['xraySource'] =
    preview.xraySource && preview.xraySource !== 'none'
      ? preview.xraySource
      : preview.screenshotSource === 'cloud_browser_b2'
        ? 'cloud_browser'
        : preview.screenshotSource === 'extension_capture'
          ? 'extension_dom'
          : preview.screenshotSource === 'pagespeed_live' && (hasDesktop || hasMobile)
            ? 'pagespeed_only'
            : 'none';
  return {
    desktopUrl: preview.desktopScreenshotUrl,
    mobileUrl: preview.mobileScreenshotUrl,
    desktop: preview.desktopScreenshotDataUrl,
    mobile: preview.mobileScreenshotDataUrl,
    desktopViewport: preview.desktopViewport,
    mobileViewport: preview.mobileViewport,
    annotations: preview.xrayAnnotations || [],
    xraySource: source,
    loading: false,
    live: hasDesktop || hasMobile,
  };
}

function severityStyles(severity: VisualXrayAnnotation['severity'], active: boolean) {
  if (severity === 'critical') {
    return {
      border: active ? 'border-rose-500 ring-2 ring-rose-400/70' : 'border-rose-500/90',
      fill: active ? 'bg-rose-500/20' : 'bg-rose-500/10 hover:bg-rose-500/20',
      badge: 'bg-rose-600 text-white',
      text: 'text-rose-700 dark:text-rose-300',
    };
  }
  if (severity === 'warning') {
    return {
      border: active ? 'border-amber-500 ring-2 ring-amber-400/70' : 'border-amber-500/90',
      fill: active ? 'bg-amber-500/20' : 'bg-amber-500/10 hover:bg-amber-500/20',
      badge: 'bg-amber-500 text-slate-950',
      text: 'text-amber-700 dark:text-amber-300',
    };
  }
  return {
    border: active ? 'border-sky-500 ring-2 ring-sky-400/70' : 'border-sky-500/90',
    fill: active ? 'bg-sky-500/20' : 'bg-sky-500/10 hover:bg-sky-500/20',
    badge: 'bg-sky-600 text-white',
    text: 'text-sky-700 dark:text-sky-300',
  };
}

export const MiroirLiveCard: React.FC<{
  preview: SiteVisualPreview;
  languageProfile?: SiteLanguageProfile;
  reportLang: ReportLang;
  autoFetchScreenshot?: boolean;
}> = ({ preview, languageProfile, reportLang, autoFetchScreenshot = true }) => {
  const dict = REPORT_DICT[reportLang];
  const [mode, setMode] = useState<'desktop' | 'mobile' | 'images' | 'google' | 'social'>('desktop');
  const [shots, setShots] = useState<ShotState>(() => buildInitialShots(preview));
  const [xrayVisible, setXrayVisible] = useState(true);
  const [xrayFilter, setXrayFilter] = useState<'all' | VisualXrayCategory>('all');
  const [selectedAnnId, setSelectedAnnId] = useState<string | null>(null);
  const [zoomImg, setZoomImg] = useState<string | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const fetchShots = (forceRefresh = false) => {
    setShots((s) => ({ ...s, loading: true }));
    return api
      .fetchAuditScreenshots(preview.finalUrl, forceRefresh ? { forceRefresh: true } : undefined)
      .then((res) => {
        const hasAny = Boolean(
          res.desktopScreenshotUrl ||
            res.mobileScreenshotUrl ||
            res.desktopScreenshotDataUrl ||
            res.mobileScreenshotDataUrl
        );
        const mappedSource: ShotState['xraySource'] =
          res.source === 'cloud_browser'
            ? 'cloud_browser'
            : res.source === 'extension_dom'
              ? 'extension_dom'
              : res.source === 'pagespeed_live' && hasAny
                ? 'pagespeed_only'
                : 'none';
        setShots({
          desktopUrl: res.desktopScreenshotUrl,
          mobileUrl: res.mobileScreenshotUrl,
          desktop: res.desktopScreenshotDataUrl,
          mobile: res.mobileScreenshotDataUrl,
          desktopViewport: res.desktopViewport,
          mobileViewport: res.mobileViewport,
          annotations: res.annotations || [],
          xraySource: mappedSource,
          engineStatus: res.engineStatus,
          loading: false,
          live: hasAny,
        });
        setSelectedAnnId(null);
      })
      .catch(() => {
        setShots((s) => ({ ...s, loading: false }));
      });
  };

  useEffect(() => {
    setLogoFailed(false);
    setFailedImages({});
    setSelectedAnnId(null);
    setXrayFilter('all');
    const initial = buildInitialShots(preview);
    setShots(initial);
    const hasInitialLive = Boolean(initial.desktopUrl || initial.desktop || initial.mobileUrl || initial.mobile);
    const hasInitialAnnotations = initial.annotations.length > 0;
    if (!autoFetchScreenshot || (hasInitialLive && hasInitialAnnotations)) return;
    let cancelled = false;
    setShots((s) => ({ ...s, loading: true }));
    api
      .fetchAuditScreenshots(preview.finalUrl)
      .then((res) => {
        if (cancelled) return;
        const hasAny = Boolean(
          res.desktopScreenshotUrl ||
            res.mobileScreenshotUrl ||
            res.desktopScreenshotDataUrl ||
            res.mobileScreenshotDataUrl
        );
        const mappedSource: ShotState['xraySource'] =
          res.source === 'cloud_browser'
            ? 'cloud_browser'
            : res.source === 'extension_dom'
              ? 'extension_dom'
              : res.source === 'pagespeed_live' && hasAny
                ? 'pagespeed_only'
                : initial.xraySource;
        setShots((prev) => ({
          desktopUrl: res.desktopScreenshotUrl || prev.desktopUrl,
          mobileUrl: res.mobileScreenshotUrl || prev.mobileUrl,
          desktop: res.desktopScreenshotDataUrl || prev.desktop,
          mobile: res.mobileScreenshotDataUrl || prev.mobile,
          desktopViewport: res.desktopViewport || prev.desktopViewport,
          mobileViewport: res.mobileViewport || prev.mobileViewport,
          annotations: res.annotations && res.annotations.length > 0 ? res.annotations : prev.annotations,
          xraySource: mappedSource,
          engineStatus: res.engineStatus || prev.engineStatus,
          loading: false,
          live: hasAny || prev.live,
        }));
      })
      .catch(() => {
        if (!cancelled) setShots((s) => ({ ...s, loading: false }));
      });
    return () => {
      cancelled = true;
    };
  }, [
    preview.finalUrl,
    preview.desktopScreenshotUrl,
    preview.desktopScreenshotDataUrl,
    preview.mobileScreenshotUrl,
    preview.mobileScreenshotDataUrl,
    autoFetchScreenshot,
  ]);

  const rawDesktopLive = shots.desktopUrl || shots.desktop;
  const rawMobileLive = shots.mobileUrl || shots.mobile;
  const activeDesktopImg = rawDesktopLive || proxyImg(preview.ogImageUrl);
  const activeMobileImg = rawMobileLive || rawDesktopLive || proxyImg(preview.ogImageUrl);
  const usingB2 = Boolean(
    (shots.desktopUrl && shots.desktopUrl.startsWith('/api/storage/b2/')) ||
      (shots.mobileUrl && shots.mobileUrl.startsWith('/api/storage/b2/'))
  );

  const auditedImages = preview.auditedImages || [];
  const auditedImagesWithIssuesCount = useMemo(
    () => auditedImages.filter((im) => im.issueTags.length > 0).length,
    [auditedImages]
  );

  const activeViewportAnnotations = useMemo(() => {
    if (mode !== 'desktop' && mode !== 'mobile') return [];
    const hasMatchingLiveImg = mode === 'desktop' ? Boolean(rawDesktopLive) : Boolean(rawMobileLive);
    if (!hasMatchingLiveImg) return [];
    return shots.annotations.filter((a) => a.viewport === mode);
  }, [mode, rawDesktopLive, rawMobileLive, shots.annotations]);

  const categoryCounts = useMemo(() => {
    const map: Partial<Record<VisualXrayCategory, number>> = {};
    for (const a of activeViewportAnnotations) {
      map[a.category] = (map[a.category] || 0) + 1;
    }
    return map;
  }, [activeViewportAnnotations]);

  const visibleAnnotations = useMemo(() => {
    if (xrayFilter === 'all') return activeViewportAnnotations;
    return activeViewportAnnotations.filter((a) => a.category === xrayFilter);
  }, [activeViewportAnnotations, xrayFilter]);

  const selectedIndex = visibleAnnotations.findIndex((a) => a.id === selectedAnnId);
  const selectedAnn = selectedIndex >= 0 ? visibleAnnotations[selectedIndex] : null;
  const showOverlay = xrayVisible && visibleAnnotations.length > 0;

  const badgeText = shots.loading
    ? dict.loadingCapture
    : shots.live
      ? dict.liveCapture
      : preview.ogImageUrl
        ? dict.ogPreview
        : dict.minimalCard;

  const engineLabel =
    shots.xraySource === 'cloud_browser'
      ? dict.engineCloud
      : shots.xraySource === 'extension_dom'
        ? dict.engineExt
        : shots.xraySource === 'pagespeed_only'
          ? dict.enginePsi
          : dict.engineNone;

  const renderAnnotatedViewport = (
    imgSrc: string | undefined,
    viewportKey: 'desktop' | 'mobile',
    hasLiveShot: boolean
  ) => {
    const fallbackVp = viewportKey === 'desktop' ? shots.desktopViewport : shots.mobileViewport;
    const isExactOverlayReady = hasLiveShot && activeViewportAnnotations.length > 0;

    if (!imgSrc) {
      return (
        <div
          className={`${
            viewportKey === 'mobile' ? 'p-5 h-[240px] flex flex-col justify-center' : 'p-8'
          } text-center space-y-2`}
        >
          <p className="text-sm font-semibold text-slate-900 dark:text-white">{preview.title}</p>
          {preview.description && (
            <p className="text-xs text-slate-500 max-w-md mx-auto line-clamp-4">{preview.description}</p>
          )}
        </div>
      );
    }

    if (!isExactOverlayReady) {
      return (
        <img
          src={imgSrc}
          alt={preview.title}
          onClick={viewportKey === 'mobile' ? () => setZoomImg(imgSrc) : undefined}
          className={
            viewportKey === 'mobile'
              ? 'w-full h-[360px] object-cover object-top cursor-zoom-in block'
              : 'w-full max-h-[360px] object-cover object-top block'
          }
        />
      );
    }

    return (
      <div className="relative w-full">
        <img src={imgSrc} alt={preview.title} className="w-full h-auto block select-none" />
        {showOverlay && (
          <div className="absolute inset-0 pointer-events-none">
            {visibleAnnotations.map((ann, idx) => {
              const vw = ann.viewportWidth || fallbackVp?.width || (viewportKey === 'desktop' ? 1280 : 390);
              const vh = ann.viewportHeight || fallbackVp?.height || (viewportKey === 'desktop' ? 800 : 844);
              const leftPct = Math.max(0, Math.min(98, (ann.x / vw) * 100));
              const topPct = Math.max(0, Math.min(98, (ann.y / vh) * 100));
              const widthPct = Math.max(2.2, Math.min(100 - leftPct, (ann.width / vw) * 100));
              const heightPct = Math.max(2.4, Math.min(100 - topPct, (ann.height / vh) * 100));
              const isSelected = ann.id === selectedAnnId;
              const style = severityStyles(ann.severity, isSelected);
              return (
                <button
                  key={ann.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedAnnId((prev) => (prev === ann.id ? null : ann.id));
                  }}
                  title={`${ann.label}${ann.metric ? ` · ${ann.metric}` : ''}`}
                  style={{
                    left: `${leftPct}%`,
                    top: `${topPct}%`,
                    width: `${widthPct}%`,
                    height: `${heightPct}%`,
                  }}
                  className={`pointer-events-auto absolute border-2 border-dashed rounded-[3px] transition-all cursor-pointer ${style.border} ${style.fill}`}
                >
                  <span
                    className={`absolute -top-2.5 -left-1 min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-bold leading-[16px] text-center shadow ${style.badge}`}
                  >
                    {idx + 1}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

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
          <span className="text-[11px] font-medium text-slate-500 mr-1.5">{badgeText}</span>
          {(
            [
              ['desktop', dict.desktop, Monitor, 0],
              ['mobile', dict.mobile, Smartphone, 0],
              ['images', dict.imagesTab, ImageIcon, auditedImagesWithIssuesCount || auditedImages.length],
              ['google', dict.googleCard, Globe, 0],
              ['social', dict.socialCard, Share2, 0],
            ] as const
          ).map(([key, label, Icon, count]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setMode(key);
                setSelectedAnnId(null);
                setXrayFilter('all');
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
                mode === key
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3 h-3" />
              <span>{label}</span>
              {key === 'images' && count > 0 && (
                <span
                  className={`font-mono text-[10px] ${
                    mode === key
                      ? 'text-amber-300 dark:text-amber-600'
                      : auditedImagesWithIssuesCount > 0
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-slate-400'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Real X-Ray filter bar (only rendered when real pixel annotations exist) */}
      {(mode === 'desktop' || mode === 'mobile') && activeViewportAnnotations.length > 0 && (
        <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setXrayVisible((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                xrayVisible
                  ? 'bg-teal-600 text-white'
                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
              }`}
            >
              {xrayVisible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              <span>{xrayVisible ? dict.xrayOn : dict.xrayOff}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setXrayFilter('all');
                setSelectedAnnId(null);
              }}
              className={`px-2 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                xrayFilter === 'all'
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
            >
              {dict.xrayAll} ({activeViewportAnnotations.length})
            </button>
            {(Object.keys(categoryCounts) as VisualXrayCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setXrayFilter(cat);
                  setSelectedAnnId(null);
                }}
                className={`px-2 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                  xrayFilter === cat
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                }`}
              >
                {dict.xrayCategories[cat]} ({categoryCounts[cat]})
              </button>
            ))}
          </div>
          <span className="inline-flex items-center gap-1 text-[10px] font-mono text-teal-700 dark:text-teal-300">
            <Crosshair className="w-3 h-3" />
            <span>{visibleAnnotations.length} zones</span>
          </span>
        </div>
      )}

      {/* Preview stage */}
      <div className="p-4 bg-slate-50/70 dark:bg-slate-950/40 space-y-3">
        {mode === 'desktop' && (
          <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 max-w-3xl mx-auto">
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
                  title={dict.zoomLabel}
                >
                  <Maximize2 className="w-3 h-3" />
                </button>
              )}
            </div>
            {renderAnnotatedViewport(activeDesktopImg, 'desktop', Boolean(rawDesktopLive))}
          </div>
        )}

        {mode === 'mobile' && (
          <div className="w-[260px] mx-auto rounded-[28px] border-4 border-slate-800 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden shadow-lg">
            <div className="h-4 bg-slate-800 dark:bg-slate-700 flex items-center justify-center">
              <span className="w-10 h-1 rounded-full bg-slate-600" />
            </div>
            {renderAnnotatedViewport(activeMobileImg, 'mobile', Boolean(rawMobileLive))}
          </div>
        )}

        {/* Selected annotation inspector card */}
        {(mode === 'desktop' || mode === 'mobile') && selectedAnn && (
          <div className="max-w-3xl mx-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={`font-semibold uppercase text-[10px] tracking-wider ${
                      severityStyles(selectedAnn.severity, true).text
                    }`}
                  >
                    {dict.severityLabel[selectedAnn.severity]}
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-500 font-medium">{dict.xrayCategories[selectedAnn.category]}</span>
                  {selectedAnn.metric && (
                    <span className="font-mono text-[11px] font-semibold text-slate-900 dark:text-white">
                      {selectedAnn.metric}
                    </span>
                  )}
                </div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{selectedAnn.label}</p>
                <p className="text-xs text-slate-600 dark:text-slate-300">{selectedAnn.detail}</p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {visibleAnnotations.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const prevIdx = (selectedIndex - 1 + visibleAnnotations.length) % visibleAnnotations.length;
                        setSelectedAnnId(visibleAnnotations[prevIdx].id);
                      }}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="font-mono text-[11px] text-slate-500 px-1">
                      {selectedIndex + 1}/{visibleAnnotations.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const nextIdx = (selectedIndex + 1) % visibleAnnotations.length;
                        setSelectedAnnId(visibleAnnotations[nextIdx].id);
                      }}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedAnnId(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  title={dict.closeLabel}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[11px]">
              <div className="min-w-0 truncate">
                <span className="text-slate-400 mr-1.5">{dict.selectorLabel} :</span>
                <code className="font-mono text-slate-700 dark:text-slate-300">{selectedAnn.selector}</code>
              </div>
              <div className="text-teal-700 dark:text-teal-300 sm:text-right">
                <span className="font-semibold mr-1">{dict.fixLabel} :</span>
                <span>{selectedAnn.fixHint}</span>
              </div>
            </div>
          </div>
        )}

        {/* Real crawler-extracted images tab */}
        {mode === 'images' && (
          <div className="space-y-3">
            {auditedImages.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
                {dict.noImages}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {auditedImages.map((img) => {
                  const thumbSrc = proxyImg(img.url);
                  const broken = Boolean(failedImages[img.url]);
                  const hasCritical = img.issueTags.includes('missing_alt');
                  return (
                    <div
                      key={img.url}
                      className={`rounded-xl border bg-white dark:bg-slate-900 p-3 flex gap-3 items-start ${
                        hasCritical
                          ? 'border-rose-200 dark:border-rose-900/60'
                          : img.issueTags.length > 0
                            ? 'border-amber-200 dark:border-amber-900/60'
                            : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => !broken && thumbSrc && setZoomImg(thumbSrc)}
                        className="w-20 h-20 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 shrink-0 flex items-center justify-center cursor-zoom-in"
                      >
                        {thumbSrc && !broken ? (
                          <img
                            src={thumbSrc}
                            alt={img.alt || ''}
                            onError={() => setFailedImages((prev) => ({ ...prev, [img.url]: true }))}
                            className="w-full h-full object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <ImageIcon className="w-5 h-5 text-slate-400" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <a
                            href={img.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-semibold text-slate-900 dark:text-white hover:text-teal-600 truncate"
                            title={img.url}
                          >
                            {getFileLabel(img.url)}
                          </a>
                          <span className="font-mono text-[10px] uppercase text-slate-500 shrink-0">
                            {img.format}
                          </span>
                        </div>

                        <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-1">
                          {img.hasAlt && img.alt.trim() ? (
                            <span>alt: “{img.alt}”</span>
                          ) : img.hasAlt ? (
                            <span className="text-amber-600 dark:text-amber-400">{dict.altEmpty}</span>
                          ) : (
                            <span className="text-rose-600 dark:text-rose-400 font-medium">{dict.altMissing}</span>
                          )}
                        </p>

                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] font-mono text-slate-500">
                          <span>
                            {img.width && img.height ? `${img.width}×${img.height}px` : dict.noDim}
                          </span>
                          {img.loading && <span>loading={img.loading}</span>}
                        </div>

                        {img.issueTags.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {img.issueTags.map((tag) => (
                              <span
                                key={tag}
                                className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${
                                  tag === 'missing_alt'
                                    ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                                    : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                                }`}
                              >
                                {dict.imgIssueTags[tag]}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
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
              {preview.description || dict.noMetaDesc}
            </p>
          </div>
        )}

        {mode === 'social' && (
          <div className="max-w-md mx-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {preview.ogImageUrl ? (
              <img src={proxyImg(preview.ogImageUrl)} alt={preview.title} className="w-full h-44 object-cover" />
            ) : (
              <div className="w-full h-28 bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-xs text-slate-500">
                {dict.ogMissing}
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
          <div className="flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-lg px-3 py-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{languageProfile.mismatchWarning}</span>
          </div>
        )}
      </div>

      {/* Honest engine status footer strip */}
      <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-[#0F1623] flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span
            className={`inline-block w-2 h-2 rounded-full shrink-0 ${
              shots.xraySource === 'cloud_browser'
                ? 'bg-emerald-500'
                : shots.xraySource === 'extension_dom'
                  ? 'bg-indigo-500'
                  : shots.xraySource === 'pagespeed_only'
                    ? 'bg-amber-500'
                    : 'bg-slate-400'
            }`}
          />
          <span className="font-medium text-slate-700 dark:text-slate-300">{engineLabel}</span>
          {usingB2 && <span className="font-mono text-[10px] text-teal-600 dark:text-teal-400">· {dict.b2Stored}</span>}
          {shots.annotations.length === 0 && (
            <span className="text-slate-400 hidden md:inline">· {dict.pixelNoteFallback}</span>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {shots.annotations.length === 0 && (
            <a
              href="/api/extension/download?browser=chromium"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 font-medium transition-colors"
            >
              <Download className="w-3 h-3" />
              <span>{dict.downloadExtCta}</span>
            </a>
          )}
          <button
            type="button"
            disabled={shots.loading}
            onClick={() => fetchShots(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 font-medium transition-colors"
          >
            <RefreshCw className={`w-3 h-3 ${shots.loading ? 'animate-spin' : ''}`} />
            <span>{dict.refreshCapture}</span>
          </button>
        </div>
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
              title={dict.closeLabel}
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
