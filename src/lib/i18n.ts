import type { Lang } from '../../shared/types';

export type ViewId =
  | 'overview'
  | 'analytics'
  | 'searchControl'
  | 'comparator'
  | 'innovations'
  | 'audit'
  | 'keywords'
  | 'media'
  | 'intelligence'
  | 'specialty'
  | 'integrations'
  | 'admin';

export const DICT = {
  fr: {
    brand: 'Genuis SEO',
    runAudit: 'Lancer un audit',
    auditing: 'Analyse en cours…',
    addSite: 'Ajouter un site',
    installApp: 'Installer l’app',
    offline: 'Mode hors ligne — Données en cache utilisées.',
    demoNotice: 'Mode local autonome · Prêt pour Supabase & Backblaze B2',
    liveNotice: 'Supabase PostgreSQL connecté (RLS multi-tenant actif)',
    nav: {
      overview: 'Vue d’ensemble',
      analytics: 'Genuis Analytics',
      searchControl: 'Genuis Search Control',
      comparator: 'Comparateur Multi-Sources',
      innovations: '5 Innovations & GEO',
      audit: 'Audit, Crawler & War Room',
      keywords: 'Genuis Keyword & SERP',
      media: 'Médias B2 & Studio',
      intelligence: 'IA, Veille & Recovery',
      specialty: 'Local, E-com & Agence',
      integrations: 'WordPress, Ponts & SDK',
      admin: 'Paiements, Coûts & Admin',
    },
    mobileNav: {
      overview: 'Accueil',
      analytics: 'Analytics',
      searchControl: 'Search',
      innovations: 'Innov.',
      more: 'Plus',
    },
    groups: {
      pilotage: 'Mesure & Visibilité',
      moteurs: 'Audit, SERP & 5 Innovations',
      studio: 'Contenus & Intelligence',
      ecosystem: 'Connecteurs, Paiements & Admin',
    },
    common: {
      save: 'Enregistrer',
      cancel: 'Annuler',
      close: 'Fermer',
      copy: 'Copier',
      copied: 'Copié',
      refresh: 'Actualiser',
      download: 'Télécharger',
      score: 'Score SEO',
      visitors: 'Visiteurs / mois',
      keywords: 'Mots-clés classés',
      alerts: 'Alertes critiques',
      speed: 'Vitesse TTFB',
      indexed: 'Pages indexées',
      credits: 'Crédits Genuis',
      supabaseDisk: 'Disque Supabase',
      noData: 'Aucune donnée pour le moment',
      syncedWhatsAds: 'Actif synchronisé depuis WhatsAds',
      syncedGeniis: 'Connecté via Geniis',
      trackingActive: 'Suivi actif',
      trackingPending: 'En attente de vérification',
      trackingPaused: 'En pause',
      searchCommand: 'Rechercher un module, site ou action…',
    },
  },
  en: {
    brand: 'Genuis SEO',
    runAudit: 'Run Audit',
    auditing: 'Scanning…',
    addSite: 'Add Site',
    installApp: 'Install App',
    offline: 'Offline mode — Using cached data.',
    demoNotice: 'Local autonomous mode · Ready for Supabase & Backblaze B2',
    liveNotice: 'Supabase PostgreSQL connected (multi-tenant RLS)',
    nav: {
      overview: 'Overview',
      analytics: 'Genuis Analytics',
      searchControl: 'Genuis Search Control',
      comparator: 'Multi-Source Comparator',
      innovations: '5 Innovations & GEO',
      audit: 'Audit, Crawler & War Room',
      keywords: 'Genuis Keyword & SERP',
      media: 'B2 Media & Studio',
      intelligence: 'AI, Watch & Recovery',
      specialty: 'Local, E-com & Agency',
      integrations: 'WordPress, Bridges & SDK',
      admin: 'Payments, Costs & Admin',
    },
    mobileNav: {
      overview: 'Home',
      analytics: 'Analytics',
      searchControl: 'Search',
      innovations: 'Innov.',
      more: 'More',
    },
    groups: {
      pilotage: 'Measurement & Search',
      moteurs: 'Audit, SERP & 5 Innovations',
      studio: 'Content & Intelligence',
      ecosystem: 'Connectors, Billing & Admin',
    },
    common: {
      save: 'Save',
      cancel: 'Cancel',
      close: 'Close',
      copy: 'Copy',
      copied: 'Copied',
      refresh: 'Refresh',
      download: 'Download',
      score: 'SEO Score',
      visitors: 'Visitors / mo',
      keywords: 'Ranked Keywords',
      alerts: 'Critical Alerts',
      speed: 'TTFB Speed',
      indexed: 'Indexed Pages',
      credits: 'Genuis Credits',
      supabaseDisk: 'Supabase Disk',
      noData: 'No data yet',
      syncedWhatsAds: 'Synced asset from WhatsAds',
      syncedGeniis: 'Connected via Geniis',
      trackingActive: 'Tracking active',
      trackingPending: 'Pending verification',
      trackingPaused: 'Paused',
      searchCommand: 'Jump to module, site, or action…',
    },
  },
} as const;

export function getDict(lang: Lang) {
  return DICT[lang];
}
