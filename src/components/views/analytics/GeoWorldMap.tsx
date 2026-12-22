import React, { useMemo, useState } from 'react';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { FeatureCollection, Geometry } from 'geojson';
import worldAtlas from 'world-atlas/countries-50m.json';
import {
  Bot,
  ChevronRight,
  Clock,
  Compass,
  Eye,
  Filter,
  Globe,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  Search,
  Shield,
  ShoppingBag,
  Users,
  Zap,
} from 'lucide-react';
import type { GeoDetailedTrafficNode, Lang } from '../../../../shared/types';

interface GeoWorldMapProps {
  lang: Lang;
  period: string;
}

type CountryProps = { name?: string };
type ZoomLevel = 'world' | 'country' | 'district';

const MAP_WIDTH = 960;
const MAP_HEIGHT = 500;

// ISO numeric IDs matching world-atlas/countries-50m.json (continents, pays & îles)
const ISO_NUMERIC_TO_ALPHA2: Record<string, string> = {
  '204': 'BJ', // Benin
  '384': 'CI', // Côte d'Ivoire
  '686': 'SN', // Senegal
  '250': 'FR', // France
  '056': 'BE', // Belgium
  '756': 'CH', // Switzerland
  '124': 'CA', // Canada
  '840': 'US', // United States
  '504': 'MA', // Morocco
  '566': 'NG', // Nigeria
  '120': 'CM', // Cameroon
  '768': 'TG', // Togo
  '288': 'GH', // Ghana
  '826': 'GB', // United Kingdom
  '276': 'DE', // Germany
  '724': 'ES', // Spain
  '380': 'IT', // Italy
  '076': 'BR', // Brazil
  '392': 'JP', // Japan
  '356': 'IN', // India
  '710': 'ZA', // South Africa
  // Océanie & Îles du Pacifique
  '036': 'AU', // Australia
  '554': 'NZ', // New Zealand
  '598': 'PG', // Papua New Guinea
  '242': 'FJ', // Fiji
  '548': 'VU', // Vanuatu
  '882': 'WS', // Samoa
  '776': 'TO', // Tonga
  '540': 'NC', // New Caledonia
  '258': 'PF', // French Polynesia
  '090': 'SB', // Solomon Islands
  // Océan Indien
  '450': 'MG', // Madagascar
  '480': 'MU', // Mauritius
  '638': 'RE', // Réunion
  '690': 'SC', // Seychelles
  '174': 'KM', // Comoros
  '462': 'MV', // Maldives
  '144': 'LK', // Sri Lanka
  // Caraïbes & Atlantique
  '192': 'CU', // Cuba
  '332': 'HT', // Haiti
  '214': 'DO', // Dominican Republic
  '388': 'JM', // Jamaica
  '474': 'MQ', // Martinique
  '312': 'GP', // Guadeloupe
  '630': 'PR', // Puerto Rico
  '132': 'CV', // Cabo Verde
  '352': 'IS', // Iceland
  // Méditerranée & Asie insulaire
  '470': 'MT', // Malta
  '196': 'CY', // Cyprus
  '360': 'ID', // Indonesia
  '608': 'PH', // Philippines
  '158': 'TW', // Taiwan
  '702': 'SG', // Singapore
};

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
  {
    id: 'geo-ma-cas-maarif',
    continent: 'Afrique',
    country: 'Maroc',
    countryCode: 'MA',
    city: 'Casablanca',
    district: 'Maârif / Racine',
    lat: 33.5883,
    lng: -7.6114,
    impressionsCount: 36800,
    rawVisitsCount: 4410,
    realHumanVisitsCount: 4080,
    botsCount: 230,
    blockedTrafficCount: 100,
    repeatVisitorsCount: 1740,
    repeatRatePct: 42.6,
    realBounceRatePct: 21.4,
    avgDwellTimeSec: 196,
    quickExitReasons: [
      { reason: 'Lecture rapide étude de cas locale', sharePct: 54, count: 312 },
      { reason: 'Comparaison prix SaaS', sharePct: 30, count: 173 },
      { reason: 'Sortie vers WhatsApp direct', sharePct: 16, count: 92 },
    ],
    demographics: {
      ageGroups: [
        { range: '18-24', pct: 23 },
        { range: '25-34', pct: 48 },
        { range: '35-44', pct: 21 },
        { range: '45-54', pct: 6 },
        { range: '55+', pct: 2 },
      ],
      topLanguages: ['Français (78%)', 'Arabe (16%)', 'Anglais (6%)'],
      deviceBreakdown: { mobilePct: 68, desktopPct: 29, tabletPct: 3 },
    },
    goalsAchieved: {
      whatsappLeads: 220,
      quoteRequests: 118,
      ecommerceSales: 44,
      totalValueUsd: 26400,
    },
    topVisitedPages: [
      { path: '/solutions/agence-seo-maroc', visits: 1510, convRatePct: 13.8 },
      { path: '/tarifs', visits: 1190, convRatePct: 15.2 },
      { path: '/audit-express-gratuit', visits: 870, convRatePct: 22.0 },
    ],
  },
  // Océanie & Îles
  {
    id: 'geo-au-syd-cbd',
    continent: 'Océanie',
    country: 'Australie',
    countryCode: 'AU',
    city: 'Sydney',
    district: 'Sydney CBD / Harbour',
    lat: -33.8688,
    lng: 151.2093,
    impressionsCount: 16400,
    rawVisitsCount: 2140,
    realHumanVisitsCount: 1890,
    botsCount: 180,
    blockedTrafficCount: 70,
    repeatVisitorsCount: 680,
    repeatRatePct: 36.0,
    realBounceRatePct: 26.2,
    avgDwellTimeSec: 154,
    quickExitReasons: [
      { reason: 'Comparaison tarifaire rapide', sharePct: 58, count: 160 },
      { reason: 'Navigation mobile en transit', sharePct: 42, count: 116 },
    ],
    demographics: {
      ageGroups: [
        { range: '18-24', pct: 21 },
        { range: '25-34', pct: 44 },
        { range: '35-44', pct: 24 },
        { range: '45-54', pct: 8 },
        { range: '55+', pct: 3 },
      ],
      topLanguages: ['Anglais (91%)', 'Français (9%)'],
      deviceBreakdown: { mobilePct: 62, desktopPct: 34, tabletPct: 4 },
    },
    goalsAchieved: { whatsappLeads: 72, quoteRequests: 94, ecommerceSales: 58, totalValueUsd: 24100 },
    topVisitedPages: [
      { path: '/pricing', visits: 740, convRatePct: 12.1 },
      { path: '/analytics', visits: 610, convRatePct: 9.4 },
      { path: '/', visits: 540, convRatePct: 7.2 },
    ],
  },
  {
    id: 'geo-nz-akl-central',
    continent: 'Océanie',
    country: 'Nouvelle-Zélande',
    countryCode: 'NZ',
    city: 'Auckland',
    district: 'Queen Street / Viaduct',
    lat: -36.8485,
    lng: 174.7633,
    impressionsCount: 7850,
    rawVisitsCount: 980,
    realHumanVisitsCount: 860,
    botsCount: 82,
    blockedTrafficCount: 38,
    repeatVisitorsCount: 310,
    repeatRatePct: 36.0,
    realBounceRatePct: 24.8,
    avgDwellTimeSec: 162,
    quickExitReasons: [
      { reason: 'Consultation horaire rapide', sharePct: 61, count: 74 },
      { reason: 'Retour après lecture résumé', sharePct: 39, count: 48 },
    ],
    demographics: {
      ageGroups: [
        { range: '18-24', pct: 19 },
        { range: '25-34', pct: 46 },
        { range: '35-44', pct: 23 },
        { range: '45-54', pct: 9 },
        { range: '55+', pct: 3 },
      ],
      topLanguages: ['Anglais (95%)', 'Français (5%)'],
      deviceBreakdown: { mobilePct: 59, desktopPct: 37, tabletPct: 4 },
    },
    goalsAchieved: { whatsappLeads: 29, quoteRequests: 41, ecommerceSales: 26, totalValueUsd: 11200 },
    topVisitedPages: [
      { path: '/', visits: 410, convRatePct: 8.5 },
      { path: '/audit', visits: 280, convRatePct: 11.4 },
    ],
  },
  {
    id: 'geo-fj-suva',
    continent: 'Océanie',
    country: 'Fidji',
    countryCode: 'FJ',
    city: 'Suva',
    district: 'Centre / Victoria Parade',
    lat: -18.1416,
    lng: 178.4419,
    impressionsCount: 3120,
    rawVisitsCount: 410,
    realHumanVisitsCount: 356,
    botsCount: 36,
    blockedTrafficCount: 18,
    repeatVisitorsCount: 118,
    repeatRatePct: 33.1,
    realBounceRatePct: 28.4,
    avgDwellTimeSec: 132,
    quickExitReasons: [{ reason: 'Connexion mobile intermittente', sharePct: 100, count: 44 }],
    demographics: {
      ageGroups: [
        { range: '18-24', pct: 29 },
        { range: '25-34', pct: 43 },
        { range: '35-44', pct: 19 },
        { range: '45-54', pct: 7 },
        { range: '55+', pct: 2 },
      ],
      topLanguages: ['Anglais (92%)', 'Fidjien (8%)'],
      deviceBreakdown: { mobilePct: 81, desktopPct: 16, tabletPct: 3 },
    },
    goalsAchieved: { whatsappLeads: 24, quoteRequests: 12, ecommerceSales: 8, totalValueUsd: 3800 },
    topVisitedPages: [
      { path: '/', visits: 210, convRatePct: 6.8 },
      { path: '/contact', visits: 146, convRatePct: 9.2 },
    ],
  },
  {
    id: 'geo-mg-tnr',
    continent: 'Afrique',
    country: 'Madagascar',
    countryCode: 'MG',
    city: 'Antananarivo',
    district: 'Analakely / Ankorondrano',
    lat: -18.8792,
    lng: 47.5079,
    impressionsCount: 11200,
    rawVisitsCount: 1490,
    realHumanVisitsCount: 1310,
    botsCount: 120,
    blockedTrafficCount: 60,
    repeatVisitorsCount: 495,
    repeatRatePct: 37.8,
    realBounceRatePct: 25.1,
    avgDwellTimeSec: 158,
    quickExitReasons: [{ reason: 'Chargement lent réseau mobile', sharePct: 100, count: 98 }],
    demographics: {
      ageGroups: [
        { range: '18-24', pct: 32 },
        { range: '25-34', pct: 45 },
        { range: '35-44', pct: 16 },
        { range: '45-54', pct: 5 },
        { range: '55+', pct: 2 },
      ],
      topLanguages: ['Français (86%)', 'Malgache (14%)'],
      deviceBreakdown: { mobilePct: 76, desktopPct: 21, tabletPct: 3 },
    },
    goalsAchieved: { whatsappLeads: 88, quoteRequests: 42, ecommerceSales: 19, totalValueUsd: 8950 },
    topVisitedPages: [
      { path: '/', visits: 680, convRatePct: 7.4 },
      { path: '/tarifs', visits: 410, convRatePct: 11.2 },
    ],
  },
  {
    id: 'geo-mu-plu',
    continent: 'Afrique',
    country: 'Île Maurice',
    countryCode: 'MU',
    city: 'Port-Louis',
    district: 'Caudan / Ébène Cybercity',
    lat: -20.1609,
    lng: 57.5012,
    impressionsCount: 8450,
    rawVisitsCount: 1120,
    realHumanVisitsCount: 995,
    botsCount: 85,
    blockedTrafficCount: 40,
    repeatVisitorsCount: 388,
    repeatRatePct: 39.0,
    realBounceRatePct: 21.8,
    avgDwellTimeSec: 174,
    quickExitReasons: [{ reason: 'Lecture rapide fiche contact', sharePct: 100, count: 64 }],
    demographics: {
      ageGroups: [
        { range: '18-24', pct: 24 },
        { range: '25-34', pct: 46 },
        { range: '35-44', pct: 21 },
        { range: '45-54', pct: 7 },
        { range: '55+', pct: 2 },
      ],
      topLanguages: ['Français (74%)', 'Anglais (26%)'],
      deviceBreakdown: { mobilePct: 63, desktopPct: 33, tabletPct: 4 },
    },
    goalsAchieved: { whatsappLeads: 64, quoteRequests: 51, ecommerceSales: 28, totalValueUsd: 14600 },
    topVisitedPages: [
      { path: '/tarifs', visits: 490, convRatePct: 13.6 },
      { path: '/services', visits: 320, convRatePct: 9.8 },
    ],
  },
  {
    id: 'geo-mq-fdf',
    continent: 'Amériques',
    country: 'Martinique',
    countryCode: 'MQ',
    city: 'Fort-de-France',
    district: 'Centre-ville / Pointe Simon',
    lat: 14.6161,
    lng: -61.0588,
    impressionsCount: 5400,
    rawVisitsCount: 720,
    realHumanVisitsCount: 642,
    botsCount: 52,
    blockedTrafficCount: 26,
    repeatVisitorsCount: 248,
    repeatRatePct: 38.6,
    realBounceRatePct: 23.0,
    avgDwellTimeSec: 160,
    quickExitReasons: [{ reason: 'Comparaison services locaux', sharePct: 100, count: 48 }],
    demographics: {
      ageGroups: [
        { range: '18-24', pct: 22 },
        { range: '25-34', pct: 44 },
        { range: '35-44', pct: 24 },
        { range: '45-54', pct: 7 },
        { range: '55+', pct: 3 },
      ],
      topLanguages: ['Français (98%)', 'Créole (2%)'],
      deviceBreakdown: { mobilePct: 72, desktopPct: 24, tabletPct: 4 },
    },
    goalsAchieved: { whatsappLeads: 51, quoteRequests: 29, ecommerceSales: 17, totalValueUsd: 9100 },
    topVisitedPages: [
      { path: '/', visits: 310, convRatePct: 8.1 },
      { path: '/contact', visits: 215, convRatePct: 12.6 },
    ],
  },
];

