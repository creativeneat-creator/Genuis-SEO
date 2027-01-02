import React, { useEffect, useRef, useState } from 'react';
import { BrandLogo } from './BrandLogo';
import { ExplorerButton } from './ExplorerButton';
import {
  ArrowRight,
  BarChart3,
  Bot,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Crosshair,
  Download,
  Eye,
  Gauge,
  GitCompare,
  Globe,
  Layers,
  Link2,
  Lock,
  MapPin,
  Menu,
  Moon,
  MousePointerClick,
  Navigation,
  PhoneCall,
  Plug,
  QrCode,
  RefreshCw,
  ScanSearch,
  Search,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Star,
  Store,
  Sun,
  TrendingUp,
  Undo2,
  Utensils,
  Video,
  Wrench,
  X,
  Zap,
  Stethoscope,
  Croissant,
} from 'lucide-react';
import type {
  AuditReport,
  GeneralSettingsConfig,
  Lang,
  PlanConfig,
  PlanFeatureCatalogItem,
  PlatformFaqItem,
  PlatformPublicSeoHead,
  PublicPageSlug,
  ReportLang,
  SiteIdentityConfig,
  TestAccountsAvailability,
  YouTubeAuditResult,
} from '../../shared/types';
import { AdvantagesAndFaqSections } from './landing/AdvantagesAndFaqSections';
import { api } from '../lib/api';
import {
  formatFeatureAllocation,
  getCardHighlightsForPlan,
  getFeatureBadgeLabel,
  isFeaturePromoActive,
} from '../../shared/planFeatures';
import { getBrandDisplayFlags, resolveBrandAssetUrl } from '../lib/branding';
import type { ViewId } from '../lib/i18n';
import { useLocale } from '../lib/locale';
import {
  InsightRadarCard,
  MiroirLiveCard,
  ReportLanguageBar,
  YouTubeStudioCard,
} from './AuditVisualComponents';
import { LocaleSwitcher } from './LocaleSwitcher';
import { CleanProgressRow, RadialScoreGauge } from './ui/DashboardPrimitives';
import wpEcosystemImg from '../assets/images/wordpress_plugin_ecosystem_1797967468851.webp';
import {
  AgencyWhiteLabelPreview,
  AudienceComparatorPreview,
  AuditXrayPreview,
  CompetitiveWatchPreview,
  CompetitorSitesPreview,
  FixEngineStudioPreview,
  GenuisKeywordPreview,
  HeroCockpitPreview,
  LinkTrafficTrackerPreview,
  LocalSeoRadarPreview,
  LocalSpotlightPreview,
  MultiSourceComparatorPreview,
  SearchConsolePlusPreview,
  SeoGeoSuitePreview,
  TrafficShieldPreview,
  WordPressConnectorPreview,
  type CockpitNavKey,
  type SpotlightModuleKey,
} from './landing/DashboardPreviews';
import { AutoScrollCarousel, AutoScrollTabStrip } from './ui/AutoScrollTrack';

import {
  getEffectivePlanPricing,
  getPlanFeatures,
  type BillingCycle,
} from '../../shared/pricing';
import { formatMoneyConverted } from '../../shared/worldData';

interface LandingPageProps {
  lang: Lang;
  theme: 'light' | 'dark';
  identity?: SiteIdentityConfig;
  settings?: GeneralSettingsConfig;
  onToggleTheme: () => void;
  onToggleLang: () => void;
  onEnterWorkspace: (initialTab?: ViewId) => void;
  onSelectPlan?: (planCode: PlanConfig['code'], billingCycle: BillingCycle) => void;
  onOpenWordPressPage: () => void;
  onOpenExtensionPage?: () => void;
  onOpenPublicPage?: (slug: PublicPageSlug) => void;
  publicPages?: Array<{ slug: PublicPageSlug; published: boolean }>;
  onOpenAuth?: (mode?: 'login' | 'signup') => void;
  onOpenExplorer?: () => void;
  onDemoLogin?: (mode: 'user' | 'agency') => void;
  isAuthenticated?: boolean;
  testAccountsEnabled?: boolean;
  testAccounts?: TestAccountsAvailability;
  faqs?: PlatformFaqItem[];
  seoHead?: PlatformPublicSeoHead;
  initialAuditUrl?: string;
}

type LocalBusinessKey = 'bakery' | 'restaurant' | 'dentist' | 'artisan' | 'boutique';
type XrayLensKey = 'speed' | 'structure' | 'links' | 'schema' | 'mobile';
type TrackingCompareTab = SpotlightModuleKey;

const SPOTLIGHT_MODULES: Array<{
  id: SpotlightModuleKey;
  labelFr: string;
  labelEn: string;
  icon: React.ComponentType<{ className?: string }>;
  workspaceView: ViewId;
  activeClass: string;
  barClass: string;
  iconActiveClass: string;
}> = [
  {
    id: 'analytics',
    labelFr: 'Genuis Analytics',
    labelEn: 'Genuis Analytics',
    icon: Link2,
    workspaceView: 'analytics',
    activeClass:
      'bg-white dark:bg-[#131D30] text-slate-950 dark:text-white border-teal-500/70 shadow-[0_6px_22px_-6px_rgba(13,148,136,0.45)]',
    barClass: 'bg-teal-500',
    iconActiveClass: 'text-teal-600 dark:text-teal-400',
  },
  {
    id: 'search',
    labelFr: 'Genuis Search Console',
    labelEn: 'Genuis Search Console',
    icon: Search,
    workspaceView: 'searchControl',
    activeClass:
      'bg-white dark:bg-[#131D30] text-slate-950 dark:text-white border-emerald-500/70 shadow-[0_6px_22px_-6px_rgba(16,185,129,0.45)]',
    barClass: 'bg-emerald-500',
    iconActiveClass: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    id: 'keywords',
    labelFr: 'Genuis Keyword',
    labelEn: 'Genuis Keyword',
    icon: Crosshair,
    workspaceView: 'keywords',
    activeClass:
      'bg-white dark:bg-[#131D30] text-slate-950 dark:text-white border-indigo-500/70 shadow-[0_6px_22px_-6px_rgba(79,70,229,0.42)]',
    barClass: 'bg-indigo-500',
    iconActiveClass: 'text-indigo-600 dark:text-indigo-400',
  },
  {
    id: 'competitive',
    labelFr: 'Veille Concurrentielle',
    labelEn: 'Competitive Watch',
    icon: TrendingUp,
    workspaceView: 'competitors',
    activeClass:
      'bg-white dark:bg-[#131D30] text-slate-950 dark:text-white border-amber-500/70 shadow-[0_6px_22px_-6px_rgba(217,119,6,0.42)]',
    barClass: 'bg-amber-500',
    iconActiveClass: 'text-amber-600 dark:text-amber-400',
  },
  {
    id: 'comparator',
    labelFr: 'Comparateur multisources',
    labelEn: 'Multi-Source Comparator',
    icon: GitCompare,
    workspaceView: 'comparator',
    activeClass:
      'bg-white dark:bg-[#131D30] text-slate-950 dark:text-white border-cyan-500/70 shadow-[0_6px_22px_-6px_rgba(6,182,212,0.42)]',
    barClass: 'bg-cyan-500',
    iconActiveClass: 'text-cyan-600 dark:text-cyan-400',
  },
  {
    id: 'seoGeo',
    labelFr: 'Suite SEO & GEO',
    labelEn: 'SEO & GEO Suite',
    icon: Sparkles,
    workspaceView: 'innovations',
    activeClass:
      'bg-white dark:bg-[#131D30] text-slate-950 dark:text-white border-violet-500/70 shadow-[0_6px_22px_-6px_rgba(124,58,237,0.42)]',
    barClass: 'bg-violet-500',
    iconActiveClass: 'text-violet-600 dark:text-violet-400',
  },
  {
    id: 'competitors',
    labelFr: 'Sites concurrents',
    labelEn: 'Competitor Sites',
    icon: Layers,
    workspaceView: 'competitors',
    activeClass:
      'bg-white dark:bg-[#131D30] text-slate-950 dark:text-white border-rose-500/70 shadow-[0_6px_22px_-6px_rgba(225,29,72,0.42)]',
    barClass: 'bg-rose-500',
    iconActiveClass: 'text-rose-600 dark:text-rose-400',
  },
  {
    id: 'wordpress',
    labelFr: 'WordPress',
    labelEn: 'WordPress',
    icon: Plug,
    workspaceView: 'integrations',
    activeClass:
      'bg-white dark:bg-[#131D30] text-slate-950 dark:text-white border-sky-500/70 shadow-[0_6px_22px_-6px_rgba(2,132,199,0.42)]',
    barClass: 'bg-sky-500',
    iconActiveClass: 'text-sky-600 dark:text-sky-400',
  },
];

const COCKPIT_NAV_META: Record<
  CockpitNavKey,
  {
    view: ViewId;
    ctaFr: string;
    ctaEn: string;
    titleFr: string;
    titleEn: string;
    subFr: string;
    subEn: string;
  }
> = {
  overview: {
    view: 'overview',
    ctaFr: 'Ouvrir Vue globale',
    ctaEn: 'Open Overview',
    titleFr: 'Cockpit Tout-en-Un : Vue globale',
    titleEn: 'All-in-One Cockpit: Overview',
    subFr: 'Score SEO, visites réelles, appels & actions clés en direct',
    subEn: 'SEO score, real visits, calls & live key actions',
  },
  analytics: {
    view: 'analytics',
    ctaFr: 'Ouvrir Analytique',
    ctaEn: 'Open Analytics',
    titleFr: 'Genuis Analytics : Trafic, Impressions & Carte Live',
    titleEn: 'Genuis Analytics: Traffic, Impressions & Live Map',
    subFr: 'Visites réelles · Impressions · Pays sur la carte du monde · Flux en direct',
    subEn: 'Real visits · Impressions · World map by country · Live stream',
  },
  search: {
    view: 'searchControl',
    ctaFr: 'Ouvrir Search Console+',
    ctaEn: 'Open Search Console+',
    titleFr: 'Genuis Search Console+ : Google, Bing & Yandex',
    titleEn: 'Genuis Search Console+: Google, Bing & Yandex',
    subFr: 'Requêtes en hausse, alertes de cannibalisation & indexation',
    subEn: 'Rising queries, cannibalization alerts & indexing',
  },
  comparator: {
    view: 'comparator',
    ctaFr: 'Ouvrir Comparateur',
    ctaEn: 'Open Comparator',
    titleFr: 'Comparateur Multisources : Direct vs GA4 & Moteurs',
    titleEn: 'Multi-Source Comparator: Direct vs GA4 & Search',
    subFr: 'Visites récupérées, Google Search Console, Bing & Yandex réunis',
    subEn: 'Recovered traffic, Google Search Console, Bing & Yandex unified',
  },
  audit: {
    view: 'audit',
    ctaFr: 'Ouvrir Audit SEO',
    ctaEn: 'Open SEO Audit',
    titleFr: 'Audit SEO aux Rayons X : 7 piliers vérifiés',
    titleEn: 'X-Ray SEO Audit: 7 verified pillars',
    subFr: 'Vitesse LCP, balises H1/Méta, redirections & images analysées',
    subEn: 'LCP speed, H1/meta tags, redirects & image checks',
  },
  keywords: {
    view: 'keywords',
    ctaFr: 'Ouvrir Genuis Keyword',
    ctaEn: 'Open Genuis Keyword',
    titleFr: 'Genuis Keyword : Pépites à fort potentiel',
    titleEn: 'Genuis Keyword: High-potential gems',
    subFr: 'Volume réel, score KD faible & opportunités de longue traîne',
    subEn: 'Real volume, low KD score & long-tail opportunities',
  },
  seoGeo: {
    view: 'innovations',
    ctaFr: 'Ouvrir Suite SEO & GEO',
    ctaEn: 'Open SEO & GEO Suite',
    titleFr: 'Suite SEO & GEO : Citations IA, Indexation & Guard',
    titleEn: 'SEO & GEO Suite: AI Citations, Proof-of-Index & Guard',
    subFr: 'Visibilité Gemini, ChatGPT & Perplexity · Proof-of-Index & Diff-Guard',
    subEn: 'Gemini, ChatGPT & Perplexity visibility · Proof-of-Index & Diff-Guard',
  },
  competitive: {
    view: 'competitors',
    ctaFr: 'Ouvrir Veille',
    ctaEn: 'Open Competitive Watch',
    titleFr: 'Veille Concurrentielle : Écart & Part de voix',
    titleEn: 'Competitive Watch: Gap & Share of Voice',
    subFr: 'Suivez les progrès de vos rivaux et captez leurs mots-clés',
    subEn: 'Track rival moves and capture their best keywords',
  },
  competitors: {
    view: 'competitors',
    ctaFr: 'Ouvrir Sites concurrents',
    ctaEn: 'Open Competitor Sites',
    titleFr: 'Sites Concurrents : Domaines surveillés & Failles',
    titleEn: 'Competitor Sites: Tracked Domains & Gaps',
    subFr: 'Scores techniques adverses, mots-clés communs & écarts d’autorité',
    subEn: 'Rival technical scores, shared keywords & authority gaps',
  },
  fix: {
    view: 'audit',
    ctaFr: 'Ouvrir Réparation',
    ctaEn: 'Open Fix Engine',
    titleFr: 'Réparation 1-Clic : Avant / Après sécurisé',
    titleEn: '1-Click Fix Engine: Safe Before / After',
    subFr: 'Correctifs prêts sans code avec sauvegarde & retour arrière',
    subEn: 'No-code fixes ready with backup & 1-click rollback',
  },
  wordpress: {
    view: 'integrations',
    ctaFr: 'Ouvrir WordPress',
    ctaEn: 'Open WordPress',
    titleFr: 'WordPress & Connecteurs : Sync & Bridge 1-Clic',
    titleEn: 'WordPress & Connectors: 1-Click Sync & Bridge',
    subFr: 'Balises SEO poussées en direct, sauvegarde auto & Google Business',
    subEn: 'Live SEO tag push, auto backup & Google Business sync',
  },
  local: {
    view: 'specialty',
    ctaFr: 'Ouvrir Local',
    ctaEn: 'Open Local SEO',
    titleFr: 'Commerce Local : Visibilité & Annuaires',
    titleEn: 'Local SEO: Visibility & Directories',
    subFr: 'Cohérence sur 34 annuaires, cartes Google/Apple & appels quartier',
    subEn: 'Sync across 34 directories, maps & neighborhood calls',
  },
  agency: {
    view: 'agencyHome',
    ctaFr: 'Ouvrir Agence',
    ctaEn: 'Open Agency Studio',
    titleFr: 'Espace Agence : Clients & Marque Blanche',
    titleEn: 'Agency Studio: Clients & White-Label',
    subFr: 'Portefeuille multi-clients, rapports PDF & facturation intégrée',
    subEn: 'Multi-client portfolio, PDF reports & integrated billing',
  },
};

const LOCAL_BUSINESS_PROFILES: Record<
  LocalBusinessKey,
  {
    labelFr: string;
    labelEn: string;
    queryFr: string;
    queryEn: string;
    icon: React.ComponentType<{ className?: string }>;
    trackedFr: string[];
    trackedEn: string[];
    actionsFr: string[];
    actionsEn: string[];
    impactFr: string;
    impactEn: string;
    grid: number[];
  }
> = {
  bakery: {
    labelFr: 'Boulangerie & Pâtisserie',
    labelEn: 'Bakery & Pastry',
    queryFr: '« boulangerie artisanale ouverte près de moi »',
    queryEn: '“artisan bakery open near me”',
    icon: Croissant,
    trackedFr: ['Clics sur le lien itinéraire', 'Appels pour commandes de gâteaux', 'Scans du QR code vitrine'],
    trackedEn: ['Direction link clicks', 'Cake order phone calls', 'Window QR code scans'],
    actionsFr: [
      'Horaires et adresse synchronisés sur 34 annuaires',
      'Pages dédiées par quartier pour capter les riverains',
      'Balises d’avis clients prêtes sans dépendre de Google Business',
    ],
    actionsEn: [
      'Opening hours synced across 34 local directories',
      'Dedicated neighborhood pages for nearby shoppers',
      'Structured review tags ready without Google Business dependency',
    ],
    impactFr: 'Plus de passage le matin et davantage de commandes week-end.',
    impactEn: 'More morning walk-ins and weekend pastry orders.',
    grid: [5, 4, 3, 4, 6, 3, 2, 1, 2, 4, 2, 1, 1, 1, 3, 3, 2, 1, 2, 4, 6, 4, 3, 5, 7],
  },
  restaurant: {
    labelFr: 'Restaurant & Café',
    labelEn: 'Restaurant & Café',
    queryFr: '« meilleur restaurant terrasse ce soir »',
    queryEn: '“best patio restaurant tonight”',
    icon: Utensils,
    trackedFr: ['Clics sur le menu en ligne & QR tables', 'Réservations depuis Instagram / bio', 'Appels directs aux heures de service'],
    trackedEn: ['Online menu & table QR clicks', 'Bookings from Instagram / bio link', 'Direct calls during service hours'],
    actionsFr: [
      'Suivi précis des liens de réservation (TheFork, site propre, WhatsApp)',
      'Détection des doublons d’adresse qui font perdre des couverts',
      'Carte enrichie avec photos rapides optimisées sur mobile',
    ],
    actionsEn: [
      'Full tracking on booking links (WhatsApp, website, partners)',
      'Duplicate address cleanup that recovers lost tables',
      'Fast mobile menu cards optimized for hungry searchers',
    ],
    impactFr: 'Chaque lien sur vos réseaux prouve combien de tables il remplit.',
    impactEn: 'Every link in your socials proves how many tables it fills.',
    grid: [6, 4, 3, 5, 7, 4, 2, 1, 2, 5, 2, 1, 1, 2, 3, 4, 2, 2, 3, 5, 7, 5, 4, 5, 8],
  },
  dentist: {
    labelFr: 'Cabinet Dentaire & Santé',
    labelEn: 'Dental & Health Clinic',
    queryFr: '« dentiste urgence rendez-vous rapide »',
    queryEn: '“emergency dentist fast appointment”',
    icon: Stethoscope,
    trackedFr: ['Clics vers Doctolib / prise de rendez-vous', 'Temps d’hésitation sur le formulaire patient', 'Appels entrants par spécialité'],
    trackedEn: ['Booking link clicks', 'Patient form hesitation time', 'Incoming calls by treatment'],
    actionsFr: [
      'Pages par soin optimisées (détartrage, orthodontie, urgences)',
      'Visibilité vérifiée rue par rue dans votre bassin patientèle',
      'Conformité vie privée totale : aucun cookie intrusif',
    ],
    actionsEn: [
      'Dedicated treatment pages optimized for local intent',
      'Street-by-street visibility check across your patient radius',
      'Full privacy compliance with zero intrusive cookies',
    ],
    impactFr: 'Des patients rassurés et un agenda rempli sans publicité gaspillée.',
    impactEn: 'Reassured patients and fuller schedules without wasted ad spend.',
    grid: [4, 3, 2, 3, 5, 3, 1, 1, 2, 3, 2, 1, 1, 1, 2, 3, 1, 2, 2, 4, 5, 3, 3, 4, 6],
  },
  artisan: {
    labelFr: 'Artisan, Plombier & Garage',
    labelEn: 'Plumber, Trades & Auto',
    queryFr: '« plombier dépannage rapide autour de moi »',
    queryEn: '“fast local plumber near me”',
    icon: Wrench,
    trackedFr: ['Clics directs sur « Appeler » et « WhatsApp »', 'Demandes de devis validées vs abandonnées', 'Recherches exactes qui déclenchent un appel'],
    trackedEn: ['Direct Call and WhatsApp button clicks', 'Completed vs abandoned quote requests', 'Exact searches triggering phone calls'],
    actionsFr: [
      'Repérage des communes voisines où vous êtes absent du Top 3',
      'Correction des fiches Google & annuaires même sans compte actif',
      'Audit vitesse mobile pour charger instantanément en urgence',
    ],
    actionsEn: [
      'Spots nearby towns where you rank outside the Top 3',
      'Autonomous directory & local pages even without Google Business',
      'Mobile speed fixes so urgent callers never bounce',
    ],
    impactFr: 'Ne laissez plus les appels urgents partir chez le concurrent d’à côté.',
    impactEn: 'Stop losing urgent calls to the competitor down the street.',
    grid: [5, 3, 2, 4, 5, 3, 2, 1, 1, 3, 1, 1, 1, 1, 2, 2, 1, 2, 3, 4, 4, 3, 2, 4, 5],
  },
  boutique: {
    labelFr: 'Boutique & Showroom',
    labelEn: 'Retail Shop & Showroom',
    queryFr: '« boutique déco locale retrait magasin »',
    queryEn: '“local home decor store pickup”',
    icon: Store,
    trackedFr: ['Passages du lien réseaux sociaux vers fiche produit', 'Clics « Voir en boutique » et itinéraire', 'Produits vus en ligne qui font venir en caisse'],
    trackedEn: ['Social link journeys to product pages', 'In-store pickup & direction clicks', 'Top online products driving foot traffic'],
    actionsFr: [
      'Alliage parfait entre boutique physique et catalogue e-commerce',
      'Détection automatique des produits en rupture ou mal décrits',
      'Suivi clair des campagnes flyers, e-mails et QR codes caisse',
    ],
    actionsEn: [
      'Unified bridge between brick-and-mortar store and online catalog',
      'Automatic alerts for out-of-stock or weak product pages',
      'Clear tracking for flyers, emails, and checkout QR codes',
    ],
    impactFr: 'Reliez enfin vos clics en ligne à vos ventes réelles en magasin.',
    impactEn: 'Finally connect your online clicks to real in-store sales.',
    grid: [6, 4, 3, 4, 6, 4, 2, 1, 2, 4, 3, 1, 1, 2, 3, 4, 2, 2, 3, 4, 6, 5, 3, 4, 7],
  },
};

