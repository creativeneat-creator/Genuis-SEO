import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronRight,
  Clock,
  Compass,
  Eye,
  Filter,
  Globe,
  MapPin,
  MessageSquare,
  Monitor,
  RotateCcw,
  Search,
  Shield,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Target,
  TrendingUp,
  Users,
  Zap,
} from 'lucide-react';
import type { GeoDetailedTrafficNode, Lang } from '../../../../shared/types';

interface GeoWorldMapProps {
  lang: Lang;
  period: string;
}

// Projection équirectangulaire standard SVG (1000 x 500)
function projectCoordinates(lat: number, lng: number, width = 1000, height = 500) {
  const x = ((lng + 180) / 360) * width;
  const y = ((90 - lat) / 180) * height;
  return { x: Math.round(x), y: Math.round(y) };
}

// Données enrichies complètes avec drilldown Pays -> Ville -> Quartier
export const MOCK_GEO_NODES: GeoDetailedTrafficNode[] = [
  {
    id: 'geo-bj-cot-haie-vive',
    continent: 'Afrique',
    country: 'Bénin',
    countryCode: 'BJ',
    city: 'Cotonou',
    district: 'Haie Vive / Les Cocotiers',
    lat: 6.3533,
    lng: 2.3984,
    impressionsCount: 28450,
    rawVisitsCount: 3890,
    realHumanVisitsCount: 3510,
    botsCount: 260,
    blockedTrafficCount: 120,
    repeatVisitorsCount: 1420,
    repeatRatePct: 40.5,
    realBounceRatePct: 22.4,
    avgDwellTimeSec: 168,
    quickExitReasons: [
      { reason: 'Temps < 4s (Désaccord d’intention avec la requête)', sharePct: 52, count: 410 },
      { reason: 'Vitesse de chargement 3G/4G lente (LCP > 3.4s)', sharePct: 31, count: 245 },
      { reason: 'Session fermée après lecture de contact rapide', sharePct: 17, count: 134 },
    ],
    demographics: {
      ageGroups: [
        { range: '18-24', pct: 28 },
        { range: '25-34', pct: 46 },
        { range: '35-44', pct: 18 },
        { range: '45-54', pct: 6 },
        { range: '55+', pct: 2 },
      ],
      topLanguages: ['Français (94%)', 'Anglais (6%)'],
      deviceBreakdown: { mobilePct: 78, desktopPct: 19, tabletPct: 3 },
    },
    goalsAchieved: {
      whatsappLeads: 246,
      quoteRequests: 84,
      ecommerceSales: 32,
      totalValueUsd: 18650,
    },
    topVisitedPages: [
      { path: '/services/referencement-local', visits: 1420, convRatePct: 9.8 },
      { path: '/tarifs', visits: 980, convRatePct: 14.2 },
      { path: '/blog/optimiser-fiche-google-business', visits: 640, convRatePct: 4.1 },
    ],
  },
  {
    id: 'geo-bj-cot-ganhi',
    continent: 'Afrique',
    country: 'Bénin',
    countryCode: 'BJ',
    city: 'Cotonou',
    district: 'Ganhi / Quartier Commercial',
    lat: 6.365,
    lng: 2.4333,
    impressionsCount: 19200,
    rawVisitsCount: 2450,
    realHumanVisitsCount: 2210,
    botsCount: 180,
    blockedTrafficCount: 60,
    repeatVisitorsCount: 920,
    repeatRatePct: 41.6,
    realBounceRatePct: 24.8,
    avgDwellTimeSec: 142,
    quickExitReasons: [
      { reason: 'Consultation rapide adresse/téléphone', sharePct: 62, count: 295 },
      { reason: 'Vitesse mobile ralentie', sharePct: 26, count: 124 },
      { reason: 'Page produit en rupture', sharePct: 12, count: 57 },
    ],
    demographics: {
      ageGroups: [
        { range: '18-24', pct: 22 },
        { range: '25-34', pct: 51 },
        { range: '35-44', pct: 21 },
        { range: '45-54', pct: 5 },
        { range: '55+', pct: 1 },
      ],
      topLanguages: ['Français (96%)', 'Yoruba/Fon (4%)'],
      deviceBreakdown: { mobilePct: 82, desktopPct: 16, tabletPct: 2 },
    },
    goalsAchieved: {
      whatsappLeads: 189,
      quoteRequests: 52,
      ecommerceSales: 18,
      totalValueUsd: 9400,
    },
    topVisitedPages: [
      { path: '/contact', visits: 810, convRatePct: 18.5 },
      { path: '/services/agence-seo-cotonou', visits: 690, convRatePct: 11.2 },
      { path: '/tarifs', visits: 520, convRatePct: 8.4 },
    ],
  },
  {
    id: 'geo-ci-abj-plateau',
    continent: 'Afrique',
    country: 'Côte d’Ivoire',
    countryCode: 'CI',
    city: 'Abidjan',
    district: 'Le Plateau (Centre des Affaires)',
    lat: 5.3242,
    lng: -4.0194,
    impressionsCount: 54200,
    rawVisitsCount: 6840,
    realHumanVisitsCount: 6280,
    botsCount: 410,
    blockedTrafficCount: 150,
    repeatVisitorsCount: 2890,
    repeatRatePct: 46.0,
    realBounceRatePct: 21.0,
    avgDwellTimeSec: 215,
    quickExitReasons: [
      { reason: 'Temps < 4s (Navigation d’exploration rapide)', sharePct: 48, count: 480 },
      { reason: 'LCP bureau moyen (1.9s)', sharePct: 28, count: 280 },
      { reason: 'Recherche interne infructueuse', sharePct: 24, count: 240 },
    ],
    demographics: {
      ageGroups: [
        { range: '18-24', pct: 16 },
        { range: '25-34', pct: 49 },
        { range: '35-44', pct: 25 },
        { range: '45-54', pct: 8 },
        { range: '55+', pct: 2 },
      ],
      topLanguages: ['Français (95%)', 'Anglais (5%)'],
      deviceBreakdown: { mobilePct: 58, desktopPct: 39, tabletPct: 3 },
    },
    goalsAchieved: {
      whatsappLeads: 412,
      quoteRequests: 194,
      ecommerceSales: 78,
      totalValueUsd: 42300,
    },
    topVisitedPages: [
      { path: '/solutions/entreprises-saas', visits: 2450, convRatePct: 12.4 },
      { path: '/tarifs', visits: 1820, convRatePct: 16.1 },
      { path: '/audit-express-gratuit', visits: 1390, convRatePct: 21.0 },
    ],
  },
  {
    id: 'geo-ci-abj-cocody',
    continent: 'Afrique',
    country: 'Côte d’Ivoire',
    countryCode: 'CI',
    city: 'Abidjan',
    district: 'Cocody (Angré / Riviera)',
    lat: 5.3599,
    lng: -3.987,
    impressionsCount: 38100,
    rawVisitsCount: 4720,
    realHumanVisitsCount: 4350,
    botsCount: 260,
    blockedTrafficCount: 110,
    repeatVisitorsCount: 1840,
    repeatRatePct: 42.3,
    realBounceRatePct: 23.5,
    avgDwellTimeSec: 182,
    quickExitReasons: [
      { reason: 'Consultation rapide sur mobile', sharePct: 58, count: 420 },
      { reason: 'Interruption réseau mobile', sharePct: 27, count: 195 },
      { reason: 'Sortie vers WhatsApp', sharePct: 15, count: 108 },
    ],
    demographics: {
      ageGroups: [
        { range: '18-24', pct: 24 },
        { range: '25-34', pct: 47 },
        { range: '35-44', pct: 20 },
        { range: '45-54', pct: 7 },
        { range: '55+', pct: 2 },
      ],
      topLanguages: ['Français (98%)', 'Autres (2%)'],
      deviceBreakdown: { mobilePct: 84, desktopPct: 14, tabletPct: 2 },
    },
    goalsAchieved: {
      whatsappLeads: 310,
      quoteRequests: 98,
      ecommerceSales: 45,
      totalValueUsd: 22800,
    },
    topVisitedPages: [
      { path: '/solutions/e-commerce-seo', visits: 1680, convRatePct: 10.4 },
      { path: '/plugin-wordpress', visits: 1210, convRatePct: 15.2 },
      { path: '/contact', visits: 890, convRatePct: 19.3 },
    ],
  },
  {
    id: 'geo-sn-dak-almadies',
    continent: 'Afrique',
    country: 'Sénégal',
    countryCode: 'SN',
    city: 'Dakar',
    district: 'Almadies / Ngor',
    lat: 14.7431,
    lng: -17.518,
    impressionsCount: 31200,
    rawVisitsCount: 3950,
    realHumanVisitsCount: 3620,
    botsCount: 220,
    blockedTrafficCount: 110,
    repeatVisitorsCount: 1560,
    repeatRatePct: 43.1,
    realBounceRatePct: 22.0,
    avgDwellTimeSec: 190,
    quickExitReasons: [
      { reason: 'Temps court sur article de blog', sharePct: 54, count: 320 },
      { reason: 'Connexion mobile variable', sharePct: 30, count: 178 },
      { reason: 'Devis initié directement par WhatsApp', sharePct: 16, count: 95 },
    ],
    demographics: {
      ageGroups: [
        { range: '18-24', pct: 21 },
        { range: '25-34', pct: 50 },
        { range: '35-44', pct: 21 },
        { range: '45-54', pct: 6 },
        { range: '55+', pct: 2 },
      ],
      topLanguages: ['Français (92%)', 'Wolof/Anglais (8%)'],
      deviceBreakdown: { mobilePct: 76, desktopPct: 21, tabletPct: 3 },
    },
    goalsAchieved: {
      whatsappLeads: 265,
      quoteRequests: 112,
      ecommerceSales: 38,
      totalValueUsd: 24100,
    },
    topVisitedPages: [
      { path: '/solutions/agence-seo-dakar', visits: 1380, convRatePct: 13.5 },
      { path: '/tarifs', visits: 1050, convRatePct: 15.8 },
      { path: '/etudes-de-cas', visits: 720, convRatePct: 8.2 },
    ],
  },
  {
    id: 'geo-fr-par-elysees',
    continent: 'Europe',
    country: 'France',
    countryCode: 'FR',
    city: 'Paris',
    district: 'Paris 8e - Champs-Élysées / Madeleine',
    lat: 48.8722,
    lng: 2.3126,
    impressionsCount: 94800,
    rawVisitsCount: 11240,
    realHumanVisitsCount: 10420,
    botsCount: 560,
    blockedTrafficCount: 260,
    repeatVisitorsCount: 4820,
    repeatRatePct: 46.3,
    realBounceRatePct: 18.2,
    avgDwellTimeSec: 245,
    quickExitReasons: [
      { reason: 'Consultation technique ciblée (<4s)', sharePct: 50, count: 620 },
      { reason: 'Bloqueur d’extension navigateur uBlock/Brave', sharePct: 32, count: 395 },
      { reason: 'Navigation multi-onglets', sharePct: 18, count: 222 },
    ],
    demographics: {
      ageGroups: [
        { range: '18-24', pct: 14 },
        { range: '25-34', pct: 44 },
        { range: '35-44', pct: 28 },
        { range: '45-54', pct: 11 },
        { range: '55+', pct: 3 },
      ],
      topLanguages: ['Français (91%)', 'Anglais (9%)'],
      deviceBreakdown: { mobilePct: 46, desktopPct: 51, tabletPct: 3 },
    },
    goalsAchieved: {
      whatsappLeads: 340,
      quoteRequests: 480,
      ecommerceSales: 165,
      totalValueUsd: 89400,
    },
    topVisitedPages: [
      { path: '/tarifs', visits: 3950, convRatePct: 18.2 },
      { path: '/plugin-wordpress', visits: 3120, convRatePct: 22.4 },
      { path: '/solutions/comparateur-ga4-gsc', visits: 2410, convRatePct: 14.8 },
    ],
  },
  {
    id: 'geo-fr-par-bastille',
    continent: 'Europe',
    country: 'France',
    countryCode: 'FR',
    city: 'Paris',
    district: 'Paris 11e - Bastille / République',
    lat: 48.8532,
    lng: 2.3698,
    impressionsCount: 68500,
    rawVisitsCount: 7890,
    realHumanVisitsCount: 7350,
    botsCount: 380,
    blockedTrafficCount: 160,
    repeatVisitorsCount: 3240,
    repeatRatePct: 44.1,
    realBounceRatePct: 19.8,
    avgDwellTimeSec: 220,
    quickExitReasons: [
      { reason: 'Lecture rapide API docs', sharePct: 58, count: 480 },
      { reason: 'Redirection vers GitHub/Packagist', sharePct: 26, count: 215 },
      { reason: 'Sortie sans clic', sharePct: 16, count: 132 },
    ],
    demographics: {
      ageGroups: [
        { range: '18-24', pct: 22 },
        { range: '25-34', pct: 54 },
        { range: '35-44', pct: 18 },
        { range: '45-54', pct: 5 },
        { range: '55+', pct: 1 },
      ],
      topLanguages: ['Français (89%)', 'Anglais (11%)'],
      deviceBreakdown: { mobilePct: 49, desktopPct: 48, tabletPct: 3 },
    },
    goalsAchieved: {
      whatsappLeads: 180,
      quoteRequests: 320,
      ecommerceSales: 110,
      totalValueUsd: 54200,
    },
    topVisitedPages: [
      { path: '/docs/api-openapi', visits: 2780, convRatePct: 15.6 },
      { path: '/plugin-wordpress', visits: 2210, convRatePct: 19.8 },
      { path: '/tarifs', visits: 1640, convRatePct: 17.2 },
    ],
  },
  {
    id: 'geo-fr-lyo-presquile',
    continent: 'Europe',
    country: 'France',
    countryCode: 'FR',
    city: 'Lyon',
    district: 'Presqu’île / Cordeliers',
    lat: 45.764,
    lng: 4.8357,
    impressionsCount: 42100,
    rawVisitsCount: 4890,
    realHumanVisitsCount: 4540,
    botsCount: 240,
    blockedTrafficCount: 110,
    repeatVisitorsCount: 2010,
    repeatRatePct: 44.3,
    realBounceRatePct: 20.4,
    avgDwellTimeSec: 210,
    quickExitReasons: [
      { reason: 'Recherche rapide d’audit gratuit', sharePct: 60, count: 340 },
      { reason: 'Fermeture après consultation grille tarifaire', sharePct: 25, count: 142 },
      { reason: 'Vitesse mobile 4G variable', sharePct: 15, count: 85 },
    ],
    demographics: {
      ageGroups: [
        { range: '18-24', pct: 18 },
        { range: '25-34', pct: 48 },
        { range: '35-44', pct: 24 },
        { range: '45-54', pct: 8 },
        { range: '55+', pct: 2 },
      ],
      topLanguages: ['Français (95%)', 'Anglais (5%)'],
      deviceBreakdown: { mobilePct: 52, desktopPct: 45, tabletPct: 3 },
    },
    goalsAchieved: {
      whatsappLeads: 120,
      quoteRequests: 195,
      ecommerceSales: 64,
      totalValueUsd: 31800,
    },
    topVisitedPages: [
      { path: '/solutions/agence-seo-lyon', visits: 1690, convRatePct: 14.1 },
      { path: '/tarifs', visits: 1350, convRatePct: 16.4 },
      { path: '/audit-express-gratuit', visits: 1120, convRatePct: 24.0 },
    ],
  },
  {
    id: 'geo-ca-mtl-villemarie',
    continent: 'Amériques',
    country: 'Canada',
    countryCode: 'CA',
    city: 'Montréal',
    district: 'Ville-Marie / Vieux-Port',
    lat: 45.5017,
    lng: -73.5673,
    impressionsCount: 61400,
    rawVisitsCount: 7120,
    realHumanVisitsCount: 6620,
    botsCount: 360,
    blockedTrafficCount: 140,
    repeatVisitorsCount: 2940,
    repeatRatePct: 44.4,
    realBounceRatePct: 19.5,
    avgDwellTimeSec: 232,
    quickExitReasons: [
      { reason: 'Temps < 4s (Comparaison rapide de fonctionnalités)', sharePct: 55, count: 410 },
      { reason: 'Bloqueur Safari iOS / Firefox', sharePct: 28, count: 209 },
      { reason: 'Sortie après consultation de la documentation', sharePct: 17, count: 127 },
    ],
    demographics: {
      ageGroups: [
        { range: '18-24', pct: 16 },
        { range: '25-34', pct: 47 },
        { range: '35-44', pct: 26 },
        { range: '45-54', pct: 9 },
        { range: '55+', pct: 2 },
      ],
      topLanguages: ['Français (74%)', 'Anglais (26%)'],
      deviceBreakdown: { mobilePct: 51, desktopPct: 46, tabletPct: 3 },
    },
    goalsAchieved: {
      whatsappLeads: 140,
      quoteRequests: 280,
      ecommerceSales: 94,
      totalValueUsd: 61200,
    },
    topVisitedPages: [
      { path: '/solutions/ecommerce-shopify-woocommerce', visits: 2480, convRatePct: 15.2 },
      { path: '/tarifs', visits: 1940, convRatePct: 17.5 },
      { path: '/plugin-wordpress', visits: 1520, convRatePct: 21.0 },
    ],
  },
  {
    id: 'geo-be-bru-ixelles',
    continent: 'Europe',
    country: 'Belgique',
    countryCode: 'BE',
    city: 'Bruxelles',
    district: 'Ixelles / Quartier Européen',
    lat: 50.8333,
    lng: 4.3667,
    impressionsCount: 37900,
    rawVisitsCount: 4320,
    realHumanVisitsCount: 4010,
    botsCount: 210,
    blockedTrafficCount: 100,
    repeatVisitorsCount: 1810,
    repeatRatePct: 45.1,
    realBounceRatePct: 20.8,
    avgDwellTimeSec: 218,
    quickExitReasons: [
      { reason: 'Consultation rapide conformité RGPD', sharePct: 52, count: 280 },
      { reason: 'Vérification absence de cookies tiers', sharePct: 31, count: 167 },
      { reason: 'Sortie après audit express', sharePct: 17, count: 91 },
    ],
    demographics: {
      ageGroups: [
        { range: '18-24', pct: 15 },
        { range: '25-34', pct: 46 },
        { range: '35-44', pct: 27 },
        { range: '45-54', pct: 10 },
        { range: '55+', pct: 2 },
      ],
      topLanguages: ['Français (78%)', 'Néerlandais (14%)', 'Anglais (8%)'],
      deviceBreakdown: { mobilePct: 48, desktopPct: 49, tabletPct: 3 },
    },
    goalsAchieved: {
      whatsappLeads: 95,
      quoteRequests: 165,
      ecommerceSales: 52,
      totalValueUsd: 28900,
    },
    topVisitedPages: [
      { path: '/solutions/analytics-rgpd-cookieless', visits: 1780, convRatePct: 17.8 },
      { path: '/tarifs', visits: 1240, convRatePct: 16.2 },
      { path: '/audit-express-gratuit', visits: 910, convRatePct: 23.5 },
    ],
  },
  {
    id: 'geo-ch-gva-eauxvives',
    continent: 'Europe',
    country: 'Suisse',
    countryCode: 'CH',
    city: 'Genève',
    district: 'Eaux-Vives / Rive',
    lat: 46.2044,
    lng: 6.1432,
    impressionsCount: 29800,
    rawVisitsCount: 3410,
    realHumanVisitsCount: 3180,
    botsCount: 160,
    blockedTrafficCount: 70,
    repeatVisitorsCount: 1480,
    repeatRatePct: 46.5,
    realBounceRatePct: 18.0,
    avgDwellTimeSec: 254,
    quickExitReasons: [
      { reason: 'Lecture rapide des garanties souveraines', sharePct: 58, count: 210 },
      { reason: 'Sortie vers contact enterprise', sharePct: 26, count: 94 },
      { reason: 'Comparaison avec solutions locales', sharePct: 16, count: 58 },
    ],
    demographics: {
      ageGroups: [
        { range: '18-24', pct: 12 },
        { range: '25-34', pct: 42 },
        { range: '35-44', pct: 31 },
        { range: '45-54', pct: 12 },
        { range: '55+', pct: 3 },
      ],
      topLanguages: ['Français (84%)', 'Anglais (12%)', 'Allemand (4%)'],
      deviceBreakdown: { mobilePct: 42, desktopPct: 55, tabletPct: 3 },
    },
    goalsAchieved: {
      whatsappLeads: 65,
      quoteRequests: 182,
      ecommerceSales: 41,
      totalValueUsd: 48500,
    },
    topVisitedPages: [
      { path: '/solutions/agence-seo-suisse', visits: 1340, convRatePct: 19.4 },
      { path: '/tarifs', visits: 980, convRatePct: 18.2 },
      { path: '/contact', visits: 640, convRatePct: 26.5 },
    ],
  },
  {
    id: 'geo-us-nyc-manhattan',
    continent: 'Amériques',
    country: 'États-Unis',
    countryCode: 'US',
    city: 'New York',
    district: 'Manhattan - Midtown / Flatiron',
    lat: 40.7128,
    lng: -74.006,
    impressionsCount: 88500,
    rawVisitsCount: 10150,
    realHumanVisitsCount: 9280,
    botsCount: 620,
    blockedTrafficCount: 250,
    repeatVisitorsCount: 4110,
    repeatRatePct: 44.3,
    realBounceRatePct: 19.1,
    avgDwellTimeSec: 238,
    quickExitReasons: [
      { reason: 'Inspection de l’API / documentation technique', sharePct: 62, count: 680 },
      { reason: 'Rebond rapide suite à recherche francophone', sharePct: 24, count: 263 },
      { reason: 'Fermeture après export OpenAPI', sharePct: 14, count: 153 },
    ],
    demographics: {
      ageGroups: [
        { range: '18-24', pct: 18 },
        { range: '25-34', pct: 52 },
        { range: '35-44', pct: 22 },
        { range: '45-54', pct: 7 },
        { range: '55+', pct: 1 },
      ],
      topLanguages: ['Anglais (82%)', 'Français (14%)', 'Espagnol (4%)'],
      deviceBreakdown: { mobilePct: 44, desktopPct: 53, tabletPct: 3 },
    },
    goalsAchieved: {
      whatsappLeads: 120,
      quoteRequests: 310,
      ecommerceSales: 135,
      totalValueUsd: 78200,
    },
    topVisitedPages: [
      { path: '/docs/api-openapi', visits: 4120, convRatePct: 16.4 },
      { path: '/plugin-wordpress', visits: 2890, convRatePct: 18.2 },
      { path: '/tarifs', visits: 1780, convRatePct: 15.0 },
    ],
  },
];

