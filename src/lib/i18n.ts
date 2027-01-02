import type { Lang } from '../../shared/types';

export type ViewId =
  | 'overview'
  | 'analytics'
  | 'searchControl'
  | 'comparator'
  | 'innovations'
  | 'competitors'
  | 'surveillance'
  | 'smartLinks'
  | 'audit'
  | 'keywords'
  | 'media'
  | 'intelligence'
  | 'specialty'
  | 'siteToolkit'
  | 'integrations'
  | 'explorer'
  | 'pricing'
  | 'admin'
  | 'adminHome'
  | 'adminUsers'
  | 'adminSites'
  | 'adminSmartLinks'
  | 'adminBilling'
  | 'adminIdentity'
  | 'adminPages'
  | 'adminExtensions'
  | 'adminSettings'
  | 'adminSupabase'
  | 'adminServers'
  | 'adminSecurity'
  | 'adminWarRoom'
  | 'adminConfig'
  | 'profile'
  | 'agencyHome'
  | 'agencyClients'
  | 'agencyBilling'
  | 'agencyTeam'
  | 'agencyBranding'
  | 'agencyProfile';

export const DICT = {
  fr: {
    brand: 'Genuis SEO',
    runAudit: 'Lancer un audit',
    auditing: 'Analyse en cours…',
    addSite: 'Ajouter un site',
    installApp: 'Installer l’app',
    offline: 'Mode hors ligne — Données en cache utilisées.',
    localNotice: 'Espace local actif · Toutes vos données sont sauvegardées en sécurité',
    liveNotice: 'Espace cloud sécurisé et synchronisé en temps réel',
    nav: {
      overview: 'Vue d’ensemble',
      analytics: 'Genuis Analytics',
      searchControl: 'Genuis Search Control',
      comparator: 'Comparateur Multi-Sources',
      innovations: 'Suite SEO & GEO',
      competitors: 'Sites Concurrents',
      surveillance: 'Veille & Injection',
      smartLinks: 'Liens & Réseaux',
      audit: 'Audit, Crawler & War Room',
      keywords: 'Genuis Keyword & SERP',
      media: 'Studio & Médias',
      intelligence: 'Copilot, Veille & Recovery',
      specialty: 'Solutions par Activité',
      siteToolkit: 'Kit Web & Pages Auto',
      integrations: 'WordPress & Connecteurs',
      explorer: 'Mes fiches Explorer',
      pricing: 'Prix & Facturation',
      admin: 'Paiements, Coûts & Admin',
      adminHome: 'Vue globale Admin',
      adminUsers: 'Utilisateurs & Agences',
      adminSites: 'Tous les sites',
      adminSmartLinks: 'Liens courts & QR',
      adminBilling: 'Forfaits & Paiements',
      adminIdentity: 'Identité & Logos',
      adminPages: 'Pages légales & À propos',
      adminExtensions: 'Plugins & Extensions',
      adminSettings: 'Paramètres généraux',
      adminSupabase: 'Base de données & Sync',
      adminServers: 'Serveurs & Variables',
      adminSecurity: 'Sécurité & OTP',
      adminWarRoom: 'Genuis SEO War Room',
      adminConfig: 'Configuration',
      profile: 'Mon Profil',
      agencyHome: 'Vue globale Agence',
      agencyClients: 'Gestion des clients',
      agencyBilling: 'Factures & Devis',
      agencyTeam: 'Équipe & Rôles',
      agencyBranding: 'Marque blanche & Tarifs',
      agencyProfile: 'Profil Agence',
    },
    mobileNav: {
      overview: 'Accueil',
      analytics: 'Analytics',
      searchControl: 'Search',
      innovations: 'SEO & GEO',
      more: 'Plus',
    },
    groups: {
      pilotage: 'Mesure & Visibilité',
      moteurs: 'Audit, SERP & SEO/GEO',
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
      speed: 'Vitesse serveur',
      indexed: 'Pages indexées',
      credits: 'Crédits Genuis',
      supabaseDisk: 'Espace de données',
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
    localNotice: 'Local workspace active · Your data is safely saved',
    liveNotice: 'Secure cloud workspace synced in real time',
    nav: {
      overview: 'Overview',
      analytics: 'Genuis Analytics',
      searchControl: 'Genuis Search Control',
      comparator: 'Multi-Source Comparator',
      innovations: 'SEO & GEO Suite',
      competitors: 'Competitor Sites',
      surveillance: 'Watch & Injection',
      smartLinks: 'Smart Links & Social',
      audit: 'Audit, Crawler & War Room',
      keywords: 'Genuis Keyword & SERP',
      media: 'Studio & Media',
      intelligence: 'Copilot, Watch & Recovery',
      specialty: 'Business Toolkits',
      siteToolkit: 'Web Kit & Auto Pages',
      integrations: 'WordPress & Connectors',
      explorer: 'My Explorer Profiles',
      pricing: 'Pricing & Billing',
      admin: 'Payments, Costs & Admin',
      adminHome: 'Admin Overview',
      adminUsers: 'Users & Agencies',
      adminSites: 'All Sites',
      adminSmartLinks: 'Smart Links & QR',
      adminBilling: 'Plans & Billing',
      adminIdentity: 'Identity & Logos',
      adminPages: 'Legal & About Pages',
      adminExtensions: 'Plugins & Extensions',
      adminSettings: 'General Settings',
      adminSupabase: 'Database & Sync',
      adminServers: 'Servers & Env Vars',
      adminSecurity: 'Security & OTP',
      adminWarRoom: 'Genuis SEO War Room',
      adminConfig: 'Configuration',
      profile: 'My Profile',
      agencyHome: 'Agency Overview',
      agencyClients: 'Client Management',
      agencyBilling: 'Invoices & Quotes',
      agencyTeam: 'Team & Roles',
      agencyBranding: 'White-label & Pricing',
      agencyProfile: 'Agency Profile',
    },
    mobileNav: {
      overview: 'Home',
      analytics: 'Analytics',
      searchControl: 'Search',
      innovations: 'SEO & GEO',
      more: 'More',
    },
    groups: {
      pilotage: 'Measurement & Search',
      moteurs: 'Audit, SERP & SEO/GEO',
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
      speed: 'Server speed',
      indexed: 'Indexed Pages',
      credits: 'Genuis Credits',
      supabaseDisk: 'Data Storage',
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