const XRAY_LENSES: Record<
  XrayLensKey,
  {
    labelFr: string;
    labelEn: string;
    icon: React.ComponentType<{ className?: string }>;
    problemFr: string;
    problemEn: string;
    impactFr: string;
    impactEn: string;
    fixFr: string;
    fixEn: string;
    exampleBefore: string;
    exampleAfter: string;
  }
> = {
  speed: {
    labelFr: 'Vitesse & Images',
    labelEn: 'Speed & Media',
    icon: Gauge,
    problemFr: 'Image d’accueil trop lourde (4,2 Mo) qui ralentit l’ouverture sur téléphone.',
    problemEn: 'Oversized hero image (4.2 MB) slowing down mobile page load.',
    impactFr: 'Plus de la moitié des visiteurs quittent une page qui met plus de 3 secondes à s’afficher.',
    impactEn: 'Over half of mobile visitors abandon pages that take more than 3 seconds to open.',
    fixFr: 'Conversion automatique en format léger et génération de carte de partage optimisée.',
    fixEn: 'Automatic lightweight conversion and optimized social share card generation.',
    exampleBefore: '4,2 Mo · Chargement 4,8 s',
    exampleAfter: '148 Ko · Chargement 0,9 s',
  },
  structure: {
    labelFr: 'Titres & Structure',
    labelEn: 'Titles & Headings',
    icon: ScanSearch,
    problemFr: 'Titre principal absent ou méta-description dupliquée sur plusieurs pages clés.',
    problemEn: 'Missing main heading or duplicated meta descriptions across key pages.',
    impactFr: 'Google et les visiteurs ne comprennent pas immédiatement ce que vous vendez.',
    impactEn: 'Search engines and readers cannot instantly tell what your page offers.',
    fixFr: 'Réécriture claire en 1 clic avec sauvegarde de l’ancien texte pour annuler si besoin.',
    fixEn: 'One-click rewrite with full backup snapshot so you can revert anytime.',
    exampleBefore: '<title>Accueil - Site</title>',
    exampleAfter: '<title>Boulangerie Artisanale Paris 9 · Pain au Levain</title>',
  },
  links: {
    labelFr: 'Liens Cassés',
    labelEn: 'Broken Links',
    icon: Link2,
    problemFr: 'Un bouton « Commander » ou une page produit renvoie vers une erreur 404.',
    problemEn: 'A checkout button or product link sends visitors to a 404 error page.',
    impactFr: 'Chaque clic mort fait perdre une vente directe et dégrade votre réputation Google.',
    impactEn: 'Every dead click loses real revenue and weakens your search rankings.',
    fixFr: 'Détection immédiate sur tout le site et proposition de redirection propre.',
    fixEn: 'Instant full-site detection with ready-to-apply clean redirect fixes.',
    exampleBefore: 'GET /promo-ete → 404 Introuvable',
    exampleAfter: 'Redirigé 301 → /boutique/offres',
  },
  schema: {
    labelFr: 'Étoiles & FAQ',
    labelEn: 'Stars & FAQ',
    icon: Star,
    problemFr: 'Aucune donnée enrichie (FAQ, prix, stock ou avis) détectée sur la page.',
    problemEn: 'No rich structured data (FAQ, price, stock, or ratings) found on the page.',
    impactFr: 'Vos concurrents affichent des étoiles et des questions dépliables qui volent les clics.',
    impactEn: 'Competitors display stars and expandable Q&As that capture more clicks.',
    fixFr: 'Génération automatique du bloc FAQ, Produit ou Avis prêt à être injecté.',
    fixEn: 'Automatic generation of FAQ, Product, or Review schema ready to apply.',
    exampleBefore: 'Résultat Google simple (2 lignes)',
    exampleAfter: 'Résultat enrichi + FAQ + Disponibilité',
  },
  mobile: {
    labelFr: 'Confort Mobile',
    labelEn: 'Mobile UX',
    icon: Smartphone,
    problemFr: 'Boutons trop rapprochés et texte trop petit pour une lecture au pouce.',
    problemEn: 'Tap targets too close together and tiny text on phone screens.',
    impactFr: 'La majorité de vos clients locaux et réseaux sociaux arrivent depuis un smartphone.',
    impactEn: 'Most local and social shoppers discover your business from their phone.',
    fixFr: 'Alerte précise zone par zone avec recommandations simples et lisibles.',
    fixEn: 'Precise zone-by-zone alert with plain-language actionable fixes.',
    exampleBefore: 'Zones cliquables < 30 px',
    exampleAfter: 'Zones confortables ≥ 44 px',
  },
};

const getGridCellTone = (rank: number) => {
  if (rank <= 2) return 'bg-emerald-500 text-white shadow-xs';
  if (rank <= 4) return 'bg-amber-400 text-slate-950';
  return 'bg-rose-500/85 text-white';
};