export const GeoWorldMap: React.FC<GeoWorldMapProps> = ({ lang, period }) => {
  const [selectedContinent, setSelectedContinent] = useState<string>('all');
  const [trafficFilter, setTrafficFilter] = useState<'all' | 'real_humans' | 'bots' | 'blocked'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedNodeId, setSelectedNodeId] = useState<string>(MOCK_GEO_NODES[0].id);

  // Filtrage des nœuds géographiques
  const filteredNodes = useMemo(() => {
    return MOCK_GEO_NODES.filter((node) => {
      const matchContinent = selectedContinent === 'all' || node.continent === selectedContinent;
      const matchSearch =
        searchTerm.trim() === '' ||
        node.country.toLowerCase().includes(searchTerm.toLowerCase()) ||
        node.city.toLowerCase().includes(searchTerm.toLowerCase()) ||
        node.district.toLowerCase().includes(searchTerm.toLowerCase()) ||
        node.countryCode.toLowerCase().includes(searchTerm.toLowerCase());
      return matchContinent && matchSearch;
    });
  }, [selectedContinent, searchTerm]);

  // Nœud actuellement sélectionné pour l'inspection
  const activeNode = useMemo(() => {
    return MOCK_GEO_NODES.find((n) => n.id === selectedNodeId) || filteredNodes[0] || MOCK_GEO_NODES[0];
  }, [selectedNodeId, filteredNodes]);

  // Agrégats globaux de la sélection
  const aggregated = useMemo(() => {
    return filteredNodes.reduce(
      (acc, n) => ({
        impressions: acc.impressions + n.impressionsCount,
        rawVisits: acc.rawVisits + n.rawVisitsCount,
        realHumans: acc.realHumans + n.realHumanVisitsCount,
        bots: acc.bots + n.botsCount,
        blocked: acc.blocked + n.blockedTrafficCount,
        repeats: acc.repeats + n.repeatVisitorsCount,
        totalSalesUsd: acc.totalSalesUsd + n.goalsAchieved.totalValueUsd,
      }),
      {
        impressions: 0,
        rawVisits: 0,
        realHumans: 0,
        bots: 0,
        blocked: 0,
        repeats: 0,
        totalSalesUsd: 0,
      }
    );
  }, [filteredNodes]);

  return (
    <div className="space-y-6">
      {/* Barre de contrôles et filtres de la carte */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono text-teal-700 dark:text-teal-400">
              <Compass className="w-3.5 h-3.5" />
              <span>Télémétrie Géo Haute Définition</span>
              <span>·</span>
              <span>Drilldown Quartiers & Arrondissements</span>
            </div>
            <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white mt-1 flex items-center gap-2">
              <Globe className="w-5 h-5 text-teal-600 dark:text-teal-400" />
              Carte Mondiale du Trafic Animée & Décomposition Quartier
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Visualisation vectorielle en direct des flux de trafic : humains vérifiés, bots identifiés, bloqueurs de publicité et conversions locales.
            </p>
          </div>

          {/* Filtres de continent et recherche */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder={lang === 'fr' ? 'Rechercher pays, ville, quartier...' : 'Search country, city, district...'}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500 w-56"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl">
              {[
                { id: 'all', label: 'Monde' },
                { id: 'Afrique', label: 'Afrique' },
                { id: 'Europe', label: 'Europe' },
                { id: 'Amériques', label: 'Amériques' },
              ].map((c) => (
                <button
                  key={c.id}
                  onClick={() => setSelectedContinent(c.id)}
                  className={`px-3 py-1 text-xs font-medium rounded-lg transition-colors ${
                    selectedContinent === c.id
                      ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 shadow-sm font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 4 Boutons de filtres de flux (Humains vs Bots vs Bloqué) */}
        <div className="flex flex-wrap items-center gap-2 mt-4 pt-4 border-t border-slate-100 dark:border-slate-800/80">
          <span className="text-xs text-slate-500 font-medium mr-1 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" /> Flux affiché :
          </span>
          {[
            { id: 'all', label: 'Tous les flux combinés', count: aggregated.rawVisits, color: 'border-slate-300 dark:border-slate-700' },
            { id: 'real_humans', label: 'Humains vérifiés (réels)', count: aggregated.realHumans, color: 'border-teal-500 text-teal-700 dark:text-teal-400' },
            { id: 'bots', label: 'Bots & Crawlers (IA + Moteurs)', count: aggregated.bots, color: 'border-purple-500 text-purple-700 dark:text-purple-400' },
            { id: 'blocked', label: 'Trafic bloqué (AdBlock / Shield)', count: aggregated.blocked, color: 'border-amber-500 text-amber-700 dark:text-amber-400' },
          ].map((flt) => (
            <button
              key={flt.id}
              onClick={() => setTrafficFilter(flt.id as typeof trafficFilter)}
              className={`px-3 py-1.5 text-xs font-mono rounded-xl border transition-all ${
                trafficFilter === flt.id
                  ? 'bg-teal-50 dark:bg-teal-950/40 border-teal-500 text-teal-800 dark:text-teal-300 font-semibold shadow-sm'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300'
              }`}
            >
              <span>{flt.label} : </span>
              <span className="tabular-nums font-bold">{flt.count.toLocaleString()}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Carte SVG Interactive et Animée */}
      <div className="relative rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#0B1220] overflow-hidden shadow-inner">
        {/* Grille de coordonnées stylisée */}
        <div className="absolute inset-0 opacity-15 pointer-events-none bg-[radial-gradient(#14B8A6_1px,transparent_1px)] [background-size:24px_24px]" />

        {/* Header HUD de la carte */}
        <div className="absolute top-4 left-4 z-10 flex items-center gap-3 bg-slate-900/80 backdrop-blur-md px-3.5 py-2 rounded-xl border border-slate-800 text-xs font-mono text-slate-300">
          <div className="flex items-center gap-1.5 text-teal-400">
            <span className="w-2 h-2 rounded-full bg-teal-400 animate-ping inline-block" />
            <span className="font-semibold">RADAR GÉO ACTIF</span>
          </div>
          <span>·</span>
          <span>{filteredNodes.length} nœuds haute résolution</span>
          <span>·</span>
          <span>Période : {period}</span>
        </div>

        {/* Canevas SVG pour la projection mondiale */}
        <div className="w-full aspect-[2/1] min-h-[380px] max-h-[520px] p-4 flex items-center justify-center">
          <svg
            viewBox="0 0 1000 500"
            className="w-full h-full select-none"
            style={{ filter: 'drop-shadow(0 4px 12px rgba(0,0,0,0.5))' }}
          >
            {/* Lignes équatoriales et méridiennes discrètes */}
            <line x1="0" y1="250" x2="1000" y2="250" stroke="#1E293B" strokeWidth="1" strokeDasharray="4 4" />
            <line x1="500" y1="0" x2="500" y2="500" stroke="#1E293B" strokeWidth="1" strokeDasharray="4 4" />

            {/* Grille cartographique géodésique (Méridiens et Parallèles) */}
            <g stroke="#1A273F" strokeWidth="0.75" strokeDasharray="3 3" opacity="0.6">
              {/* Parallèles : 60°N, 30°N, Équateur 0°, 30°S, 60°S */}
              <line x1="0" y1="83" x2="1000" y2="83" />
              <line x1="0" y1="166" x2="1000" y2="166" />
              <line x1="0" y1="250" x2="1000" y2="250" stroke="#253552" strokeWidth="1.2" strokeDasharray="none" />
              <line x1="0" y1="333" x2="1000" y2="333" />
              <line x1="0" y1="416" x2="1000" y2="416" />

              {/* Méridiens : 120°O, 60°O, 0° Greenwich, 60°E, 120°E */}
              <line x1="166" y1="0" x2="166" y2="500" />
              <line x1="333" y1="0" x2="333" y2="500" />
              <line x1="500" y1="0" x2="500" y2="500" stroke="#253552" strokeWidth="1.2" strokeDasharray="none" />
              <line x1="666" y1="0" x2="666" y2="500" />
              <line x1="833" y1="0" x2="833" y2="500" />
            </g>

            {/* Tracés Vectoriels des Continents et Terres Émergées */}
            <g fill="#132035" stroke="#263B5D" strokeWidth="1.2" strokeLinejoin="round">
              {/* Groenland */}
              <path d="M330,35 Q375,30 405,55 L380,95 Q340,90 330,35 Z" />

              {/* Amérique du Nord (Canada, USA, Mexique, Alaska, Amérique Centrale) */}
              <path d="M70,65 Q115,45 190,50 L260,65 Q310,95 290,140 L275,175 Q285,195 275,225 L245,235 Q225,245 205,235 L170,215 Q135,210 105,160 L65,110 Q55,80 70,65 Z" />
              {/* Péninsule Floride & Caraïbes */}
              <path d="M265,185 Q278,190 278,212 L268,220 Z" />
              <path d="M285,225 Q305,230 300,240 Z" />

              {/* Amérique du Sud (Colombie, Brésil, Pérou, Chili, Argentine, Patagonie) */}
              <path d="M225,250 Q275,240 325,268 L362,315 Q375,365 335,425 L292,475 Q272,482 262,450 L252,370 Q228,295 225,250 Z" />

              {/* Europe (Scandinavie, Îles Britanniques, France, Ibérie, Italie, Balkans, Europe de l'Est) */}
              <path d="M475,65 Q505,50 535,68 L555,85 Q575,100 565,120 L545,135 Q530,145 515,135 L488,140 Q468,150 452,162 L432,168 Q418,150 428,128 L448,108 Z" />
              {/* Îles Britanniques */}
              <path d="M440,95 Q455,90 458,115 L445,130 Q435,120 440,95 Z" />
              {/* Péninsule Ibérique */}
              <path d="M430,165 Q455,162 458,188 L432,192 Z" />
              {/* Péninsule Italienne */}
              <path d="M495,145 Q508,155 512,185 L502,190 Z" />

              {/* Afrique (Maghreb, Sahel, Golfe de Guinée, Corne, Afrique Australe, Madagascar) */}
              <path d="M438,195 Q485,185 558,190 L592,225 Q612,265 590,315 L548,395 Q518,445 495,432 L468,382 Q428,312 418,242 L428,205 Z" />
              {/* Golfe de Guinée (Bénin, Côte d'Ivoire, Nigeria) */}
              <path d="M448,260 Q495,258 525,270 L515,295 Q475,285 448,260 Z" fill="#182C48" stroke="#33507A" />
              {/* Madagascar */}
              <path d="M592,342 Q608,332 612,365 L600,405 Q585,415 585,382 Z" />

              {/* Asie (Moyen-Orient, Inde, Asie Centrale, Chine, Sibérie, Asie du Sud-Est) */}
              <path d="M572,75 Q685,55 845,70 L895,105 Q925,155 885,205 L825,255 Q765,275 725,245 L685,225 Q635,255 615,225 L582,175 Z" />
              {/* Péninsule Arabique */}
              <path d="M575,195 Q620,195 628,240 L595,255 Z" />
              {/* Sous-continent Indien */}
              <path d="M662,208 Q708,228 698,288 L655,258 Z" />
              {/* Japon & Archipel */}
              <path d="M885,138 Q905,128 908,168 L892,198 Z" />
              {/* Indonésie & Philippines */}
              <path d="M785,275 Q845,280 835,305 L775,295 Z" />

              {/* Australie & Océanie (Australie, Tasmanie, Nouvelle-Zélande) */}
              <path d="M778,322 Q858,302 892,342 L882,412 Q828,442 778,422 L758,372 Z" />
              <path d="M828,435 Q842,435 842,448 L830,452 Z" />
              {/* Nouvelle-Zélande */}
              <path d="M912,408 Q928,398 932,438 L918,462 Z" />
            </g>

            {/* Frontières et Accents Nationaux Délicats */}
            <g stroke="#375582" strokeWidth="0.8" strokeDasharray="2 2" fill="none" opacity="0.8">
              {/* Frontière Afrique de l'Ouest (Bénin / Côte d'Ivoire / Sénégal) */}
              <line x1="438" y1="210" x2="465" y2="260" />
              <line x1="465" y1="260" x2="505" y2="265" />
              {/* Frontières Europe (France / Belgique / Suisse) */}
              <line x1="460" y1="130" x2="480" y2="155" />
              <line x1="480" y1="155" x2="505" y2="148" />
              {/* Frontière Canada / USA */}
              <line x1="120" y1="130" x2="270" y2="130" />
            </g>

            {/* Tracé des nœuds et des pulsations animées */}
            {filteredNodes.map((node) => {
              const { x, y } = projectCoordinates(node.lat, node.lng);
              const isSelected = activeNode.id === node.id;

              // Détermination de la taille du cercle et de la couleur selon le flux
              let circleRadius = 5;
              let pingColor = 'rgba(20, 184, 166, 0.4)';
              let coreColor = '#14B8A6';

              if (trafficFilter === 'bots') {
                circleRadius = Math.max(4, Math.min(10, Math.round(node.botsCount / 50)));
                pingColor = 'rgba(168, 85, 247, 0.4)';
                coreColor = '#A855F7';
              } else if (trafficFilter === 'blocked') {
                circleRadius = Math.max(4, Math.min(10, Math.round(node.blockedTrafficCount / 25)));
                pingColor = 'rgba(245, 158, 11, 0.4)';
                coreColor = '#F59E0B';
              } else {
                circleRadius = Math.max(5, Math.min(12, Math.round(node.realHumanVisitsCount / 700)));
              }

              return (
                <g
                  key={node.id}
                  className="cursor-pointer transition-transform hover:scale-125"
                  onClick={() => setSelectedNodeId(node.id)}
                >
                  {/* Anneau de pulsation radar animé */}
                  <circle
                    cx={x}
                    cy={y}
                    r={isSelected ? circleRadius + 10 : circleRadius + 5}
                    fill="none"
                    stroke={coreColor}
                    strokeWidth="1.5"
                    className="animate-ping"
                    style={{
                      transformOrigin: `${x}px ${y}px`,
                      animationDuration: isSelected ? '1.5s' : '3s',
                    }}
                  />

                  {/* Halo d'arrière-plan */}
                  <circle
                    cx={x}
                    cy={y}
                    r={isSelected ? circleRadius + 6 : circleRadius + 2}
                    fill={pingColor}
                  />

                  {/* Nœud central cliquable */}
                  <circle
                    cx={x}
                    cy={y}
                    r={circleRadius}
                    fill={isSelected ? '#FFFFFF' : coreColor}
                    stroke={isSelected ? coreColor : '#0B1220'}
                    strokeWidth="2"
                  />

                  {/* Label ville / quartier au survol ou sélection */}
                  {isSelected && (
                    <g transform={`translate(${x}, ${y - 14})`}>
                      <rect
                        x="-70"
                        y="-20"
                        width="140"
                        height="20"
                        rx="5"
                        fill="#0F172A"
                        stroke={coreColor}
                        strokeWidth="1"
                      />
                      <text
                        x="0"
                        y="-6"
                        fill="#FFFFFF"
                        fontSize="9"
                        fontWeight="bold"
                        textAnchor="middle"
                        fontFamily="monospace"
                      >
                        {node.city} · {node.countryCode}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Légende interactive au bas de la carte */}
        <div className="p-4 bg-slate-950/70 border-t border-slate-800/80 flex flex-wrap items-center justify-between text-xs font-mono text-slate-400 gap-3">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-teal-400 inline-block" />
              <span>Humains vérifiés ({aggregated.realHumans.toLocaleString()})</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-purple-400 inline-block" />
              <span>Bots & IA ({aggregated.bots.toLocaleString()})</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" />
              <span>Bloqué / AdBlock ({aggregated.blocked.toLocaleString()})</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span>Cliquez sur un repère pour ouvrir la fiche d’arrondissement détaillée</span>
          </div>
        </div>
      </div>

      {/* PANNEAU D'INSPECTION GÉOGRAPHIQUE HAUTE DÉFINITION */}
      {activeNode && (
        <div className="rounded-2xl border border-teal-500/30 dark:border-teal-500/20 bg-gradient-to-br from-white via-white to-teal-50/20 dark:from-[#0F1623] dark:via-[#0F1623] dark:to-teal-950/10 p-6 shadow-sm space-y-6">
          {/* Fil d'Ariane & En-tête de la zone */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono text-teal-700 dark:text-teal-400">
                <span>{activeNode.continent}</span>
                <ChevronRight className="w-3 h-3 text-slate-400" />
                <span>{activeNode.country} ({activeNode.countryCode})</span>
                <ChevronRight className="w-3 h-3 text-slate-400" />
                <span>{activeNode.city}</span>
                <ChevronRight className="w-3 h-3 text-slate-400" />
                <span className="font-bold text-slate-900 dark:text-white">{activeNode.district}</span>
              </div>
              <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white mt-1 flex items-center gap-2">
                <MapPin className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                {activeNode.district} — {activeNode.city}, {activeNode.country}
              </h3>
              <p className="text-xs text-slate-500 font-mono mt-0.5">
                Coordonnées GPS précises : lat {activeNode.lat.toFixed(4)}, lng {activeNode.lng.toFixed(4)} · Échantillon {period}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="px-3 py-1 bg-teal-100 dark:bg-teal-950/80 text-teal-800 dark:text-teal-300 font-mono text-xs rounded-xl border border-teal-300 dark:border-teal-800 font-semibold">
                Taux de Rebond Réel : {activeNode.realBounceRatePct}%
              </span>
              <span className="px-3 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-xs rounded-xl">
                Dwell Time : {activeNode.avgDwellTimeSec}s
              </span>
            </div>
          </div>

          {/* 6 Blocs de métriques clés pour ce quartier */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60">
              <span className="text-xs text-slate-500 font-medium flex items-center gap-1">
                <Eye className="w-3.5 h-3.5 text-slate-400" /> Impressions
              </span>
              <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {activeNode.impressionsCount.toLocaleString()}
              </div>
              <span className="text-[10px] text-slate-400">SERP & Liens</span>
            </div>

            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60">
              <span className="text-xs text-slate-500 font-medium flex items-center gap-1">
                <Zap className="w-3.5 h-3.5 text-slate-400" /> Visites Brutes
              </span>
              <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {activeNode.rawVisitsCount.toLocaleString()}
              </div>
              <span className="text-[10px] text-slate-400">Total hits reçus</span>
            </div>

            <div className="p-3.5 rounded-xl border border-teal-200 dark:border-teal-900/50 bg-teal-50/40 dark:bg-teal-950/20">
              <span className="text-xs text-teal-800 dark:text-teal-300 font-semibold flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" /> Visites Réelles
              </span>
              <div className="text-lg font-bold font-mono tabular-nums text-teal-700 dark:text-teal-300 mt-1">
                {activeNode.realHumanVisitsCount.toLocaleString()}
              </div>
              <span className="text-[10px] text-teal-600 dark:text-teal-400">Humains vérifiés</span>
            </div>

            <div className="p-3.5 rounded-xl border border-purple-200 dark:border-purple-900/50 bg-purple-50/40 dark:bg-purple-950/20">
              <span className="text-xs text-purple-800 dark:text-purple-300 font-medium flex items-center gap-1">
                <Bot className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" /> Bots & IA
              </span>
              <div className="text-lg font-bold font-mono tabular-nums text-purple-700 dark:text-purple-300 mt-1">
                {activeNode.botsCount.toLocaleString()}
              </div>
              <span className="text-[10px] text-purple-600 dark:text-purple-400">Crawlers isolés</span>
            </div>

            <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/20">
              <span className="text-xs text-amber-800 dark:text-amber-300 font-medium flex items-center gap-1">
                <Shield className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" /> Trafic Bloqué
              </span>
              <div className="text-lg font-bold font-mono tabular-nums text-amber-700 dark:text-amber-300 mt-1">
                {activeNode.blockedTrafficCount.toLocaleString()}
              </div>
              <span className="text-[10px] text-amber-600 dark:text-amber-400">Sauvé des bloqueurs</span>
            </div>

            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60">
              <span className="text-xs text-slate-500 font-medium flex items-center gap-1">
                <RotateCcw className="w-3.5 h-3.5 text-slate-400" /> Visiteurs Revenus
              </span>
              <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {activeNode.repeatVisitorsCount.toLocaleString()}
              </div>
              <span className="text-[10px] text-teal-600 dark:text-teal-400 font-mono">
                {activeNode.repeatRatePct}% récurrents
              </span>
            </div>
          </div>

          {/* Grille détaillée : Raisons de Sortie Rapide vs Démographie & Objectifs */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-2">
            {/* Colonne 1 : Raisons du retour rapide (Dwell Time Failure) */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-rose-500" />
                  Raisons du Retour Rapide (Rebond Déterministe)
                </span>
                <span className="text-[10px] font-mono text-slate-400">dwell &lt; 5s</span>
              </div>
              <p className="text-[11px] text-slate-500">
                Contrairement à GA4 qui ignore le contexte de session, Genuis SEO déduit déterministement la cause d’une sortie immédiate.
              </p>
              <div className="space-y-3 pt-1">
                {activeNode.quickExitReasons.map((item, idx) => (
                  <div key={idx} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-700 dark:text-slate-300 text-[11px]">{item.reason}</span>
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white text-[11px]">
                        {item.sharePct}% ({item.count})
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          idx === 0 ? 'bg-rose-500' : idx === 1 ? 'bg-amber-500' : 'bg-teal-500'
                        }`}
                        style={{ width: `${item.sharePct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Colonne 2 : Démographie & Âges du trafic dans ce quartier */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-4 space-y-3">
              <span className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Users className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                Démographie Estimée & Tranches d’Âge
              </span>
              <p className="text-[11px] text-slate-500">
                Profils d’audience agrégés déduits sans cookies tiers ni profilage intrusif.
              </p>
              <div className="space-y-2">
                {activeNode.demographics.ageGroups.map((grp) => (
                  <div key={grp.range} className="flex items-center justify-between text-xs font-mono">
                    <span className="text-slate-600 dark:text-slate-400">{grp.range} ans</span>
                    <div className="flex items-center gap-2 w-32">
                      <div className="h-1.5 flex-1 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div className="h-full bg-teal-600 rounded-full" style={{ width: `${grp.pct}%` }} />
                      </div>
                      <span className="tabular-nums font-semibold text-slate-900 dark:text-white w-8 text-right">
                        {grp.pct}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
                <span className="text-slate-500">Appareils :</span>
                <span className="font-mono text-slate-700 dark:text-slate-300">
                  📱 {activeNode.demographics.deviceBreakdown.mobilePct}% · 💻 {activeNode.demographics.deviceBreakdown.desktopPct}% · 📟 {activeNode.demographics.deviceBreakdown.tabletPct}%
                </span>
              </div>
            </div>

            {/* Colonne 3 : Objectifs & Conversions Réalisées dans ce Quartier */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Target className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  Objectifs Atteints dans ce Quartier
                </span>
                <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                  ${activeNode.goalsAchieved.totalValueUsd.toLocaleString()} USD
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Conversions et valeur économique générée localement sur {period}.
              </p>

              <div className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                <div className="py-2 flex items-center justify-between">
                  <span className="text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-emerald-600" /> Leads WhatsApp directs
                  </span>
                  <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                    {activeNode.goalsAchieved.whatsappLeads}
                  </span>
                </div>
                <div className="py-2 flex items-center justify-between">
                  <span className="text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-teal-600" /> Demandes de Devis Soumises
                  </span>
                  <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                    {activeNode.goalsAchieved.quoteRequests}
                  </span>
                </div>
                <div className="py-2 flex items-center justify-between">
                  <span className="text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <ShoppingBag className="w-3.5 h-3.5 text-indigo-600" /> Achats E-commerce
                  </span>
                  <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                    {activeNode.goalsAchieved.ecommerceSales}
                  </span>
                </div>
              </div>

              {/* Pages les plus performantes dans ce quartier */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-[10px] font-mono text-slate-400 uppercase tracking-wider block mb-1">
                  Top pages consultées localement :
                </span>
                <div className="space-y-1">
                  {activeNode.topVisitedPages.map((p) => (
                    <div key={p.path} className="flex items-center justify-between text-[11px] font-mono">
                      <span className="truncate max-w-[170px] text-slate-700 dark:text-slate-300">{p.path}</span>
                      <span className="text-teal-700 dark:text-teal-400 tabular-nums">
                        {p.visits} vis. ({p.convRatePct}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