const CONTINENT_VIEWBOX: Record<string, { cx: number; cy: number; scale: number }> = {
  all: { cx: MAP_WIDTH / 2, cy: MAP_HEIGHT / 2, scale: 1 },
  Afrique: { cx: 525, cy: 278, scale: 2.35 },
  Europe: { cx: 505, cy: 118, scale: 3.1 },
  Amériques: { cx: 248, cy: 232, scale: 1.55 },
  Asie: { cx: 705, cy: 175, scale: 1.85 },
  Océanie: { cx: 810, cy: 365, scale: 2.75 },
};

export const GeoWorldMap: React.FC<GeoWorldMapProps> = ({ lang, period }) => {
  const [selectedContinent, setSelectedContinent] = useState<string>('all');
  const [trafficFilter, setTrafficFilter] = useState<'all' | 'real_humans' | 'bots' | 'blocked'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedNodeId, setSelectedNodeId] = useState<string>(MOCK_GEO_NODES[0].id);
  const [zoomLevel, setZoomLevel] = useState<ZoomLevel>('world');
  const [manualScale, setManualScale] = useState<number>(1);
  const [focusCountryCode, setFocusCountryCode] = useState<string | null>(null);
  const [hoveredCountry, setHoveredCountry] = useState<{
    name: string;
    code?: string;
    humans: number;
    bots: number;
    revenueUsd: number;
    x: number;
    y: number;
  } | null>(null);
  const [hoveredNode, setHoveredNode] = useState<{ node: GeoDetailedTrafficNode; x: number; y: number } | null>(null);

  // Build real Natural Earth GeoJSON projection & paths once
  const { countryPaths, projection, pathGen } = useMemo(() => {
    const topo = worldAtlas as unknown as Topology<{ countries: GeometryCollection<CountryProps> }>;
    const countries = feature(topo, topo.objects.countries) as FeatureCollection<Geometry, CountryProps>;
    const proj = geoNaturalEarth1().fitExtent(
      [
        [16, 12],
        [MAP_WIDTH - 16, MAP_HEIGHT - 12],
      ],
      countries
    );
    const gen = geoPath(proj);
    const paths = countries.features
      .filter((f) => f.properties?.name !== 'Antarctica')
      .map((f) => {
        const numericId = String(f.id ?? '').padStart(3, '0');
        const alpha2 = ISO_NUMERIC_TO_ALPHA2[numericId];
        return {
          id: String(f.id ?? f.properties?.name ?? Math.random()),
          name: f.properties?.name || 'Pays',
          alpha2,
          d: gen(f) || '',
          centroid: gen.centroid(f),
        };
      });
    return { countryPaths: paths, projection: proj, pathGen: gen };
  }, []);

  // Aggregate traffic per country alpha-2 code
  const countryStats = useMemo(() => {
    const map = new Map<string, { humans: number; bots: number; blocked: number; revenueUsd: number; nodes: GeoDetailedTrafficNode[] }>();
    for (const node of MOCK_GEO_NODES) {
      const cur = map.get(node.countryCode) || { humans: 0, bots: 0, blocked: 0, revenueUsd: 0, nodes: [] };
      cur.humans += node.realHumanVisitsCount;
      cur.bots += node.botsCount;
      cur.blocked += node.blockedTrafficCount;
      cur.revenueUsd += node.goalsAchieved.totalValueUsd;
      cur.nodes.push(node);
      map.set(node.countryCode, cur);
    }
    return map;
  }, []);

  const maxCountryHumans = useMemo(() => {
    let max = 1;
    countryStats.forEach((v) => {
      if (v.humans > max) max = v.humans;
    });
    return max;
  }, [countryStats]);

  // Filter nodes
  const filteredNodes = useMemo(() => {
    return MOCK_GEO_NODES.filter((node) => {
      const matchContinent = selectedContinent === 'all' || node.continent === selectedContinent;
      const matchCountry = !focusCountryCode || node.countryCode === focusCountryCode;
      const matchSearch =
        searchTerm.trim() === '' ||
        node.country.toLowerCase().includes(searchTerm.toLowerCase()) ||
        node.city.toLowerCase().includes(searchTerm.toLowerCase()) ||
        node.district.toLowerCase().includes(searchTerm.toLowerCase()) ||
        node.countryCode.toLowerCase().includes(searchTerm.toLowerCase());
      return matchContinent && matchCountry && matchSearch;
    });
  }, [selectedContinent, focusCountryCode, searchTerm]);

  const activeNode = useMemo(() => {
    return MOCK_GEO_NODES.find((n) => n.id === selectedNodeId) || filteredNodes[0] || MOCK_GEO_NODES[0];
  }, [selectedNodeId, filteredNodes]);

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
      { impressions: 0, rawVisits: 0, realHumans: 0, bots: 0, blocked: 0, repeats: 0, totalSalesUsd: 0 }
    );
  }, [filteredNodes]);

  // Compute dynamic SVG viewBox for smooth drilldown zoom (World -> Country -> District)
  const viewBox = useMemo(() => {
    let cx = MAP_WIDTH / 2;
    let cy = MAP_HEIGHT / 2;
    let scale = 1;

    if (zoomLevel === 'district' && activeNode) {
      const pt = projection([activeNode.lng, activeNode.lat]);
      if (pt) {
        cx = pt[0];
        cy = pt[1];
        scale = 6.2;
      }
    } else if (zoomLevel === 'country' && focusCountryCode) {
      const match = countryPaths.find((c) => c.alpha2 === focusCountryCode);
      const firstNode = MOCK_GEO_NODES.find((n) => n.countryCode === focusCountryCode);
      if (match && Number.isFinite(match.centroid[0]) && Number.isFinite(match.centroid[1])) {
        cx = match.centroid[0];
        cy = match.centroid[1];
        scale = focusCountryCode === 'US' || focusCountryCode === 'CA' ? 2.4 : 4.2;
      } else if (firstNode) {
        const pt = projection([firstNode.lng, firstNode.lat]);
        if (pt) {
          cx = pt[0];
          cy = pt[1];
          scale = 4.2;
        }
      }
    } else {
      const preset = CONTINENT_VIEWBOX[selectedContinent] || CONTINENT_VIEWBOX.all;
      cx = preset.cx;
      cy = preset.cy;
      scale = preset.scale;
    }

    const effScale = Math.max(1, Math.min(9, scale * manualScale));
    const w = MAP_WIDTH / effScale;
    const h = MAP_HEIGHT / effScale;
    const x = Math.max(0, Math.min(MAP_WIDTH - w, cx - w / 2));
    const y = Math.max(0, Math.min(MAP_HEIGHT - h, cy - h / 2));
    return `${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`;
  }, [zoomLevel, activeNode, focusCountryCode, selectedContinent, manualScale, countryPaths, projection]);

  const handleResetZoom = () => {
    setZoomLevel('world');
    setFocusCountryCode(null);
    setSelectedContinent('all');
    setManualScale(1);
  };

  const handleSelectCountry = (alpha2?: string) => {
    if (!alpha2) return;
    const stats = countryStats.get(alpha2);
    setFocusCountryCode(alpha2);
    setZoomLevel('country');
    setManualScale(1);
    if (stats?.nodes[0]) {
      setSelectedNodeId(stats.nodes[0].id);
    }
  };

  const handleSelectNode = (node: GeoDetailedTrafficNode) => {
    setSelectedNodeId(node.id);
    setFocusCountryCode(node.countryCode);
    setZoomLevel('district');
    setManualScale(1);
  };

  const activeCountries = useMemo(
    () =>
      Array.from(countryStats.entries())
        .map(([code, data]) => ({
          code,
          name: data.nodes[0]?.country || code,
          humans: data.humans,
          bots: data.bots,
          revenueUsd: data.revenueUsd,
          cities: data.nodes.length,
        }))
        .sort((a, b) => b.humans - a.humans),
    [countryStats]
  );

  // Graticule latitude lines in Natural Earth projection
  const graticuleLines = useMemo(() => {
    const lats = [-60, -30, 0, 30, 60];
    return lats.map((lat) => {
      const coords: [number, number][] = [];
      for (let lng = -180; lng <= 180; lng += 10) coords.push([lng, lat]);
      return {
        lat,
        d: pathGen({ type: 'LineString', coordinates: coords }) || '',
      };
    });
  }, [pathGen]);

  return (
    <div className="space-y-6">
      {/* Control Header */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-teal-700 dark:text-teal-400">
              <Compass className="w-3.5 h-3.5" />
              <span>Carte haute précision · Tous continents, pays & îles</span>
              <span>·</span>
              <span>Zoom 3 niveaux : Monde → Pays → Quartier</span>
            </div>
            <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white mt-1 flex items-center gap-2">
              <Globe className="w-5 h-5 text-teal-600 dark:text-teal-400" />
              {lang === 'fr'
                ? 'Carte Mondiale Vectorielle Haute Fidélité & Drilldown Quartiers'
                : 'High-Fidelity Vector World Map & District Drilldown'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Frontières officielles de tous les continents, pays et îles. Cliquez sur un pays pour zoomer, puis sur un point radar pour inspecter le quartier.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder={lang === 'fr' ? 'Pays, ville, quartier…' : 'Country, city, district…'}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500 w-52"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl">
              {[
                { id: 'all', label: 'Monde' },
                { id: 'Afrique', label: 'Afrique' },
                { id: 'Europe', label: 'Europe' },
                { id: 'Amériques', label: 'Amériques' },
                { id: 'Asie', label: 'Asie' },
                { id: 'Océanie', label: 'Océanie' },
              ].map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setSelectedContinent(c.id);
                    setFocusCountryCode(null);
                    setZoomLevel('world');
                    setManualScale(1);
                  }}
                  className={`px-3 py-1 text-xs font-medium rounded-lg transition-colors ${
                    selectedContinent === c.id && !focusCountryCode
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

        {/* Traffic Stream Filter Bar */}
        <div className="flex flex-wrap items-center gap-2 mt-4 pt-4 border-t border-slate-100 dark:border-slate-800/80">
          <span className="text-xs text-slate-500 font-medium mr-1 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" /> Flux :
          </span>
          {[
            { id: 'all', label: 'Tous les flux', count: aggregated.rawVisits, dot: 'bg-slate-400' },
            { id: 'real_humans', label: 'Humains vérifiés', count: aggregated.realHumans, dot: 'bg-emerald-500' },
            { id: 'bots', label: 'Bots & Crawlers IA', count: aggregated.bots, dot: 'bg-purple-500' },
            { id: 'blocked', label: 'AdBlock sauvé', count: aggregated.blocked, dot: 'bg-amber-500' },
          ].map((flt) => (
            <button
              key={flt.id}
              type="button"
              onClick={() => setTrafficFilter(flt.id as typeof trafficFilter)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded-xl border transition-all ${
                trafficFilter === flt.id
                  ? 'bg-teal-50 dark:bg-teal-950/40 border-teal-500 text-teal-800 dark:text-teal-300 font-semibold'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${flt.dot}`} />
              <span>{flt.label} :</span>
              <span className="tabular-nums font-bold">{flt.count.toLocaleString('fr-FR')}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Real TopoJSON World Map Canvas (Dual Light & Dark themes) */}
      <div className="relative rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F1F5F9] dark:bg-[#0B1220] overflow-hidden shadow-sm">
        {/* Top-left Breadcrumb / Level HUD */}
        <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-2 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700/80 text-[11px] font-mono text-slate-700 dark:text-slate-200 shadow-sm">
          <span className="flex items-center gap-1.5 text-emerald-600 dark:text-teal-400 font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-500 dark:bg-teal-400 animate-ping" />
            <span>NIVEAU {zoomLevel === 'world' ? '1 · MONDE' : zoomLevel === 'country' ? '2 · PAYS' : '3 · QUARTIER'}</span>
          </span>
          {focusCountryCode && (
            <>
              <ChevronRight className="w-3 h-3 text-slate-400" />
              <button
                type="button"
                onClick={() => {
                  setZoomLevel('country');
                  setManualScale(1);
                }}
                className="font-semibold text-teal-700 dark:text-teal-300 hover:underline"
              >
                {activeNode.country} ({focusCountryCode})
              </button>
            </>
          )}
          {zoomLevel === 'district' && (
            <>
              <ChevronRight className="w-3 h-3 text-slate-400" />
              <span className="truncate max-w-[160px]">{activeNode.city}</span>
            </>
          )}
          <span className="text-slate-400 hidden sm:inline">· {period}</span>
        </div>

        {/* Top-right Zoom Controls */}
        <div className="absolute top-3 right-3 z-10 flex items-center gap-1 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md p-1 rounded-xl border border-slate-200 dark:border-slate-700/80 shadow-sm">
          <button
            type="button"
            aria-label="Zoom avant"
            onClick={() => setManualScale((s) => Math.min(4, Number((s * 1.35).toFixed(2))))}
            className="p-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Zoom arrière"
            onClick={() => setManualScale((s) => Math.max(1, Number((s / 1.35).toFixed(2))))}
            className="p-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleResetZoom}
            className="px-2 py-1 rounded-lg text-[11px] font-mono text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3 h-3" />
            <span className="hidden sm:inline">Monde</span>
          </button>
        </div>

        {/* Hover Tooltip (Countries or Nodes) */}
        {(hoveredNode || hoveredCountry) && (
          <div
            className="pointer-events-none absolute z-20 rounded-xl border border-teal-500/40 bg-slate-950/95 text-white px-3 py-2 text-[11px] shadow-xl max-w-[230px]"
            style={{
              left: Math.min(Math.max(12, (hoveredNode?.x ?? hoveredCountry?.x ?? 0) + 14), 520),
              top: Math.max(48, (hoveredNode?.y ?? hoveredCountry?.y ?? 0) - 10),
            }}
          >
            {hoveredNode ? (
              <div className="space-y-0.5">
                <p className="font-semibold text-teal-300">
                  {hoveredNode.node.city} — {hoveredNode.node.country}
                </p>
                <p className="text-slate-300 truncate">{hoveredNode.node.district}</p>
                <div className="flex justify-between gap-3 pt-1 font-mono tabular-nums">
                  <span className="text-emerald-400">{hoveredNode.node.realHumanVisitsCount.toLocaleString('fr-FR')} hum.</span>
                  <span className="text-slate-300">Rebond {hoveredNode.node.realBounceRatePct}%</span>
                </div>
                <p className="font-mono text-amber-300">
                  CA local : ${hoveredNode.node.goalsAchieved.totalValueUsd.toLocaleString('fr-FR')}
                </p>
              </div>
            ) : (
              hoveredCountry && (
                <div className="space-y-0.5">
                  <p className="font-semibold text-white">
                    {hoveredCountry.name} {hoveredCountry.code ? `(${hoveredCountry.code})` : ''}
                  </p>
                  {hoveredCountry.humans > 0 ? (
                    <>
                      <p className="font-mono text-emerald-400 tabular-nums">
                        {hoveredCountry.humans.toLocaleString('fr-FR')} visiteurs réels
                      </p>
                      <p className="font-mono text-purple-300 tabular-nums">
                        {hoveredCountry.bots.toLocaleString('fr-FR')} hits bots/IA
                      </p>
                      <p className="font-mono text-amber-300 tabular-nums">
                        CA : ${hoveredCountry.revenueUsd.toLocaleString('fr-FR')} · Cliquez pour zoomer
                      </p>
                    </>
                  ) : (
                    <p className="text-slate-400">Aucun hit enregistré sur {period}</p>
                  )}
                </div>
              )
            )}
          </div>
        )}

        {/* Vector SVG Map */}
        <div className="w-full aspect-[16/8.4] min-h-[380px] max-h-[560px]">
          <svg
            viewBox={viewBox}
            className="w-full h-full select-none"
            style={{ transition: 'viewBox 450ms ease' }}
            onMouseLeave={() => {
              setHoveredCountry(null);
              setHoveredNode(null);
            }}
          >
            {/* Subtle ocean graticules */}
            <g className="stroke-slate-300/60 dark:stroke-slate-700/40" strokeWidth={0.5} fill="none">
              {graticuleLines.map((g) => (
                <path
                  key={g.lat}
                  d={g.d}
                  strokeDasharray={g.lat === 0 ? 'none' : '3 3'}
                  opacity={g.lat === 0 ? 0.65 : 0.45}
                />
              ))}
            </g>

            {/* Real 177 Countries Polygons */}
            <g strokeLinejoin="round">
              {countryPaths.map((c) => {
                const stats = c.alpha2 ? countryStats.get(c.alpha2) : undefined;
                const intensity = stats ? Math.max(0.22, stats.humans / maxCountryHumans) : 0;
                const isFocused = Boolean(c.alpha2 && focusCountryCode === c.alpha2);

                return (
                  <path
                    key={c.id}
                    d={c.d}
                    onClick={() => stats && handleSelectCountry(c.alpha2)}
                    onMouseMove={(e) => {
                      const rect = e.currentTarget.ownerSVGElement?.getBoundingClientRect();
                      setHoveredNode(null);
                      setHoveredCountry({
                        name: c.name,
                        code: c.alpha2,
                        humans: stats?.humans || 0,
                        bots: stats?.bots || 0,
                        revenueUsd: stats?.revenueUsd || 0,
                        x: rect ? e.clientX - rect.left : 0,
                        y: rect ? e.clientY - rect.top : 0,
                      });
                    }}
                    className={`transition-colors duration-200 ${
                      stats
                        ? isFocused
                          ? 'cursor-pointer fill-teal-500/80 dark:fill-teal-500/55 stroke-teal-700 dark:stroke-teal-300'
                          : 'cursor-pointer fill-teal-600/35 hover:fill-teal-500/60 dark:fill-teal-500/30 dark:hover:fill-teal-400/50 stroke-teal-700/40 dark:stroke-teal-400/50'
                        : 'fill-white dark:fill-[#131F33] stroke-slate-300 dark:stroke-slate-700/70 hover:fill-slate-100 dark:hover:fill-[#1A2942]'
                    }`}
                    style={
                      stats && !isFocused
                        ? { fillOpacity: Math.min(0.85, 0.25 + intensity * 0.6) }
                        : undefined
                    }
                    strokeWidth={isFocused ? 0.9 : 0.45}
                  />
                );
              })}
            </g>

            {/* Pulsing Radar Nodes */}
            {filteredNodes.map((node) => {
              const projected = projection([node.lng, node.lat]);
              if (!projected) return null;
              const [x, y] = projected;
              const isSelected = activeNode.id === node.id;

              let baseR = Math.max(3.5, Math.min(8.5, node.realHumanVisitsCount / 1400));
              let coreColor = '#10B981'; // Emerald humans
              let haloColor = 'rgba(16, 185, 129, 0.28)';

              if (trafficFilter === 'bots') {
                baseR = Math.max(3.5, Math.min(8, node.botsCount / 80));
                coreColor = '#A855F7'; // Electric purple bots/AI
                haloColor = 'rgba(168, 85, 247, 0.28)';
              } else if (trafficFilter === 'blocked') {
                baseR = Math.max(3.5, Math.min(7.5, node.blockedTrafficCount / 40));
                coreColor = '#F59E0B'; // Amber adblock saved
                haloColor = 'rgba(245, 158, 11, 0.28)';
              }

              const scaleFactor = zoomLevel === 'district' ? 0.42 : zoomLevel === 'country' ? 0.65 : 1;
              const r = baseR * scaleFactor;

              return (
                <g
                  key={node.id}
                  className="cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSelectNode(node);
                  }}
                  onMouseMove={(e) => {
                    const rect = e.currentTarget.ownerSVGElement?.getBoundingClientRect();
                    setHoveredCountry(null);
                    setHoveredNode({
                      node,
                      x: rect ? e.clientX - rect.left : 0,
                      y: rect ? e.clientY - rect.top : 0,
                    });
                  }}
                >
                  <circle
                    cx={x}
                    cy={y}
                    r={r + 4 * scaleFactor}
                    fill="none"
                    stroke={coreColor}
                    strokeWidth={0.9 * scaleFactor}
                    className="animate-ping"
                    style={{
                      transformOrigin: `${x}px ${y}px`,
                      animationDuration: isSelected ? '1.6s' : '2.8s',
                    }}
                  />
                  <circle cx={x} cy={y} r={r + 2.5 * scaleFactor} fill={haloColor} />
                  <circle
                    cx={x}
                    cy={y}
                    r={r}
                    fill={isSelected ? '#FFFFFF' : coreColor}
                    stroke={isSelected ? coreColor : '#0B1220'}
                    strokeWidth={1.1 * scaleFactor}
                  />
                  {(isSelected || zoomLevel !== 'world') && (
                    <g transform={`translate(${x}, ${y - r - 3.5 * scaleFactor})`}>
                      <text
                        x={0}
                        y={0}
                        textAnchor="middle"
                        fontSize={zoomLevel === 'district' ? 3.5 : zoomLevel === 'country' ? 5 : 8}
                        fontWeight="700"
                        fontFamily="monospace"
                        className="fill-slate-900 dark:fill-white"
                        stroke="rgba(11,18,32,0.55)"
                        strokeWidth={zoomLevel === 'world' ? 0.5 : 0.2}
                        paintOrder="stroke"
                      >
                        {zoomLevel === 'district' ? node.district.split('/')[0].trim() : node.city}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Active Countries Quick-Drill Bar + Legend */}
        <div className="p-3.5 bg-white/95 dark:bg-slate-950/80 border-t border-slate-200 dark:border-slate-800/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-mono text-slate-500 mr-1">Accès direct pays :</span>
            {activeCountries.map((c) => (
              <button
                key={c.code}
                type="button"
                onClick={() => handleSelectCountry(c.code)}
                className={`px-2.5 py-1 rounded-lg font-mono text-[11px] transition-colors border ${
                  focusCountryCode === c.code
                    ? 'border-teal-500 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 font-semibold'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-teal-400'
                }`}
              >
                {c.code} · {c.name} ({c.humans.toLocaleString('fr-FR')})
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] text-slate-600 dark:text-slate-400 shrink-0">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              Humains
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-purple-500" />
              Bots / IA
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
              AdBlock sauvé
            </span>
          </div>
        </div>
      </div>

      {/* District / Node Inspection Card */}
      {activeNode && (
        <div className="rounded-2xl border border-teal-500/30 dark:border-teal-500/20 bg-gradient-to-br from-white via-white to-teal-50/20 dark:from-[#0F1623] dark:via-[#0F1623] dark:to-teal-950/10 p-6 shadow-sm space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono text-teal-700 dark:text-teal-400">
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
                GPS : {activeNode.lat.toFixed(4)}, {activeNode.lng.toFixed(4)} · Échantillon {period}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 bg-teal-100 dark:bg-teal-950/80 text-teal-800 dark:text-teal-300 font-mono text-xs rounded-xl border border-teal-300 dark:border-teal-800 font-semibold">
                Rebond Réel : {activeNode.realBounceRatePct}%
              </span>
              <span className="px-3 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-xs rounded-xl">
                Dwell Time : {activeNode.avgDwellTimeSec}s
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Impressions', val: activeNode.impressionsCount, icon: Eye, tone: 'text-slate-900 dark:text-white' },
              { label: 'Visites Brutes', val: activeNode.rawVisitsCount, icon: Zap, tone: 'text-slate-900 dark:text-white' },
              { label: 'Humains Réels', val: activeNode.realHumanVisitsCount, icon: Users, tone: 'text-emerald-700 dark:text-emerald-400' },
              { label: 'Bots & IA', val: activeNode.botsCount, icon: Bot, tone: 'text-purple-700 dark:text-purple-400' },
              { label: 'AdBlock Sauvé', val: activeNode.blockedTrafficCount, icon: Shield, tone: 'text-amber-700 dark:text-amber-400' },
              { label: 'Visiteurs Revenus', val: activeNode.repeatVisitorsCount, icon: RotateCcw, tone: 'text-teal-700 dark:text-teal-400' },
            ].map((k) => {
              const Icon = k.icon;
              return (
                <div key={k.label} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60">
                  <span className="text-xs text-slate-500 font-medium flex items-center gap-1">
                    <Icon className="w-3.5 h-3.5" /> {k.label}
                  </span>
                  <div className={`text-lg font-bold font-mono tabular-nums mt-1 ${k.tone}`}>
                    {k.val.toLocaleString('fr-FR')}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-4 space-y-3">
              <span className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-rose-500" />
                Raisons de sortie rapide
              </span>
              <div className="space-y-2.5">
                {activeNode.quickExitReasons.map((item, idx) => (
                  <div key={idx} className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-700 dark:text-slate-300">{item.reason}</span>
                      <span className="font-mono font-semibold tabular-nums">{item.sharePct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${idx === 0 ? 'bg-rose-500' : idx === 1 ? 'bg-amber-500' : 'bg-teal-500'}`}
                        style={{ width: `${item.sharePct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-4 space-y-3">
              <span className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Users className="w-4 h-4 text-teal-600" />
                Démographie & Appareils
              </span>
              <div className="space-y-2">
                {activeNode.demographics.ageGroups.map((g) => (
                  <div key={g.range} className="flex items-center gap-2 text-[11px] font-mono">
                    <span className="w-10 text-slate-500">{g.range}</span>
                    <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full bg-teal-600 rounded-full" style={{ width: `${g.pct}%` }} />
                    </div>
                    <span className="w-8 text-right tabular-nums">{g.pct}%</span>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-slate-500 font-mono pt-1">
                Mobile {activeNode.demographics.deviceBreakdown.mobilePct}% · Desktop {activeNode.demographics.deviceBreakdown.desktopPct}%
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-4 space-y-3">
              <span className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ShoppingBag className="w-4 h-4 text-emerald-600" />
                Conversions & Pages locales
              </span>
              <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-mono">
                <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/30">
                  <div className="font-bold text-emerald-700 dark:text-emerald-400">{activeNode.goalsAchieved.whatsappLeads}</div>
                  <div className="text-slate-500 text-[10px]">WhatsApp</div>
                </div>
                <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/30">
                  <div className="font-bold text-indigo-700 dark:text-indigo-400">{activeNode.goalsAchieved.quoteRequests}</div>
                  <div className="text-slate-500 text-[10px]">Devis</div>
                </div>
                <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/30">
                  <div className="font-bold text-amber-700 dark:text-amber-400">${(activeNode.goalsAchieved.totalValueUsd / 1000).toFixed(1)}k</div>
                  <div className="text-slate-500 text-[10px]">CA Est.</div>
                </div>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-[11px] font-mono">
                {activeNode.topVisitedPages.map((p) => (
                  <div key={p.path} className="py-1.5 flex items-center justify-between gap-2">
                    <span className="truncate text-slate-700 dark:text-slate-300">{p.path}</span>
                    <span className="text-teal-700 dark:text-teal-400 shrink-0 tabular-nums">{p.convRatePct}% conv.</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