export const LandingPage: React.FC<LandingPageProps> = ({
  lang,
  theme,
  identity,
  settings,
  onToggleTheme,
  onEnterWorkspace,
  onSelectPlan,
  onOpenWordPressPage,
  onOpenExtensionPage,
  onOpenPublicPage,
  publicPages,
  onOpenAuth,
  onOpenExplorer,
  onDemoLogin,
  isAuthenticated = false,
  testAccountsEnabled = false,
  testAccounts,
  faqs = [],
  initialAuditUrl = '',
}) => {
  const showTestUser = testAccounts ? testAccounts.accounts.user : testAccountsEnabled;
  const showTestAgency = testAccounts ? testAccounts.accounts.agency : testAccountsEnabled;
  const anyTestVisible = showTestUser || showTestAgency;
  const { countryCode, currency: localeCurrency, formatPlanPriceLabel, t: lt } = useLocale();
  const brandName = identity?.siteName || 'Genuis SEO';
  const { showLogo, showText } = getBrandDisplayFlags(identity);
  const activeLogo = resolveBrandAssetUrl(
    theme === 'dark'
      ? identity?.logoDarkUrl || identity?.logoLightUrl || '/icon.svg'
      : identity?.logoLightUrl || identity?.logoDarkUrl || '/icon.svg',
    identity?.updatedAt
  );
  const [plans, setPlans] = useState<PlanConfig[]>([]);
  const [featureCatalog, setFeatureCatalog] = useState<PlanFeatureCatalogItem[]>([]);
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [auditUrl, setAuditUrl] = useState(initialAuditUrl || '');
  const [auditing, setAuditing] = useState(false);
  const [auditError, setAuditError] = useState('');
  const [auditResult, setAuditResult] = useState<{
    kind: 'web' | 'youtube';
    report?: AuditReport;
    youtubeReport?: YouTubeAuditResult;
    readOnlyNotice: string;
    targetUrl: string;
  } | null>(null);
  const [reportLang, setReportLang] = useState<ReportLang>(lang === 'en' ? 'en' : 'fr');
  const [issueFilter, setIssueFilter] = useState<'all' | 'critical' | 'warning' | 'info'>('all');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Interactive creative controls
  const [heroSpotlight, setHeroSpotlight] = useState<SpotlightModuleKey>('analytics');
  const [heroCockpitNav, setHeroCockpitNav] = useState<CockpitNavKey | null>(null);
  const [heroSpotlightPaused, setHeroSpotlightPaused] = useState(false);
  const [compareTab, setCompareTab] = useState<TrackingCompareTab>('analytics');
  const [section01Nav, setSection01Nav] = useState<CockpitNavKey>('analytics');
  const [activeLens, setActiveLens] = useState<XrayLensKey>('speed');
  const [activeBusiness, setActiveBusiness] = useState<LocalBusinessKey>('bakery');
  const [duelPlanA, setDuelPlanA] = useState<string>('starter');
  const [duelPlanB, setDuelPlanB] = useState<string>('professional');

  useEffect(() => {
    if (heroSpotlightPaused) return;
    const order: SpotlightModuleKey[] = [
      'analytics',
      'search',
      'keywords',
      'competitive',
      'comparator',
      'seoGeo',
      'competitors',
      'wordpress',
    ];
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setHeroSpotlight((prev) => order[(order.indexOf(prev) + 1) % order.length]);
      }
    }, 5200);
    return () => window.clearInterval(id);
  }, [heroSpotlightPaused]);

  const [lensPaused, setLensPaused] = useState(false);
  useEffect(() => {
    if (lensPaused) return;
    const order: XrayLensKey[] = ['speed', 'structure', 'links', 'schema', 'mobile'];
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setActiveLens((prev) => order[(order.indexOf(prev) + 1) % order.length]);
      }
    }, 4800);
    return () => window.clearInterval(id);
  }, [lensPaused]);

  const [businessPaused, setBusinessPaused] = useState(false);
  useEffect(() => {
    if (businessPaused) return;
    const order: LocalBusinessKey[] = ['bakery', 'restaurant', 'dentist', 'artisan', 'boutique'];
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setActiveBusiness((prev) => order[(order.indexOf(prev) + 1) % order.length]);
      }
    }, 5000);
    return () => window.clearInterval(id);
  }, [businessPaused]);

  const isSpotlightKey = (nav: CockpitNavKey): nav is SpotlightModuleKey =>
    nav === 'analytics' ||
    nav === 'search' ||
    nav === 'keywords' ||
    nav === 'competitive' ||
    nav === 'comparator' ||
    nav === 'seoGeo' ||
    nav === 'competitors' ||
    nav === 'wordpress';

  const handleSelectHeroSpotlight = (id: SpotlightModuleKey) => {
    setHeroSpotlightPaused(true);
    setHeroSpotlight(id);
    setHeroCockpitNav(id);
    setCompareTab(id);
    setSection01Nav(id);
  };

  const handleHeroCockpitNavChange = (nav: CockpitNavKey) => {
    setHeroSpotlightPaused(true);
    setHeroCockpitNav(nav);
    if (isSpotlightKey(nav)) {
      setHeroSpotlight(nav);
      setCompareTab(nav);
      setSection01Nav(nav);
    }
  };

  const handleSection01SidebarSelect = (nav: CockpitNavKey) => {
    setHeroSpotlightPaused(true);
    setSection01Nav(nav);
    setHeroCockpitNav(nav);
    if (isSpotlightKey(nav)) {
      setCompareTab(nav);
      setHeroSpotlight(nav);
    }
  };

  const effectiveHeroNav: CockpitNavKey = heroCockpitNav ?? heroSpotlight;
  const heroFooterMeta = COCKPIT_NAV_META[effectiveHeroNav];
  const section01FooterMeta = COCKPIT_NAV_META[section01Nav];

  useEffect(() => {
    api
      .getPublicPlans()
      .then((res) => {
        setPlans(res.plans || []);
        if (Array.isArray(res.featureCatalog)) {
          setFeatureCatalog(res.featureCatalog);
        }
      })
      .catch(() => {});
  }, []);

  // Lightweight first-party telemetry beacon (100% real visits, zero third-party cookies)
  useEffect(() => {
    const startTs = Date.now();
    let maxScrollPct = 0;
    let visitorKey = '';
    try {
      visitorKey = localStorage.getItem('gseo_vk') || '';
      if (!visitorKey) {
        visitorKey = `vk_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
        localStorage.setItem('gseo_vk', visitorKey);
      }
    } catch {
      visitorKey = `vk_${Math.random().toString(36).slice(2, 12)}`;
    }
    const sendBeaconEvent = (eventType: 'pageview' | 'duration') => {
      const durationSec = Math.max(0, Math.round((Date.now() - startTs) / 1000));
      let referrerHost = 'direct';
      try {
        if (document.referrer) referrerHost = new URL(document.referrer).hostname.slice(0, 100);
      } catch {
        referrerHost = 'direct';
      }
      const payload = JSON.stringify({
        visitorKey,
        path: window.location.pathname || '/',
        referrerHost,
        durationSec: eventType === 'duration' ? durationSec : 0,
        scrollPct: maxScrollPct,
        actionKind: eventType === 'pageview' ? 'pageview' : 'engagement',
        actionLabel: eventType === 'pageview' ? 'Visite accueil' : undefined,
      });
      try {
        if (eventType === 'duration' && typeof navigator.sendBeacon === 'function') {
          navigator.sendBeacon('/api/public/platform-telemetry', new Blob([payload], { type: 'application/json' }));
        } else {
          fetch('/api/public/platform-telemetry', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: payload,
            keepalive: true,
          }).catch(() => {});
        }
      } catch {
        // ignore telemetry failures
      }
    };
    const onScroll = () => {
      const total = document.documentElement.scrollHeight - window.innerHeight;
      if (total > 0) {
        const pct = Math.min(100, Math.round((window.scrollY / total) * 100));
        if (pct > maxScrollPct) maxScrollPct = pct;
      }
    };
    const onHide = () => {
      if (document.visibilityState === 'hidden') sendBeaconEvent('duration');
    };
    sendBeaconEvent('pageview');
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [countryCode]);

  const autoAuditedUrlRef = useRef('');

  const runExpressAudit = async (targetRaw: string) => {
    const raw = targetRaw.trim();
    if (!raw || auditing) return;
    const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    setAuditUrl(normalized);
    setAuditing(true);
    setAuditError('');
    setIssueFilter('all');
    try {
      const res = await api.publicExpressAudit(normalized, { countryCode, language: lang });
      if (res.kind === 'youtube' && res.youtubeReport) {
        setAuditResult({
          kind: 'youtube',
          youtubeReport: res.youtubeReport,
          readOnlyNotice: res.readOnlyNotice,
          targetUrl: normalized,
        });
      } else if (res.report) {
        setAuditResult({
          kind: 'web',
          report: res.report,
          readOnlyNotice: res.readOnlyNotice,
          targetUrl: normalized,
        });
      } else {
        throw new Error(lang === 'fr' ? 'Réponse d’audit incomplète.' : 'Incomplete audit response.');
      }
      try {
        sessionStorage.setItem('gseo_pending_audit_url', normalized);
      } catch {
        // ignore storage quota errors
      }
    } catch (err) {
      setAuditError(
        err instanceof Error
          ? err.message
          : lang === 'fr'
            ? 'Audit express impossible sur cette URL. Vérifiez le domaine.'
            : 'Express audit failed on this URL. Please verify the domain.'
      );
    } finally {
      setAuditing(false);
    }
  };

  useEffect(() => {
    const incoming = (initialAuditUrl || '').trim();
    if (!incoming || autoAuditedUrlRef.current === incoming) return;
    autoAuditedUrlRef.current = incoming;
    setAuditUrl(incoming);
    void runExpressAudit(incoming);
  }, [initialAuditUrl]);

  const handleExpressAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    await runExpressAudit(auditUrl);
  };

  const handleOpenAuditedInStudio = () => {
    const target = auditResult?.targetUrl || auditUrl.trim();
    if (target) {
      try {
        sessionStorage.setItem('gseo_pending_audit_url', /^https?:\/\//i.test(target) ? target : `https://${target}`);
      } catch {
        // ignore
      }
    }
    onEnterWorkspace('audit');
  };

  const currentBusiness = LOCAL_BUSINESS_PROFILES[activeBusiness];
  const currentLens = XRAY_LENSES[activeLens];
  const CurrentBusinessIcon = currentBusiness.icon;

  return (
    <div className="min-h-screen pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] lg:pb-0 bg-[#F8FAFC] dark:bg-[#0B0F19] text-slate-900 dark:text-slate-100 font-sans antialiased selection:bg-teal-500 selection:text-white">
      {/* Optional Global Announcement Banner from Admin */}
      {settings?.announcementEnabled && settings.announcementText && (
        <div className="bg-teal-600 text-white text-xs font-medium text-center px-4 py-2">
          {settings.announcementText}
        </div>
      )}

      {/* Top Navigation Bar: Ultra-clean native mobile 3-zone contract */}
      <header className="sticky top-0 z-40 h-16 sm:h-20 lg:h-24 pt-safe border-b border-slate-200/90 dark:border-slate-800/90 bg-white/95 dark:bg-[#0B0F19]/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-full px-3.5 sm:px-4 lg:px-8 flex items-center justify-between gap-3 lg:gap-6">
          <div className="flex items-center gap-2.5 lg:gap-3.5 shrink-0 min-w-0">
            {showLogo && (
              <BrandLogo
                key={`hdr-${activeLogo}`}
                src={activeLogo}
                alt={brandName}
                className={`${showText ? 'h-9 sm:h-12 lg:h-[58px] max-w-[136px] sm:max-w-[190px] lg:max-w-[220px]' : 'h-10 sm:h-[58px] lg:h-[72px] max-w-[152px] sm:max-w-[220px] lg:max-w-[260px]'} w-auto rounded-md object-contain shrink-0`}
              />
            )}
            {showText && (
              <a
                href="/"
                className="font-display font-bold text-base sm:text-lg lg:text-xl tracking-tight text-slate-950 dark:text-white whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity"
              >
                {brandName}
              </a>
            )}
          </div>

          <nav aria-label="Navigation principale" className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#analytics-search" className="hover:text-teal-600 dark:hover:text-teal-400 whitespace-nowrap shrink-0 transition-colors">
              {lang === 'fr' ? 'Liens & Search+' : 'Links & Search+'}
            </a>
            <a href="#audit-xray" className="hover:text-teal-600 dark:hover:text-teal-400 whitespace-nowrap shrink-0 transition-colors">
              {lang === 'fr' ? 'Audit SEO' : 'SEO Audit'}
            </a>
            <a href="#reparation" className="hover:text-teal-600 dark:hover:text-teal-400 whitespace-nowrap shrink-0 transition-colors">
              {lang === 'fr' ? 'Réparation' : '1-Click Fix'}
            </a>
            <a href="#commerces-locaux" className="hover:text-teal-600 dark:hover:text-teal-400 whitespace-nowrap shrink-0 transition-colors">
              {lang === 'fr' ? 'Commerces locaux' : 'Local Business'}
            </a>
            <a href="#espace-agence" className="hover:text-teal-600 dark:hover:text-teal-400 whitespace-nowrap shrink-0 transition-colors">
              {lang === 'fr' ? 'Agences' : 'Agencies'}
            </a>
            <a href="#tarifs" className="hover:text-teal-600 dark:hover:text-teal-400 whitespace-nowrap shrink-0 transition-colors">
              {lang === 'fr' ? 'Tarifs' : 'Pricing'}
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenExplorer && <ExplorerButton onClick={onOpenExplorer} />}
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
              className="hidden sm:inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <div className="hidden sm:block">
              <LocaleSwitcher compact />
            </div>
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => onEnterWorkspace('overview')}
                className="min-h-[40px] px-3.5 sm:px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 transition-colors shadow-xs"
              >
                <span className="sm:hidden">{lang === 'fr' ? 'Espace' : 'App'}</span>
                <span className="hidden sm:inline">{lang === 'fr' ? 'Mon tableau de bord' : lt.getStarted}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <>
                {onOpenAuth && (
                  <button
                    type="button"
                    onClick={() => onOpenAuth('login')}
                    className="min-h-[40px] px-3 sm:px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Lock className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    <span>{lang === 'fr' ? 'Connexion' : 'Sign in'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => (onOpenAuth ? onOpenAuth('signup') : onEnterWorkspace('overview'))}
                  className="hidden sm:inline-flex min-h-[40px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold items-center gap-2 whitespace-nowrap shrink-0 transition-colors shadow-xs"
                >
                  <span>{lang === 'fr' ? 'Inscription gratuite' : 'Free sign up'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-expanded={mobileNavOpen}
              aria-label={lang === 'fr' ? 'Menu mobile' : 'Mobile menu'}
              className="lg:hidden min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Native Mobile Slide-Up Menu Sheet */}
      {mobileNavOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end" role="dialog" aria-modal="true" aria-label={lang === 'fr' ? 'Navigation mobile' : 'Mobile navigation'}>
          <div className="fixed inset-0 bg-slate-950/55 backdrop-blur-[2px]" onClick={() => setMobileNavOpen(false)} />
          <nav className="gseo-sheet-in relative z-10 max-h-[86dvh] overflow-y-auto gseo-scroll rounded-t-3xl border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] space-y-5 shadow-2xl">
            <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto" />
            <div className="flex items-center justify-between">
              <span className="font-display font-bold text-base text-slate-950 dark:text-white">
                {brandName}
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Fermer"
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {[
                { href: '#analytics-search', label: lang === 'fr' ? 'Liens & Search+' : 'Links & Search+', icon: BarChart3 },
                { href: '#audit-xray', label: lang === 'fr' ? 'Audit Rayons X' : 'X-Ray Audit', icon: ScanSearch },
                { href: '#reparation', label: lang === 'fr' ? 'Réparation 1-Clic' : '1-Click Fix', icon: Wrench },
                { href: '#commerces-locaux', label: lang === 'fr' ? 'Commerce local' : 'Local SEO', icon: Store },
                { href: '#espace-agence', label: lang === 'fr' ? 'Espace Agence' : 'Agency Studio', icon: Building2 },
                { href: '#tarifs', label: lang === 'fr' ? 'Tarifs & Crédits' : 'Pricing', icon: Zap },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <a
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileNavOpen(false)}
                    className="flex items-center gap-2.5 min-h-[52px] px-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 text-xs font-semibold text-slate-800 dark:text-slate-100 active:scale-95 transition-transform"
                  >
                    <Icon className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </a>
                );
              })}
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
              {onOpenExplorer && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    onOpenExplorer();
                  }}
                  className="w-full min-h-[48px] px-4 flex items-center justify-between text-sm font-bold text-teal-800 dark:text-teal-300 bg-teal-50/70 dark:bg-teal-950/40 hover:bg-teal-100/70 dark:hover:bg-teal-900/40"
                >
                  <span>GENIUS EXPLORER</span>
                  <ChevronRight className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  onOpenWordPressPage();
                }}
                className="w-full min-h-[48px] px-4 flex items-center justify-between text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/40"
              >
                <span>Plugin WordPress V1.0</span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>
              {onOpenExtensionPage && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    onOpenExtensionPage();
                  }}
                  className="w-full min-h-[48px] px-4 flex items-center justify-between text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <span>{lang === 'fr' ? 'Extension Navigateur' : 'Browser Extension'}</span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>
              )}
              <a
                href="#faq"
                onClick={() => setMobileNavOpen(false)}
                className="w-full min-h-[48px] px-4 flex items-center justify-between text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/40"
              >
                <span>FAQ</span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </a>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onToggleTheme}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                <span>{theme === 'dark' ? (lang === 'fr' ? 'Mode clair' : 'Light') : (lang === 'fr' ? 'Mode sombre' : 'Dark')}</span>
              </button>
              <LocaleSwitcher compact className="min-h-[44px] w-full" />
            </div>

            {!isAuthenticated && (
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  if (onOpenAuth) onOpenAuth('signup');
                  else onEnterWorkspace('overview');
                }}
                className="w-full min-h-[48px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold flex items-center justify-center gap-2"
              >
                <span>{lang === 'fr' ? 'Créer un compte gratuit' : 'Create free account'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </nav>
        </div>
      )}

      {/* HERO SECTION : Promesse Complète (Tracking Liens + Search Console+ + Audit + Réparation + Local) */}
      <section className="max-w-7xl mx-auto px-4 lg:px-8 pt-10 pb-16 lg:pt-14 lg:pb-22">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-teal-700 dark:text-teal-400">{brandName}</span>
              <span aria-hidden="true">·</span>
              <span>Bien plus que Google Analytics</span>
              <span aria-hidden="true">·</span>
              <span>Bien plus que Search Console</span>
              <span aria-hidden="true">·</span>
              <span>Audit &amp; Réparation 1-Clic</span>
            </div>

            <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-950 dark:text-white leading-[1.08] text-balance">
              {lang === 'fr'
                ? 'Suivez tout votre trafic, dominez Google et réparez votre site en 1 clic.'
                : 'Track every link, master search data, and fix your site in 1 click.'}
            </h1>

            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl text-balance">
              {lang === 'fr'
                ? 'Tracez chaque lien et chaque action bien au-delà de Google Analytics. Analysez Google, Bing et Yandex bien plus loin que Search Console. Passez votre site aux rayons X, réparez vos erreurs et attirez plus de clients dans votre commerce local.'
                : 'Track every link and visitor action far beyond Google Analytics. Analyze Google, Bing, and Yandex far beyond Search Console. X-ray audit your pages, fix errors automatically, and grow your local business.'}
            </p>

            {/* Instant Test Accounts */}
            {anyTestVisible && (
              <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/60 flex flex-col sm:flex-row sm:items-center gap-2 text-xs">
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  {lang === 'fr' ? 'Comptes test :' : 'Test accounts:'}
                </span>
                <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
                  {showTestUser && (
                    <button
                      type="button"
                      onClick={() => (onDemoLogin ? onDemoLogin('user') : onEnterWorkspace('overview'))}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-semibold hover:border-teal-500 hover:text-teal-600 transition-colors inline-flex items-center justify-center gap-1.5"
                    >
                      <span>Utilisateur</span>
                      {testAccounts?.requirePasswords?.user && <Lock className="w-3 h-3 opacity-75" />}
                    </button>
                  )}
                  {showTestAgency && (
                    <button
                      type="button"
                      onClick={() => (onDemoLogin ? onDemoLogin('agency') : onEnterWorkspace('specialty'))}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 font-semibold hover:border-amber-500 transition-colors inline-flex items-center justify-center gap-1.5"
                    >
                      <span>Agence Pro</span>
                      {testAccounts?.requirePasswords?.agency && <Lock className="w-3 h-3 opacity-75" />}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Primary Signup & Login CTA — 1 per line on mobile, row on sm+ */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 w-full sm:w-auto">
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={() => onEnterWorkspace('overview')}
                  className="min-h-[46px] w-full sm:w-auto px-6 rounded-xl bg-slate-950 dark:bg-white text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-200 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors shadow-xs"
                >
                  <span>{lang === 'fr' ? 'Ouvrir mon tableau de bord' : 'Open my dashboard'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => (onOpenAuth ? onOpenAuth('signup') : onEnterWorkspace('overview'))}
                    className="min-h-[46px] w-full sm:w-auto px-6 rounded-xl bg-slate-950 dark:bg-white text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-200 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors shadow-sm"
                  >
                    <span>{lang === 'fr' ? 'Créer un compte gratuit' : 'Create free account'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  {onOpenAuth && (
                    <button
                      type="button"
                      onClick={() => onOpenAuth('login')}
                      className="min-h-[46px] w-full sm:w-auto px-5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1623] hover:border-teal-500 text-slate-900 dark:text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      <Lock className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                      <span>{lang === 'fr' ? 'Se connecter' : 'Sign in'}</span>
                    </button>
                  )}
                </>
              )}
            </div>

            {/* Instant Free Express Audit Form (accepts bare domains like mon-site.com) */}
            <form
              onSubmit={handleExpressAudit}
              noValidate
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 shadow-sm space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-900 dark:text-white">
                  {lang === 'fr'
                    ? 'Auditez un site web, une application, une boutique ou une vidéo YouTube'
                    : 'Audit a website, app, store, or YouTube video'}
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  {lang === 'fr'
                    ? 'Sans inscription · Aperçu live & 7 piliers vérifiés'
                    : 'No signup · Live preview & 7 verified pillars'}
                </span>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  inputMode="url"
                  required
                  value={auditUrl}
                  onChange={(e) => setAuditUrl(e.target.value)}
                  placeholder={
                    lang === 'fr'
                      ? 'mon-site.com, boutique.fr ou lien YouTube'
                      : 'my-site.com, store.com or YouTube link'
                  }
                  className="flex-1 min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                />
                <button
                  type="submit"
                  disabled={auditing}
                  className="min-h-[46px] px-6 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60 transition-colors shadow-xs"
                >
                  {auditing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ScanSearch className="w-4 h-4" />}
                  <span>{auditing ? (lang === 'fr' ? 'Scan en cours…' : 'Scanning…') : (lang === 'fr' ? 'Auditer gratuitement' : 'Audit for free')}</span>
                </button>
              </div>
              {auditError && (
                <p className="text-xs text-rose-600 dark:text-rose-400">{auditError}</p>
              )}
            </form>

            {/* Quick Capability Jump Ribbon — Single Horizontal Snap Ribbon on mobile */}
            <div className="flex overflow-x-auto gseo-no-scrollbar gseo-snap-x gap-2 sm:grid sm:grid-cols-4 pt-1 text-xs -mx-1 px-1">
              <a
                href="#analytics-search"
                onClick={() => setCompareTab('analytics')}
                className="gseo-snap-start shrink-0 min-h-[38px] px-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 sm:border-0 sm:bg-transparent sm:p-0 flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300 hover:text-teal-600 dark:hover:text-teal-400 transition-colors whitespace-nowrap"
              >
                <Link2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                <span>Suivi des liens</span>
              </a>
              <a
                href="#analytics-search"
                onClick={() => setCompareTab('search')}
                className="gseo-snap-start shrink-0 min-h-[38px] px-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 sm:border-0 sm:bg-transparent sm:p-0 flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300 hover:text-teal-600 dark:hover:text-teal-400 transition-colors whitespace-nowrap"
              >
                <Search className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                <span>Search Console+</span>
              </a>
              <a
                href="#audit-xray"
                className="gseo-snap-start shrink-0 min-h-[38px] px-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 sm:border-0 sm:bg-transparent sm:p-0 flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300 hover:text-teal-600 dark:hover:text-teal-400 transition-colors whitespace-nowrap"
              >
                <ScanSearch className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                <span>Audit Rayons X</span>
              </a>
              <a
                href="#commerces-locaux"
                className="gseo-snap-start shrink-0 min-h-[38px] px-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 sm:border-0 sm:bg-transparent sm:p-0 flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300 hover:text-teal-600 dark:hover:text-teal-400 transition-colors whitespace-nowrap"
              >
                <Store className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                <span>Commerce local</span>
              </a>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-3">
            {/* Highlighted 8-Module Interactive Spotlight Bar — Single horizontal line auto-scrolling track on mobile */}
            <div
              role="region"
              aria-label={lang === 'fr' ? 'Modules en vedette' : 'Featured modules'}
              onMouseEnter={() => setHeroSpotlightPaused(true)}
              className="p-1.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-100/80 dark:bg-[#0D1422]/90 backdrop-blur-sm"
            >
              <AutoScrollTabStrip
                items={SPOTLIGHT_MODULES.map((mod) => {
                  const Icon = mod.icon;
                  const active = effectiveHeroNav === mod.id;
                  return {
                    id: mod.id,
                    content: (
                      <button
                        key={mod.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => handleSelectHeroSpotlight(mod.id)}
                        className={`relative overflow-hidden min-h-[36px] px-3 py-1.5 rounded-xl border text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                          active
                            ? mod.activeClass
                            : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-white/60 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 shrink-0 transition-colors ${active ? mod.iconActiveClass : ''}`} />
                        <span>{lang === 'fr' ? mod.labelFr : mod.labelEn}</span>
                        {active && (
                          <span
                            aria-hidden="true"
                            className={`absolute bottom-0 inset-x-2.5 h-[2px] rounded-full gseo-live-bar-x ${mod.barClass}`}
                          />
                        )}
                      </button>
                    ),
                  };
                })}
                activeId={effectiveHeroNav as SpotlightModuleKey}
                onSelect={(id) => handleSelectHeroSpotlight(id as SpotlightModuleKey)}
                desktopBreakpoint="lg"
                desktopClassName="lg:grid lg:grid-cols-4 lg:gap-1"
                trackClassName="gap-1.5"
                accentClassName="bg-teal-500"
                ariaLabel={lang === 'fr' ? 'Modules en vedette' : 'Featured modules'}
              />
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden shadow-lg">
              <div className="min-h-[355px] sm:min-h-[370px] bg-slate-100 dark:bg-slate-900 relative overflow-hidden">
                <HeroCockpitPreview
                  lang={lang}
                  activeModule={heroSpotlight}
                  activeNav={heroCockpitNav}
                  onNavChange={handleHeroCockpitNavChange}
                />
              </div>
              <div className="p-4 sm:p-5 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-900 dark:text-white truncate">
                    {lang === 'fr' ? heroFooterMeta.titleFr : heroFooterMeta.titleEn}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 truncate">
                    {lang === 'fr' ? heroFooterMeta.subFr : heroFooterMeta.subEn}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onEnterWorkspace(heroFooterMeta.view)}
                  className="min-h-[38px] px-3.5 rounded-lg bg-slate-950 dark:bg-white text-white dark:text-slate-950 font-semibold hover:bg-slate-800 dark:hover:bg-slate-200 whitespace-nowrap shrink-0 transition-colors inline-flex items-center gap-1.5"
                >
                  <span>{lang === 'fr' ? heroFooterMeta.ctaFr : heroFooterMeta.ctaEn}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {auditResult && auditResult.kind === 'youtube' && auditResult.youtubeReport && (
          <div className="mt-8 rounded-3xl border border-rose-500/30 bg-white dark:bg-[#0B1220] p-6 sm:p-8 space-y-5 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {auditResult.readOnlyNotice} · Studio Vidéo
                </p>
                <h2 className="text-lg sm:text-xl font-display font-extrabold text-slate-950 dark:text-white">
                  {auditResult.youtubeReport.title || auditResult.targetUrl}
                </h2>
              </div>
              <div className="flex flex-wrap gap-2">
                {!isAuthenticated && onOpenAuth && (
                  <button
                    type="button"
                    onClick={() => onOpenAuth('signup')}
                    className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    Créer un compte gratuit
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleOpenAuditedInStudio}
                  className="min-h-[40px] px-5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold whitespace-nowrap inline-flex items-center gap-2"
                >
                  <span>Ouvrir le Studio Vidéo</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
            <YouTubeStudioCard report={auditResult.youtubeReport} />
          </div>
        )}

        {/* Enriched Live Public Express Audit Results Drawer (Miroir Live + Radar 6 Axes + 7 Pillars + Security + Sampled Pages + All Issues) */}
        {auditResult && auditResult.kind === 'web' && auditResult.report && (() => {
          const r = auditResult.report;
          const filteredIssues = r.issues.filter((iss) =>
            issueFilter === 'all' ? true : iss.severity === issueFilter
          );
          const secHeaders = r.dynamicAudit?.securityHeaders || [];
          const sampled = r.dynamicAudit?.sampledPages || [];
          return (
            <div className="mt-8 rounded-3xl border border-teal-500/40 bg-white dark:bg-[#0B1220] p-6 sm:p-8 space-y-6 shadow-xl">
              {/* Language Switcher + Miroir Live Visual Preview */}
              <ReportLanguageBar
                reportLang={reportLang}
                onChangeReportLang={setReportLang}
                languageProfile={r.languageProfile}
              />
              {r.visualPreview && (
                <MiroirLiveCard
                  preview={r.visualPreview}
                  languageProfile={r.languageProfile}
                  reportLang={reportLang}
                  autoFetchScreenshot
                />
              )}

              {/* Top Score & Radial Gauge */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-5">
                  <RadialScoreGauge
                    value={r.seoScore}
                    size={96}
                    strokeWidth={9}
                    sublabel={r.seoScore >= 80 ? 'Bon' : r.seoScore >= 55 ? 'À optimiser' : 'Critique'}
                  />
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
                      {auditResult.readOnlyNotice} · {r.summary.fetchNote}
                    </p>
                    <h2 className="text-xl sm:text-2xl font-display font-extrabold text-slate-950 dark:text-white">
                      {r.summary.title || auditResult.targetUrl}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 break-all">
                      {auditResult.targetUrl} · {r.summary.httpsEnabled ? 'HTTPS actif' : 'HTTP non sécurisé'} ·{' '}
                      {r.summary.hasRobotsTxt ? 'robots.txt trouvé' : 'robots.txt absent'} ·{' '}
                      {r.summary.hasSitemapXml ? `sitemap (${r.summary.sitemapUrlsCount || 0} URL)` : 'sitemap absent'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-3 text-center shrink-0">
                  <div className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800">
                    <p className="text-[11px] text-slate-500">Vitesse</p>
                    <p className="font-mono text-base font-extrabold tabular-nums text-slate-950 dark:text-white">{r.loadSpeedMs} ms</p>
                  </div>
                  <div className="px-3 py-2.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900/60">
                    <p className="text-[11px] text-rose-600 dark:text-rose-400">Critiques</p>
                    <p className="font-mono text-base font-extrabold tabular-nums text-rose-700 dark:text-rose-300">{r.criticalCount}</p>
                  </div>
                  <div className="px-3 py-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900/60">
                    <p className="text-[11px] text-amber-700 dark:text-amber-400">Alertes</p>
                    <p className="font-mono text-base font-extrabold tabular-nums text-amber-700 dark:text-amber-300">{r.warningCount}</p>
                  </div>
                  <div className="px-3 py-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/60">
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400">Validés</p>
                    <p className="font-mono text-base font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">{r.passedCount}</p>
                  </div>
                </div>
              </div>

              {/* Radar 6 Axes + Quick Wins */}
              {r.insightRadar && r.insightRadar.length > 0 && (
                <InsightRadarCard
                  axes={r.insightRadar}
                  issues={r.issues}
                  reportLang={reportLang}
                />
              )}

              {/* 7 Technical Pillars Bars */}
              {r.pillars && r.pillars.length > 0 && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-7 space-y-3">
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                      Scores détaillés sur les 7 piliers analysés
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3.5 p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
                      {r.pillars.map((pil) => (
                        <CleanProgressRow
                          key={pil.id}
                          label={pil.label}
                          score={pil.score}
                          meta={`${pil.passed} ok · ${pil.issues} pt(s)`}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Quick Snapshot: Pages, Words, Frameworks & Security Headers */}
                  <div className="lg:col-span-5 space-y-3">
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                      Fiche technique &amp; Sécurité HTTP
                    </h3>
                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-3 text-xs">
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-600 dark:text-slate-300">
                        <span>Mots : <b className="tabular-nums text-slate-950 dark:text-white">{r.summary.wordCount ?? 0}</b></span>
                        <span>·</span>
                        <span>Pages sitemap : <b className="tabular-nums text-slate-950 dark:text-white">{r.indexedPagesCount > 0 ? r.indexedPagesCount : 'Non vérifié'}</b></span>
                        <span>·</span>
                        <span>Liens : <b className="tabular-nums text-slate-950 dark:text-white">{r.summary.internalLinks} int. / {r.summary.externalLinks} ext.</b></span>
                      </div>
                      {r.dynamicAudit?.frameworkHints && r.dynamicAudit.frameworkHints.length > 0 && (
                        <p className="text-slate-600 dark:text-slate-300">
                          Technologies détectées : <b className="text-slate-950 dark:text-white">{r.dynamicAudit.frameworkHints.join(', ')}</b>
                        </p>
                      )}
                      {secHeaders.length > 0 && (
                        <div className="grid grid-cols-1 gap-1.5 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                          {secHeaders.map((h) => (
                            <div key={h.name} className="flex items-center justify-between gap-2">
                              <span className="text-slate-600 dark:text-slate-400 truncate">{h.name}</span>
                              <span className={`font-semibold shrink-0 ${h.present ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                                {h.present ? 'Présent' : 'Absent'}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Issues Filter Bar & Complete List */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                    Toutes les recommandations détectées ({filteredIssues.length}/{r.issues.length})
                  </h3>
                  <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
                    {([
                      ['all', `Toutes (${r.issues.length})`],
                      ['critical', `Critiques (${r.criticalCount})`],
                      ['warning', `Alertes (${r.warningCount})`],
                      ['info', 'Infos'],
                    ] as const).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setIssueFilter(key)}
                        className={`px-3 py-1.5 rounded-lg font-semibold transition-colors whitespace-nowrap ${
                          issueFilter === key
                            ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto pr-1">
                  {filteredIssues.map((issue) => (
                    <div key={issue.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4 text-xs space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-white">{issue.title}</span>
                        <span className={`font-semibold text-[11px] shrink-0 ${issue.severity === 'critical' ? 'text-rose-600 dark:text-rose-400' : issue.severity === 'warning' ? 'text-amber-600 dark:text-amber-400' : 'text-teal-600 dark:text-teal-400'}`}>
                          {issue.severity === 'critical' ? 'Critique' : issue.severity === 'warning' ? 'Alerte' : 'Info'}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-400">Constat : {issue.evidence}</p>
                      <p className="text-teal-700 dark:text-teal-400 font-medium">Action : {issue.recommendation}</p>
                    </div>
                  ))}
                  {filteredIssues.length === 0 && (
                    <p className="text-xs text-slate-500 py-4 col-span-2 text-center">
                      Aucune anomalie dans cette catégorie.
                    </p>
                  )}
                </div>
              </div>

              {/* Sampled Internal Pages */}
              {sampled.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                    Pages internes échantillonnées en direct ({sampled.length})
                  </h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="text-slate-500 border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="py-2 pr-3 font-medium">URL</th>
                          <th className="py-2 px-2 font-medium">HTTP</th>
                          <th className="py-2 px-2 font-medium">Vitesse</th>
                          <th className="py-2 px-2 font-medium">Mots</th>
                          <th className="py-2 px-2 font-medium">H1</th>
                          <th className="py-2 pl-2 font-medium">Images sans alt</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                        {sampled.map((pg) => (
                          <tr key={pg.url}>
                            <td className="py-2 pr-3 font-mono text-[11px] text-slate-800 dark:text-slate-200 max-w-[300px] truncate">{pg.url}</td>
                            <td className="py-2 px-2 tabular-nums font-semibold">{pg.httpStatus || 'err'}</td>
                            <td className="py-2 px-2 tabular-nums">{pg.loadMs} ms</td>
                            <td className="py-2 px-2 tabular-nums">{pg.wordCount}</td>
                            <td className="py-2 px-2 tabular-nums">{pg.h1Count}</td>
                            <td className="py-2 pl-2 tabular-nums">{pg.imgMissingAlt}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Sync CTA into Studio */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Votre URL <b className="text-slate-900 dark:text-white">{auditResult.targetUrl}</b> sera transmise automatiquement au Studio pour correction en 1 clic avec sauvegarde.
                </p>
                <div className="flex flex-wrap gap-2">
                  {!isAuthenticated && onOpenAuth && (
                    <button
                      type="button"
                      onClick={() => onOpenAuth('signup')}
                      className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      Créer un compte gratuit
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleOpenAuditedInStudio}
                    className="min-h-[42px] px-5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold whitespace-nowrap inline-flex items-center gap-2"
                  >
                    <span>Réparer dans le Studio</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
      </section>

      {/* RUBRIQUE 1 (NOUVEAU — ULTRA INNOVANT) : Bien plus que Google Analytics & Bien plus que Google Search Console */}
      <section id="analytics-search" className="border-t border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#0D1320] py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 space-y-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-3xl space-y-3">
              <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                01. Mesure Complète &amp; Intelligence de Recherche
              </p>
              <h2 className="font-display text-2xl sm:text-4xl font-extrabold text-slate-950 dark:text-white text-balance">
                Bien plus complet que Google Analytics. Bien plus puissant que Search Console.
              </h2>
              <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed text-balance">
                Suivez chaque clic sur chacun de vos liens, chaque geste de vos visiteurs et chaque requête sur Google, Bing et Yandex dans un seul tableau de bord limpide.
              </p>
            </div>

            {/* Interactive Segmented Switcher + Highlighted 8-Module Spotlight Dock */}
            <div className="flex flex-col items-start lg:items-end gap-2.5 self-start shrink-0 w-full lg:w-auto">
              <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => {
                    setCompareTab('analytics');
                    setSection01Nav('analytics');
                  }}
                  className={`min-h-[42px] px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap text-center transition-colors ${
                    compareTab === 'analytics'
                      ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Analytique (vs GA4)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCompareTab('search');
                    setSection01Nav('search');
                  }}
                  className={`min-h-[42px] px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap text-center transition-colors ${
                    compareTab === 'search'
                      ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Search Console+ (vs GSC)
                </button>
              </div>

              <div
                role="region"
                aria-label={lang === 'fr' ? 'Sélecteur rapide des 8 modules' : '8-module quick selector'}
                className="p-1.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-100/80 dark:bg-[#0B101B] w-full lg:w-auto"
              >
                <AutoScrollTabStrip
                  items={SPOTLIGHT_MODULES.map((mod) => {
                    const Icon = mod.icon;
                    const active = compareTab === mod.id;
                    return {
                      id: mod.id,
                      content: (
                        <button
                          key={mod.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => {
                            setCompareTab(mod.id);
                            setSection01Nav(mod.id);
                            setHeroSpotlightPaused(true);
                            setHeroSpotlight(mod.id);
                            setHeroCockpitNav(mod.id);
                          }}
                          className={`relative overflow-hidden min-h-[40px] px-3 py-1.5 rounded-xl border text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                            active
                              ? mod.activeClass
                              : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-white/60 dark:hover:bg-slate-800/60'
                          }`}
                        >
                          <Icon className={`w-3.5 h-3.5 shrink-0 transition-colors ${active ? mod.iconActiveClass : ''}`} />
                          <span>{lang === 'fr' ? mod.labelFr : mod.labelEn}</span>
                          {active && (
                            <span
                              aria-hidden="true"
                              className={`absolute bottom-0 inset-x-2.5 h-[2px] rounded-full gseo-live-bar-x ${mod.barClass}`}
                            />
                          )}
                        </button>
                      ),
                    };
                  })}
                  activeId={compareTab}
                  onSelect={(id) => {
                    const modId = id as SpotlightModuleKey;
                    setCompareTab(modId);
                    setSection01Nav(modId);
                    setHeroSpotlightPaused(true);
                    setHeroSpotlight(modId);
                    setHeroCockpitNav(modId);
                  }}
                  desktopBreakpoint="sm"
                  desktopClassName="sm:grid sm:grid-cols-4 sm:gap-1"
                  trackClassName="gap-1.5"
                  accentClassName="bg-teal-500"
                  ariaLabel={lang === 'fr' ? 'Sélecteur rapide des 8 modules' : '8-module quick selector'}
                />
              </div>
            </div>
          </div>

          {compareTab === 'analytics' ? (
            <div className="space-y-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                <div className="lg:col-span-7 flex flex-col">
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] overflow-hidden shadow-lg flex-1 flex flex-col">
                    <div className="aspect-[16/9] sm:aspect-[16/10] bg-slate-100 dark:bg-slate-900 relative overflow-hidden">
                      <LinkTrafficTrackerPreview lang={lang} onSelectSection={handleSection01SidebarSelect} />
                    </div>
                    <div className="p-5 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs mt-auto">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {lang === 'fr' ? section01FooterMeta.titleFr : section01FooterMeta.titleEn}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 truncate">
                          {lang === 'fr' ? section01FooterMeta.subFr : section01FooterMeta.subEn}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onEnterWorkspace(section01FooterMeta.view)}
                        className="min-h-[38px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>{lang === 'fr' ? section01FooterMeta.ctaFr : section01FooterMeta.ctaEn}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Creative Live Link Journey Breakdown — Mobile Auto-Scroll Carousel */}
                <div className="lg:col-span-5">
                  <AutoScrollCarousel
                    desktopBreakpoint="lg"
                    desktopClassName="lg:flex lg:flex-col lg:justify-between lg:gap-4 lg:overflow-visible"
                    mobileItemClassName="w-[84vw] max-w-[325px]"
                    accentClassName="bg-teal-500"
                    ariaLabel={lang === 'fr' ? 'Parcours des liens et mesure' : 'Link journey and measurement'}
                  >
                    {[
                      {
                        icon: Link2,
                        title: 'Traquez chaque lien que vous partagez',
                        desc: 'Bio Instagram, TikTok, LinkedIn, campagnes publicitaires, newsletters, signatures e-mail ou QR codes en boutique : vous savez exactement quel lien ramène des visiteurs… et des ventes.',
                      },
                      {
                        icon: MousePointerClick,
                        title: 'Voyez le parcours réel de chaque visiteur',
                        desc: 'Là où Google Analytics s’arrête à une courbe floue, Genuis suit la profondeur de lecture, le temps d’hésitation avant d’envoyer un formulaire, les clics sur WhatsApp, téléphone et itinéraire.',
                      },
                      {
                        icon: Eye,
                        title: 'Récupérez les visites invisibles sur GA4',
                        desc: 'Sans cookies intrusifs et avec un script minuscule (< 2 Ko), vous récupérez les ~30 % d’audience perdus à cause des bloqueurs de publicité et des bannières de refus.',
                      },
                      {
                        icon: QrCode,
                        title: lang === 'fr' ? 'Questions simples sur vos chiffres' : 'Plain-language answers on your metrics',
                        desc:
                          lang === 'fr'
                            ? 'Posez une question simple (« Quel lien m’a apporté le plus d’appels cette semaine ? ») et obtenez la réponse claire tirée de vos vraies données, sans créer de rapports complexes.'
                            : 'Ask a simple question (“Which link brought the most calls this week?”) and get a clear answer from your real data, without building complex reports.',
                      },
                    ].map((item) => {
                      const Icon = item.icon;
                      return (
                        <div key={item.title} className="h-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] p-4 flex gap-3.5">
                          <div className="w-9 h-9 rounded-lg bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="space-y-1">
                            <h3 className="font-semibold text-sm text-slate-950 dark:text-white">{item.title}</h3>
                            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{item.desc}</p>
                          </div>
                        </div>
                      );
                    })}
                  </AutoScrollCarousel>
                </div>
              </div>

              {/* Clean Comparison Strip: GA4 vs Genuis */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-semibold">
                  <span className="text-slate-900 dark:text-white">Pourquoi vous voyez bien plus qu’avec Google Analytics 4</span>
                  <span className="text-slate-500 font-normal hidden sm:inline">Comparaison directe</span>
                </div>
                <div className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs sm:text-sm">
                  {[
                    ['Trafic réel malgré bloqueurs & refus cookies', 'Perd ~30 % des visites', 'Mesure directe complète (sans cookie)'],
                    ['Suivi détaillé par lien (bio, QR, e-mail, WhatsApp)', 'Configuration complexe', 'Prêt à l’emploi en un clic'],
                    ['Hésitation sur formulaire & intention de lecture', 'Non disponible', 'Inclus dans le parcours visiteur'],
                    ['Protection contre les faux robots & faux clics', 'Filtrage limité', 'Bouclier qualité 7 couches intégré'],
                  ].map(([feature, ga4, genuis]) => (
                    <div key={feature} className="grid grid-cols-1 md:grid-cols-12 px-5 py-3 gap-2 items-center">
                      <span className="md:col-span-5 font-medium text-slate-900 dark:text-white">{feature}</span>
                      <span className="md:col-span-3 text-slate-500 dark:text-slate-400">{ga4}</span>
                      <span className="md:col-span-4 font-semibold text-teal-700 dark:text-teal-400 flex items-center gap-1.5">
                        <Check className="w-4 h-4 shrink-0" />
                        <span>{genuis}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : compareTab === 'search' ? (
            <div className="space-y-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                <div className="lg:col-span-7 flex flex-col">
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] overflow-hidden shadow-lg flex-1 flex flex-col">
                    <div className="aspect-[16/9] sm:aspect-[16/10] bg-slate-100 dark:bg-slate-900 relative overflow-hidden">
                      <SearchConsolePlusPreview lang={lang} onSelectSection={handleSection01SidebarSelect} />
                    </div>
                    <div className="p-5 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs mt-auto">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {lang === 'fr' ? section01FooterMeta.titleFr : section01FooterMeta.titleEn}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 truncate">
                          {lang === 'fr' ? section01FooterMeta.subFr : section01FooterMeta.subEn}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onEnterWorkspace(section01FooterMeta.view)}
                        className="min-h-[38px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>{lang === 'fr' ? section01FooterMeta.ctaFr : section01FooterMeta.ctaEn}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5">
                  <AutoScrollCarousel
                    desktopBreakpoint="lg"
                    desktopClassName="lg:flex lg:flex-col lg:justify-between lg:gap-4 lg:overflow-visible"
                    mobileItemClassName="w-[84vw] max-w-[325px]"
                    accentClassName="bg-teal-500"
                    ariaLabel={lang === 'fr' ? 'Recherche avancée et moteurs' : 'Advanced search metrics'}
                  >
                    {[
                      {
                        icon: TrendingUp,
                        title: 'Les victoires rapides (positions 5 à 20)',
                        desc: 'Détecte instantanément les mots-clés coincés en bas de 1re ou 2e page. Un léger ajustement de titre suffit souvent pour bondir dans le Top 3 et doubler vos clics.',
                      },
                      {
                        icon: Crosshair,
                        title: 'Alerte de cannibalisation automatique',
                        desc: 'Google Search Console ne vous le dira jamais clairement : Genuis repère lorsque deux de vos pages se battent sur le même mot-clé et freinent mutuellement votre classement.',
                      },
                      {
                        icon: Globe,
                        title: 'Google + Bing + Yandex sur le même écran',
                        desc: 'Ne passez plus à côté d’un tiers de votre potentiel. Croisez vos vraies données de recherche issues des trois grands moteurs sans jamais mélanger les chiffres.',
                      },
                      {
                        icon: RefreshCw,
                        title: 'Centre de récupération après chute',
                        desc: 'Une page a perdu du trafic ? Identifiez la date exacte, reliez la chute à une modification ou une mise à jour Google et lancez le plan de redressement.',
                      },
                    ].map((item) => {
                      const Icon = item.icon;
                      return (
                        <div key={item.title} className="h-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] p-4 flex gap-3.5">
                          <div className="w-9 h-9 rounded-lg bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="space-y-1">
                            <h3 className="font-semibold text-sm text-slate-950 dark:text-white">{item.title}</h3>
                            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{item.desc}</p>
                          </div>
                        </div>
                      );
                    })}
                  </AutoScrollCarousel>
                </div>
              </div>

              {/* Clean Comparison Strip: GSC vs Genuis */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-semibold">
                  <span className="text-slate-900 dark:text-white">Pourquoi vous allez beaucoup plus loin que Google Search Console</span>
                  <span className="text-slate-500 font-normal hidden sm:inline">Comparaison directe</span>
                </div>
                <div className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs sm:text-sm">
                  {[
                    ['Moteurs analysés côte à côte', 'Google uniquement', 'Google, Bing, Yandex & citations IA'],
                    ['Opportunités prêtes à passer Top 3', 'Export manuel Excel', 'Matrice automatique avec potentiel'],
                    ['Détection des pages concurrentes internes', 'Invisible nativement', 'Alerte visuelle immédiate'],
                    ['Action directe quand une page baisse', 'Constat seul', 'Plan de récupération & correctif 1-clic'],
                  ].map(([feature, gsc, genuis]) => (
                    <div key={feature} className="grid grid-cols-1 md:grid-cols-12 px-5 py-3 gap-2 items-center">
                      <span className="md:col-span-5 font-medium text-slate-900 dark:text-white">{feature}</span>
                      <span className="md:col-span-3 text-slate-500 dark:text-slate-400">{gsc}</span>
                      <span className="md:col-span-4 font-semibold text-teal-700 dark:text-teal-400 flex items-center gap-1.5">
                        <Check className="w-4 h-4 shrink-0" />
                        <span>{genuis}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : compareTab === 'keywords' ? (
            <div className="space-y-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                <div className="lg:col-span-7 flex flex-col">
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] overflow-hidden shadow-lg flex-1 flex flex-col">
                    <div className="aspect-[16/9] sm:aspect-[16/10] bg-slate-100 dark:bg-slate-900 relative overflow-hidden">
                      <GenuisKeywordPreview lang={lang} onSelectSection={handleSection01SidebarSelect} />
                    </div>
                    <div className="p-5 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs mt-auto">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {lang === 'fr' ? section01FooterMeta.titleFr : section01FooterMeta.titleEn}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 truncate">
                          {lang === 'fr' ? section01FooterMeta.subFr : section01FooterMeta.subEn}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onEnterWorkspace(section01FooterMeta.view)}
                        className="min-h-[38px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>{lang === 'fr' ? section01FooterMeta.ctaFr : section01FooterMeta.ctaEn}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5">
                  <AutoScrollCarousel
                    desktopBreakpoint="lg"
                    desktopClassName="lg:flex lg:flex-col lg:justify-between lg:gap-4 lg:overflow-visible"
                    mobileItemClassName="w-[84vw] max-w-[325px]"
                    accentClassName="bg-indigo-500"
                    ariaLabel={lang === 'fr' ? 'Mots-clés et opportunités' : 'Keyword opportunities'}
                  >
                    {[
                      {
                        icon: Crosshair,
                        title: 'Repérez les mots-clés faciles à gagner',
                        desc: 'Fini de viser des requêtes impossibles : Genuis isole les mots-clés rentables avec faible difficulté (KD) où vous pouvez passer Top 3 rapidement.',
                      },
                      {
                        icon: TrendingUp,
                        title: 'Intention d’achat & valeur par clic',
                        desc: 'Distinguez instantanément les curieux des acheteurs prêts à commander, appeler ou demander un devis dans votre zone.',
                      },
                      {
                        icon: Globe,
                        title: 'Clusters de longue traîne prêts à publier',
                        desc: 'Générez des grappes de requêtes locales et thématiques reliées entre elles pour structurer vos pages et articles sans effort.',
                      },
                      {
                        icon: BarChart3,
                        title: 'Estimation directe du trafic captable',
                        desc: 'Chaque mot-clé affiche le nombre réaliste de visites mensuelles à récupérer et le titre H1 recommandé pour votre page.',
                      },
                    ].map((item) => {
                      const Icon = item.icon;
                      return (
                        <div key={item.title} className="h-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] p-4 flex gap-3.5">
                          <div className="w-9 h-9 rounded-lg bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="space-y-1">
                            <h3 className="font-semibold text-sm text-slate-950 dark:text-white">{item.title}</h3>
                            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{item.desc}</p>
                          </div>
                        </div>
                      );
                    })}
                  </AutoScrollCarousel>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-semibold">
                  <span className="text-slate-900 dark:text-white">Pourquoi Genuis Keyword surclasse les générateurs classiques</span>
                  <span className="text-slate-500 font-normal hidden sm:inline">Comparaison directe</span>
                </div>
                <div className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs sm:text-sm">
                  {[
                    ['Priorisation par difficulté réelle vs votre site', 'Volume brut générique', 'Score personnalisé prêt à ranker'],
                    ['Détection d’intention locale et transactionnelle', 'Tri manuel long', 'Qualification automatique par intention'],
                    ['Suivi SERP quotidien lié aux mots-clés cibles', 'Outil séparé payant', 'Suivi SERP & pages intégré'],
                  ].map(([feature, classic, genuis]) => (
                    <div key={feature} className="grid grid-cols-1 md:grid-cols-12 px-5 py-3 gap-2 items-center">
                      <span className="md:col-span-5 font-medium text-slate-900 dark:text-white">{feature}</span>
                      <span className="md:col-span-3 text-slate-500 dark:text-slate-400">{classic}</span>
                      <span className="md:col-span-4 font-semibold text-indigo-700 dark:text-indigo-400 flex items-center gap-1.5">
                        <Check className="w-4 h-4 shrink-0" />
                        <span>{genuis}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : compareTab === 'competitive' ? (
            <div className="space-y-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                <div className="lg:col-span-7 flex flex-col">
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] overflow-hidden shadow-lg flex-1 flex flex-col">
                    <div className="aspect-[16/9] sm:aspect-[16/10] bg-slate-100 dark:bg-slate-900 relative overflow-hidden">
                      <CompetitiveWatchPreview lang={lang} onSelectSection={handleSection01SidebarSelect} />
                    </div>
                    <div className="p-5 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs mt-auto">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {lang === 'fr' ? section01FooterMeta.titleFr : section01FooterMeta.titleEn}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 truncate">
                          {lang === 'fr' ? section01FooterMeta.subFr : section01FooterMeta.subEn}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onEnterWorkspace(section01FooterMeta.view)}
                        className="min-h-[38px] px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>{lang === 'fr' ? section01FooterMeta.ctaFr : section01FooterMeta.ctaEn}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5">
                  <AutoScrollCarousel
                    desktopBreakpoint="lg"
                    desktopClassName="lg:flex lg:flex-col lg:justify-between lg:gap-4 lg:overflow-visible"
                    mobileItemClassName="w-[84vw] max-w-[325px]"
                    accentClassName="bg-amber-500"
                    ariaLabel={lang === 'fr' ? 'Veille concurrentielle et opportunités' : 'Competitive watch'}
                  >
                    {[
                      {
                        icon: Eye,
                        title: 'Surveillance continue de vos concurrents directs',
                        desc: 'Soyez averti dès qu’un concurrent publie une nouvelle page, gagne des liens ou modifie ses titres stratégiques.',
                      },
                      {
                        icon: Crosshair,
                        title: 'Écart de mots-clés (Keyword Gap) instantané',
                        desc: 'Découvrez en un coup d’œil tous les mots-clés rentables qui apportent des clients à vos concurrents et manquent encore sur votre site.',
                      },
                      {
                        icon: TrendingUp,
                        title: 'Part de voix & courbe de dépassement',
                        desc: 'Visualisez votre progression face aux leaders du secteur et mesurez votre avance sur mobile et sur les recherches locales.',
                      },
                      {
                        icon: ShieldCheck,
                        title: 'Failles adverses prêtes à exploiter',
                        desc: 'Genuis détecte les pages lentes ou liens cassés chez vos rivaux pour vous permettre de prendre leur place dans Google.',
                      },
                    ].map((item) => {
                      const Icon = item.icon;
                      return (
                        <div key={item.title} className="h-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] p-4 flex gap-3.5">
                          <div className="w-9 h-9 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="space-y-1">
                            <h3 className="font-semibold text-sm text-slate-950 dark:text-white">{item.title}</h3>
                            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{item.desc}</p>
                          </div>
                        </div>
                      );
                    })}
                  </AutoScrollCarousel>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-semibold">
                  <span className="text-slate-900 dark:text-white">Pourquoi votre Veille Concurrentielle vous donne toujours un coup d’avance</span>
                  <span className="text-slate-500 font-normal hidden sm:inline">Comparaison directe</span>
                </div>
                <div className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs sm:text-sm">
                  {[
                    ['Veille sur publications, titres et prix rivaux', 'Vérification manuelle', 'Alertes automatiques en continu'],
                    ['Extraction des mots-clés manquants face au Top 3', 'Exports croisés complexes', 'Liste priorisée prête en 1 clic'],
                    ['Mesure de vitesse & score technique comparatif', 'Test unitaire page par page', 'Comparatif global multi-domaines'],
                  ].map(([feature, manual, genuis]) => (
                    <div key={feature} className="grid grid-cols-1 md:grid-cols-12 px-5 py-3 gap-2 items-center">
                      <span className="md:col-span-5 font-medium text-slate-900 dark:text-white">{feature}</span>
                      <span className="md:col-span-3 text-slate-500 dark:text-slate-400">{manual}</span>
                      <span className="md:col-span-4 font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                        <Check className="w-4 h-4 shrink-0" />
                        <span>{genuis}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : compareTab === 'comparator' ? (
            <div className="space-y-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                <div className="lg:col-span-7 flex flex-col">
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] overflow-hidden shadow-lg flex-1 flex flex-col">
                    <div className="aspect-[16/9] sm:aspect-[16/10] bg-slate-100 dark:bg-slate-900 relative overflow-hidden">
                      <MultiSourceComparatorPreview lang={lang} onSelectSection={handleSection01SidebarSelect} />
                    </div>
                    <div className="p-5 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs mt-auto">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {lang === 'fr' ? section01FooterMeta.titleFr : section01FooterMeta.titleEn}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 truncate">
                          {lang === 'fr' ? section01FooterMeta.subFr : section01FooterMeta.subEn}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onEnterWorkspace(section01FooterMeta.view)}
                        className="min-h-[38px] px-4 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>{lang === 'fr' ? section01FooterMeta.ctaFr : section01FooterMeta.ctaEn}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5">
                  <AutoScrollCarousel
                    desktopBreakpoint="lg"
                    desktopClassName="lg:flex lg:flex-col lg:justify-between lg:gap-4 lg:overflow-visible"
                    mobileItemClassName="w-[84vw] max-w-[325px]"
                    accentClassName="bg-cyan-500"
                    ariaLabel={lang === 'fr' ? 'Comparateur multisources' : 'Multi-source comparator'}
                  >
                    {[
                      {
                        icon: GitCompare,
                        title: 'Genuis Direct vs Google Analytics 4 en direct',
                        desc: 'Comparez sur le même graphique les visites réellement captées par Genuis (+45,8 %) face à celles tronquées par GA4.',
                      },
                      {
                        icon: Search,
                        title: 'Google + Bing + Yandex réunis sans doublons',
                        desc: 'Centralisez les clics et impressions issus de vos connecteurs Google Search Console, Bing Webmaster Tools et Yandex.',
                      },
                      {
                        icon: ShieldCheck,
                        title: 'Récupération des visites bloquées sans cookie',
                        desc: 'Mesurez l’audience invisible sur GA4 tout en filtrant automatiquement les faux robots grâce au bouclier 7 couches.',
                      },
                      {
                        icon: BarChart3,
                        title: 'Un seul score fiable pour décider vite',
                        desc: 'Plus besoin de jongler entre 4 onglets : visualisez l’impact réel de chaque canal sur vos appels et demandes de devis.',
                      },
                    ].map((item) => {
                      const Icon = item.icon;
                      return (
                        <div key={item.title} className="h-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] p-4 flex gap-3.5">
                          <div className="w-9 h-9 rounded-lg bg-cyan-100 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-400 flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="space-y-1">
                            <h3 className="font-semibold text-sm text-slate-950 dark:text-white">{item.title}</h3>
                            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{item.desc}</p>
                          </div>
                        </div>
                      );
                    })}
                  </AutoScrollCarousel>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-semibold">
                  <span className="text-slate-900 dark:text-white">Pourquoi le Comparateur Multisources surpasse les exports manuels</span>
                  <span className="text-slate-500 font-normal hidden sm:inline">Comparaison directe</span>
                </div>
                <div className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs sm:text-sm">
                  {[
                    ['Croisement GA4 + Google + Bing + Yandex', 'Exports CSV séparés', 'Courbes synchronisées en temps réel'],
                    ['Visites récupérées malgré bloqueurs cookies', 'Pertes invisibles (~30 %)', 'Comptabilisées & chiffrées en direct'],
                    ['Attribution par moteur & page de destination', 'Tableaux croisés manuels', 'Vue unifiée prête à présenter'],
                  ].map(([feature, manual, genuis]) => (
                    <div key={feature} className="grid grid-cols-1 md:grid-cols-12 px-5 py-3 gap-2 items-center">
                      <span className="md:col-span-5 font-medium text-slate-900 dark:text-white">{feature}</span>
                      <span className="md:col-span-3 text-slate-500 dark:text-slate-400">{manual}</span>
                      <span className="md:col-span-4 font-semibold text-cyan-700 dark:text-cyan-400 flex items-center gap-1.5">
                        <Check className="w-4 h-4 shrink-0" />
                        <span>{genuis}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : compareTab === 'seoGeo' ? (
            <div className="space-y-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                <div className="lg:col-span-7 flex flex-col">
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] overflow-hidden shadow-lg flex-1 flex flex-col">
                    <div className="aspect-[16/9] sm:aspect-[16/10] bg-slate-100 dark:bg-slate-900 relative overflow-hidden">
                      <SeoGeoSuitePreview lang={lang} onSelectSection={handleSection01SidebarSelect} />
                    </div>
                    <div className="p-5 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs mt-auto">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {lang === 'fr' ? section01FooterMeta.titleFr : section01FooterMeta.titleEn}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 truncate">
                          {lang === 'fr' ? section01FooterMeta.subFr : section01FooterMeta.subEn}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onEnterWorkspace(section01FooterMeta.view)}
                        className="min-h-[38px] px-4 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>{lang === 'fr' ? section01FooterMeta.ctaFr : section01FooterMeta.ctaEn}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5">
                  <AutoScrollCarousel
                    desktopBreakpoint="lg"
                    desktopClassName="lg:flex lg:flex-col lg:justify-between lg:gap-4 lg:overflow-visible"
                    mobileItemClassName="w-[84vw] max-w-[325px]"
                    accentClassName="bg-violet-500"
                    ariaLabel={lang === 'fr' ? 'Suite SEO et GEO IA' : 'SEO and GEO Suite'}
                  >
                    {[
                      {
                        icon: Bot,
                        title: 'Mesurez vos citations dans Gemini, ChatGPT & Perplexity',
                        desc: 'Suivez exactement quelles requêtes font citer votre marque comme source #1 dans les réponses des moteurs IA.',
                      },
                      {
                        icon: Sparkles,
                        title: 'Générateur llms.txt & Schema FAQ vérifiés',
                        desc: 'Publiez les fichiers structurés que les assistants IA lisent en priorité pour recommander vos produits et services.',
                      },
                      {
                        icon: CheckCircle2,
                        title: 'Proof-of-Index & suivi Google en continu',
                        desc: 'Vérifiez page par page (118/124 URLs) que Google et les moteurs IA ont réellement indexé vos contenus stratégiques.',
                      },
                      {
                        icon: Undo2,
                        title: 'Diff-Guard : zéro régression après mise en ligne',
                        desc: 'Chaque modification SEO est sauvegardée par snapshot (#42) avec alerte instantanée et retour arrière sécurisé.',
                      },
                    ].map((item) => {
                      const Icon = item.icon;
                      return (
                        <div key={item.title} className="h-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] p-4 flex gap-3.5">
                          <div className="w-9 h-9 rounded-lg bg-violet-100 dark:bg-violet-950/60 text-violet-700 dark:text-violet-400 flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="space-y-1">
                            <h3 className="font-semibold text-sm text-slate-950 dark:text-white">{item.title}</h3>
                            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{item.desc}</p>
                          </div>
                        </div>
                      );
                    })}
                  </AutoScrollCarousel>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-semibold">
                  <span className="text-slate-900 dark:text-white">Pourquoi la Suite SEO & GEO vous prépare aux recherches de demain</span>
                  <span className="text-slate-500 font-normal hidden sm:inline">Comparaison directe</span>
                </div>
                <div className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs sm:text-sm">
                  {[
                    ['Suivi des recommandations Gemini, ChatGPT & Perplexity', 'Absent des outils SEO classiques', 'Score GEO & citations par requête'],
                    ['Validation d’indexation réelle Proof-of-Index', 'Vérification manuelle site:URL', 'Contrôle continu 100 % automatisé'],
                    ['Protection contre la perte de balises (Diff-Guard)', 'Découverte tardive après chute', 'Alerte & restauration snapshot 1-clic'],
                  ].map(([feature, classic, genuis]) => (
                    <div key={feature} className="grid grid-cols-1 md:grid-cols-12 px-5 py-3 gap-2 items-center">
                      <span className="md:col-span-5 font-medium text-slate-900 dark:text-white">{feature}</span>
                      <span className="md:col-span-3 text-slate-500 dark:text-slate-400">{classic}</span>
                      <span className="md:col-span-4 font-semibold text-violet-700 dark:text-violet-400 flex items-center gap-1.5">
                        <Check className="w-4 h-4 shrink-0" />
                        <span>{genuis}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : compareTab === 'competitors' ? (
            <div className="space-y-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                <div className="lg:col-span-7 flex flex-col">
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] overflow-hidden shadow-lg flex-1 flex flex-col">
                    <div className="aspect-[16/9] sm:aspect-[16/10] bg-slate-100 dark:bg-slate-900 relative overflow-hidden">
                      <CompetitorSitesPreview lang={lang} onSelectSection={handleSection01SidebarSelect} />
                    </div>
                    <div className="p-5 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs mt-auto">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {lang === 'fr' ? section01FooterMeta.titleFr : section01FooterMeta.titleEn}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 truncate">
                          {lang === 'fr' ? section01FooterMeta.subFr : section01FooterMeta.subEn}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onEnterWorkspace(section01FooterMeta.view)}
                        className="min-h-[38px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>{lang === 'fr' ? section01FooterMeta.ctaFr : section01FooterMeta.ctaEn}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5">
                  <AutoScrollCarousel
                    desktopBreakpoint="lg"
                    desktopClassName="lg:flex lg:flex-col lg:justify-between lg:gap-4 lg:overflow-visible"
                    mobileItemClassName="w-[84vw] max-w-[325px]"
                    accentClassName="bg-rose-500"
                    ariaLabel={lang === 'fr' ? 'Sites concurrents et écarts' : 'Competitor sites'}
                  >
                    {[
                      {
                        icon: Layers,
                        title: 'Tableau comparatif domaine par domaine',
                        desc: 'Suivez Atelier Kora face à maison-wax.example, studio-broderie.example et couture-express.example sur le même écran.',
                      },
                      {
                        icon: Gauge,
                        title: 'Score technique & temps de chargement rivaux',
                        desc: 'Repérez d’un coup d’œil quels concurrents ont un site lent ou mal structuré pour les dépasser plus facilement.',
                      },
                      {
                        icon: Crosshair,
                        title: 'Mots-clés communs & opportunités manquantes',
                        desc: 'Identifiez les 34+ requêtes lucratives que vos concurrents captent déjà sans apparaître encore sur vos pages.',
                      },
                      {
                        icon: TrendingUp,
                        title: 'Évolution de part de voix semaine après semaine',
                        desc: 'Mesurez votre progression réelle (score 92/100) et vos gains de clics à mesure que vous déployez vos correctifs.',
                      },
                    ].map((item) => {
                      const Icon = item.icon;
                      return (
                        <div key={item.title} className="h-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] p-4 flex gap-3.5">
                          <div className="w-9 h-9 rounded-lg bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="space-y-1">
                            <h3 className="font-semibold text-sm text-slate-950 dark:text-white">{item.title}</h3>
                            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{item.desc}</p>
                          </div>
                        </div>
                      );
                    })}
                  </AutoScrollCarousel>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-semibold">
                  <span className="text-slate-900 dark:text-white">Pourquoi l’analyse Sites Concurrents révèle exactement où attaquer</span>
                  <span className="text-slate-500 font-normal hidden sm:inline">Comparaison directe</span>
                </div>
                <div className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs sm:text-sm">
                  {[
                    ['Comparaison score SEO & vitesse mobile adverse', 'Tests séparés page par page', 'Classement multi-sites en temps réel'],
                    ['Détection des failles techniques chez les rivaux', 'Audit manuel chronophage', 'Points faibles signalés automatiquement'],
                    ['Liste des mots-clés à fort ROI absents de votre site', 'Feuilles Excel complexes', 'Écart chiffré prêt à cibler en 1 clic'],
                  ].map(([feature, manual, genuis]) => (
                    <div key={feature} className="grid grid-cols-1 md:grid-cols-12 px-5 py-3 gap-2 items-center">
                      <span className="md:col-span-5 font-medium text-slate-900 dark:text-white">{feature}</span>
                      <span className="md:col-span-3 text-slate-500 dark:text-slate-400">{manual}</span>
                      <span className="md:col-span-4 font-semibold text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
                        <Check className="w-4 h-4 shrink-0" />
                        <span>{genuis}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                <div className="lg:col-span-7 flex flex-col">
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] overflow-hidden shadow-lg flex-1 flex flex-col">
                    <div className="aspect-[16/9] sm:aspect-[16/10] bg-slate-100 dark:bg-slate-900 relative overflow-hidden">
                      <WordPressConnectorPreview lang={lang} onSelectSection={handleSection01SidebarSelect} />
                    </div>
                    <div className="p-5 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs mt-auto">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {lang === 'fr' ? section01FooterMeta.titleFr : section01FooterMeta.titleEn}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 truncate">
                          {lang === 'fr' ? section01FooterMeta.subFr : section01FooterMeta.subEn}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onEnterWorkspace(section01FooterMeta.view)}
                        className="min-h-[38px] px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>{lang === 'fr' ? section01FooterMeta.ctaFr : section01FooterMeta.ctaEn}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5">
                  <AutoScrollCarousel
                    desktopBreakpoint="lg"
                    desktopClassName="lg:flex lg:flex-col lg:justify-between lg:gap-4 lg:overflow-visible"
                    mobileItemClassName="w-[84vw] max-w-[325px]"
                    accentClassName="bg-sky-500"
                    ariaLabel={lang === 'fr' ? 'Connecteur WordPress et passerelle' : 'WordPress connector'}
                  >
                    {[
                      {
                        icon: Plug,
                        title: 'Extension WordPress Bridge connectée en 30 secondes',
                        desc: 'Synchronisez articles, pages et fiches WooCommerce sans code grâce à la clé Bridge générée dans votre cockpit.',
                      },
                      {
                        icon: Wrench,
                        title: 'Déploiement 1-clic des titres, méta et balises Alt',
                        desc: 'Appliquez directement vos optimisations SEO & GEO sur WordPress sans modifier de fichiers PHP ni casser le thème.',
                      },
                      {
                        icon: Undo2,
                        title: 'Sauvegarde chiffrée avant chaque écriture',
                        desc: 'Chaque envoi vers WordPress crée un instantané automatique pour revenir en arrière instantanément si besoin.',
                      },
                      {
                        icon: RefreshCw,
                        title: 'Écosystème unifié Search, Bing, Yandex & Local',
                        desc: 'Vos performances WordPress alimentent en direct votre comparateur, vos mots-clés et vos fiches Google Business.',
                      },
                    ].map((item) => {
                      const Icon = item.icon;
                      return (
                        <div key={item.title} className="h-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] p-4 flex gap-3.5">
                          <div className="w-9 h-9 rounded-lg bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-400 flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="space-y-1">
                            <h3 className="font-semibold text-sm text-slate-950 dark:text-white">{item.title}</h3>
                            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{item.desc}</p>
                          </div>
                        </div>
                      );
                    })}
                  </AutoScrollCarousel>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-semibold">
                  <span className="text-slate-900 dark:text-white">Pourquoi le Connecteur WordPress Genuis remplace les plugins lourds</span>
                  <span className="text-slate-500 font-normal hidden sm:inline">Comparaison directe</span>
                </div>
                <div className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs sm:text-sm">
                  {[
                    ['Poids sur WordPress & temps de réponse', 'Plugins lourds qui ralentissent PHP', 'Bridge ultra-léger (< 2 Ko côté site)'],
                    ['Corrections méta, H1, Alt & Schema en lot', 'Édition manuelle article par article', 'Application 1-clic sur 38+ pages'],
                    ['Sauvegarde & retour arrière sécurisé', 'Risque de casse à chaque mise à jour', 'Snapshot & rollback instantané'],
                  ].map(([feature, plugin, genuis]) => (
                    <div key={feature} className="grid grid-cols-1 md:grid-cols-12 px-5 py-3 gap-2 items-center">
                      <span className="md:col-span-5 font-medium text-slate-900 dark:text-white">{feature}</span>
                      <span className="md:col-span-3 text-slate-500 dark:text-slate-400">{plugin}</span>
                      <span className="md:col-span-4 font-semibold text-sky-700 dark:text-sky-400 flex items-center gap-1.5">
                        <Check className="w-4 h-4 shrink-0" />
                        <span>{genuis}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* RUBRIQUE 2 (NOUVEAU — ULTRA CRÉATIF) : L'Audit SEO aux Rayons X (Explorateur Interactif) */}
      <section id="audit-xray" className="max-w-7xl mx-auto px-4 lg:px-8 py-16 lg:py-24 space-y-10">
        <div className="max-w-3xl space-y-3">
          <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
            {lang === 'fr' ? '02. Audit SEO aux Rayons X' : '02. X-Ray SEO Audit'}
          </p>
          <h2 className="font-display text-2xl sm:text-4xl font-extrabold text-slate-950 dark:text-white text-balance">
            {lang === 'fr'
              ? 'Passez votre site aux rayons X avant que vos clients ne partent ailleurs.'
              : 'X-ray your website before visitors leave for a competitor.'}
          </h2>
          <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed text-balance">
            {lang === 'fr'
              ? 'Notre robot explore votre site comme un client exigeant et comme Google. Il repère chaque frein caché et vous traduit chaque anomalie en langage clair — avec le correctif prêt à appliquer.'
              : 'Our crawler inspects your site like a demanding visitor and like Google. It spots every hidden blocker and explains each issue in plain language — with the ready-to-apply fix.'}
          </p>
        </div>

        {/* Interactive Diagnostic Lenses — Single horizontal line auto-scrolling track on mobile */}
        <div
          role="region"
          aria-label={lang === 'fr' ? 'Diagnostic Rayons X' : 'X-Ray diagnostic lenses'}
          onMouseEnter={() => setLensPaused(true)}
          className="p-1 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-100/70 dark:bg-[#0B101B]/80"
        >
          <AutoScrollTabStrip
            items={(Object.keys(XRAY_LENSES) as XrayLensKey[]).map((key) => {
              const lens = XRAY_LENSES[key];
              const Icon = lens.icon;
              const active = activeLens === key;
              return {
                id: key,
                content: (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setActiveLens(key);
                      setLensPaused(true);
                    }}
                    className={`min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-all whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-slate-950 dark:bg-white text-white dark:text-slate-950 shadow-xs ring-1 ring-slate-400/30'
                        : 'bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-teal-500'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{lang === 'fr' ? lens.labelFr : lens.labelEn}</span>
                  </button>
                ),
              };
            })}
            activeId={activeLens}
            onSelect={(id) => {
              setActiveLens(id as XrayLensKey);
              setLensPaused(true);
            }}
            desktopBreakpoint="lg"
            desktopClassName="lg:flex lg:flex-wrap lg:gap-2"
            trackClassName="gap-2"
            accentClassName="bg-teal-500"
            ariaLabel={lang === 'fr' ? 'Diagnostic Rayons X' : 'X-Ray diagnostic lenses'}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden shadow-lg h-full flex flex-col">
              <div className="flex-1 flex flex-col bg-slate-100 dark:bg-slate-900 relative overflow-hidden">
                <AuditXrayPreview lang={lang} lens={activeLens} />
              </div>
              <div className="p-4 sm:p-5 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs mt-auto">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {lang === 'fr'
                      ? 'Exemple d’inspection complète : de 58/100 à 96/100'
                      : 'Sample full inspection: from 58/100 to 96/100'}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    {lang === 'fr'
                      ? 'Scan multi-pages · Preuve visuelle · Recommandation concrète'
                      : 'Multi-page scan · Live proof · Ready-to-apply fix'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                  className="min-h-[38px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold transition-colors whitespace-nowrap"
                >
                  {lang === 'fr' ? 'Tester mon site gratuitement' : 'Test my site for free'}
                </button>
              </div>
            </div>
          </div>

          {/* Interactive Selected Lens Card */}
          <div className="lg:col-span-5 flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 sm:p-7 shadow-sm space-y-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-teal-700 dark:text-teal-400">
                  {lang === 'fr' ? 'Loupe active' : 'Active lens'}: {lang === 'fr' ? currentLens.labelFr : currentLens.labelEn}
                </span>
                <span>{lang === 'fr' ? 'Aperçu d’interface' : 'UI preview'}</span>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                  {lang === 'fr' ? 'Ce que l’audit repère' : 'What the audit detects'}
                </p>
                <p className="text-base sm:text-lg font-bold text-slate-950 dark:text-white leading-snug">
                  {lang === 'fr' ? currentLens.problemFr : currentLens.problemEn}
                </p>
              </div>

              <div className="space-y-1.5 pt-3 border-t border-slate-200/70 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {lang === 'fr' ? 'Pourquoi c’est important pour votre business' : 'Why it matters for your business'}
                </p>
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {lang === 'fr' ? currentLens.impactFr : currentLens.impactEn}
                </p>
              </div>

              <div className="space-y-1.5 pt-3 border-t border-slate-200/70 dark:border-slate-800">
                <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                  {lang === 'fr' ? 'Comment Genuis répare' : 'How Genuis fixes it'}
                </p>
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {lang === 'fr' ? currentLens.fixFr : currentLens.fixEn}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs">
                <div className="p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/60">
                  <p className="font-semibold text-rose-700 dark:text-rose-300 mb-1">{lang === 'fr' ? 'Avant' : 'Before'}</p>
                  <p className="font-mono text-[11px] text-slate-700 dark:text-slate-300 break-words">{currentLens.exampleBefore}</p>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/60">
                  <p className="font-semibold text-emerald-700 dark:text-emerald-300 mb-1">{lang === 'fr' ? 'Après' : 'After'}</p>
                  <p className="font-mono text-[11px] text-slate-700 dark:text-slate-300 break-words">{currentLens.exampleAfter}</p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onEnterWorkspace('audit')}
              className="w-full min-h-[44px] px-4 rounded-xl bg-slate-950 dark:bg-white text-white dark:text-slate-950 text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-800 dark:hover:bg-slate-200 transition-colors"
            >
              <span>{lang === 'fr' ? 'Ouvrir le module d’audit complet' : 'Open full audit module'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* RUBRIQUE 3 : Le Studio de Réparation Instantanée (Fix Engine) */}
      <section id="reparation" className="border-t border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#0D1320] py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 space-y-12">
          <div className="max-w-3xl space-y-3">
            <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
              03. Studio de Réparation Immédiate
            </p>
            <h2 className="font-display text-2xl sm:text-4xl font-extrabold text-slate-950 dark:text-white text-balance">
              De l’erreur détectée au correctif en ligne en 1 clic.
            </h2>
            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed text-balance">
              Un audit ne sert à rien s’il reste dans un tiroir. Notre Studio rédige vos balises, crée vos images de partage et applique les réparations avec sauvegarde immédiate.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5">
              <AutoScrollCarousel
                desktopBreakpoint="lg"
                desktopClassName="lg:space-y-4 lg:overflow-visible"
                mobileItemClassName="w-[84vw] max-w-[325px]"
                accentClassName="bg-teal-500"
                ariaLabel={lang === 'fr' ? 'Studio de réparation immédiate' : 'Instant fix engine'}
              >
                {[
                  {
                    icon: Zap,
                    title: 'Correction des titres, descriptions & FAQ',
                    desc: 'Des textes optimisés rédigés et injectés proprement sans toucher à la mise en page de votre site.',
                  },
                  {
                    icon: Sparkles,
                    title: 'Images de partage 1200×630 prêtes à briller',
                    desc: 'Génération automatique d’un visuel net dès que vos liens sont partagés sur WhatsApp, LinkedIn ou Facebook.',
                  },
                  {
                    icon: Undo2,
                    title: 'Bouton Annuler rassurant à tout moment',
                    desc: 'Chaque changement conserve une copie exacte de l’état précédent : un clic restaure votre page en une seconde.',
                  },
                  {
                    icon: ShieldCheck,
                    title: 'Relecture par des experts humains disponible',
                    desc: 'Pour vos pages les plus stratégiques, confiez la vérification finale à un spécialiste SEO certifié.',
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.title} className="h-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] p-4 flex gap-3.5">
                      <div className="w-9 h-9 rounded-lg bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="space-y-1">
                        <h3 className="font-semibold text-sm text-slate-950 dark:text-white">{item.title}</h3>
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{item.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </AutoScrollCarousel>
            </div>

            <div className="lg:col-span-7">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden shadow-lg">
                <div className="aspect-[4/3] sm:aspect-[16/10] bg-slate-100 dark:bg-slate-900 relative overflow-hidden">
                  <FixEngineStudioPreview lang={lang} />
                </div>
                <div className="p-5 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      Avant / Après visible avant chaque publication
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">
                      Zéro ligne de code à taper · Annulation garantie
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onEnterWorkspace('audit')}
                    className="min-h-[38px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <span>Lancer une réparation</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* RUBRIQUE 4 (NOUVEAU — ULTRA CRÉATIF) : Commerces Locaux en Lumière */}
      <section id="commerces-locaux" className="max-w-7xl mx-auto px-4 lg:px-8 py-16 lg:py-24 space-y-12">
        <div className="max-w-3xl space-y-3">
          <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
            04. Spécial Commerces Locaux &amp; Indépendants
          </p>
          <h2 className="font-display text-2xl sm:text-4xl font-extrabold text-slate-950 dark:text-white text-balance">
            Faites entrer plus de clients dans votre commerce, rue par rue.
          </h2>
          <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed text-balance">
            Que vous teniez une boulangerie, un restaurant, un cabinet médical, un atelier ou une boutique de quartier : voyez exactement où vos clients vous trouvent et ce qui les fait appeler ou se déplacer.
          </p>
        </div>

        {/* Full-bleed Localized Local Spotlight Showcase */}
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden shadow-lg">
          <div className="min-h-[320px] relative overflow-hidden">
            <LocalSpotlightPreview
              lang={lang}
              activeBusiness={activeBusiness}
              onSelectBusiness={(biz) => {
                setActiveBusiness(biz);
                setBusinessPaused(true);
              }}
            />
          </div>
        </div>

        {/* Interactive Local Business Selector — Single horizontal line auto-scrolling track on mobile */}
        <div className="space-y-6">
          <div
            role="region"
            aria-label={lang === 'fr' ? 'Secteurs d’activité locaux' : 'Local business types'}
            onMouseEnter={() => setBusinessPaused(true)}
            className="p-1 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-100/70 dark:bg-[#0B101B]/80"
          >
            <AutoScrollTabStrip
              items={(Object.keys(LOCAL_BUSINESS_PROFILES) as LocalBusinessKey[]).map((key) => {
                const biz = LOCAL_BUSINESS_PROFILES[key];
                const Icon = biz.icon;
                const isActive = activeBusiness === key;
                return {
                  id: key,
                  content: (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setActiveBusiness(key);
                        setBusinessPaused(true);
                      }}
                      className={`min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-all whitespace-nowrap shrink-0 ${
                        isActive
                          ? 'bg-teal-600 text-white shadow-xs ring-1 ring-teal-400/40'
                          : 'bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-teal-500'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{lang === 'fr' ? biz.labelFr : biz.labelEn}</span>
                    </button>
                  ),
                };
              })}
              activeId={activeBusiness}
              onSelect={(id) => {
                setActiveBusiness(id as LocalBusinessKey);
                setBusinessPaused(true);
              }}
              desktopBreakpoint="lg"
              desktopClassName="lg:flex lg:flex-wrap lg:gap-2"
              trackClassName="gap-2"
              accentClassName="bg-teal-500"
              ariaLabel={lang === 'fr' ? 'Secteurs d’activité locaux' : 'Local business types'}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Concrete Benefits for Chosen Business */}
            <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-5 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                    <CurrentBusinessIcon className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-lg text-slate-950 dark:text-white">
                      {lang === 'fr' ? currentBusiness.labelFr : currentBusiness.labelEn}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Recherche type : {lang === 'fr' ? currentBusiness.queryFr : currentBusiness.queryEn}
                    </p>
                  </div>
                </div>

                <div className="space-y-2 pt-3 border-t border-slate-200/70 dark:border-slate-800">
                  <p className="text-xs font-semibold text-teal-700 dark:text-teal-400 flex items-center gap-1.5">
                    <PhoneCall className="w-3.5 h-3.5" />
                    <span>Ce que vous suivez automatiquement</span>
                  </p>
                  <ul className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                    {(lang === 'fr' ? currentBusiness.trackedFr : currentBusiness.trackedEn).map((line) => (
                      <li key={line} className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2 pt-3 border-t border-slate-200/70 dark:border-slate-800">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Navigation className="w-3.5 h-3.5 text-teal-600" />
                    <span>Ce que Genuis optimise pour vous</span>
                  </p>
                  <ul className="space-y-2 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                    {(lang === 'fr' ? currentBusiness.actionsFr : currentBusiness.actionsEn).map((line) => (
                      <li key={line} className="flex items-start gap-2">
                        <ChevronRight className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <p className="text-xs font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/40 rounded-xl p-3.5">
                  Résultat concret : {lang === 'fr' ? currentBusiness.impactFr : currentBusiness.impactEn}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onEnterWorkspace('specialty')}
                className="w-full min-h-[44px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span>Ouvrir l’espace SEO Local</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {/* Interactive 5x5 Local Visibility Grid + Real Radar Asset */}
            <div className="lg:col-span-7 grid grid-cols-1 md:grid-cols-12 gap-5">
              <div className="md:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 flex flex-col justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-teal-600" />
                      <span>Grille locale 5×5</span>
                    </span>
                    <span className="text-slate-400">Aperçu illustratif</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Position estimée selon la rue où le client lance sa recherche.
                  </p>
                </div>

                <div className="grid grid-cols-5 gap-2 py-2">
                  {currentBusiness.grid.map((rank, idx) => (
                    <div
                      key={`${activeBusiness}-${idx}`}
                      className={`aspect-square rounded-full flex items-center justify-center font-mono text-xs font-bold tabular-nums transition-transform duration-200 ${getGridCellTone(rank)} ${idx === 12 ? 'ring-2 ring-slate-950 dark:ring-white scale-110' : ''}`}
                      title={idx === 12 ? 'Emplacement de votre commerce' : `Position #${rank}`}
                    >
                      #{rank}
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Top 2</span>
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" /> #3–4</span>
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" /> #5+</span>
                </div>
              </div>

              <div className="md:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden flex flex-col">
                <div className="aspect-[4/3] sm:aspect-auto sm:min-h-[240px] bg-slate-100 dark:bg-slate-900 overflow-hidden flex-1">
                  <LocalSeoRadarPreview lang={lang} />
                </div>
                <div className="p-4 border-t border-slate-200/80 dark:border-slate-800 text-xs">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    Cohérence sur 34 annuaires &amp; zéro dépendance
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                    Fonctionne même si votre fiche Google Business est bloquée ou pas encore créée.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* RUBRIQUE 5 : Comparateur d'Audience & Bouclier Anti-Faux Trafic (Duo Visuel) */}
      <section className="border-t border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#0D1320] py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 space-y-10">
          <div className="max-w-3xl space-y-3">
            <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
              05. Des chiffres propres et honnêtes
            </p>
            <h2 className="font-display text-2xl sm:text-4xl font-extrabold text-slate-950 dark:text-white text-balance">
              Retrouvez les vrais clients manquants. Écartez les faux robots.
            </h2>
            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed text-balance">
              D’un côté, les outils classiques oublient vos vrais visiteurs sans cookies. De l’autre, les robots polluent vos rapports. Genuis rétablit l’équilibre exact.
            </p>
          </div>

          <AutoScrollCarousel
            desktopBreakpoint="lg"
            desktopClassName="lg:grid lg:grid-cols-2 lg:gap-6 lg:overflow-visible items-stretch"
            mobileItemClassName="w-[86vw] max-w-[340px]"
            accentClassName="bg-teal-500"
            ariaLabel={lang === 'fr' ? 'Comparateur GA4 et Bouclier qualité' : 'GA4 Comparator and Quality Shield'}
          >
            <article className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] overflow-hidden flex flex-col h-full shadow-xs">
              <div className="h-[270px] sm:h-[285px] bg-slate-100 dark:bg-slate-900 overflow-hidden relative flex flex-col shrink-0">
                <AudienceComparatorPreview lang={lang} />
              </div>
              <div className="p-6 space-y-3 flex-1 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-teal-700 dark:text-teal-400">
                    <BarChart3 className="w-4 h-4" />
                    <span>Comparateur direct Genuis vs GA4</span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-slate-950 dark:text-white">
                    Voyez enfin les visites que GA4 laissait dans l’ombre
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    Comparez sur un même graphique vos chiffres Google Analytics habituels et la vraie audience captée par Genuis sans déposer de cookie intrusif.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onEnterWorkspace('comparator')}
                  className="text-xs font-semibold text-teal-700 dark:text-teal-400 inline-flex items-center gap-1.5 hover:underline self-start pt-1"
                >
                  <span>Ouvrir le comparateur</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>

            <article className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] overflow-hidden flex flex-col h-full shadow-xs">
              <div className="h-[270px] sm:h-[285px] bg-slate-100 dark:bg-slate-900 overflow-hidden relative flex flex-col shrink-0">
                <TrafficShieldPreview lang={lang} />
              </div>
              <div className="p-6 space-y-3 flex-1 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-teal-700 dark:text-teal-400">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Bouclier Anti-Faux Trafic (7 couches)</span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-slate-950 dark:text-white">
                    Gardez les vrais acheteurs et Google. Bloquez les robots pirates.
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    Les faux clics et aspirateurs de contenu sont isolés automatiquement en quarantaine pour que votre taux de conversion reflète uniquement vos vrais clients.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onEnterWorkspace('analytics')}
                  className="text-xs font-semibold text-teal-700 dark:text-teal-400 inline-flex items-center gap-1.5 hover:underline self-start pt-1"
                >
                  <span>Voir la qualité de mon trafic</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          </AutoScrollCarousel>
        </div>
      </section>

      {/* RUBRIQUE 6 : E-Commerce, Vidéo & Visibilité dans les IA */}
      <section className="max-w-7xl mx-auto px-4 lg:px-8 py-16 lg:py-24 space-y-10">
        <div className="max-w-3xl space-y-3">
          <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
            06. Boutiques en ligne, Vidéos &amp; Moteurs IA
          </p>
          <h2 className="font-display text-2xl sm:text-4xl font-extrabold text-slate-950 dark:text-white text-balance">
            Gagnez des clics sur Google, sur YouTube et jusque dans ChatGPT.
          </h2>
        </div>

        <AutoScrollCarousel
          desktopBreakpoint="md"
          desktopClassName="md:grid md:grid-cols-3 md:gap-6 md:overflow-visible"
          mobileItemClassName="w-[84vw] max-w-[325px]"
          accentClassName="bg-teal-500"
          ariaLabel={lang === 'fr' ? 'E-Commerce, Vidéo et Moteurs IA' : 'E-Commerce, Video and AI Search'}
        >
          <div className="h-full p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] space-y-3 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <h3 className="font-display font-bold text-lg text-slate-950 dark:text-white">
                E-Commerce &amp; Catalogues
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Analyse complète sur WooCommerce, Shopify et PrestaShop : produits en rupture masqués, prix mal affichés sur Google et fiches trop pauvres pour vendre.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onEnterWorkspace('specialty')}
              className="text-xs font-semibold text-teal-700 dark:text-teal-400 inline-flex items-center gap-1.5 hover:underline pt-2 self-start"
            >
              <span>Auditer ma boutique</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="h-full p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] space-y-3 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center">
                <Video className="w-5 h-5" />
              </div>
              <h3 className="font-display font-bold text-lg text-slate-950 dark:text-white">
                Vidéos &amp; Podcasts
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Découpage automatique des chapitres clés de vos vidéos YouTube, TikTok et podcasts pour afficher des vignettes attractives directement dans les résultats Google.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onEnterWorkspace('specialty')}
              className="text-xs font-semibold text-teal-700 dark:text-teal-400 inline-flex items-center gap-1.5 hover:underline pt-2 self-start"
            >
              <span>Optimiser mes vidéos</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="h-full p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] space-y-3 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center">
                <Bot className="w-5 h-5" />
              </div>
              <h3 className="font-display font-bold text-lg text-slate-950 dark:text-white">
                Visibilité dans les IA (GEO)
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Découvrez si ChatGPT, Perplexity et Claude citent votre marque quand vos clients posent des questions, et publiez votre fichier guide dédié aux assistants IA.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onEnterWorkspace('innovations')}
              className="text-xs font-semibold text-teal-700 dark:text-teal-400 inline-flex items-center gap-1.5 hover:underline pt-2 self-start"
            >
              <span>Explorer ma visibilité IA</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </AutoScrollCarousel>
      </section>

      {/* RUBRIQUE 7 : L'Espace Agence Pro en Marque Blanche */}
      <section id="espace-agence" className="border-t border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#0D1320] py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 space-y-12">
          <div className="max-w-3xl space-y-3">
            <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
              07. Espace Agence Pro en Marque Blanche
            </p>
            <h2 className="font-display text-2xl sm:text-4xl font-extrabold text-slate-950 dark:text-white text-balance">
              Revendez notre plateforme à vos couleurs et gardez vos marges.
            </h2>
            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed text-balance">
              Idéal pour les agences web, freelances et équipes marketing : vos clients se connectent à votre propre portail, avec votre logo et vos devis intégrés.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-8">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] overflow-hidden shadow-lg flex flex-col">
                <div className="flex flex-col flex-1 bg-slate-100 dark:bg-slate-900 overflow-hidden">
                  <AgencyWhiteLabelPreview lang={lang} />
                </div>
                <div className="p-5 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      Votre logo · Votre domaine · Vos rapports
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">
                      Accès client sécurisé · Devis rapides · Mode assistance discret
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => (onDemoLogin ? onDemoLogin('agency') : onEnterWorkspace('specialty'))}
                    className="min-h-[38px] px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold transition-colors whitespace-nowrap"
                  >
                    Tester le Mode Agence
                  </button>
                </div>
              </div>
            </div>

            <div className="lg:col-span-4">
              <AutoScrollCarousel
                desktopBreakpoint="lg"
                desktopClassName="lg:space-y-4 lg:overflow-visible"
                mobileItemClassName="w-[84vw] max-w-[325px]"
                accentClassName="bg-amber-500"
                ariaLabel={lang === 'fr' ? 'Espace agence en marque blanche' : 'White-label agency studio'}
              >
                {[
                  {
                    icon: Building2,
                    title: 'Marque blanche intégrale',
                    desc: 'Vos couleurs, votre logo et votre propre adresse web. Le nom Genuis disparaît complètement pour vos clients.',
                  },
                  {
                    icon: Lock,
                    title: 'Assistance discrète en 1 clic',
                    desc: 'Consultez l’espace d’un client pour vérifier ses chiffres ou appliquer une correction sans demander ses mots de passe.',
                  },
                  {
                    icon: Clock,
                    title: 'Devis rapides & marges maîtrisées',
                    desc: 'Transformez automatiquement chaque erreur détectée en proposition commerciale prête à envoyer.',
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.title} className="h-full p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] space-y-2">
                      <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                        <Icon className="w-5 h-5 text-amber-600" />
                        <h3 className="text-base">{item.title}</h3>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{item.desc}</p>
                    </div>
                  );
                })}
              </AutoScrollCarousel>
            </div>
          </div>
        </div>
      </section>

      {/* RUBRIQUE 8 : Plugin WordPress Libre & Tarifs transparents */}
      <section id="tarifs" className="max-w-7xl mx-auto px-4 lg:px-8 py-16 lg:py-24 space-y-12">
        {/* WordPress Download Card */}
        <div className="rounded-3xl border border-teal-500/30 bg-teal-50/60 dark:bg-teal-950/20 p-6 sm:p-8 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <img
              src={wpEcosystemImg}
              alt="Extension WordPress officielle Genuis SEO V1.0"
              referrerPolicy="no-referrer"
              className="w-20 h-20 rounded-2xl object-cover shrink-0 border border-slate-200 dark:border-slate-800 shadow-sm"
            />
            <div className="space-y-1">
              <span className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                Installation sans code en 2 minutes
              </span>
              <h3 className="font-display font-bold text-xl sm:text-2xl text-slate-950 dark:text-white">
                Plugin WordPress Genuis SEO V1.1
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-xl">
                Téléchargement gratuit sans compte. Coexistence fluide avec vos extensions existantes. Active le suivi de vos liens et la réparation en un clic dès son installation.
              </p>
            </div>
          </div>
          <div className="flex flex-row items-center gap-2 sm:gap-3 w-full sm:w-auto shrink-0">
            <button
              type="button"
              onClick={() => {
                api
                  .downloadVerifiedZip('/api/wordpress/download', 'genuis-seo-connector-1.1.0.zip')
                  .catch((err) => {
                    window.dispatchEvent(
                      new CustomEvent('gseo:toast', {
                        detail: err instanceof Error ? err.message : 'Téléchargement impossible.',
                      })
                    );
                    setAuditError(err instanceof Error ? err.message : 'Téléchargement impossible.');
                  });
              }}
              className="flex-1 sm:flex-initial min-w-0 min-h-[44px] px-3 sm:px-5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 shadow-xs transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span className="truncate">Télécharger le plugin</span>
            </button>
            <button
              type="button"
              onClick={onOpenWordPressPage}
              className="flex-1 sm:flex-initial min-w-0 min-h-[44px] px-3 sm:px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs sm:text-sm font-semibold hover:bg-white dark:hover:bg-slate-800 transition-colors text-center truncate whitespace-nowrap"
            >
              Voir la fiche technique
            </button>
          </div>
        </div>

        {/* Pricing Plans — Modern Editorial Layout */}
        <div className="space-y-10">
          {(() => {
            const anyAnnual = plans.some((p) => p.code !== 'free' && p.annualBillingEnabled !== false);
            const maxDiscount = plans
              .filter((p) => p.code !== 'free' && p.annualBillingEnabled !== false)
              .reduce((acc, p) => Math.max(acc, getEffectivePlanPricing(p, 'annual').discountPercent), 0);
            const effectiveCycle: BillingCycle = anyAnnual ? billingCycle : 'monthly';
            const isFr = lang === 'fr';
            return (
              <>
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
                  <div className="max-w-2xl space-y-2.5">
                    <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                      08. {isFr ? 'Tarification transparente' : 'Transparent pricing'}
                    </p>
                    <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white text-balance">
                      {isFr
                        ? 'Un tarif clair à chaque étape de votre croissance.'
                        : 'Clear pricing for every stage of your growth.'}
                    </h2>
                    <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
                      {isFr
                        ? 'Audit technique, suivi de positions et crédits d’action réunis sans frais cachés. Paiement instantané par Mobile Money ou carte bancaire via FeexPay.'
                        : 'Technical audits, rank tracking, and action credits with no hidden fees. Pay instantly via Mobile Money or card through FeexPay.'}
                    </p>
                  </div>

                  {anyAnnual && (
                    <div
                      role="group"
                      aria-label={isFr ? 'Fréquence de facturation' : 'Billing cycle'}
                      className="inline-flex self-start lg:self-end p-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-[#0F1623] text-xs font-semibold shrink-0"
                    >
                      <button
                        type="button"
                        onClick={() => setBillingCycle('monthly')}
                        className={`min-h-[40px] px-4 rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                          effectiveCycle === 'monthly'
                            ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                        }`}
                      >
                        {isFr ? 'Mensuel' : 'Monthly'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setBillingCycle('annual')}
                        className={`min-h-[40px] px-4 rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${
                          effectiveCycle === 'annual'
                            ? 'bg-slate-950 dark:bg-teal-600 text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                        }`}
                      >
                        <span>{isFr ? 'Annuel' : 'Annual'}</span>
                        {maxDiscount > 0 && (
                          <span
                            className={`font-mono text-[11px] tabular-nums ${
                              effectiveCycle === 'annual'
                                ? 'text-teal-300 dark:text-teal-100'
                                : 'text-teal-700 dark:text-teal-400'
                            }`}
                          >
                            −{maxDiscount}%
                          </span>
                        )}
                      </button>
                    </div>
                  )}
                </div>

                {/* Tier Cards — Native horizontal auto-scrolling carousel on mobile, grid on desktop */}
                <AutoScrollCarousel
                  desktopBreakpoint="md"
                  desktopClassName="md:grid md:grid-cols-2 xl:grid-cols-4 md:gap-5 md:overflow-visible items-stretch"
                  mobileItemClassName="w-[84vw] max-w-[330px]"
                  accentClassName="bg-teal-500"
                  ariaLabel={isFr ? 'Forfaits et tarifs' : 'Pricing plans'}
                >
                  {plans.map((p) => {
                    const pricing = getEffectivePlanPricing(p, effectiveCycle);
                    const isHighlighted = Boolean(p.highlighted ?? p.code === 'professional');
                    const features = getPlanFeatures(p, lang);
                    const sitesText =
                      p.sitesLimit >= 999
                        ? isFr ? 'Sites illimités' : 'Unlimited sites'
                        : `${p.sitesLimit} ${p.sitesLimit > 1 ? (isFr ? 'sites' : 'sites') : 'site'}`;
                    const creditsText = `${p.creditsIncluded.toLocaleString('fr-FR')} ${isFr ? 'crédits/mois' : 'credits/mo'}`;

                    return (
                      <article
                        key={p.code}
                        className={`gseo-snap-center shrink-0 w-[84vw] max-w-[330px] md:w-auto md:max-w-none md:shrink rounded-2xl border p-6 sm:p-7 flex flex-col justify-between gap-7 transition-colors h-full ${
                          isHighlighted
                            ? 'border-slate-900 bg-slate-950 text-white dark:border-teal-500/70 dark:bg-[#0D1A28]'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] text-slate-900 dark:text-white hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="space-y-5">
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="font-display font-bold text-xl tracking-tight">
                                {p.name}
                              </h3>
                              {isHighlighted && (
                                <span
                                  className={`text-xs font-semibold ${
                                    isHighlighted ? 'text-teal-400' : 'text-teal-700 dark:text-teal-400'
                                  }`}
                                >
                                  {isFr ? 'Recommandé' : 'Recommended'}
                                </span>
                              )}
                            </div>
                            <p
                              className={`text-xs leading-relaxed ${
                                isHighlighted ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {p.audience}
                            </p>
                          </div>

                          <div
                            className={`pb-5 border-b ${
                              isHighlighted ? 'border-white/15' : 'border-slate-100 dark:border-slate-800'
                            }`}
                          >
                            <div className="flex items-baseline gap-1.5 flex-wrap">
                              <p className="font-display text-4xl font-extrabold tracking-tight tabular-nums">
                                {p.code === 'free'
                                  ? formatMoneyConverted(0, 'EUR', localeCurrency, lang)
                                  : formatMoneyConverted(pricing.monthlyEquivalentEur, 'EUR', localeCurrency, lang)}
                              </p>
                              <span
                                className={`text-xs ${
                                  isHighlighted ? 'text-slate-400' : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {isFr ? '/ mois' : '/ mo'}
                              </span>
                            </div>

                            {p.code !== 'free' && pricing.cycle === 'annual' ? (
                              <p className="text-xs font-medium text-teal-400 dark:text-teal-400 mt-1.5 tabular-nums">
                                {isFr
                                  ? `${formatMoneyConverted(pricing.totalEur, 'EUR', localeCurrency, lang)} / an · −${pricing.discountPercent}%`
                                  : `${formatMoneyConverted(pricing.totalEur, 'EUR', localeCurrency, lang)} / yr · −${pricing.discountPercent}%`}
                              </p>
                            ) : p.code !== 'free' && effectiveCycle === 'annual' && !pricing.annualAvailable ? (
                              <p className="text-xs text-amber-500 mt-1.5">
                                {isFr ? 'Facturation mensuelle uniquement' : 'Monthly billing only'}
                              </p>
                            ) : (
                              <p
                                className={`text-xs mt-1.5 tabular-nums ${
                                  isHighlighted ? 'text-slate-400' : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {p.code === 'free'
                                  ? isFr ? 'Sans carte bancaire' : 'No card required'
                                  : lt.pricingSubtitle}
                              </p>
                            )}

                            <p
                              className={`text-xs font-mono tabular-nums mt-3 ${
                                isHighlighted ? 'text-slate-200' : 'text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {sitesText} <span className="opacity-50 mx-1">·</span> {creditsText}
                            </p>
                          </div>

                          <ul
                            className={`space-y-2.5 text-xs ${
                              isHighlighted ? 'text-slate-200' : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {(() => {
                              const dyn = getCardHighlightsForPlan(featureCatalog, p.code, lang, 6);
                              if (dyn.length > 0) {
                                return dyn.map((item) => (
                                  <li key={`${p.code}-d-${item.id}`} className="flex items-start gap-2.5">
                                    <CheckCircle2
                                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                                        isHighlighted ? 'text-teal-400' : 'text-teal-600 dark:text-teal-400'
                                      }`}
                                    />
                                    <span className="leading-snug">
                                      {item.text}
                                      {item.badgeLabel && (
                                        <span className={`ml-1.5 text-[10px] font-semibold ${isHighlighted ? 'text-teal-300' : 'text-teal-700 dark:text-teal-400'}`}>
                                          · {item.badgeLabel}
                                        </span>
                                      )}
                                      {item.promoLabel && (
                                        <span className="ml-1.5 text-[10px] font-semibold text-rose-400">
                                          · {item.promoLabel}
                                        </span>
                                      )}
                                    </span>
                                  </li>
                                ));
                              }
                              return features.slice(0, 6).map((feat, idx) => (
                                <li key={`${p.code}-lp-${idx}`} className="flex items-start gap-2.5">
                                  <CheckCircle2
                                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                                      isHighlighted ? 'text-teal-400' : 'text-teal-600 dark:text-teal-400'
                                    }`}
                                  />
                                  <span className="leading-snug">{feat}</span>
                                </li>
                              ));
                            })()}
                          </ul>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            if (onSelectPlan) {
                              onSelectPlan(p.code, pricing.cycle);
                              return;
                            }
                            if (!isAuthenticated && onOpenAuth) {
                              onOpenAuth('signup');
                            } else {
                              onEnterWorkspace('pricing');
                            }
                          }}
                          className={`mt-auto w-full min-h-[44px] px-4 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                            isHighlighted
                              ? 'bg-teal-500 hover:bg-teal-400 text-slate-950'
                              : 'border border-slate-300 dark:border-slate-700 hover:bg-slate-950 hover:text-white hover:border-slate-950 dark:hover:bg-white dark:hover:text-slate-950 text-slate-900 dark:text-white'
                          }`}
                        >
                          {p.code === 'free'
                            ? isFr ? 'Commencer gratuitement' : 'Start for free'
                            : isFr ? 'Choisir cette offre' : 'Choose this plan'}
                        </button>
                      </article>
                    );
                  })}
                </AutoScrollCarousel>

                {/* Modern Structured Comparison Table */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display font-bold text-base text-slate-950 dark:text-white">
                        {isFr ? 'Comparatif détaillé des capacités' : 'Detailed plan comparison'}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {isFr
                          ? 'Limites chiffrées et options synchronisées en temps réel avec votre tableau de bord.'
                          : 'Concrete limits synced in real time with your workspace.'}
                      </p>
                    </div>
                    <span className="text-xs font-mono text-slate-500 tabular-nums">
                      {effectiveCycle === 'annual'
                        ? isFr ? 'Tarif annuel affiché' : 'Annual pricing shown'
                        : isFr ? 'Tarif mensuel affiché' : 'Monthly pricing shown'}
                    </span>
                  </div>

                  {/* Mobile 2-Plan Duel Comparator (Zero Horizontal Scroll) */}
                  {(() => {
                    const planA = plans.find((p) => p.code === duelPlanA) || plans[0];
                    const planB = plans.find((p) => p.code === duelPlanB) || plans[Math.min(1, plans.length - 1)];
                    if (!planA || !planB) return null;
                    const rateA = getEffectivePlanPricing(planA, effectiveCycle);
                    const rateB = getEffectivePlanPricing(planB, effectiveCycle);
                    const duelRows: Array<{ label: string; valA: string; valB: string }> = [
                      {
                        label: isFr ? 'Tarif mensuel' : 'Monthly rate',
                        valA: planA.code === 'free' ? formatMoneyConverted(0, 'EUR', localeCurrency, lang) : formatMoneyConverted(rateA.monthlyEquivalentEur, 'EUR', localeCurrency, lang),
                        valB: planB.code === 'free' ? formatMoneyConverted(0, 'EUR', localeCurrency, lang) : formatMoneyConverted(rateB.monthlyEquivalentEur, 'EUR', localeCurrency, lang),
                      },
                      {
                        label: isFr ? 'Sites suivis' : 'Tracked sites',
                        valA: planA.sitesLimit >= 999 ? (isFr ? 'Illimité' : 'Unlimited') : String(planA.sitesLimit),
                        valB: planB.sitesLimit >= 999 ? (isFr ? 'Illimité' : 'Unlimited') : String(planB.sitesLimit),
                      },
                      {
                        label: isFr ? 'Crédits / mois' : 'Credits / mo',
                        valA: planA.creditsIncluded.toLocaleString('fr-FR'),
                        valB: planB.creditsIncluded.toLocaleString('fr-FR'),
                      },
                      {
                        label: isFr ? 'Concurrents' : 'Competitors',
                        valA: String(planA.competitorsLimit ?? 3),
                        valB: String(planB.competitorsLimit ?? 3),
                      },
                      ...featureCatalog
                        .filter((f) => !f.archived && f.showInComparison)
                        .sort((a, b) => a.order - b.order)
                        .slice(0, 8)
                        .map((item) => ({
                          label: isFr ? item.labelFr : item.labelEn || item.labelFr,
                          valA: formatFeatureAllocation(item, item.allocations?.[planA.code], lang).text,
                          valB: formatFeatureAllocation(item, item.allocations?.[planB.code], lang).text,
                        })),
                    ];
                    return (
                      <div className="md:hidden">
                        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2.5">
                          <select
                            aria-label={isFr ? 'Offre A' : 'Plan A'}
                            value={planA.code}
                            onChange={(e) => setDuelPlanA(e.target.value)}
                            className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs font-semibold text-slate-900 dark:text-white"
                          >
                            {plans.map((p) => (
                              <option key={`da-${p.code}`} value={p.code}>{p.name}</option>
                            ))}
                          </select>
                          <select
                            aria-label={isFr ? 'Offre B' : 'Plan B'}
                            value={planB.code}
                            onChange={(e) => setDuelPlanB(e.target.value)}
                            className="min-h-[42px] rounded-xl border border-teal-500/50 bg-teal-50/50 dark:bg-teal-950/30 px-3 text-xs font-semibold text-teal-800 dark:text-teal-300"
                          >
                            {plans.map((p) => (
                              <option key={`db-${p.code}`} value={p.code}>{p.name}</option>
                            ))}
                          </select>
                        </div>
                        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                          {duelRows.map((row) => (
                            <div key={row.label} className="px-4 py-3 space-y-1.5">
                              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                {row.label}
                              </p>
                              <div className="grid grid-cols-2 gap-2.5 text-xs font-mono font-semibold tabular-nums">
                                <span className="text-slate-900 dark:text-slate-100 truncate">{row.valA}</span>
                                <span className="text-teal-700 dark:text-teal-400 truncate">{row.valB}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}

                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-xs min-w-[640px]">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                          <th className="py-3.5 pl-6 pr-4 font-semibold w-[30%]">
                            {isFr ? 'Capacité' : 'Capability'}
                          </th>
                          {plans.map((p) => (
                            <th
                              key={`th-${p.code}`}
                              className={`py-3.5 px-4 font-display font-bold text-sm text-right ${
                                (p.highlighted ?? p.code === 'professional')
                                  ? 'text-teal-700 dark:text-teal-400'
                                  : 'text-slate-900 dark:text-white'
                              }`}
                            >
                              {p.name}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                        <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors">
                          <td className="py-3.5 pl-6 pr-4 font-medium text-slate-700 dark:text-slate-300">
                            {isFr ? 'Tarif mensuel équivalent' : 'Effective monthly rate'}
                          </td>
                          {plans.map((p) => {
                            const pr = getEffectivePlanPricing(p, effectiveCycle);
                            return (
                              <td
                                key={`rate-${p.code}`}
                                className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-950 dark:text-white"
                              >
                                {p.code === 'free'
                                  ? formatMoneyConverted(0, 'EUR', localeCurrency, lang)
                                  : formatMoneyConverted(pr.monthlyEquivalentEur, 'EUR', localeCurrency, lang)}
                              </td>
                            );
                          })}
                        </tr>
                        <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors">
                          <td className="py-3.5 pl-6 pr-4 font-medium text-slate-700 dark:text-slate-300">
                            {isFr ? 'Sites web suivis' : 'Tracked websites'}
                          </td>
                          {plans.map((p) => (
                            <td
                              key={`sites-${p.code}`}
                              className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300"
                            >
                              {p.sitesLimit >= 999 ? (isFr ? 'Illimité' : 'Unlimited') : p.sitesLimit}
                            </td>
                          ))}
                        </tr>
                        <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors">
                          <td className="py-3.5 pl-6 pr-4 font-medium text-slate-700 dark:text-slate-300">
                            {isFr ? 'Crédits d’action inclus / mois' : 'Action credits / month'}
                          </td>
                          {plans.map((p) => (
                            <td
                              key={`cr-${p.code}`}
                              className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300"
                            >
                              {p.creditsIncluded.toLocaleString('fr-FR')}
                            </td>
                          ))}
                        </tr>
                        {!featureCatalog.some((f) => !f.archived && f.showInComparison && f.key === 'competitors_tracked') && (
                          <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors">
                            <td className="py-3.5 pl-6 pr-4 font-medium text-slate-700 dark:text-slate-300">
                              {isFr ? 'Concurrents surveillés' : 'Tracked competitors'}
                            </td>
                            {plans.map((p) => (
                              <td
                                key={`cmp-${p.code}`}
                                className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300"
                              >
                                {p.competitorsLimit ?? 3}
                              </td>
                            ))}
                          </tr>
                        )}
                        {!featureCatalog.some((f) => !f.archived && f.showInComparison && f.key === 'competitive_watch') && (
                          <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors">
                            <td className="py-3.5 pl-6 pr-4 font-medium text-slate-700 dark:text-slate-300">
                              {isFr ? 'Veille concurrentielle active' : 'Competitive watch'}
                            </td>
                            {plans.map((p) => (
                              <td
                                key={`cw-${p.code}`}
                                className="py-3.5 px-4 text-right text-slate-700 dark:text-slate-300"
                              >
                                {p.competitiveWatchEnabled !== false
                                  ? isFr ? 'Incluse' : 'Included'
                                  : '—'}
                              </td>
                            ))}
                          </tr>
                        )}
                        {!featureCatalog.some((f) => !f.archived && f.showInComparison && f.key === 'manual_semantic_injection') && (
                          <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors">
                            <td className="py-3.5 pl-6 pr-4 font-medium text-slate-700 dark:text-slate-300">
                              {isFr ? 'Correction sémantique manuelle (1 clic)' : 'One-click semantic fixes'}
                            </td>
                            {plans.map((p) => (
                              <td
                                key={`mi-${p.code}`}
                                className="py-3.5 px-4 text-right text-slate-700 dark:text-slate-300"
                              >
                                {p.manualSemanticInjectionEnabled !== false
                                  ? isFr ? 'Incluse' : 'Included'
                                  : '—'}
                              </td>
                            ))}
                          </tr>
                        )}
                        {!featureCatalog.some((f) => !f.archived && f.showInComparison && f.key === 'auto_semantic_injection') && (
                          <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors">
                            <td className="py-3.5 pl-6 pr-4 font-medium text-slate-700 dark:text-slate-300">
                              {isFr ? 'Auto-correction sécurisée / mois' : 'Safe auto-fixes / month'}
                            </td>
                            {plans.map((p) => (
                              <td
                                key={`ai-${p.code}`}
                                className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300"
                              >
                                {p.autoSemanticInjectionEnabled
                                  ? p.autoInjectionMonthlyLimit && p.autoInjectionMonthlyLimit > 0
                                    ? p.autoInjectionMonthlyLimit
                                    : isFr ? 'Incluse' : 'Included'
                                  : '—'}
                              </td>
                            ))}
                          </tr>
                        )}
                        <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors">
                          <td className="py-3.5 pl-6 pr-4 font-medium text-slate-700 dark:text-slate-300">
                            {isFr ? 'Remise facturation annuelle' : 'Annual billing discount'}
                          </td>
                          {plans.map((p) => {
                            const ann = getEffectivePlanPricing(p, 'annual');
                            return (
                              <td
                                key={`disc-${p.code}`}
                                className="py-3.5 px-4 text-right font-mono tabular-nums text-teal-700 dark:text-teal-400"
                              >
                                {p.code === 'free'
                                  ? '—'
                                  : ann.annualAvailable && ann.discountPercent > 0
                                    ? `−${ann.discountPercent}%`
                                    : isFr ? 'Mensuel' : 'Monthly'}
                              </td>
                            );
                          })}
                        </tr>
                        {featureCatalog
                          .filter((f) => !f.archived && f.showInComparison)
                          .sort((a, b) => a.order - b.order)
                          .map((item) => {
                            const badgeText = getFeatureBadgeLabel(item.badge, lang);
                            const promoActive = isFeaturePromoActive(item);
                            return (
                              <tr key={`lpdf-${item.id}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors">
                                <td className="py-3 pl-6 pr-4 font-medium text-slate-700 dark:text-slate-300">
                                  <span>{isFr ? item.labelFr : item.labelEn || item.labelFr}</span>
                                  {badgeText && (
                                    <span className="ml-1.5 text-[10px] font-semibold text-teal-700 dark:text-teal-400">
                                      · {badgeText}
                                    </span>
                                  )}
                                  {promoActive && (
                                    <span className="ml-1.5 text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                                      · {isFr ? item.promoLabelFr || 'Promo' : item.promoLabelEn || item.promoLabelFr || 'Promo'}
                                    </span>
                                  )}
                                </td>
                                {plans.map((p) => {
                                  const f = formatFeatureAllocation(item, item.allocations?.[p.code], lang);
                                  return (
                                    <td
                                      key={`lpdf-${item.id}-${p.code}`}
                                      className={`py-3 px-4 text-right font-mono tabular-nums ${
                                        f.muted
                                          ? 'text-slate-400'
                                          : f.accent === 'teal'
                                            ? 'text-teal-700 dark:text-teal-400 font-semibold'
                                            : f.accent === 'indigo'
                                              ? 'text-indigo-700 dark:text-indigo-400 font-medium'
                                              : f.accent === 'amber'
                                                ? 'text-amber-700 dark:text-amber-400 font-medium'
                                                : 'text-slate-700 dark:text-slate-300'
                                      }`}
                                    >
                                      {f.text}
                                    </td>
                                  );
                                })}
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Quiet payment reassurance strip */}
                <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                  {isFr
                    ? 'Paiements sécurisés via FeexPay · MTN MoMo · Moov Money · Celtiis · Wave · Orange Money · Free · Airtel · Carte Visa / Mastercard'
                    : 'Secure payments via FeexPay · MTN MoMo · Moov Money · Celtiis · Wave · Orange Money · Free · Airtel · Visa / Mastercard'}
                </p>
              </>
            );
          })()}
        </div>
      </section>

      {/* Comparative Advantages (masked competitors) & Dynamic Google-Compliant FAQs */}
      <AdvantagesAndFaqSections
        lang={lang}
        localeCurrency={localeCurrency}
        plans={plans}
        faqs={faqs}
        onOpenAuth={(mode) => (onOpenAuth ? onOpenAuth(mode) : onEnterWorkspace('overview'))}
        onOpenPublicPage={onOpenPublicPage}
      />

      {/* Clean Editorial Footer (Desktop grid + Mobile native accordions) */}
      <footer className="border-t border-slate-200 dark:border-slate-800 py-10 md:py-12 px-4 lg:px-8 max-w-7xl mx-auto text-xs text-slate-500 dark:text-slate-400 space-y-6 md:space-y-8">
        {/* Mobile Brand + Single-line Centered Links & Info */}
        <div className="md:hidden space-y-4 text-center">
          {showLogo && (
            <div className="flex justify-center">
              <BrandLogo
                key={`ftr-m-${activeLogo}`}
                src={activeLogo}
                alt={brandName}
                className={`${showText ? 'h-12 max-w-[200px]' : 'h-14 max-w-[220px]'} w-auto rounded-md object-contain`}
              />
            </div>
          )}

          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed text-center">
            {identity?.shortDescription ||
              'Suivi complet des liens et du trafic, analyse multi-moteurs, audit SEO aux rayons X et réparation en 1 clic.'}
          </p>

          {/* All Links centered on a single row with divider dots */}
          <div className="flex items-center justify-center gap-x-2.5 gap-y-1.5 flex-wrap text-[11px] font-medium text-slate-700 dark:text-slate-300 py-1">
            {onOpenPublicPage &&
              (['about', 'privacy', 'legal', 'terms'] as PublicPageSlug[])
                .filter((s) => {
                  const found = publicPages?.find((p) => p.slug === s);
                  return found ? found.published !== false : true;
                })
                .map((s, idx) => (
                  <React.Fragment key={`fm-${s}`}>
                    {idx > 0 && <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>}
                    <button
                      type="button"
                      onClick={() => onOpenPublicPage(s)}
                      className="hover:text-teal-600 dark:hover:text-teal-400 transition-colors whitespace-nowrap min-h-[36px] inline-flex items-center"
                    >
                      {s === 'about'
                        ? lang === 'fr' ? 'À propos' : 'About'
                        : s === 'privacy'
                          ? lang === 'fr' ? 'Confidentialité' : 'Privacy'
                          : s === 'legal'
                            ? lang === 'fr' ? 'Mentions légales' : 'Legal'
                            : lang === 'fr' ? 'Conditions' : 'Terms'}
                    </button>
                  </React.Fragment>
                ))}
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
            <button
              type="button"
              onClick={onOpenWordPressPage}
              className="hover:text-teal-600 dark:hover:text-teal-400 transition-colors whitespace-nowrap min-h-[36px] inline-flex items-center"
            >
              WordPress V1.0
            </button>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
            <a
              href="#faq"
              className="hover:text-teal-600 dark:hover:text-teal-400 transition-colors whitespace-nowrap min-h-[36px] inline-flex items-center"
            >
              FAQ
            </a>
            {onOpenExtensionPage && (
              <>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                <button
                  type="button"
                  onClick={onOpenExtensionPage}
                  className="hover:text-teal-600 dark:hover:text-teal-400 transition-colors whitespace-nowrap min-h-[36px] inline-flex items-center"
                >
                  {lang === 'fr' ? 'Extension' : 'Extension'}
                </button>
              </>
            )}
          </div>

          {/* Contact info centered on one line */}
          {(identity?.contactEmail || identity?.phone || identity?.city) && (
            <p className="flex items-center justify-center gap-2 flex-wrap text-[11px] text-slate-500 dark:text-slate-400">
              {identity?.contactEmail && <span>{identity.contactEmail}</span>}
              {identity?.phone && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{identity.phone}</span>
                </>
              )}
              {identity?.city && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{identity.city}{identity.country ? `, ${identity.country}` : ''}</span>
                </>
              )}
            </p>
          )}
        </div>

        {/* Desktop Editorial Footer */}
        <div className="hidden md:flex md:flex-row items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-3 flex-wrap">
              {showLogo && (
                <BrandLogo
                  key={`ftr-${activeLogo}`}
                  src={activeLogo}
                  alt={brandName}
                  className={`${showText ? 'h-12 sm:h-[60px] max-w-[240px]' : 'h-16 sm:h-[76px] max-w-[280px]'} w-auto rounded-md object-contain shrink-0`}
                />
              )}
              {showText ? (
                <p className="font-bold text-base text-slate-950 dark:text-white">
                  {brandName} — {identity?.companyLegalName || 'Groupe Genuis Box'}
                </p>
              ) : (
                identity?.companyLegalName && (
                  <p className="font-semibold text-xs text-slate-700 dark:text-slate-300">
                    {identity.companyLegalName}
                  </p>
                )
              )}
            </div>
            <p className="max-w-lg text-slate-500 dark:text-slate-400">
              {identity?.shortDescription ||
                'Suivi complet des liens et du trafic, analyse multi-moteurs avancée, audit SEO aux rayons X, réparation en 1 clic et croissance locale.'}
            </p>
            {(identity?.contactEmail || identity?.phone) && (
              <p className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300 pt-1">
                {identity?.contactEmail && <span>{identity.contactEmail}</span>}
                {identity?.phone && <span>· {identity.phone}</span>}
                {identity?.city && <span>· {identity.city}{identity.country ? `, ${identity.country}` : ''}</span>}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs font-medium">
            {onOpenPublicPage && (
              <>
                {(['about', 'privacy', 'legal', 'terms'] as PublicPageSlug[])
                  .filter((s) => {
                    const found = publicPages?.find((p) => p.slug === s);
                    return found ? found.published !== false : true;
                  })
                  .map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => onOpenPublicPage(s)}
                      className="hover:text-teal-600 dark:hover:text-teal-400 transition-colors"
                    >
                      {s === 'about'
                        ? lang === 'fr' ? 'À propos' : 'About'
                        : s === 'privacy'
                          ? lang === 'fr' ? 'Confidentialité & RGPD' : 'Privacy & GDPR'
                          : s === 'legal'
                            ? lang === 'fr' ? 'Mentions légales' : 'Legal Notice'
                            : lang === 'fr' ? 'Conditions d’utilisation' : 'Terms of Use'}
                    </button>
                  ))}
              </>
            )}
            <button type="button" onClick={onOpenWordPressPage} className="hover:text-teal-600 dark:hover:text-teal-400 transition-colors">
              Plugin WordPress V1.0
            </button>
            <a href="#avantages" className="hover:text-teal-600 dark:hover:text-teal-400 transition-colors">
              {lang === 'fr' ? 'Avantages' : 'Advantages'}
            </a>
            <a href="#faq" className="hover:text-teal-600 dark:hover:text-teal-400 transition-colors">
              FAQ
            </a>
            {onOpenExtensionPage && (
              <button type="button" onClick={onOpenExtensionPage} className="hover:text-teal-600 dark:hover:text-teal-400 transition-colors">
                {lang === 'fr' ? 'Extension Navigateur' : 'Browser Extension'}
              </button>
            )}
          </div>
        </div>

        <div className="pt-5 md:pt-6 border-t border-slate-200/80 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-400 text-center sm:text-left">
          <span>
            © {new Date().getFullYear()} {identity?.companyLegalName || brandName} —{' '}
            {lang === 'fr'
              ? `${brandName} fait partie du groupe Genuis Box (propriétaire de Geniis et de WhatsAds).`
              : `${brandName} is part of Groupe Genuis Box (owner of Geniis and WhatsAds).`}
          </span>
          {anyTestVisible && (
            <div className="flex items-center justify-center sm:justify-end gap-4">
              {showTestUser && (
                <button
                  type="button"
                  onClick={() => (onDemoLogin ? onDemoLogin('user') : onEnterWorkspace('overview'))}
                  className="text-teal-700 dark:text-teal-400 font-semibold hover:underline inline-flex items-center gap-1"
                >
                  <span>Test User</span>
                  {testAccounts?.requirePasswords?.user && <Lock className="w-3 h-3 opacity-75" />}
                </button>
              )}
              {showTestAgency && (
                <button
                  type="button"
                  onClick={() => (onDemoLogin ? onDemoLogin('agency') : onEnterWorkspace('specialty'))}
                  className="text-amber-700 dark:text-amber-400 font-semibold hover:underline inline-flex items-center gap-1"
                >
                  <span>{lang === 'fr' ? 'Test Agence' : 'Test Agency'}</span>
                  {testAccounts?.requirePasswords?.agency && <Lock className="w-3 h-3 opacity-75" />}
                </button>
              )}
            </div>
          )}
        </div>
      </footer>

      {/* Public Mobile Bottom Navigation Dock */}
      <nav
        aria-label={lang === 'fr' ? 'Navigation rapide mobile' : 'Mobile quick navigation'}
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200/90 dark:border-slate-800/90 bg-white/95 dark:bg-[#0B0F19]/95 backdrop-blur-lg pb-safe shadow-[0_-4px_24px_rgba(15,23,42,0.06)] dark:shadow-[0_-4px_24px_rgba(0,0,0,0.4)]"
      >
        <div className="grid grid-cols-4 h-[60px] items-center">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex flex-col items-center justify-center min-h-[48px] text-teal-600 dark:text-teal-400"
          >
            <Globe className="w-5 h-5" />
            <span className="text-[10px] font-medium mt-0.5">{lang === 'fr' ? 'Accueil' : 'Home'}</span>
          </a>
          <a
            href="#audit-xray"
            className="flex flex-col items-center justify-center min-h-[48px] text-slate-600 dark:text-slate-400"
          >
            <ScanSearch className="w-5 h-5" />
            <span className="text-[10px] font-medium mt-0.5">Audit</span>
          </a>
          <a
            href="#tarifs"
            className="flex flex-col items-center justify-center min-h-[48px] text-slate-600 dark:text-slate-400"
          >
            <Zap className="w-5 h-5" />
            <span className="text-[10px] font-medium mt-0.5">{lang === 'fr' ? 'Tarifs' : 'Pricing'}</span>
          </a>
          <button
            type="button"
            onClick={() => (isAuthenticated ? onEnterWorkspace('overview') : onOpenAuth ? onOpenAuth('login') : onEnterWorkspace('overview'))}
            className="flex flex-col items-center justify-center min-h-[48px] text-slate-700 dark:text-slate-200"
          >
            {isAuthenticated ? <BarChart3 className="w-5 h-5 text-teal-600 dark:text-teal-400" /> : <Lock className="w-5 h-5" />}
            <span className="text-[10px] font-semibold mt-0.5">
              {isAuthenticated ? (lang === 'fr' ? 'Espace' : 'App') : (lang === 'fr' ? 'Compte' : 'Account')}
            </span>
          </button>
        </div>
      </nav>
    </div>
  );
};
