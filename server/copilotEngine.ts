import crypto from 'crypto';
import type {
  AgencyClient,
  AgencyCopilotConfig,
  AgencyProfileConfig,
  CopilotBriefingPayload,
  CopilotContextMemory,
  CopilotEvidenceItem,
  CopilotGuideHint,
  CopilotLang,
  CopilotMessage,
  CopilotModuleScope,
  CopilotNavigationHint,
  CopilotPendingAction,
  CopilotPermissionSettings,
  CopilotTone,
  CopilotVeracity,
  Lang,
  PlanConfig,
  SiteRecord,
} from '../shared/types';
import {
  detectMessageLang,
  getLocalizedRoleLabel,
  getLocalizedViewLabel,
  getSpeechLocale,
  isAffirmativeMessage,
  isNegativeMessage,
  isRtlLang,
  normalizeCopilotLang,
  resolveTurnCopilotLang,
} from '../shared/copilotLang';
import { parsePriceLabelToEur } from '../shared/pricing';
import { formatMoneyConverted, formatMoneyFromEur, getCurrencyByCode } from '../shared/worldData';
import { store } from './store';
import { runMultiPageCrawl, runRealSeoAudit } from './crawlerService';
import { generateStandardFixesFromAudit } from './fixEngineService';
import { validateSafePublicUrl } from './security';
import {
  copilotBriefingCache,
  copilotReplyCache,
  copilotSnapshotCache,
  invalidateCopilotSiteCache,
} from './copilotCache';
import { formatPlanCatalogLine, getLocalizedFollowUps, translateTopicLine } from './copilotMultilingual';

export interface CopilotActorInfo {
  ownerKey: string;
  userId?: string;
  email?: string;
  role: 'owner' | 'admin' | 'agency' | 'editor' | 'analyst' | 'viewer';
  isAdmin: boolean;
  isAgency: boolean;
  allowedSiteIds: string[] | null;
  plan: PlanConfig;
  creditsBalance: number;
}

export interface PlatformGuideEntry {
  view: string;
  labelFr: string;
  labelEn: string;
  keywords: string[];
  summaryFr: string;
  summaryEn: string;
  stepsFr: string[];
  stepsEn: string[];
}

const PLATFORM_KNOWLEDGE_BASE: PlatformGuideEntry[] = [
  {
    view: 'overview',
    labelFr: 'Vue d’ensemble',
    labelEn: 'Overview',
    keywords: ['accueil', 'dashboard', 'tableau de bord', 'overview', 'résumé', 'vue d ensemble', 'score global'],
    summaryFr: 'Centralise vos sites suivis, leur score SEO, les alertes critiques, le trafic récent et le bouton d’audit rapide.',
    summaryEn: 'Centralizes your tracked sites, SEO score, critical alerts, recent traffic, and quick audit button.',
    stepsFr: [
      'Ajoutez votre site ou sélectionnez un site actif en haut.',
      'Lancez un audit rapide ou ouvrez le code de suivi pour activer les mesures réelles.',
      'Surveillez les alertes prioritaires avant de passer au studio de correction.',
    ],
    stepsEn: [
      'Add a site or pick your active site from the top selector.',
      'Run a quick audit or copy the tracking script to activate live analytics.',
      'Review priority alerts before jumping into the fix engine.',
    ],
  },
  {
    view: 'analytics',
    labelFr: 'Genuis Analytics',
    labelEn: 'Genuis Analytics',
    keywords: ['analytics', 'trafic', 'visiteurs', 'session', 'rebond', 'conversion', 'events', 'bots', 'entonnoir', 'funnel', 'sondage'],
    summaryFr: 'Mesure votre trafic réel (visiteurs uniques, pages vues, taux de rebond, conversions, bots IA/moteurs et entonnoirs) grâce à la balise de suivi légère.',
    summaryEn: 'Tracks real traffic (unique visitors, pageviews, bounce rate, conversions, AI/search bots, and funnels) via the lightweight tracker.',
    stepsFr: [
      'Installez la balise depuis « Vue d’ensemble » ou « Intégrations ».',
      'Consultez les courbes 30 jours, les sources et les passages de robots.',
      'Configurez un entonnoir de conversion ou un sondage audience pour identifier les frictions.',
    ],
    stepsEn: [
      'Install the tracking tag from Overview or Integrations.',
      'Inspect 30-day curves, channels, and bot crawls.',
      'Configure a conversion funnel or audience survey to spot friction.',
    ],
  },
  {
    view: 'searchControl',
    labelFr: 'Genuis Search Control',
    labelEn: 'Genuis Search Control',
    keywords: ['search control', 'indexation', 'sitemap', 'robots', 'inspect', 'url', 'canonical', 'gsc', 'search console'],
    summaryFr: 'Vérifie l’indexation réelle : inspection d’URL en direct, testeur robots.txt, gestion des sitemaps XML et matrice Proof-of-Index (passage bot → visite → conversion).',
    summaryEn: 'Verifies live indexing: URL inspection, robots.txt tester, XML sitemap registry, and Proof-of-Index matrix (bot hit → visit → conversion).',
    stepsFr: [
      'Déclarez votre sitemap XML pour surveiller son statut HTTP et ses URL.',
      'Inspectez une URL précise pour contrôler canonical, balise robots et données structurées.',
      'Testez vos règles robots.txt pour vérifier qu’aucune page stratégique n’est bloquée.',
    ],
    stepsEn: [
      'Submit your XML sitemap to monitor HTTP status and discovered URLs.',
      'Inspect any URL to verify canonical, robots meta, and structured data.',
      'Test robots.txt rules to ensure no strategic page is blocked.',
    ],
  },
  {
    view: 'audit',
    labelFr: 'Audit, Crawl & Réparations',
    labelEn: 'Audit, Crawl & Repairs',
    keywords: ['audit', 'crawl', 'erreur', 'critique', 'pagespeed', 'lcp', 'cls', 'inp', 'image', 'réparation', 'fix', 'correction', 'x-ray', 'xray', 'planifié'],
    summaryFr: 'Exécute l’audit technique réel, le crawl multi-pages (orphelines, doublons), PageSpeed Insights, l’audit d’images, les audits planifiés et le moteur de corrections sécurisées avec rollback.',
    summaryEn: 'Runs real technical audits, multi-page crawls (orphans, duplicates), PageSpeed Insights, deep image audits, scheduled audits, and the safe fix engine with rollback.',
    stepsFr: [
      'Lancez un audit Express ou un Crawl multi-pages sur votre site.',
      'Passez sur l’onglet Corrections pour générer les correctifs conformes et vérifier le diff avant/après.',
      'Activez une baseline anti-régression et vérifiez chaque déploiement en direct.',
    ],
    stepsEn: [
      'Run an Express audit or multi-page crawl on your site.',
      'Open the Repairs tab to generate compliant fixes and preview before/after diffs.',
      'Lock an anti-regression baseline and verify each fix live.',
    ],
  },
  {
    view: 'keywords',
    labelFr: 'Genuis Keyword',
    labelEn: 'Genuis Keyword',
    keywords: ['mot-clé', 'mot clé', 'keyword', 'serp', 'position', 'classement', 'volume', 'difficulté', 'cpc'],
    summaryFr: 'Suit vos mots-clés cibles, intentions de recherche, clusters, positions observées sur Google/Bing/Yandex et évolutions dans le temps.',
    summaryEn: 'Tracks target keywords, search intent, clusters, observed SERP positions on Google/Bing/Yandex, and historical deltas.',
    stepsFr: [
      'Ajoutez vos mots-clés manuellement, en import CSV ou directement ici dans le Copilot.',
      'Lancez des observations SERP pour enregistrer la position réelle.',
      'Priorisez les mots-clés proches du Top 10 (positions 11 à 20).',
    ],
    stepsEn: [
      'Add keywords manually, via CSV import, or right inside this Copilot.',
      'Trigger SERP observations to record real rankings.',
      'Prioritize striking-distance terms ranking #11 to #20.',
    ],
  },
  {
    view: 'competitors',
    labelFr: 'Concurrents & Veille',
    labelEn: 'Competitors & Watch',
    keywords: ['concurrent', 'competitor', 'marché', 'gap', 'rival', 'veille'],
    summaryFr: 'Compare vos signaux publics à ceux des concurrents détectés ou ajoutés manuellement (visibilité, écarts de mots-clés et contenus).',
    summaryEn: 'Compares your public signals with detected or manually added competitors (visibility, keyword gaps, content gaps).',
    stepsFr: [
      'Lancez une détection automatique ou saisissez un domaine concurrent.',
      'Cliquez sur « Analyser » pour actualiser les écarts publics.',
    ],
    stepsEn: [
      'Run auto-detection or enter a competitor domain.',
      'Click Analyze to refresh public gap metrics.',
    ],
  },
  {
    view: 'surveillance',
    labelFr: 'Surveillance Sémantique',
    labelEn: 'Semantic Surveillance',
    keywords: ['surveillance', 'opportunité', 'sémantique', 'faq', 'tendance', 'social', 'commentaire', 'injection'],
    summaryFr: 'Repère les requêtes émergentes, opportunités FAQ/H2 et signaux sociaux pour enrichir vos pages sans cannibalisation.',
    summaryEn: 'Surfaces emerging queries, FAQ/H2 opportunities, and social signals to enrich pages without cannibalization.',
    stepsFr: [
      'Actualisez la veille pour détecter de nouvelles opportunités.',
      'Reliez vos chaînes sociales pour extraire les questions de votre audience.',
      'Validez l’injection manuelle ou en mode sécurisé.',
    ],
    stepsEn: [
      'Refresh surveillance to detect new opportunities.',
      'Connect social channels to extract audience questions.',
      'Approve manual or safe automatic injection.',
    ],
  },
  {
    view: 'media',
    labelFr: 'Médias B2 & Studio Contenu',
    labelEn: 'B2 Media & Content Studio',
    keywords: ['média', 'media', 'image', 'alt', 'b2', 'stockage', 'compression', 'brouillon', 'article', 'contenu', 'idée'],
    summaryFr: 'Stocke et compresse vos médias sur Backblaze B2, vérifie les textes alt et héberge vos brouillons éditoriaux et analyses d’idées.',
    summaryEn: 'Stores and compresses assets on Backblaze B2, checks alt texts, and hosts editorial drafts and idea analyses.',
    stepsFr: [
      'Téléversez vos visuels pour compression et contrôle SEO.',
      'Complétez les textes alt manquants pour améliorer l’accessibilité et le SEO image.',
    ],
    stepsEn: [
      'Upload visuals for compression and SEO checks.',
      'Complete missing alt texts to boost accessibility and image SEO.',
    ],
  },
  {
    view: 'innovations',
    labelFr: 'Innovations (GEO & Diff Guard)',
    labelEn: 'Innovations (GEO & Diff Guard)',
    keywords: ['geo', 'diff guard', 'régression', 'ia mention', 'chatgpt', 'perplexity', 'claude', 'rollback'],
    summaryFr: 'Suit vos citations dans les moteurs IA (ChatGPT, Perplexity, Claude, Gemini) et protège vos modifications SEO via Diff Guard avec rollback.',
    summaryEn: 'Tracks brand citations across AI engines and safeguards SEO changes via Diff Guard with rollback.',
    stepsFr: [
      'Enregistrez vos mentions GEO observées.',
      'Contrôlez l’impact avant/après de chaque changement SEO dans Diff Guard.',
    ],
    stepsEn: [
      'Record observed GEO mentions.',
      'Review before/after impact of each SEO change inside Diff Guard.',
    ],
  },
  {
    view: 'intelligence',
    labelFr: 'Intelligence & Copilot',
    labelEn: 'Intelligence & Copilot',
    keywords: ['intelligence', 'agent', 'copilot', 'assistant', 'recovery', 'récupération', 'data network', 'bi'],
    summaryFr: 'Regroupe ce Copilot interne souverain (avec preuves, voix et actions confirmées), la gouvernance des agents, le Recovery Center et le Data Network opt-in.',
    summaryEn: 'Brings together this sovereign internal Copilot (evidence, voice, confirmed actions), agent governance, Recovery Center, and opt-in Data Network.',
    stepsFr: [
      'Posez une question, dictez une note vocale ou demandez une action à confirmer.',
      'Consultez le Recovery Center pour scanner les baisses de trafic.',
    ],
    stepsEn: [
      'Ask a question, dictate a voice note, or request a confirmed action.',
      'Use Recovery Center to scan organic traffic drops.',
    ],
  },
  {
    view: 'specialty',
    labelFr: 'Local & Spécialisé',
    labelEn: 'Local & Specialty',
    keywords: ['local', 'agence locale', 'établissement', 'avis', 'nap', 'citation', 'ville', 'quartier'],
    summaryFr: 'Gère vos établissements locaux, pages locales, avis clients et cohérence NAP sans dépendre obligatoirement de Google Business Profile.',
    summaryEn: 'Manages local branches, local landing pages, reviews, and NAP consistency without requiring Google Business Profile.',
    stepsFr: [
      'Créez vos fiches établissements avec coordonnées vérifiées.',
      'Générez des pages locales et suivez la cohérence de vos citations.',
    ],
    stepsEn: [
      'Create branch profiles with verified NAP details.',
      'Generate local pages and monitor citation consistency.',
    ],
  },
  {
    view: 'siteToolkit',
    labelFr: 'Kit Web & Pages Auto',
    labelEn: 'Web Kit & Auto Pages',
    keywords: ['kit web', 'pages auto', 'mentions legales', 'confidentialite', 'rgpd', 'page contact', 'qr code', 'link in bio', 'uptime', 'ssl', 'spf', 'dmarc', 'leads', 'widget'],
    summaryFr: 'Génère immédiatement vos liens Contact, Mentions légales, Confidentialité, Sitemap XML et Bio + QR Code, vérifie Uptime/SSL/SPF/DMARC et centralise vos widgets 1-clic.',
    summaryEn: 'Instantly generates your Contact, Legal Notice, Privacy Policy, XML Sitemap, and Bio + QR links, monitors Uptime/SSL/SPF/DMARC, and hosts 1-click widgets.',
    stepsFr: [
      'Copiez directement vos liens Contact, Mentions légales, Confidentialité ou Sitemap XML.',
      'Lancez la Sentinelle Santé ou activez vos widgets flottants en 1 clic.',
    ],
    stepsEn: [
      'Copy your ready Contact, Legal Notice, Privacy, or XML Sitemap URLs.',
      'Run the Health Sentinel or toggle floating widgets in 1 click.',
    ],
  },
  {
    view: 'integrations',
    labelFr: 'Intégrations & WordPress',
    labelEn: 'Integrations & WordPress',
    keywords: ['wordpress', 'plugin', 'extension', 'navigateur', 'api', 'bridge', 'webhook', 'intégra', 'oauth', 'script'],
    summaryFr: 'Configure le plugin WordPress, le script de suivi, l’extension navigateur et les connexions OAuth externes.',
    summaryEn: 'Configures the WordPress plugin, tracking script, browser extension, and external OAuth connections.',
    stepsFr: [
      'Téléchargez le plugin WordPress ou copiez votre clé de site.',
      'Vérifiez le statut de connexion en direct du bridge.',
    ],
    stepsEn: [
      'Download the WordPress plugin or copy your site key.',
      'Verify live bridge connection status.',
    ],
  },
  {
    view: 'pricing',
    labelFr: 'Forfaits & Crédits',
    labelEn: 'Plans & Credits',
    keywords: ['tarif', 'prix', 'forfait', 'abonnement', 'crédit', 'credit', 'payer', 'paiement', 'feexpay', 'facture', 'billing', 'plan'],
    summaryFr: 'Présente votre forfait actif, votre solde de crédits, les packs de recharge et les paiements disponibles dans votre devise locale.',
    summaryEn: 'Displays your active plan, credit balance, top-up packs, and available payment options in your local currency.',
    stepsFr: [
      'Comparez les limites de sites, mots-clés et crawls inclus.',
      'Rechargez des crédits ou changez de forfait à tout moment.',
    ],
    stepsEn: [
      'Compare included site, keyword, and crawl quotas.',
      'Top up credits or switch plans at any time.',
    ],
  },
  {
    view: 'agencyHome',
    labelFr: 'Cockpit Agence',
    labelEn: 'Agency Cockpit',
    keywords: ['agence', 'agency', 'client', 'marque blanche', 'white label', 'devis', 'facture agence', 'portail client', 'équipe'],
    summaryFr: 'Pilotage complet de votre portefeuille clients, marque blanche, portails clients dédiés, devis/factures et équipe.',
    summaryEn: 'Full control over your client portfolio, white-label branding, dedicated client portals, quotes/invoices, and team.',
    stepsFr: [
      'Créez vos clients et rattachez leurs sites web.',
      'Personnalisez votre identité et votre assistant marque blanche.',
      'Partagez le lien sécurisé du portail client.',
    ],
    stepsEn: [
      'Create clients and assign their websites.',
      'Customize your brand identity and white-label assistant.',
      'Share the secure client portal link.',
    ],
  },
];

function stripDiacritics(input: string): string {
  return String(input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function extractUrlOrDomain(text: string): { raw: string; normalizedUrl: string; domain: string } | null {
  const fullUrlMatch = text.match(/https?:\/\/[^\s"'<>]+/i);
  if (fullUrlMatch) {
    try {
      const cleaned = fullUrlMatch[0].replace(/[),.;!?]+$/, '');
      const u = new URL(cleaned);
      if (u.hostname && u.hostname.includes('.')) {
        return {
          raw: cleaned,
          normalizedUrl: `${u.protocol}//${u.host}${u.pathname === '/' ? '' : u.pathname}`,
          domain: u.hostname.replace(/^www\./i, '').toLowerCase(),
        };
      }
    } catch {
      // ignore invalid URL
    }
  }
  const bareMatch = text.match(/\b([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+)(?:\/[^\s"'<>]*)?/i);
  if (bareMatch) {
    const candidate = bareMatch[0].replace(/[),.;!?]+$/, '');
    const domain = bareMatch[1].replace(/^www\./i, '').toLowerCase();
    // Skip common file extensions mistaken for domains
    if (/\.(png|jpg|jpeg|webp|gif|pdf|csv|json|xml|txt|zip|js|ts|css|html)$/i.test(domain)) return null;
    if (domain.includes('.') && domain.length >= 4) {
      return {
        raw: candidate,
        normalizedUrl: `https://${candidate}`,
        domain,
      };
    }
  }
  return null;
}

function extractKeywordTerm(rawMessage: string): string | null {
  const patterns = [
    /(?:mot[\s-]?cl[ée]|keyword|requ[êe]te)\s*(?:«|"|'|:\s*|\s+)([^"»'\n]{2,80})/i,
    /(?:ajoute|suis|track|add)\s+(?:le\s+)?(?:mot[\s-]?cl[ée]|keyword)\s+["«']?([^"»'\n]{2,80})/i,
  ];
  for (const rx of patterns) {
    const m = rawMessage.match(rx);
    if (m && m[1]) {
      const cleaned = m[1].replace(/[.,;!?]+$/, '').trim();
      if (cleaned.length >= 2) return cleaned;
    }
  }
  return null;
}

function makeActionId(): string {
  return `act_${crypto.randomBytes(6).toString('hex')}`;
}

function makeMsgId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(5).toString('hex')}`;
}

function getScopedSites(actor: CopilotActorInfo): SiteRecord[] {
  const all = store.getSites(false);
  if (actor.allowedSiteIds === null) return all;
  const set = new Set(actor.allowedSiteIds);
  return all.filter((s) => set.has(s.id));
}

function pickActiveSite(sites: SiteRecord[], requestedSiteId?: string, textHint?: string): SiteRecord | undefined {
  if (requestedSiteId) {
    const match = sites.find((s) => s.id === requestedSiteId);
    if (match) return match;
  }
  if (textHint) {
    const lower = stripDiacritics(textHint);
    const byDomain = sites.find(
      (s) =>
        lower.includes(stripDiacritics(s.normalizedDomain)) ||
        (s.siteName && lower.includes(stripDiacritics(s.siteName)))
    );
    if (byDomain) return byDomain;
  }
  return sites[0];
}

function buildPlainSiteSnapshot(site: SiteRecord, perms: CopilotPermissionSettings, isAgencyView: boolean) {
  const audits = perms.readAudits ? store.getAudits(site.id) : [];
  const latestAudit = audits[0];
  const crawls = perms.readAudits ? store.getCrawlJobs(site.id) : [];
  const latestCrawl = crawls[0];
  const rollups = perms.readAnalytics ? store.getRollups(site.id, 30) : [];
  const eventsCount = perms.readAnalytics ? store.getEventsBuffer(site.id, 50).length : 0;
  const botHits = perms.readAnalytics ? store.getBotHits(site.id) : [];
  const keywords = perms.readKeywords ? store.getKeywords(site.id) : [];
  const serpObs = perms.readKeywords ? store.getSerpObservations(site.id) : [];
  const sitemaps = perms.readSearch ? store.getSearchSitemaps(site.id) : [];
  const fixItems = perms.readRepairs ? store.getFixItems(site.id) : [];
  const diffGuards = perms.readRepairs ? store.getSeoDiffGuards(site.id) : [];
  const competitors = store.getCompetitors(site.id);
  const opportunities = store.getSemanticOpportunities(site.id);
  const incidents = store.getRecoveryIncidents(site.id);
  const b2Assets = store.getB2Assets(site.id);
  const socialChannels = store.getSocialChannels(site.id);
  const localData = store.getLocalSuiteData(site.id);
  const proofRows = perms.readSearch ? store.getProofOfIndexMatrix(site.id) : [];

  const geoMentions = store.getGeoMentions(site.id);
  const contentDrafts = store.getContentDrafts(site.id);
  const ideaAnalyses = store.getIdeaAnalyses(site.id);
  const linkProspects = store.getLinkProspects(site.id);

  const last7 = rollups.slice(-7);
  const prev7 = rollups.slice(-14, -7);
  const vis30 = rollups.reduce((s, r) => s + r.uniqueVisitors, 0);
  const pv30 = rollups.reduce((s, r) => s + r.pageviews, 0);
  const conv30 = rollups.reduce((s, r) => s + r.conversions, 0);
  const rev30 = rollups.reduce((s, r) => s + (r.revenueEstimatedUsd || 0), 0);
  const avgBounce30 = rollups.length
    ? Math.round(rollups.reduce((s, r) => s + r.bounceRatePct, 0) / rollups.length)
    : null;
  const visLast7 = last7.reduce((s, r) => s + r.uniqueVisitors, 0);
  const visPrev7 = prev7.reduce((s, r) => s + r.uniqueVisitors, 0);
  const visDeltaPct =
    prev7.length >= 3 && visPrev7 > 0 ? Math.round(((visLast7 - visPrev7) / visPrev7) * 100) : null;

  const criticalIssues = latestAudit ? latestAudit.issues.filter((i) => i.severity === 'critical') : [];
  const warningIssues = latestAudit ? latestAudit.issues.filter((i) => i.severity === 'warning') : [];
  const pendingFixes = fixItems.filter((f) => f.status === 'proposed' || f.status === 'approved');
  const appliedFixes = fixItems.filter((f) => f.status === 'applied');
  const top10Kws = keywords.filter((k) => k.positionObserved !== null && k.positionObserved <= 10);
  const strikingKws = keywords.filter(
    (k) => k.positionObserved !== null && k.positionObserved >= 11 && k.positionObserved <= 20
  );
  const missingAltAssets = b2Assets.filter((a) => a.seoStatus === 'missing_alt');
  const openIncidents = incidents.filter((i) => i.status !== 'closed');
  const detectedOpps = opportunities.filter((o) => o.status === 'detected');
  const recentRegressions = diffGuards.filter((g) => g.causalVerdict === 'regression_alert');

  return {
    site,
    audits,
    latestAudit,
    latestCrawl,
    rollups,
    eventsCount,
    botHits,
    keywords,
    serpObs,
    sitemaps,
    fixItems,
    pendingFixes,
    appliedFixes,
    diffGuards,
    recentRegressions,
    competitors,
    opportunities,
    detectedOpps,
    incidents,
    openIncidents,
    b2Assets,
    missingAltAssets,
    socialChannels,
    localData,
    proofRows,
    geoMentions,
    contentDrafts,
    ideaAnalyses,
    linkProspects,
    metrics: {
      vis30,
      pv30,
      conv30,
      rev30,
      avgBounce30,
      visLast7,
      visPrev7,
      visDeltaPct,
      criticalIssuesCount: criticalIssues.length,
      warningIssuesCount: warningIssues.length,
      top10Count: top10Kws.length,
      strikingCount: strikingKws.length,
    },
    criticalIssues,
    warningIssues,
    top10Kws,
    strikingKws,
    isAgencyView,
  };
}

function buildPendingAction(params: {
  type: CopilotPendingAction['type'];
  title: string;
  summary: string;
  targetView: string;
  targetSiteId?: string;
  targetUrl?: string;
  requiredPermission: keyof CopilotPermissionSettings;
  estimatedCredits?: number;
  directLinkLabel: string;
  actionParams: CopilotPendingAction['params'];
}): CopilotPendingAction {
  return {
    id: makeActionId(),
    type: params.type,
    title: params.title,
    summary: params.summary,
    targetView: params.targetView,
    targetSiteId: params.targetSiteId,
    targetUrl: params.targetUrl,
    requiredPermission: params.requiredPermission,
    estimatedCredits: params.estimatedCredits ?? 0,
    status: 'pending',
    params: params.actionParams,
    directLinkLabel: params.directLinkLabel,
    createdAt: new Date().toISOString(),
  };
}

function formatSiteScoreSentence(site: SiteRecord, lang: Lang): string {
  return lang === 'fr'
    ? `Score SEO actuel : ${site.seoScore}/100, ${site.criticalIssuesCount} alerte(s) critique(s)`
    : `Current SEO score: ${site.seoScore}/100, ${site.criticalIssuesCount} critical alert(s)`;
}

export function buildCopilotBriefing(params: {
  actor: CopilotActorInfo;
  siteId?: string;
  lang: Lang | CopilotLang;
  brandName?: string;
}): CopilotBriefingPayload {
  const { actor, siteId } = params;
  const fullLang: CopilotLang = normalizeCopilotLang(params.lang, 'fr');
  const lang: Lang = fullLang === 'fr' ? 'fr' : 'en';
  const isExtraLang = fullLang !== 'fr' && fullLang !== 'en';
  const brandName = params.brandName || 'Genuis Copilot';
  const perms = store.getCopilotPermissions(actor.ownerKey);
  const sites = getScopedSites(actor);
  const site = pickActiveSite(sites, siteId);

  const cacheKey = `owner:${actor.ownerKey}:site:${site?.id || 'none'}:lang:${fullLang}:b:${brandName}`;
  const cached = copilotBriefingCache.get(cacheKey) as CopilotBriefingPayload | undefined;
  if (cached) return cached;

  const briefingLabel = (
    key: 'activeSites' | 'seoScore' | 'visitors' | 'notMeasured' | 'criticalAlerts' | 'trackedKeywords' | 'siteProfile'
  ): string => {
    const map: Record<typeof key, Record<CopilotLang, string>> = {
      activeSites: { fr: 'Sites actifs', en: 'Active sites', es: 'Sitios activos', de: 'Aktive Websites', pt: 'Sites ativos', it: 'Siti attivi', ar: 'المواقع النشطة', nl: 'Actieve sites' },
      seoScore: { fr: 'Score SEO', en: 'SEO Score', es: 'Puntuación SEO', de: 'SEO-Wert', pt: 'Pontuação SEO', it: 'Punteggio SEO', ar: 'درجة السيو', nl: 'SEO-score' },
      visitors: { fr: 'Visiteurs (30j)', en: 'Visitors (30d)', es: 'Visitantes (30d)', de: 'Besucher (30T)', pt: 'Visitantes (30d)', it: 'Visitatori (30g)', ar: 'الزوار (30 يوماً)', nl: 'Bezoekers (30d)' },
      notMeasured: { fr: 'Non mesuré', en: 'Not measured', es: 'No medido', de: 'Nicht gemessen', pt: 'Não medido', it: 'Non misurato', ar: 'غير مقاس', nl: 'Niet gemeten' },
      criticalAlerts: { fr: 'Alertes critiques', en: 'Critical alerts', es: 'Alertas críticas', de: 'Kritische Warnungen', pt: 'Alertas críticos', it: 'Avvisi critici', ar: 'تنبيهات حرجة', nl: 'Kritieke meldingen' },
      trackedKeywords: { fr: 'Mots-clés suivis', en: 'Tracked keywords', es: 'Palabras clave', de: 'Keywords', pt: 'Palavras-chave', it: 'Parole chiave', ar: 'الكلمات المفتاحية', nl: 'Zoekwoorden' },
      siteProfile: { fr: 'Profil site', en: 'Site profile', es: 'Perfil sitio', de: 'Website-Profil', pt: 'Perfil do site', it: 'Profilo sito', ar: 'ملف الموقع', nl: 'Siteprofiel' },
    };
    return map[key][fullLang] || map[key].en;
  };

  if (!site) {
    const written = isExtraLang
      ? translateTopicLine(fullLang, 'briefing_no_site')
      : lang === 'fr'
        ? `Aucun site n’est encore enregistré sur votre espace. Ajoutez votre premier lien ou collez-le dans le chat pour que je prépare votre premier audit.`
        : `No site is registered on your workspace yet. Add your first URL or paste it in the chat so I can prepare your first audit.`;
    return {
      generatedAt: new Date().toISOString(),
      brandName,
      writtenSummary: written,
      spokenScript: written,
      alertsCount: 0,
      criticalCount: 0,
      evidence: [
        {
          label: briefingLabel('activeSites'),
          value: '0',
          source: 'Portfolio',
          veracity: 'measured',
        },
      ],
    };
  }

  const snapKey = `site:${site.id}:p:${Number(perms.readAnalytics)}${Number(perms.readSearch)}${Number(perms.readKeywords)}${Number(perms.readAudits)}${Number(perms.readRepairs)}:ag:${Number(actor.isAgency)}`;
  let snap = copilotSnapshotCache.get(snapKey) as ReturnType<typeof buildPlainSiteSnapshot> | undefined;
  if (!snap) {
    snap = buildPlainSiteSnapshot(site, perms, actor.isAgency);
    copilotSnapshotCache.set(snapKey, snap);
  }
  const alertsCount = snap.metrics.criticalIssuesCount + snap.openIncidents.length + snap.recentRegressions.length;
  const evidence: CopilotEvidenceItem[] = [
    {
      label: briefingLabel('seoScore'),
      value: `${site.seoScore}/100`,
      source: snap.latestAudit ? 'Audit' : briefingLabel('siteProfile'),
      veracity: snap.latestAudit ? 'measured' : 'not_measured',
    },
    {
      label: briefingLabel('visitors'),
      value: snap.rollups.length > 0 ? snap.metrics.vis30.toLocaleString(getSpeechLocale(fullLang)) : briefingLabel('notMeasured'),
      source: 'Analytics',
      veracity: snap.rollups.length > 0 ? 'measured' : 'not_measured',
    },
    {
      label: briefingLabel('criticalAlerts'),
      value: String(snap.metrics.criticalIssuesCount),
      source: 'Audit',
      veracity: snap.latestAudit ? 'measured' : 'not_measured',
    },
    {
      label: briefingLabel('trackedKeywords'),
      value: `${snap.keywords.length} (${snap.metrics.top10Count} Top 10)`,
      source: 'Keyword',
      veracity: snap.keywords.length > 0 ? 'measured' : 'not_measured',
    },
  ];

  const trendFr =
    snap.metrics.visDeltaPct !== null
      ? snap.metrics.visDeltaPct >= 0
        ? `Votre audience sur 7 jours progresse de +${snap.metrics.visDeltaPct}%.`
        : `Votre audience sur 7 jours recule de ${snap.metrics.visDeltaPct}%.`
      : snap.rollups.length > 0
        ? `Je dispose de ${snap.rollups.length} jour(s) d’historique de trafic (${snap.metrics.vis30} visiteurs).`
        : `La balise de trafic ne remonte pas encore de données mesurées sur ce site.`;

  const trendEn =
    snap.metrics.visDeltaPct !== null
      ? snap.metrics.visDeltaPct >= 0
        ? `Your 7-day audience is up by +${snap.metrics.visDeltaPct}%.`
        : `Your 7-day audience is down by ${snap.metrics.visDeltaPct}%.`
      : snap.rollups.length > 0
        ? `I have ${snap.rollups.length} day(s) of traffic history (${snap.metrics.vis30} visitors).`
        : `No measured tracking data has been recorded on this site yet.`;

  const nextActionFr =
    !snap.latestAudit
      ? `Priorité : lancer un premier audit technique.`
      : snap.metrics.criticalIssuesCount > 0
        ? `Priorité : corriger les ${snap.metrics.criticalIssuesCount} alerte(s) critique(s), à commencer par « ${snap.criticalIssues[0]?.title || 'le premier blocage'} ».`
        : snap.pendingFixes.length > 0
          ? `${snap.pendingFixes.length} correction(s) prête(s) attendent votre validation.`
          : snap.keywords.length === 0
            ? `Ajoutez quelques mots-clés stratégiques pour suivre vos positions.`
            : `Votre base technique est saine : poursuivez avec vos mots-clés proches du Top 10 (${snap.metrics.strikingCount}).`;

  const nextActionEn =
    !snap.latestAudit
      ? `Priority: run your first technical audit.`
      : snap.metrics.criticalIssuesCount > 0
        ? `Priority: resolve the ${snap.metrics.criticalIssuesCount} critical issue(s), starting with "${snap.criticalIssues[0]?.title || 'top blocker'}".`
        : snap.pendingFixes.length > 0
          ? `${snap.pendingFixes.length} prepared fix(es) are waiting for your review.`
          : snap.keywords.length === 0
            ? `Add target keywords to start tracking rankings.`
            : `Your technical base looks healthy: focus on your ${snap.metrics.strikingCount} striking-distance keyword(s).`;

  const extraBriefing = isExtraLang
    ? translateTopicLine(fullLang, 'briefing_summary', {
        site: site.siteName,
        score: site.seoScore,
        crit: snap.metrics.criticalIssuesCount,
        vis: snap.metrics.vis30,
        kw: snap.keywords.length,
      })
    : '';

  const writtenSummary = isExtraLang
    ? extraBriefing
    : lang === 'fr'
      ? `Briefing pour **${site.siteName}** (${site.normalizedDomain})\n\n• ${formatSiteScoreSentence(site, lang)}\n• ${trendFr}\n• Mots-clés : ${snap.keywords.length} suivi(s), dont ${snap.metrics.top10Count} en Top 10 et ${snap.metrics.strikingCount} en positions 11–20.\n• Incidents ouverts : ${snap.openIncidents.length} · Corrections en attente : ${snap.pendingFixes.length}\n\n${nextActionFr}`
      : `Briefing for **${site.siteName}** (${site.normalizedDomain})\n\n• ${formatSiteScoreSentence(site, lang)}\n• ${trendEn}\n• Keywords: ${snap.keywords.length} tracked, including ${snap.metrics.top10Count} in Top 10 and ${snap.metrics.strikingCount} in positions 11–20.\n• Open incidents: ${snap.openIncidents.length} · Pending fixes: ${snap.pendingFixes.length}\n\n${nextActionEn}`;

  const spokenScript = isExtraLang
    ? extraBriefing
    : lang === 'fr'
      ? `Bonjour, voici votre briefing pour ${site.siteName}. Votre score SEO est de ${site.seoScore} sur 100 avec ${snap.metrics.criticalIssuesCount} alerte critique. ${trendFr} Vous suivez ${snap.keywords.length} mots-clés dont ${snap.metrics.top10Count} en première page. ${nextActionFr}`
      : `Hello, here is your briefing for ${site.siteName}. Your SEO score is ${site.seoScore} out of 100 with ${snap.metrics.criticalIssuesCount} critical alert. ${trendEn} You track ${snap.keywords.length} keywords with ${snap.metrics.top10Count} on page one. ${nextActionEn}`;

  const payload: CopilotBriefingPayload = {
    generatedAt: new Date().toISOString(),
    brandName,
    siteId: site.id,
    siteName: site.siteName,
    writtenSummary,
    spokenScript,
    alertsCount,
    criticalCount: snap.metrics.criticalIssuesCount,
    evidence,
  };
  copilotBriefingCache.set(cacheKey, payload);
  return payload;
}

export function generateCopilotReply(params: {
  actor: CopilotActorInfo;
  message: string;
  lang: Lang | CopilotLang | string;
  tone: CopilotTone;
  activeSiteId?: string;
  activeView?: string;
  inputKind?: 'text' | 'voice';
  currency?: string;
  previousLang?: CopilotLang;
  lockedLang?: CopilotLang | 'auto';
  contextMemory?: CopilotContextMemory;
  recentMessages?: CopilotMessage[];
  appBaseUrl?: string;
}): {
  assistantMessage: CopilotMessage;
  siteContextId?: string;
  detectedLang: CopilotLang;
  contextMemory: CopilotContextMemory;
  autoResolvePendingAction?: { actionId: string; decision: 'confirm' | 'cancel' };
} {
  const { actor, message, tone, activeSiteId, activeView, previousLang, lockedLang, contextMemory, recentMessages } = params;
  const uiFallback = normalizeCopilotLang(params.lang, 'fr');
  const perms = store.getCopilotPermissions(actor.ownerKey);
  const sites = getScopedSites(actor);
  const extractedUrl = extractUrlOrDomain(message);
  // Site-First resolution: identify active site BEFORE resolving language so site language guides the default turn
  const site = pickActiveSite(sites, activeSiteId || contextMemory?.lastSiteId, extractedUrl?.domain || message);
  const siteAuditLang = site ? store.getAudits(site.id)[0]?.languageProfile?.htmlLangAttr || store.getAudits(site.id)[0]?.languageProfile?.detectedLang : undefined;
  const siteLang = site?.language || siteAuditLang || undefined;

  const detectedLang: CopilotLang = resolveTurnCopilotLang({
    message,
    siteLang,
    uiLang: uiFallback,
    previousTurnLang: previousLang,
    lockedLang,
  });
  // Existing FR/EN rich handlers use `lang: 'fr' | 'en'`, while ES/DE/PT/IT/AR/NL use full 8L multilingual templates
  const lang: Lang = detectedLang === 'fr' ? 'fr' : 'en';
  const isExtraLang = detectedLang !== 'fr' && detectedLang !== 'en';

  const resolvedCurrency = getCurrencyByCode(
    params.currency ||
      (actor.isAgency ? store.getAgencyProfile(actor.isAdmin ? undefined : actor.email).defaultCurrency : undefined) ||
      (detectedLang === 'fr' ? 'XOF' : 'USD')
  ).code;
  const localeCode = getSpeechLocale(detectedLang);
  let norm = stripDiacritics(message);
  const now = new Date().toISOString();

  // Elliptical context continuity ("et les details ?", "more details", "y los detalles?", "und die details?", "refais")
  const words = norm.split(/\s+/).filter(Boolean);
  if (words.length <= 4 && contextMemory?.lastModule) {
    if (/\b(details?|plus|more|et\b|y\b|und\b|e\b|en\b|status|etat|estado)\b/.test(norm) && !/\b(audit|trafic|traffic|keyword|mot|prix|price)\b/.test(norm)) {
      if (contextMemory.lastModule === 'audit') norm = `${norm} erreur audit`;
      else if (contextMemory.lastModule === 'analytics') norm = `${norm} trafic visitors`;
      else if (contextMemory.lastModule === 'keywords') norm = `${norm} keyword position`;
      else if (contextMemory.lastModule === 'pricing') norm = `${norm} pricing plans`;
      else if (contextMemory.lastModule === 'searchControl') norm = `${norm} search control index`;
    }
  }

  // Deterministic read-only compiled reply cache check (<1ms response on repeat questions)
  const hasActivePending = Boolean(
    Array.isArray(recentMessages) && recentMessages.some((m) => m.role === 'assistant' && m.pendingAction?.status === 'pending')
  );
  const looksMutatingOrAction = /\b(audit|crawl|ajoute|add|cree|create|corrige|fix|applique|apply|scan|detect|lance|run|guide|ouvre|open|supprime|delete|verifie|verify|upgrade|payer|buy)\b/.test(norm);
  const replyCacheKey =
    !extractedUrl && !hasActivePending && !looksMutatingOrAction
      ? `owner:${actor.ownerKey}:site:${site?.id || 'none'}:su:${site?.updatedAt || '0'}:p:${Number(perms.readAnalytics)}${Number(perms.readSearch)}${Number(perms.readKeywords)}${Number(perms.readAudits)}${Number(perms.readRepairs)}:l:${detectedLang}:t:${tone}:c:${resolvedCurrency}:q:${norm.slice(0, 120)}`
      : '';

  if (replyCacheKey) {
    const cachedReply = copilotReplyCache.get(replyCacheKey) as
      | {
          assistantMessage: CopilotMessage;
          siteContextId?: string;
          detectedLang: CopilotLang;
          contextMemory: CopilotContextMemory;
        }
      | undefined;
    if (cachedReply) {
      return {
        ...cachedReply,
        assistantMessage: {
          ...cachedReply.assistantMessage,
          id: makeMsgId('asst'),
          createdAt: now,
        },
      };
    }
  }

  const makeReply = (opts: {
    text: string;
    spokenSummary: string;
    veracity: CopilotVeracity;
    evidence?: CopilotEvidenceItem[];
    pendingAction?: CopilotPendingAction;
    navigationHint?: CopilotNavigationHint;
    guideHint?: CopilotGuideHint;
    suggestedFollowUps?: string[];
    autoResolvePendingAction?: { actionId: string; decision: 'confirm' | 'cancel' };
  }) => {
    const built = {
      siteContextId: site?.id,
      detectedLang,
      contextMemory: {
        lastSiteId: site?.id || contextMemory?.lastSiteId,
        lastModule: opts.navigationHint?.view || opts.guideHint?.targetView || contextMemory?.lastModule || activeView,
        lastActionType: opts.pendingAction?.type || contextMemory?.lastActionType,
      },
      autoResolvePendingAction: opts.autoResolvePendingAction,
      assistantMessage: {
        id: makeMsgId('asst'),
        role: 'assistant' as const,
        text: opts.text,
        spokenSummary: opts.spokenSummary,
        veracity: opts.veracity,
        tone,
        detectedLang,
        dir: isRtlLang(detectedLang) ? ('rtl' as const) : ('ltr' as const),
        evidence: opts.evidence,
        pendingAction: opts.pendingAction,
        navigationHint: opts.navigationHint,
        guideHint: opts.guideHint,
        suggestedFollowUps: opts.suggestedFollowUps,
        brandName: 'Genuis Copilot',
        createdAt: now,
      },
    };
    if (replyCacheKey && !opts.pendingAction && !opts.autoResolvePendingAction) {
      copilotReplyCache.set(replyCacheKey, built);
    }
    return built;
  };

  // --------------------------------------------------------------------------
  // 0. Multi-Turn Memory: Handle instant "oui/ok/yes/sí/ja/نعم" or "non/no/cancel"
  //    when the last assistant turn proposed a pending confirmation action.
  // --------------------------------------------------------------------------
  if (Array.isArray(recentMessages) && recentMessages.length > 0) {
    const lastPending = [...recentMessages]
      .reverse()
      .find((m) => m.role === 'assistant' && m.pendingAction?.status === 'pending')?.pendingAction;
    if (lastPending) {
      if (isAffirmativeMessage(message)) {
        return makeReply({
          text: isExtraLang
            ? `✓ ${lastPending.title}`
            : lang === 'fr'
              ? `Parfait, j’exécute : **${lastPending.title}**…`
              : `Confirmed, executing: **${lastPending.title}**…`,
          spokenSummary: lastPending.title,
          veracity: 'measured',
          autoResolvePendingAction: { actionId: lastPending.id, decision: 'confirm' },
        });
      }
      if (isNegativeMessage(message)) {
        return makeReply({
          text: isExtraLang
            ? translateTopicLine(detectedLang, 'action_cancelled')
            : lang === 'fr'
              ? `D’accord, j’ai annulé : **${lastPending.title}**.`
              : `Okay, cancelled: **${lastPending.title}**.`,
          spokenSummary: isExtraLang
            ? translateTopicLine(detectedLang, 'action_cancelled')
            : lang === 'fr'
              ? `Action annulée.`
              : `Action cancelled.`,
          veracity: 'measured',
          autoResolvePendingAction: { actionId: lastPending.id, decision: 'cancel' },
        });
      }
    }
  }

  // Cached per-site snapshot helper (45s TTL) to cut redundant store reads
  const getCachedSnap = (targetSite: SiteRecord) => {
    const pHash = `${Number(perms.readAnalytics)}${Number(perms.readSearch)}${Number(perms.readKeywords)}${Number(perms.readAudits)}${Number(perms.readRepairs)}`;
    const sKey = `site:${targetSite.id}:p:${pHash}:ag:${Number(actor.isAgency)}`;
    const hit = copilotSnapshotCache.get(sKey) as ReturnType<typeof buildPlainSiteSnapshot> | undefined;
    if (hit) return hit;
    const built = buildPlainSiteSnapshot(targetSite, perms, actor.isAgency);
    copilotSnapshotCache.set(sKey, built);
    return built;
  };

  // Universal multilingual intent checks for instant mirroring (ES/DE/PT/IT/AR/NL)
  if (isExtraLang) {
    const navOpen = (view: string) =>
      translateTopicLine(detectedLang, 'nav_open', { label: getLocalizedViewLabel(view, detectedLang) });

    if (/\b(servicios?|dienst\w*|servicos?|servizi|servicios\s+expertos)\b/.test(norm) || /خدمات|خبراء/.test(message)) {
      const paidServices = store.getPaidServices().filter((s) => s.enabled !== false);
      const list = paidServices
        .slice(0, 6)
        .map((sv) => {
          const svName = sv.labelEn || sv.labelFr;
          if (sv.billingMode === 'included') return `• **${svName}**`;
          if (sv.billingMode === 'credits') return `• **${svName}**: **${sv.creditsCost} cr.**`;
          return `• **${svName}**: **${formatMoneyConverted(sv.priceUsd, 'USD', resolvedCurrency, localeCode)}**`;
        })
        .join('\n') || '—';
      const txt = translateTopicLine(detectedLang, 'paid_services_header', { cur: resolvedCurrency, list });
      return makeReply({
        text: txt,
        spokenSummary: txt.replace(/\*\*/g, '').slice(0, 260),
        veracity: 'measured',
        navigationHint: { view: 'pricing', label: navOpen('pricing') },
        suggestedFollowUps: getLocalizedFollowUps(detectedLang),
      });
    }

    const isPricingQ = /\b(precio|precios|plan|planes|credito|creditos|saldo|venta|ventas|preis|preise|tarif|tarife|guthaben|umsatz|plano|planos|preco|precos|vendas|prezzi|piani|crediti|vendite|prijzen|plannen|verkoop)\b/.test(norm) || /سعر|أسعار|باقة|رصيد|مبيعات/.test(message);
    if (isPricingQ) {
      const allPlansX = store.getPlans();
      const safePlanX = actor.plan || allPlansX[0] || { code: 'free', name: 'Free', sitesLimit: 1 };
      const safeCreditsX = Number(actor.creditsBalance ?? 0);
      const cat = formatPlanCatalogLine(allPlansX, safePlanX.code, resolvedCurrency, detectedLang);
      const txt = translateTopicLine(detectedLang, 'pricing_header', {
        cur: resolvedCurrency,
        role: getLocalizedRoleLabel(actor.role, detectedLang),
        plan: safePlanX.name,
        sites: sites.length,
        limit: safePlanX.sitesLimit,
        credits: safeCreditsX,
        catalog: cat,
      });
      return makeReply({
        text: txt,
        spokenSummary: txt.replace(/\*\*/g, '').slice(0, 260),
        veracity: 'measured',
        navigationHint: { view: 'pricing', label: navOpen('pricing') },
        guideHint: { guideId: 'pricing', targetView: 'pricing', label: '→' },
        suggestedFollowUps: getLocalizedFollowUps(detectedLang),
      });
    }

    if (actor.isAgency && (/\b(cliente|clientes|factura|facturas|kunde|kunden|rechnung|portafolio|fatura|preventivo|fattura|klant)\b/.test(norm) || /عميل|فاتورة|وكالة/.test(message))) {
      const clients = store.getAgencyClients(actor.email, actor.isAdmin);
      const quotes = store.getAgencyQuotes(actor.email, actor.isAdmin);
      const invoices = store.getAgencyInvoices(actor.email, actor.isAdmin);
      const unpaid = invoices.filter((i) => i.status === 'sent' || i.status === 'overdue').length;
      const paidEur = invoices.filter((i) => i.status === 'paid').reduce((s, i) => s + parsePriceLabelToEur(`${i.total} ${i.currency || 'EUR'}`), 0);
      const profile = store.getAgencyProfile(actor.isAdmin ? undefined : actor.email);
      const txt = translateTopicLine(detectedLang, 'agency_header', {
        agency: profile.agencyName || 'Agency',
        clients: clients.length,
        sites: sites.length,
        quotes: quotes.length,
        invoices: invoices.length,
        unpaid,
        paid: formatMoneyFromEur(paidEur, resolvedCurrency, localeCode),
      });
      return makeReply({
        text: txt,
        spokenSummary: txt.replace(/\*\*/g, '').slice(0, 260),
        veracity: 'measured',
        navigationHint: { view: 'agencyHome', label: navOpen('agencyHome') },
        suggestedFollowUps: getLocalizedFollowUps(detectedLang),
      });
    }

    if (/\b(guia|guiame|fuhr|gids|guidami|guia-me|guide)\b/.test(norm) || /أرشدني|دليل|مساعدة/.test(message)) {
      const targetView = activeView || 'overview';
      const viewTitle = getLocalizedViewLabel(targetView, detectedLang);
      const txt = translateTopicLine(detectedLang, 'confirm_guide', { label: viewTitle });
      return makeReply({
        text: txt,
        spokenSummary: txt.replace(/\*\*/g, ''),
        veracity: 'measured',
        guideHint: { guideId: targetView === 'overview' ? 'onboarding' : 'overview', targetView, label: navOpen(targetView) },
      });
    }

    // Pasted URL -> propose add_site or run_audit in user's exact language
    if (extractedUrl && (!site || site.normalizedDomain !== extractedUrl.domain)) {
      const pending = perms.proposeActions
        ? buildPendingAction({
            type: 'add_site',
            title: extractedUrl.domain,
            summary: extractedUrl.normalizedUrl,
            targetView: 'overview',
            targetUrl: extractedUrl.normalizedUrl,
            requiredPermission: 'executeSiteCreate',
            directLinkLabel: extractedUrl.domain,
            actionParams: { siteUrl: extractedUrl.normalizedUrl, domain: extractedUrl.domain },
          })
        : undefined;
      const txt = translateTopicLine(detectedLang, 'confirm_add_site', { domain: extractedUrl.domain, url: extractedUrl.normalizedUrl });
      return makeReply({
        text: `${txt}\n\n${translateTopicLine(detectedLang, 'confirm_yes_prompt')}`,
        spokenSummary: txt.replace(/\*\*/g, ''),
        veracity: 'measured',
        pendingAction: pending,
      });
    }

    if (!site) {
      const txt = translateTopicLine(detectedLang, 'no_site');
      return makeReply({
        text: txt,
        spokenSummary: txt.replace(/\*\*/g, '').slice(0, 260),
        veracity: 'not_measured',
        guideHint: { guideId: 'add_site', targetView: 'overview', label: '→' },
      });
    }

    const snapX = getCachedSnap(site);

    if (/\b(correccion\w*|korrektur\w*|fix\w*|correca\w*|correzion\w*|repar\w*)\b/.test(norm) || /إصلاح|تصحيح/.test(message)) {
      if (/\b(gener\w*|erstell\w*|ger\w*|prepar\w*)\b/.test(norm) || /إنشاء|توليد/.test(message)) {
        const pending = perms.proposeActions
          ? buildPendingAction({
              type: 'generate_standard_fixes',
              title: `${getLocalizedViewLabel('audit', detectedLang)} — ${site.normalizedDomain}`,
              summary: site.siteUrl,
              targetView: 'audit',
              targetSiteId: site.id,
              requiredPermission: 'executeRepairs',
              directLinkLabel: getLocalizedViewLabel('audit', detectedLang),
              actionParams: { siteId: site.id },
            })
          : undefined;
        const txt = translateTopicLine(detectedLang, 'confirm_fixes_gen', { site: site.siteName });
        return makeReply({
          text: `${txt}\n\n${translateTopicLine(detectedLang, 'confirm_yes_prompt')}`,
          spokenSummary: txt.replace(/\*\*/g, ''),
          veracity: 'measured',
          pendingAction: pending,
        });
      }
      if (snapX.pendingFixes.length > 0 && perms.proposeActions) {
        const target = snapX.pendingFixes[0];
        const pending = buildPendingAction({
          type: 'apply_safe_fix',
          title: target.title,
          summary: target.targetUrl,
          targetView: 'audit',
          targetSiteId: site.id,
          requiredPermission: 'executeRepairs',
          directLinkLabel: getLocalizedViewLabel('audit', detectedLang),
          actionParams: { siteId: site.id, fixId: target.id },
        });
        const txt = translateTopicLine(detectedLang, 'confirm_fix', { title: target.title, site: site.siteName });
        return makeReply({
          text: `${txt}\n\n${translateTopicLine(detectedLang, 'confirm_yes_prompt')}`,
          spokenSummary: txt.replace(/\*\*/g, ''),
          veracity: 'measured',
          pendingAction: pending,
        });
      }
    }

    if (/\b(crawl|rastreo|scansione|crall)\b/.test(norm) || /زحف|مسح/.test(message)) {
      const pending = perms.proposeActions
        ? buildPendingAction({
            type: 'run_crawl',
            title: `Crawl — ${site.normalizedDomain}`,
            summary: site.siteUrl,
            targetView: 'audit',
            targetSiteId: site.id,
            targetUrl: site.siteUrl,
            requiredPermission: 'executeAuditCrawl',
            directLinkLabel: getLocalizedViewLabel('audit', detectedLang),
            actionParams: { siteId: site.id, maxUrls: 8 },
          })
        : undefined;
      const txt = translateTopicLine(detectedLang, 'confirm_crawl', { domain: site.normalizedDomain });
      return makeReply({
        text: `${txt}\n\n${translateTopicLine(detectedLang, 'confirm_yes_prompt')}`,
        spokenSummary: txt.replace(/\*\*/g, ''),
        veracity: 'measured',
        pendingAction: pending,
      });
    }

    if (/\b(audit|auditar|auditoria|pruf|prufen|pruefe|audite|verifica|kontrol|controleer)\b/.test(norm) || /تدقيق|فحص/.test(message)) {
      const pending = perms.proposeActions
        ? buildPendingAction({
            type: 'run_audit',
            title: `Audit — ${site.normalizedDomain}`,
            summary: site.siteUrl,
            targetView: 'audit',
            targetSiteId: site.id,
            targetUrl: site.siteUrl,
            requiredPermission: 'executeAuditCrawl',
            directLinkLabel: getLocalizedViewLabel('audit', detectedLang),
            actionParams: { siteId: site.id, auditType: 'express' },
          })
        : undefined;
      const txt = translateTopicLine(detectedLang, 'confirm_audit', { site: site.siteName, domain: site.normalizedDomain });
      return makeReply({
        text: `${txt}\n\n${translateTopicLine(detectedLang, 'confirm_yes_prompt')}`,
        spokenSummary: txt.replace(/\*\*/g, ''),
        veracity: 'measured',
        pendingAction: pending,
      });
    }

    if (/\b(recovery|caida|drop|einbruch|queda|calo|daling)\b/.test(norm) || /هبوط|انخفاض/.test(message)) {
      const pending = perms.proposeActions
        ? buildPendingAction({
            type: 'scan_recovery',
            title: `Recovery — ${site.siteName}`,
            summary: site.normalizedDomain,
            targetView: 'intelligence',
            targetSiteId: site.id,
            requiredPermission: 'executeAuditCrawl',
            directLinkLabel: getLocalizedViewLabel('intelligence', detectedLang),
            actionParams: { siteId: site.id },
          })
        : undefined;
      const txt = translateTopicLine(detectedLang, 'confirm_recovery', { site: site.siteName });
      return makeReply({
        text: `${txt}\n\n${translateTopicLine(detectedLang, 'confirm_yes_prompt')}`,
        spokenSummary: txt.replace(/\*\*/g, ''),
        veracity: 'measured',
        pendingAction: pending,
      });
    }

    if (/\b(pagespeed|cwv|lcp|cls|inp|ttfb|velocidad|geschwindigkeit|velocidade|velocita|snelheid)\b/.test(norm) || /سرعة/.test(message)) {
      const dyn = snapX.latestAudit?.dynamicAudit;
      const txt = snapX.latestAudit
        ? translateTopicLine(detectedLang, 'pagespeed_header', {
            site: site.siteName,
            perf: site.seoScore,
            lcp: dyn ? Math.round(dyn.estimatedLcpSec * 1000) : site.loadSpeedMs,
            cls: dyn ? dyn.estimatedCls : '0.00',
            ttfb: site.loadSpeedMs,
          })
        : translateTopicLine(detectedLang, 'pagespeed_none', { site: site.siteName });
      return makeReply({
        text: txt,
        spokenSummary: txt.replace(/\*\*/g, '').slice(0, 260),
        veracity: snapX.latestAudit ? 'measured' : 'not_measured',
        navigationHint: { view: 'audit', siteId: site.id, label: navOpen('audit') },
        suggestedFollowUps: getLocalizedFollowUps(detectedLang, 'audit'),
      });
    }

    if (/\b(index\w*|sitemap\w*|robots|search control|canonical|indexacion|indexierung|indicizzazione)\b/.test(norm) || /فهرسة|خريطة/.test(message)) {
      const txt = translateTopicLine(detectedLang, 'search_control_header', {
        site: site.siteName,
        indexed: site.indexedPages,
        sitemaps: snapX.sitemaps.length,
        bots: snapX.botHits.length,
      });
      return makeReply({
        text: txt,
        spokenSummary: txt.replace(/\*\*/g, '').slice(0, 260),
        veracity: snapX.sitemaps.length > 0 || site.indexedPages > 0 ? 'measured' : 'not_measured',
        navigationHint: { view: 'searchControl', siteId: site.id, label: navOpen('searchControl') },
        suggestedFollowUps: getLocalizedFollowUps(detectedLang),
      });
    }

    if (/\b(geo|chatgpt|perplexity|claude|mencion\w*|zitat\w*|menzion\w*|vermelding\w*)\b/.test(norm) || /ذكر|ذكاء/.test(message)) {
      const positive = snapX.geoMentions.filter((g) => g.sentiment === 'positive').length;
      const txt = translateTopicLine(detectedLang, 'geo_header', {
        site: site.siteName,
        total: snapX.geoMentions.length,
        pos: positive,
      });
      return makeReply({
        text: txt,
        spokenSummary: txt.replace(/\*\*/g, '').slice(0, 260),
        veracity: snapX.geoMentions.length > 0 ? 'measured' : 'not_measured',
        navigationHint: { view: 'innovations', siteId: site.id, label: navOpen('innovations') },
        suggestedFollowUps: getLocalizedFollowUps(detectedLang),
      });
    }

    if (/\b(contenido|borrador\w*|entwurf\w*|rascunho\w*|bozz\w*|content|concept\w*)\b/.test(norm) || /محتوى|مسودة/.test(message)) {
      const list = snapX.contentDrafts.slice(0, 4).map((d) => `• **${d.title}** (${d.status})`).join('\n') || '—';
      const txt = translateTopicLine(detectedLang, 'content_header', {
        site: site.siteName,
        count: snapX.contentDrafts.length,
        list,
      });
      return makeReply({
        text: txt,
        spokenSummary: txt.replace(/\*\*/g, '').slice(0, 260),
        veracity: snapX.contentDrafts.length > 0 ? 'measured' : 'not_measured',
        navigationHint: { view: 'media', siteId: site.id, label: navOpen('media') },
      });
    }

    if (/\b(idea\w*|idee\w*|ideia\w*)\b/.test(norm) || /فكرة|أفكار/.test(message)) {
      const txt = translateTopicLine(detectedLang, 'ideas_header', {
        site: site.siteName,
        count: snapX.ideaAnalyses.length,
      });
      return makeReply({
        text: txt,
        spokenSummary: txt.replace(/\*\*/g, '').slice(0, 260),
        veracity: snapX.ideaAnalyses.length > 0 ? 'measured' : 'not_measured',
        navigationHint: { view: 'media', siteId: site.id, label: navOpen('media') },
      });
    }

    if (/\b(backlink\w*|netlinking|enlace\w*|verlink\w*)\b/.test(norm) || /روابط خلفية/.test(message)) {
      const txt = translateTopicLine(detectedLang, 'backlinks_header', {
        site: site.siteName,
        count: snapX.linkProspects.length,
      });
      return makeReply({
        text: txt,
        spokenSummary: txt.replace(/\*\*/g, '').slice(0, 260),
        veracity: snapX.linkProspects.length > 0 ? 'measured' : 'not_measured',
        navigationHint: { view: 'competitors', siteId: site.id, label: navOpen('competitors') },
      });
    }

    if (/\b(trafico|visitante|visitantes|besucher|traffico|trafego|verkeer)\b/.test(norm) || /زوار|زيارات|حركة/.test(message)) {
      const txt =
        snapX.rollups.length === 0
          ? translateTopicLine(detectedLang, 'traffic_none', { site: site.siteName })
          : translateTopicLine(detectedLang, 'traffic_header', {
              site: site.siteName,
              vis: snapX.metrics.vis30,
              pv: snapX.metrics.pv30,
              delta: snapX.metrics.visDeltaPct !== null ? `${snapX.metrics.visDeltaPct >= 0 ? '+' : ''}${snapX.metrics.visDeltaPct}%` : '—',
              conv: snapX.metrics.conv30,
              bounce: snapX.metrics.avgBounce30 ?? '—',
            });
      return makeReply({
        text: txt,
        spokenSummary: txt.replace(/\*\*/g, '').slice(0, 260),
        veracity: snapX.rollups.length > 0 ? 'measured' : 'not_measured',
        navigationHint: { view: 'analytics', siteId: site.id, label: navOpen('analytics') },
        suggestedFollowUps: getLocalizedFollowUps(detectedLang),
      });
    }

    if (/\b(palabra|palabras|schlussel|keyword|keywords|parola|parole|zoekwoord|zoekwoorden)\b/.test(norm) || /كلمة|كلمات/.test(message)) {
      const quoted = message.match(/["«“]([^"»”]{2,60})["»”]/);
      const wantsAddKwX = /\b(agreg\w*|anad\w*|fug\w*|hinzufug\w*|adic\w*|aggiung\w*|voeg\w*)\b/.test(norm) || /أضف|إضافة/.test(message);
      const unquotedMatch = !quoted && wantsAddKwX
        ? message.match(/(?:palabra\s+clave|palabras\s+clave|keyword|parola\s+chiave|zoekwoord|الكلمة المفتاحية)\s+([^\n,.!?]{2,50})/i)
        : null;
      const candidateTerm = (quoted?.[1] || unquotedMatch?.[1] || '').trim();
      if (candidateTerm && perms.proposeActions) {
        const term = candidateTerm;
        const pending = buildPendingAction({
          type: 'add_keyword',
          title: `+ ${term}`,
          summary: site.siteName,
          targetView: 'keywords',
          targetSiteId: site.id,
          requiredPermission: 'executeKeywords',
          directLinkLabel: getLocalizedViewLabel('keywords', detectedLang),
          actionParams: { siteId: site.id, term },
        });
        const txt = translateTopicLine(detectedLang, 'confirm_add_keyword', { term, site: site.siteName });
        return makeReply({
          text: `${txt}\n\n${translateTopicLine(detectedLang, 'confirm_yes_prompt')}`,
          spokenSummary: txt.replace(/\*\*/g, ''),
          veracity: 'measured',
          pendingAction: pending,
        });
      }
      const list = snapX.keywords
        .slice(0, 5)
        .map((k) => `• **${k.term}**: ${k.positionObserved !== null ? `#${k.positionObserved}` : '—'}`)
        .join('\n');
      const txt =
        snapX.keywords.length === 0
          ? translateTopicLine(detectedLang, 'keywords_none', { site: site.siteName })
          : translateTopicLine(detectedLang, 'keywords_header', {
              site: site.siteName,
              kw: snapX.keywords.length,
              top10: snapX.metrics.top10Count,
              strike: snapX.metrics.strikingCount,
              list,
            });
      return makeReply({
        text: txt,
        spokenSummary: txt.replace(/\*\*/g, '').slice(0, 260),
        veracity: snapX.keywords.length > 0 ? 'measured' : 'not_measured',
        navigationHint: { view: 'keywords', siteId: site.id, label: navOpen('keywords') },
        suggestedFollowUps: getLocalizedFollowUps(detectedLang),
      });
    }

    if (/\b(error|errores|fehler|erro|erros|errore|errori|fout|fouten)\b/.test(norm) || /خطأ|أخطاء/.test(message)) {
      if (!snapX.latestAudit) {
        const txt = translateTopicLine(detectedLang, 'audit_none', { site: site.siteName });
        return makeReply({
          text: txt,
          spokenSummary: txt.replace(/\*\*/g, ''),
          veracity: 'not_measured',
        });
      }
      const list = [...snapX.criticalIssues, ...snapX.warningIssues].slice(0, 4).map((i, idx) => `${idx + 1}. ${i.title}`).join('\n');
      const txt = translateTopicLine(detectedLang, 'audit_header', {
        site: site.siteName,
        score: site.seoScore,
        speed: site.loadSpeedMs,
        crit: snapX.metrics.criticalIssuesCount,
        warn: snapX.metrics.warningIssuesCount,
        list: list || '—',
      });
      return makeReply({
        text: txt,
        spokenSummary: txt.replace(/\*\*/g, '').slice(0, 260),
        veracity: 'measured',
        navigationHint: { view: 'audit', siteId: site.id, label: navOpen('audit') },
        suggestedFollowUps: getLocalizedFollowUps(detectedLang, 'audit'),
      });
    }

    if (/\b(competidor|competidores|wettbewerber|concorrente|concorrenti|concurrenten)\b/.test(norm) || /منافس/.test(message)) {
      const list = snapX.competitors.slice(0, 5).map((c) => `• ${c.domain}`).join('\n') || '—';
      const txt = translateTopicLine(detectedLang, 'competitors_header', { site: site.siteName, count: snapX.competitors.length, list });
      const pending = snapX.competitors.length === 0 && perms.proposeActions
        ? buildPendingAction({
            type: 'auto_detect_competitors',
            title: `${getLocalizedViewLabel('competitors', detectedLang)} — ${site.siteName}`,
            summary: site.normalizedDomain,
            targetView: 'competitors',
            targetSiteId: site.id,
            requiredPermission: 'executeAuditCrawl',
            directLinkLabel: getLocalizedViewLabel('competitors', detectedLang),
            actionParams: { siteId: site.id },
          })
        : undefined;
      return makeReply({
        text: pending ? `${txt}\n\n${translateTopicLine(detectedLang, 'confirm_competitors', { site: site.siteName })}` : txt,
        spokenSummary: txt.replace(/\*\*/g, ''),
        veracity: snapX.competitors.length > 0 ? 'measured' : 'not_measured',
        pendingAction: pending,
        navigationHint: { view: 'competitors', siteId: site.id, label: navOpen('competitors') },
      });
    }

    if (/\b(medio|medios|imagen|imagenes|medien|bild|bilder|midia|imagem|immagine|immagini|afbeelding)\b/.test(norm) || /صورة|صور|وسائط/.test(message)) {
      const txt = translateTopicLine(detectedLang, 'media_header', { site: site.siteName, count: snapX.b2Assets.length, missingAlt: snapX.missingAltAssets.length });
      return makeReply({
        text: txt,
        spokenSummary: txt.replace(/\*\*/g, ''),
        veracity: snapX.b2Assets.length > 0 ? 'measured' : 'not_measured',
        navigationHint: { view: 'media', siteId: site.id, label: navOpen('media') },
      });
    }

    if (/\b(local|lokal|locale|establecimiento|standort|vestiging)\b/.test(norm) || /محلي|فروع/.test(message)) {
      const branchesCount = snapX.localData.branches?.length || 0;
      const pagesCount = snapX.localData.pages?.length || 0;
      const txt = translateTopicLine(detectedLang, 'local_header', { site: site.siteName, branches: branchesCount, pages: pagesCount });
      return makeReply({
        text: txt,
        spokenSummary: txt.replace(/\*\*/g, ''),
        veracity: branchesCount > 0 ? 'measured' : 'not_measured',
        navigationHint: { view: 'specialty', siteId: site.id, label: navOpen('specialty') },
      });
    }

    if (/\b(semantica|oportunidad|chancen|oportunidade|opportunita|kansen)\b/.test(norm) || /فرص|دلالية/.test(message)) {
      const txt = translateTopicLine(detectedLang, 'opps_header', { site: site.siteName, count: snapX.opportunities.length, social: snapX.socialChannels.length });
      return makeReply({
        text: txt,
        spokenSummary: txt.replace(/\*\*/g, ''),
        veracity: snapX.opportunities.length > 0 ? 'measured' : 'not_measured',
        navigationHint: { view: 'surveillance', siteId: site.id, label: navOpen('surveillance') },
      });
    }

    if (/\b(diff|regresion|regression|regressao|regressione)\b/.test(norm) || /تراجع/.test(message)) {
      const txt = translateTopicLine(detectedLang, 'diff_header', { site: site.siteName, total: snapX.diffGuards.length, alerts: snapX.recentRegressions.length });
      return makeReply({
        text: txt,
        spokenSummary: txt.replace(/\*\*/g, ''),
        veracity: snapX.diffGuards.length > 0 ? 'measured' : 'not_measured',
        navigationHint: { view: 'innovations', siteId: site.id, label: navOpen('innovations') },
      });
    }

    if (/\b(comparador|vergleich|comparatore|vergelijker)\b/.test(norm) || /مقارن/.test(message)) {
      const txt = translateTopicLine(detectedLang, 'comparator_header', { site: site.siteName });
      return makeReply({
        text: txt,
        spokenSummary: txt.replace(/\*\*/g, ''),
        veracity: 'measured',
        navigationHint: { view: 'comparator', siteId: site.id, label: navOpen('comparator') },
      });
    }

    if (/\b(wordpress|plugin|script|tag|etiqueta|tracking|seguimiento|tracciamento)\b/.test(norm) || /ووردبريس|إضافة|تتبع/.test(message)) {
      const wantsVerifyX = /\b(verif\w*|pruf\w*|check|control\w*)\b/.test(norm) || /فحص|تحقق/.test(message);
      if (wantsVerifyX && perms.proposeActions) {
        const pending = buildPendingAction({
          type: 'verify_tracking',
          title: `Tracking — ${site.siteName}`,
          summary: site.normalizedDomain,
          targetView: 'analytics',
          targetSiteId: site.id,
          requiredPermission: 'readAnalytics',
          directLinkLabel: getLocalizedViewLabel('analytics', detectedLang),
          actionParams: { siteId: site.id },
        });
        const txt = translateTopicLine(detectedLang, 'confirm_tracking', { site: site.siteName });
        return makeReply({
          text: `${txt}\n\n${translateTopicLine(detectedLang, 'confirm_yes_prompt')}`,
          spokenSummary: txt.replace(/\*\*/g, ''),
          veracity: 'measured',
          pendingAction: pending,
        });
      }
      const txt = translateTopicLine(detectedLang, 'wp_header', { site: site.siteName, tracking: site.trackingStatus });
      return makeReply({
        text: txt,
        spokenSummary: txt.replace(/\*\*/g, ''),
        veracity: 'measured',
        navigationHint: { view: 'integrations', siteId: site.id, label: navOpen('integrations') },
      });
    }

    const txt = translateTopicLine(detectedLang, 'summary_header', {
      site: site.siteName,
      domain: site.normalizedDomain,
      score: site.seoScore,
      crit: snapX.metrics.criticalIssuesCount,
      vis: snapX.rollups.length > 0 ? snapX.metrics.vis30 : '—',
      kw: snapX.keywords.length,
      top10: snapX.metrics.top10Count,
      inc: snapX.openIncidents.length,
      fix: snapX.pendingFixes.length,
    });
    return makeReply({
      text: txt,
      spokenSummary: txt.replace(/\*\*/g, '').slice(0, 260),
      veracity: snapX.latestAudit || snapX.rollups.length > 0 ? 'measured' : 'not_measured',
      navigationHint: { view: 'overview', siteId: site.id, label: navOpen('overview') },
      suggestedFollowUps: getLocalizedFollowUps(detectedLang),
    });
  }

  const roleLabel = (role: CopilotActorInfo['role']): string => getLocalizedRoleLabel(role, detectedLang);

  const guidedViewIds = new Set([
    'overview',
    'analytics',
    'searchControl',
    'audit',
    'keywords',
    'innovations',
    'siteToolkit',
    'pricing',
    'integrations',
    'agencyHome',
  ]);

  // --------------------------------------------------------------------------
  // 1. Explicit Action Requests (ALWAYS ask explicit confirmation first!)
  // --------------------------------------------------------------------------
  const wantsAudit = /\b(audit|auditer|audite|verifier ce site|analyse ce lien|analyse ce site|analyser ce lien|analyser le site|fais mon audit|lance mon audit|run audit)\b/.test(norm);
  const wantsCrawl = /\b(crawl|crawler|crawle|explorer toutes les pages|scanne les pages|multi[\s-]?page)\b/.test(norm);
  const wantsAddSite = /\b(ajoute ce site|ajouter ce site|ajoute le site|ajouter le site|cree ce site|enregistre ce site|add site|new site)\b/.test(norm);
  const wantsAddKeyword = /\b(ajoute|ajouter|suis|suivre|track|add)\b/.test(norm) && /\b(mot[\s-]?cle|keyword|requete)\b/.test(norm);
  const wantsRecovery = /\b(scanne.*recuperation|recovery|baisse.*scan|detecter.*baisse|analyse.*chute)\b/.test(norm);
  const wantsCompetitors = /\b(detecte.*concurrent|trouve.*concurrent|auto.*concurrent|cherche.*concurrent|find competitor)\b/.test(norm);
  const wantsGenerateFixes = /\b(genere.*correct|prepare.*correct|propose.*correct|fix engine|generate fix)\b/.test(norm);
  const wantsApplyFix = /\b(applique.*correct|appliquer.*correct|corrige.*erreur|corrige le probleme|apply fix)\b/.test(norm);
  const wantsVerifyTracking = /\b(verifie.*balise|verifie.*tracking|verifie.*script|verify tracking)\b/.test(norm);
  const wantsOpenView = /\b(ouvre|ouvrir|va sur|affiche|montre|amene|aller a|open|show|go to)\b/.test(norm);

  // If user pasted a URL and asked for audit/add site (or just pasted a bare URL asking to analyze it)
  if (perms.proposeActions && (wantsAddSite || (extractedUrl && (wantsAudit || /\b(analyse|inspecte|regarde|check)\b/.test(norm))))) {
    const targetDomain = extractedUrl?.domain;
    const matchingSite = targetDomain ? sites.find((s) => s.normalizedDomain === targetDomain) : site;

    if (wantsAddSite && extractedUrl && !matchingSite) {
      const siteName = extractedUrl.domain.split('.')[0].replace(/[-_]/g, ' ');
      const capName = siteName.charAt(0).toUpperCase() + siteName.slice(1);
      const pending = buildPendingAction({
        type: 'add_site',
        title: lang === 'fr' ? `Ajouter le site ${extractedUrl.domain}` : `Add site ${extractedUrl.domain}`,
        summary:
          lang === 'fr'
            ? `Je vais créer le site « ${capName} » (${extractedUrl.normalizedUrl}) dans votre espace, puis ouvrir votre Vue d’ensemble.`
            : `I will add "${capName}" (${extractedUrl.normalizedUrl}) to your workspace, then open your Overview.`,
        targetView: 'overview',
        targetUrl: extractedUrl.normalizedUrl,
        requiredPermission: 'executeSiteCreate',
        estimatedCredits: 0,
        directLinkLabel: lang === 'fr' ? 'Ouvrir la Vue d’ensemble' : 'Open Overview',
        actionParams: { siteUrl: extractedUrl.normalizedUrl, siteName: capName, domain: extractedUrl.domain },
      });
      return makeReply({
        text:
          lang === 'fr'
            ? `J’ai bien reçu le lien **${extractedUrl.normalizedUrl}**. Confirmez-vous que je l’ajoute à votre espace ? Une fois créé, j’ouvrirai directement sa fiche sur la plateforme.`
            : `I received **${extractedUrl.normalizedUrl}**. Do you confirm adding it to your workspace? Once created, I will open it directly on the platform.`,
        spokenSummary:
          lang === 'fr'
            ? `Confirmez-vous l'ajout du site ${extractedUrl.domain} à votre espace ?`
            : `Do you confirm adding ${extractedUrl.domain} to your workspace?`,
        veracity: 'measured',
        pendingAction: pending,
      });
    }

    if (matchingSite && (wantsAudit || /\b(analyse|inspecte|regarde|check)\b/.test(norm))) {
      const pending = buildPendingAction({
        type: 'run_audit',
        title: lang === 'fr' ? `Lancer l’audit SEO de ${matchingSite.normalizedDomain}` : `Run SEO audit for ${matchingSite.normalizedDomain}`,
        summary:
          lang === 'fr'
            ? `Je vais lancer un audit technique réel en direct sur ${matchingSite.siteUrl}, enregistrer le rapport et ouvrir automatiquement l’onglet Audit.`
            : `I will run a live technical audit on ${matchingSite.siteUrl}, save the report, and automatically open the Audit tab.`,
        targetView: 'audit',
        targetSiteId: matchingSite.id,
        targetUrl: matchingSite.siteUrl,
        requiredPermission: 'executeAuditCrawl',
        estimatedCredits: 0,
        directLinkLabel: lang === 'fr' ? 'Voir les résultats d’Audit' : 'View Audit Results',
        actionParams: { siteId: matchingSite.id, auditType: 'express' },
      });
      return makeReply({
        text:
          lang === 'fr'
            ? `Parfait. Je suis prêt à lancer l’audit technique réel de **${matchingSite.siteName}** (${matchingSite.normalizedDomain}).\n\n• Action : Audit SEO complet en direct\n• Destination : Onglet **Audit & Crawl**\n\nConfirmez-vous le lancement ?`
            : `Ready. I can run a live technical SEO audit for **${matchingSite.siteName}** (${matchingSite.normalizedDomain}).\n\n• Action: Live SEO audit\n• Destination: **Audit & Crawl** tab\n\nDo you confirm?`,
        spokenSummary:
          lang === 'fr'
            ? `Confirmez-vous le lancement de l'audit en direct pour ${matchingSite.siteName} ?`
            : `Do you confirm running the live audit for ${matchingSite.siteName}?`,
        veracity: 'measured',
        pendingAction: pending,
      });
    }

    if (extractedUrl && !matchingSite) {
      // New URL pasted with "fais mon audit" -> offer to add AND audit automatically
      const capName = extractedUrl.domain.split('.')[0].replace(/[-_]/g, ' ');
      const prettyName = capName.charAt(0).toUpperCase() + capName.slice(1);
      const pending = buildPendingAction({
        type: 'run_audit',
        title: lang === 'fr' ? `Ajouter & auditer ${extractedUrl.domain}` : `Add & audit ${extractedUrl.domain}`,
        summary:
          lang === 'fr'
            ? `Le domaine ${extractedUrl.domain} n’est pas encore dans votre compte. Je peux l’enregistrer, lancer immédiatement son audit réel, puis ouvrir directement le rapport dans l’onglet Audit.`
            : `${extractedUrl.domain} is not in your account yet. I can register it, run its live audit right away, and open the report directly in the Audit tab.`,
        targetView: 'audit',
        targetUrl: extractedUrl.normalizedUrl,
        requiredPermission: 'executeAuditCrawl',
        estimatedCredits: 0,
        directLinkLabel: lang === 'fr' ? 'Ouvrir le rapport d’Audit' : 'Open Audit Report',
        actionParams: { siteUrl: extractedUrl.normalizedUrl, siteName: prettyName, domain: extractedUrl.domain, autoCreateSite: true, auditType: 'express' },
      });
      return makeReply({
        text:
          lang === 'fr'
            ? `Le lien **${extractedUrl.normalizedUrl}** n’est pas encore enregistré dans votre espace.\n\nSouhaitez-vous que je :\n1. L’ajoute à votre portefeuille\n2. Lance son **audit technique réel**\n3. Ouvre automatiquement le rapport dans l’onglet **Audit & Crawl** ?`
            : `**${extractedUrl.normalizedUrl}** is not registered in your workspace yet.\n\nWould you like me to:\n1. Add it to your portfolio\n2. Run its **live technical audit**\n3. Automatically open the report in **Audit & Crawl**?`,
        spokenSummary:
          lang === 'fr'
            ? `Ce lien n'est pas encore dans votre compte. Confirmez-vous que je l'ajoute et que je lance son audit immédiatement ?`
            : `This link is not in your account yet. Do you confirm adding and auditing it right away?`,
        veracity: 'measured',
        pendingAction: pending,
      });
    }
  }

  if (perms.proposeActions && wantsAudit && site) {
    const pending = buildPendingAction({
      type: 'run_audit',
      title: lang === 'fr' ? `Lancer l’audit SEO de ${site.normalizedDomain}` : `Run SEO audit for ${site.normalizedDomain}`,
      summary:
        lang === 'fr'
          ? `Audit en direct sur ${site.siteUrl} puis ouverture automatique de la section Audit.`
          : `Live audit on ${site.siteUrl} followed by automatic navigation to the Audit section.`,
      targetView: 'audit',
      targetSiteId: site.id,
      targetUrl: site.siteUrl,
      requiredPermission: 'executeAuditCrawl',
      directLinkLabel: lang === 'fr' ? 'Ouvrir l’onglet Audit' : 'Open Audit tab',
      actionParams: { siteId: site.id, auditType: 'express' },
    });
    return makeReply({
      text:
        lang === 'fr'
          ? `Confirmez-vous que je lance un **audit SEO en direct** sur **${site.siteName}** (${site.normalizedDomain}) ? À la fin, j’afficherai le résumé ici et j’ouvrirai automatiquement l’onglet **Audit & Crawl**.`
          : `Do you confirm launching a **live SEO audit** for **${site.siteName}** (${site.normalizedDomain})? When finished, I will summarize here and open the **Audit & Crawl** tab automatically.`,
      spokenSummary:
        lang === 'fr'
          ? `Confirmez-vous le lancement de l'audit SEO pour ${site.siteName} ?`
          : `Do you confirm launching the SEO audit for ${site.siteName}?`,
      veracity: 'measured',
      pendingAction: pending,
    });
  }

  if (perms.proposeActions && wantsCrawl && site) {
    const pending = buildPendingAction({
      type: 'run_crawl',
      title: lang === 'fr' ? `Crawl multi-pages de ${site.normalizedDomain}` : `Multi-page crawl for ${site.normalizedDomain}`,
      summary:
        lang === 'fr'
          ? `Exploration jusqu’à 8 pages pour détecter pages orphelines, titres dupliqués et contenus faibles.`
          : `Crawls up to 8 pages to detect orphans, duplicate titles, and thin content.`,
      targetView: 'audit',
      targetSiteId: site.id,
      targetUrl: site.siteUrl,
      requiredPermission: 'executeAuditCrawl',
      directLinkLabel: lang === 'fr' ? 'Voir le Crawl' : 'View Crawl',
      actionParams: { siteId: site.id, maxUrls: 8 },
    });
    return makeReply({
      text:
        lang === 'fr'
          ? `Je peux lancer un **crawl multi-pages** (jusqu’à 8 URL) sur **${site.normalizedDomain}** afin de repérer les pages orphelines et doublons. Confirmez-vous ?`
          : `I can run a **multi-page crawl** (up to 8 URLs) on **${site.normalizedDomain}** to detect orphans and duplicates. Do you confirm?`,
      spokenSummary:
        lang === 'fr'
          ? `Confirmez-vous le crawl multi-pages de ${site.siteName} ?`
          : `Do you confirm the multi-page crawl for ${site.siteName}?`,
      veracity: 'measured',
      pendingAction: pending,
    });
  }

  if (perms.proposeActions && wantsAddKeyword && site) {
    const term = extractKeywordTerm(message);
    if (term) {
      const pending = buildPendingAction({
        type: 'add_keyword',
        title: lang === 'fr' ? `Ajouter le mot-clé « ${term} »` : `Add keyword "${term}"`,
        summary:
          lang === 'fr'
            ? `Enregistrement du mot-clé dans Genuis Keyword pour ${site.normalizedDomain}, puis ouverture de l’onglet Mots-clés.`
            : `Saves the keyword in Genuis Keyword for ${site.normalizedDomain}, then opens the Keywords tab.`,
        targetView: 'keywords',
        targetSiteId: site.id,
        requiredPermission: 'executeKeywords',
        directLinkLabel: lang === 'fr' ? 'Ouvrir Genuis Keyword' : 'Open Genuis Keyword',
        actionParams: { siteId: site.id, term },
      });
      return makeReply({
        text:
          lang === 'fr'
            ? `Confirmez-vous l’ajout du mot-clé **« ${term} »** sur **${site.siteName}** ? J’ouvrirai ensuite directement **Genuis Keyword**.`
            : `Do you confirm adding keyword **"${term}"** to **${site.siteName}**? I will then open **Genuis Keyword** directly.`,
        spokenSummary:
          lang === 'fr'
            ? `Confirmez-vous l'ajout du mot-clé ${term} sur ${site.siteName} ?`
            : `Do you confirm adding keyword ${term} to ${site.siteName}?`,
        veracity: 'measured',
        pendingAction: pending,
      });
    }
  }

  if (perms.proposeActions && wantsRecovery && site) {
    const pending = buildPendingAction({
      type: 'scan_recovery',
      title: lang === 'fr' ? `Scanner la récupération de ${site.normalizedDomain}` : `Scan recovery for ${site.normalizedDomain}`,
      summary:
        lang === 'fr'
          ? `Analyse des rollups récents pour détecter toute baisse anormale d’audience.`
          : `Scans recent rollups to detect abnormal audience drops.`,
      targetView: 'intelligence',
      targetSiteId: site.id,
      requiredPermission: 'readAnalytics',
      directLinkLabel: lang === 'fr' ? 'Voir le Recovery Center' : 'View Recovery Center',
      actionParams: { siteId: site.id },
    });
    return makeReply({
      text:
        lang === 'fr'
          ? `Confirmez-vous le lancement d’un **scan Recovery Center** sur **${site.siteName}** pour contrôler les variations récentes d’audience ?`
          : `Do you confirm running a **Recovery Center scan** on **${site.siteName}** to check recent traffic variations?`,
      spokenSummary:
        lang === 'fr'
          ? `Confirmez-vous l'analyse de récupération d'audience pour ${site.siteName} ?`
          : `Do you confirm the traffic recovery scan for ${site.siteName}?`,
      veracity: 'measured',
      pendingAction: pending,
    });
  }

  if (perms.proposeActions && wantsCompetitors && site) {
    const pending = buildPendingAction({
      type: 'auto_detect_competitors',
      title: lang === 'fr' ? `Détecter les concurrents de ${site.normalizedDomain}` : `Detect competitors for ${site.normalizedDomain}`,
      summary:
        lang === 'fr'
          ? `Lance l’auto-détection publique des concurrents puis ouvre l’onglet Concurrents.`
          : `Runs public competitor auto-detection then opens the Competitors tab.`,
      targetView: 'competitors',
      targetSiteId: site.id,
      requiredPermission: 'readAudits',
      directLinkLabel: lang === 'fr' ? 'Ouvrir Concurrents' : 'Open Competitors',
      actionParams: { siteId: site.id },
    });
    return makeReply({
      text:
        lang === 'fr'
          ? `Confirmez-vous la **détection automatique de concurrents** pour **${site.siteName}** ?`
          : `Do you confirm **auto-detecting competitors** for **${site.siteName}**?`,
      spokenSummary:
        lang === 'fr'
          ? `Confirmez-vous la détection automatique des concurrents de ${site.siteName} ?`
          : `Do you confirm auto-detecting competitors for ${site.siteName}?`,
      veracity: 'measured',
      pendingAction: pending,
    });
  }

  if (perms.proposeActions && wantsGenerateFixes && site) {
    const pending = buildPendingAction({
      type: 'generate_standard_fixes',
      title: lang === 'fr' ? `Préparer les correctifs de ${site.normalizedDomain}` : `Generate fixes for ${site.normalizedDomain}`,
      summary:
        lang === 'fr'
          ? `Génère les propositions de corrections conformes à partir du dernier audit sans rien modifier en direct.`
          : `Generates compliant fix proposals from the latest audit without modifying the live site.`,
      targetView: 'audit',
      targetSiteId: site.id,
      requiredPermission: 'executeRepairs',
      directLinkLabel: lang === 'fr' ? 'Ouvrir Audit & Réparations' : 'Open Audit & Repairs',
      actionParams: { siteId: site.id },
    });
    return makeReply({
      text:
        lang === 'fr'
          ? `Je peux préparer automatiquement les **propositions de correctifs** à partir du dernier audit de **${site.siteName}** (sans aucune modification irréversible). Confirmez-vous ?`
          : `I can generate **fix proposals** from **${site.siteName}**'s latest audit (safe, non-destructive). Do you confirm?`,
      spokenSummary:
        lang === 'fr'
          ? `Confirmez-vous la préparation des correctifs pour ${site.siteName} ?`
          : `Do you confirm generating fix proposals for ${site.siteName}?`,
      veracity: 'measured',
      pendingAction: pending,
    });
  }

  if (perms.proposeActions && wantsApplyFix && site) {
    const fixes = store.getFixItems(site.id).filter((f) => f.status === 'proposed' || f.status === 'approved');
    if (fixes.length > 0) {
      const target = fixes[0];
      const pending = buildPendingAction({
        type: 'apply_safe_fix',
        title: lang === 'fr' ? `Appliquer : ${target.title}` : `Apply: ${target.title}`,
        summary:
          lang === 'fr'
            ? `Applique la correction sécurisée sur ${target.targetUrl} (rollback conservé) et recalcule le score.`
            : `Applies the safe fix on ${target.targetUrl} (rollback preserved) and recalculates score.`,
        targetView: 'audit',
        targetSiteId: site.id,
        requiredPermission: 'executeRepairs',
        directLinkLabel: lang === 'fr' ? 'Voir le studio de réparation' : 'View repair studio',
        actionParams: { siteId: site.id, fixId: target.id },
      });
      return makeReply({
        text:
          lang === 'fr'
            ? `J’ai trouvé une correction prête : **${target.title}** (${target.targetUrl}).\n• Valeur actuelle : \`${target.beforeValue.slice(0, 80)}\`\n• Nouvelle valeur : \`${target.afterValue.slice(0, 80)}\`\n\nConfirmez-vous son application ?`
            : `I found a ready fix: **${target.title}** (${target.targetUrl}).\n• Before: \`${target.beforeValue.slice(0, 80)}\`\n• After: \`${target.afterValue.slice(0, 80)}\`\n\nDo you confirm applying it?`,
        spokenSummary:
          lang === 'fr'
            ? `Confirmez-vous l'application de la correction ${target.title} ?`
            : `Do you confirm applying fix ${target.title}?`,
        veracity: 'measured',
        pendingAction: pending,
      });
    }
  }

  if (perms.proposeActions && wantsVerifyTracking && site) {
    const pending = buildPendingAction({
      type: 'verify_tracking',
      title: lang === 'fr' ? `Vérifier le suivi de ${site.normalizedDomain}` : `Verify tracking for ${site.normalizedDomain}`,
      summary:
        lang === 'fr'
          ? `Contrôle le statut réel de la balise de suivi et ouvre Genuis Analytics.`
          : `Checks live tracking status and opens Genuis Analytics.`,
      targetView: 'analytics',
      targetSiteId: site.id,
      requiredPermission: 'readAnalytics',
      directLinkLabel: lang === 'fr' ? 'Ouvrir Genuis Analytics' : 'Open Genuis Analytics',
      actionParams: { siteId: site.id },
    });
    return makeReply({
      text:
        lang === 'fr'
          ? `Confirmez-vous la vérification immédiate de la balise de suivi sur **${site.siteName}** ?`
          : `Do you confirm verifying the tracking tag on **${site.siteName}** right now?`,
      spokenSummary:
        lang === 'fr'
          ? `Confirmez-vous la vérification du tracking pour ${site.siteName} ?`
          : `Do you confirm verifying tracking for ${site.siteName}?`,
      veracity: 'measured',
      pendingAction: pending,
    });
  }

  if (perms.proposeActions && wantsOpenView) {
    const matchedGuide = PLATFORM_KNOWLEDGE_BASE.find((g) => g.keywords.some((kw) => norm.includes(stripDiacritics(kw))));
    if (matchedGuide) {
      if (matchedGuide.view === 'agencyHome' && !actor.isAgency && !actor.isAdmin) {
        return makeReply({
          text:
            lang === 'fr'
              ? `Le **Cockpit Agence** est réservé aux comptes Agence ou Administrateur.`
              : `The **Agency Cockpit** is restricted to Agency or Admin accounts.`,
          spokenSummary:
            lang === 'fr'
              ? `Cette section est réservée aux comptes Agence.`
              : `This section is restricted to Agency accounts.`,
          veracity: 'measured',
        });
      }
      const pending = buildPendingAction({
        type: 'open_view',
        title: lang === 'fr' ? `Ouvrir ${matchedGuide.labelFr}` : `Open ${matchedGuide.labelEn}`,
        summary: lang === 'fr' ? matchedGuide.summaryFr : matchedGuide.summaryEn,
        targetView: matchedGuide.view,
        targetSiteId: site?.id,
        requiredPermission: 'autoNavigate',
        directLinkLabel: lang === 'fr' ? `Aller sur ${matchedGuide.labelFr}` : `Go to ${matchedGuide.labelEn}`,
        actionParams: { view: matchedGuide.view, siteId: site?.id },
      });
      return makeReply({
        text:
          lang === 'fr'
            ? `Souhaitez-vous que j’ouvre immédiatement **${matchedGuide.labelFr}** ?\n\n${matchedGuide.summaryFr}`
            : `Would you like me to open **${matchedGuide.labelEn}** right now?\n\n${matchedGuide.summaryEn}`,
        spokenSummary:
          lang === 'fr'
            ? `Confirmez-vous l'ouverture de la section ${matchedGuide.labelFr} ?`
            : `Do you confirm opening ${matchedGuide.labelEn}?`,
        veracity: 'measured',
        pendingAction: pending,
      });
    }
  }

  // --------------------------------------------------------------------------
  // 2. Platform Handbook / How-To Questions
  // --------------------------------------------------------------------------
  const asksHowTo = /\b(comment|a quoi sert|c est quoi|explique|guide|aide|fonctionne|utiliser|how to|what is|explain|help)\b/.test(norm);
  if (asksHowTo) {
    const matched = PLATFORM_KNOWLEDGE_BASE.find((g) => g.keywords.some((kw) => norm.includes(stripDiacritics(kw))));
    if (matched) {
      const steps = (lang === 'fr' ? matched.stepsFr : matched.stepsEn).map((s, i) => `${i + 1}. ${s}`).join('\n');
      const label = lang === 'fr' ? matched.labelFr : matched.labelEn;
      const sum = lang === 'fr' ? matched.summaryFr : matched.summaryEn;
      const guideId = guidedViewIds.has(matched.view) ? matched.view : 'overview';
      return makeReply({
        text: `**${label}**\n\n${sum}\n\n${lang === 'fr' ? '**Mode d’emploi :**' : '**How to use it:**'}\n${steps}`,
        spokenSummary: `${label} : ${sum}`,
        veracity: 'measured',
        navigationHint: { view: matched.view, siteId: site?.id, label },
        guideHint: {
          guideId,
          targetView: matched.view,
          label: lang === 'fr' ? 'Me montrer à l’écran →' : 'Show me on screen →',
        },
        suggestedFollowUps:
          lang === 'fr'
            ? [`Ouvre ${label}`, `Quel est l’état actuel de mon site ?`]
            : [`Open ${label}`, `What is the current state of my site?`],
      });
    }
  }

  // --------------------------------------------------------------------------
  // 3. Agency Portfolio & Sales Questions (STRICTLY Agency/Admin only!)
  // --------------------------------------------------------------------------
  if (/\b(client|devis|facture|equipe|marge|portefeuille|marque blanche|agency|quote|invoice|margin|portfolio)\b/.test(norm)) {
    if (actor.isAgency || actor.isAdmin) {
      if (!perms.readAgency) {
        return makeReply({
          text: lang === 'fr' ? `L’accès lecture Agence est désactivé dans mes permissions.` : `Agency read permission is disabled in my settings.`,
          spokenSummary: lang === 'fr' ? `L'accès agence est désactivé.` : `Agency read access is disabled.`,
          veracity: 'not_measured',
        });
      }
      const clients = store.getAgencyClients(actor.email, actor.isAdmin);
      const quotes = store.getAgencyQuotes(actor.email, actor.isAdmin);
      const invoices = store.getAgencyInvoices(actor.email, actor.isAdmin);
      const team = store.getAgencyTeam(actor.email, actor.isAdmin);
      const paidInvoices = invoices.filter((i) => i.status === 'paid');
      const unpaidInvoices = invoices.filter((i) => i.status === 'sent' || i.status === 'overdue');
      const totalPaidFmt = formatMoneyFromEur(
        paidInvoices.reduce((s, i) => s + parsePriceLabelToEur(`${i.total} ${i.currency || 'EUR'}`), 0),
        resolvedCurrency,
        localeCode
      );
      const totalPendingFmt = formatMoneyFromEur(
        unpaidInvoices.reduce((s, i) => s + parsePriceLabelToEur(`${i.total} ${i.currency || 'EUR'}`), 0),
        resolvedCurrency,
        localeCode
      );
      const totalMarginFmt = formatMoneyFromEur(
        paidInvoices.reduce((s, i) => s + parsePriceLabelToEur(`${i.estimatedMargin || 0} ${i.currency || 'EUR'}`), 0),
        resolvedCurrency,
        localeCode
      );
      const profile = store.getAgencyProfile(actor.isAdmin ? undefined : actor.email);

      const text =
        lang === 'fr'
          ? `**Portefeuille Agence — ${profile.agencyName || 'Votre agence'}**\n\n• Clients suivis : **${clients.length}** (${clients.filter((c) => c.status === 'active').length} actifs)\n• Sites gérés : **${sites.length}**\n• Devis : **${quotes.length}** · Factures : **${invoices.length}** (${unpaidInvoices.length} en attente : **${totalPendingFmt}**)\n• Total encaissé (payées) : **${totalPaidFmt}**${tone === 'expert' ? ` · Marge estimée : **${totalMarginFmt}**` : ''}\n• Équipe : **${team.length}** collaborateur(s)`
          : `**Agency Portfolio — ${profile.agencyName || 'Your agency'}**\n\n• Clients: **${clients.length}** (${clients.filter((c) => c.status === 'active').length} active)\n• Managed sites: **${sites.length}**\n• Quotes: **${quotes.length}** · Invoices: **${invoices.length}** (${unpaidInvoices.length} pending: **${totalPendingFmt}**)\n• Total collected (paid): **${totalPaidFmt}**${tone === 'expert' ? ` · Est. margin: **${totalMarginFmt}**` : ''}\n• Team: **${team.length}** member(s)`;

      return makeReply({
        text,
        spokenSummary:
          lang === 'fr'
            ? `Votre agence compte ${clients.length} client et ${sites.length} site géré, avec ${totalPaidFmt} encaissés et ${unpaidInvoices.length} facture en attente.`
            : `Your agency manages ${clients.length} client and ${sites.length} site, with ${totalPaidFmt} collected and ${unpaidInvoices.length} pending invoice.`,
        veracity: 'measured',
        evidence: [
          { label: lang === 'fr' ? 'Clients' : 'Clients', value: String(clients.length), source: 'Agency Cockpit', veracity: 'measured' },
          { label: lang === 'fr' ? 'Encaissé' : 'Collected', value: totalPaidFmt, source: 'Agency Billing', veracity: 'measured' },
          { label: lang === 'fr' ? 'En attente' : 'Pending', value: totalPendingFmt, source: 'Agency Billing', veracity: 'measured' },
        ],
        navigationHint: { view: 'agencyHome', label: lang === 'fr' ? 'Ouvrir le Cockpit Agence' : 'Open Agency Cockpit' },
        guideHint: {
          guideId: 'agencyHome',
          targetView: 'agencyHome',
          label: lang === 'fr' ? 'Me montrer à l’écran →' : 'Show me on screen →',
        },
      });
    }
  }

  // --------------------------------------------------------------------------
  // 4. Concierge 360° — Plans, Pricing, Credits, Level, Balance, Payments & Sales
  // --------------------------------------------------------------------------
  const asksCommercial =
    /\b(credits?|forfaits?|plans?|abonnements?|quotas?|soldes?|tarifs?|billing|prix|packs?|services?|repar\w*|promos?|remises?|reductions?|niveau|role|statut|compte|paiements?|payer|feexpay|mobile money|carte|crypto|recharg\w*|acheter|upgrade|passer au|ventes?|revenus?|chiffres?|ca|encaiss\w*|historique paiement|meilleur choix|quel forfait|combien|balance|revenue|sales?|payments?)\b/.test(
      norm
    );

  if (asksCommercial) {
    const allPlans = store.getPlans();
    const plan = actor.plan || allPlans[0] || {
      code: 'free',
      name: 'Free',
      sitesLimit: 1,
      keywordsLimit: 10,
      creditsIncluded: 0,
      crawlUrlsPerMonth: 0,
      monthlyCredits: 0,
      teamSeats: 1,
      priceMonthlyLabel: '0',
    };
    const creditsBalance = Number(actor.creditsBalance ?? 0);
    const creditPacks = store.getCreditPacks().filter((p) => p.enabled !== false);
    const paidServices = store.getPaidServices().filter((s) => s.enabled !== false);
    const pricingMatrix = store.getPricingMatrix();
    const totalKeywordsUsed = sites.reduce((acc, s) => acc + (perms.readKeywords ? store.getKeywords(s.id).length : 0), 0);
    const siteQuotaPct = plan.sitesLimit > 0 ? Math.round((sites.length / plan.sitesLimit) * 100) : 0;
    const kwQuotaPct = plan.keywordsLimit > 0 ? Math.round((totalKeywordsUsed / plan.keywordsLimit) * 100) : 0;

    // 4a. Convert all catalog plans to active user currency
    const planLines = allPlans.map((p) => {
      const eurMonthly = parsePriceLabelToEur(p.priceMonthlyLabel);
      const priceFmt =
        eurMonthly <= 0
          ? lang === 'fr'
            ? 'Gratuit'
            : 'Free'
          : `${formatMoneyFromEur(eurMonthly, resolvedCurrency, localeCode)}${lang === 'fr' ? ' / mois' : ' / mo'}`;
      const annualHint =
        p.annualBillingEnabled && p.annualDiscountPercent && p.annualDiscountPercent > 0
          ? lang === 'fr'
            ? ` (-${p.annualDiscountPercent}% annuel)`
            : ` (-${p.annualDiscountPercent}% annual)`
          : '';
      const activeTag = p.code === plan.code ? (lang === 'fr' ? ' *(actif)*' : ' *(active)*') : '';
      return `• **${p.name}**${activeTag} : **${priceFmt}**${annualHint} — ${p.sitesLimit} ${lang === 'fr' ? 'sites' : 'sites'}, ${p.keywordsLimit} ${lang === 'fr' ? 'mots-clés' : 'keywords'}, ${p.crawlUrlsPerMonth} URL/m, ${p.creditsIncluded} cr.`;
    });

    // 4b. Credit packs converted cleanly
    const packLines = creditPacks.slice(0, 5).map((pk) => {
      const fmt = formatMoneyConverted(pk.priceUsd, 'USD', resolvedCurrency, localeCode);
      const bonus = pk.bonusLabel ? ` (${pk.bonusLabel})` : '';
      return `• **${pk.credits.toLocaleString(localeCode)} cr.** : **${fmt}**${bonus}`;
    });

    // 4c. Paid services summary (on demand or expert tone)
    const serviceLines = paidServices.slice(0, 5).map((sv) => {
      const label = lang === 'fr' ? sv.labelFr : sv.labelEn;
      if (sv.billingMode === 'included') {
        return `• ${label} : ${lang === 'fr' ? 'Inclus' : 'Included'}`;
      }
      if (sv.billingMode === 'credits') {
        return `• ${label} : **${sv.creditsCost} cr.**`;
      }
      return `• ${label} : **${formatMoneyConverted(sv.priceUsd, 'USD', resolvedCurrency, localeCode)}**`;
    });

    // 4d. Role-scoped Sales / Revenue / Payments (STRICT ZERO-LEAK ISOLATION)
    let salesBlock = '';
    const evidence: CopilotEvidenceItem[] = [
      { label: lang === 'fr' ? 'Niveau' : 'Level', value: roleLabel(actor.role), source: 'Auth', veracity: 'measured' },
      { label: lang === 'fr' ? 'Forfait' : 'Plan', value: plan.name, source: 'Billing', veracity: 'measured' },
      { label: lang === 'fr' ? 'Crédits' : 'Credits', value: `${creditsBalance} cr.`, source: 'Ledger', veracity: 'measured' },
      { label: lang === 'fr' ? 'Sites' : 'Sites', value: `${sites.length}/${plan.sitesLimit}`, source: 'Portfolio', veracity: 'measured' },
    ];

    if (actor.isAdmin) {
      const txs = store.getPaymentTransactions();
      const confirmed = txs.filter((t) => t.status === 'confirmed');
      const pending = txs.filter((t) => t.status === 'pending');
      const totalConfirmedUsd = confirmed.reduce((s, t) => s + (t.amountUsd || 0), 0);
      const totalConfirmedFmt = formatMoneyConverted(totalConfirmedUsd, 'USD', resolvedCurrency, localeCode);
      salesBlock =
        lang === 'fr'
          ? `\n\n**Revenus plateforme (Admin)**\n• Paiements confirmés : **${confirmed.length}** (${totalConfirmedFmt})\n• En attente : **${pending.length}** commande(s)`
          : `\n\n**Platform revenue (Admin)**\n• Confirmed payments: **${confirmed.length}** (${totalConfirmedFmt})\n• Pending: **${pending.length}** order(s)`;
      evidence.push({
        label: lang === 'fr' ? 'CA confirmé' : 'Confirmed rev.',
        value: totalConfirmedFmt,
        source: 'Payments Ledger',
        veracity: 'measured',
      });
    } else if (actor.isAgency) {
      const invoices = store.getAgencyInvoices(actor.email, false);
      const quotes = store.getAgencyQuotes(actor.email, false);
      const paid = invoices.filter((i) => i.status === 'paid');
      const pendingInv = invoices.filter((i) => i.status === 'sent' || i.status === 'overdue');
      const paidEur = paid.reduce((s, i) => s + parsePriceLabelToEur(`${i.total} ${i.currency || 'EUR'}`), 0);
      const pendingEur = pendingInv.reduce((s, i) => s + parsePriceLabelToEur(`${i.total} ${i.currency || 'EUR'}`), 0);
      const marginEur = paid.reduce((s, i) => s + parsePriceLabelToEur(`${i.estimatedMargin || 0} ${i.currency || 'EUR'}`), 0);
      const paidFmt = formatMoneyFromEur(paidEur, resolvedCurrency, localeCode);
      const pendingFmt = formatMoneyFromEur(pendingEur, resolvedCurrency, localeCode);
      const marginFmt = formatMoneyFromEur(marginEur, resolvedCurrency, localeCode);
      salesBlock =
        lang === 'fr'
          ? `\n\n**Vos ventes & facturation Agence**\n• Devis : **${quotes.length}** · Factures payées : **${paid.length}** (**${paidFmt}**)\n• En attente : **${pendingInv.length}** (**${pendingFmt}**) · Marge estimée : **${marginFmt}**`
          : `\n\n**Your Agency sales & billing**\n• Quotes: **${quotes.length}** · Paid invoices: **${paid.length}** (**${paidFmt}**)\n• Pending: **${pendingInv.length}** (**${pendingFmt}**) · Est. margin: **${marginFmt}**`;
      evidence.push({
        label: lang === 'fr' ? 'Ventes payées' : 'Paid sales',
        value: paidFmt,
        source: 'Agency Billing',
        veracity: 'measured',
      });
    } else if (site) {
      const rollups = perms.readAnalytics ? store.getRollups(site.id, 30) : [];
      const conv30 = rollups.reduce((s, r) => s + r.conversions, 0);
      const revUsd30 = rollups.reduce((s, r) => s + (r.revenueEstimatedUsd || 0), 0);
      const revFmt = formatMoneyConverted(revUsd30, 'USD', resolvedCurrency, localeCode);
      salesBlock =
        rollups.length > 0
          ? lang === 'fr'
            ? `\n\n**Ventes & conversions de votre site (${site.siteName}, 30j)**\n• Conversions mesurées : **${conv30}**\n• Revenu estimé : **${revFmt}** *(estimé via Genuis Analytics)*`
            : `\n\n**Site sales & conversions (${site.siteName}, 30d)**\n• Measured conversions: **${conv30}**\n• Estimated revenue: **${revFmt}** *(estimated via Genuis Analytics)*`
          : lang === 'fr'
            ? `\n\n**Ventes de votre site**\n• Aucune conversion mesurée pour l’instant sur **${site.siteName}** (balise en attente).`
            : `\n\n**Site sales**\n• No conversions measured yet on **${site.siteName}** (tracking tag pending).`;
    }

    // 4e. Smart Advisor ("Meilleur choix pour moi")
    let advisorNote = '';
    if (siteQuotaPct >= 80 || kwQuotaPct >= 80) {
      const nextPlan = allPlans.find((p) => p.sitesLimit > plan.sitesLimit || p.keywordsLimit > plan.keywordsLimit);
      if (nextPlan) {
        advisorNote =
          lang === 'fr'
            ? `\n\n**Conseil « Meilleur choix » :** Vous utilisez ${siteQuotaPct}% de votre quota sites (${sites.length}/${plan.sitesLimit}). Passer sur **${nextPlan.name}** est plus rentable que d’acheter des packs ponctuels.`
            : `\n\n**Best-fit advice:** You use ${siteQuotaPct}% of your site quota (${sites.length}/${plan.sitesLimit}). Upgrading to **${nextPlan.name}** gives better value than one-off packs.`;
      }
    } else if (creditsBalance < 20 && creditPacks.length > 0) {
      const starter = creditPacks[0];
      const starterFmt = formatMoneyConverted(starter.priceUsd, 'USD', resolvedCurrency, localeCode);
      advisorNote =
        lang === 'fr'
          ? `\n\n**Conseil « Meilleur choix » :** Votre solde est bas (**${creditsBalance} cr.**). Le pack **${starter.credits.toLocaleString(localeCode)} cr. (${starterFmt})** suffit sans changer de forfait.`
          : `\n\n**Best-fit advice:** Your balance is low (**${creditsBalance} cr.**). The **${starter.credits.toLocaleString(localeCode)} cr. (${starterFmt})** pack covers your immediate needs without upgrading.`;
    }

    // 4f. Optional promos/discounts & payment methods note
    const promosNote =
      pricingMatrix.globalPromoPercent > 0
        ? lang === 'fr'
          ? `\n• Promo active : **-${pricingMatrix.globalPromoPercent}%**${pricingMatrix.batchDiscountPercent > 0 ? ` · Remise lot : **-${pricingMatrix.batchDiscountPercent}%** dès ${pricingMatrix.batchDiscountThreshold}` : ''}`
          : `\n• Active promo: **-${pricingMatrix.globalPromoPercent}%**${pricingMatrix.batchDiscountPercent > 0 ? ` · Batch discount: **-${pricingMatrix.batchDiscountPercent}%** from ${pricingMatrix.batchDiscountThreshold}` : ''}`
        : pricingMatrix.batchDiscountPercent > 0
          ? lang === 'fr'
            ? `\n• Remise lot : **-${pricingMatrix.batchDiscountPercent}%** dès ${pricingMatrix.batchDiscountThreshold} unités${actor.isAgency && pricingMatrix.agencyWholesaleDiscountPercent > 0 ? ` · Remise Agence : **-${pricingMatrix.agencyWholesaleDiscountPercent}%**` : ''}`
            : `\n• Batch discount: **-${pricingMatrix.batchDiscountPercent}%** from ${pricingMatrix.batchDiscountThreshold} units${actor.isAgency && pricingMatrix.agencyWholesaleDiscountPercent > 0 ? ` · Agency discount: **-${pricingMatrix.agencyWholesaleDiscountPercent}%**` : ''}`
          : '';

    const paymentMethodsLine =
      lang === 'fr'
        ? `\n• Moyens acceptés : Mobile Money (FeexPay), carte bancaire, crypto (MetaMask / TrustWallet) ou virement.`
        : `\n• Accepted methods: Mobile Money (FeexPay), card, crypto (MetaMask / TrustWallet), or bank transfer.`;

    const wantsDetailedCatalog = /\b(tarifs?|prix|forfaits?|packs?|services?|repar\w*|promos?|remises?|combien|meilleur choix|quel forfait)\b/.test(norm);
    const wantsCheckout = /\b(acheter|recharg\w*|payer|upgrade|passer au|buy|top up)\b/.test(norm);

    const header =
      lang === 'fr'
        ? `**Votre compte & Concierge Commercial (${resolvedCurrency})**\n\n• Niveau / rôle : **${roleLabel(actor.role)}**\n• Forfait actif : **${plan.name}** · Sites : **${sites.length}/${plan.sitesLimit}** · Mots-clés : **${totalKeywordsUsed}/${plan.keywordsLimit}**\n• Solde de crédits : **${creditsBalance} cr.**${promosNote}${paymentMethodsLine}`
        : `**Your account & Commercial Concierge (${resolvedCurrency})**\n\n• Level / role: **${roleLabel(actor.role)}**\n• Active plan: **${plan.name}** · Sites: **${sites.length}/${plan.sitesLimit}** · Keywords: **${totalKeywordsUsed}/${plan.keywordsLimit}**\n• Credit balance: **${creditsBalance} cr.**${promosNote}${paymentMethodsLine}`;

    const catalogBlock = wantsDetailedCatalog
      ? `\n\n**${lang === 'fr' ? 'Forfaits disponibles' : 'Available plans'} (${resolvedCurrency})**\n${planLines.join('\n')}` +
        (packLines.length > 0
          ? `\n\n**${lang === 'fr' ? 'Packs de crédits' : 'Credit packs'} (${resolvedCurrency})**\n${packLines.join('\n')}`
          : '') +
        (serviceLines.length > 0 && (tone === 'expert' || /\b(service|repar|cout)\b/.test(norm))
          ? `\n\n**${lang === 'fr' ? 'Services & réparations' : 'Services & repairs'}**\n${serviceLines.join('\n')}`
          : '')
      : '';

    const pendingAction =
      perms.proposeActions && wantsCheckout
        ? buildPendingAction({
            type: 'open_view',
            title: lang === 'fr' ? 'Ouvrir Forfaits & Crédits pour régler' : 'Open Plans & Credits checkout',
            summary:
              lang === 'fr'
                ? `Je vous ouvre directement la page de paiement en ${resolvedCurrency} pour choisir votre pack ou forfait.`
                : `Opens the checkout page in ${resolvedCurrency} so you can pick your pack or plan.`,
            targetView: 'pricing',
            targetSiteId: site?.id,
            requiredPermission: 'autoNavigate',
            directLinkLabel: lang === 'fr' ? 'Aller sur Forfaits & Crédits' : 'Go to Plans & Credits',
            actionParams: { view: 'pricing', siteId: site?.id },
          })
        : undefined;

    return makeReply({
      text: `${header}${salesBlock}${catalogBlock}${advisorNote}`,
      spokenSummary:
        lang === 'fr'
          ? `Vous avez le niveau ${roleLabel(actor.role)} sur le forfait ${plan.name}, avec ${sites.length} site sur ${plan.sitesLimit} et ${creditsBalance} crédits disponibles. Tous les tarifs sont affichés en ${resolvedCurrency}.`
          : `You are ${roleLabel(actor.role)} on the ${plan.name} plan, using ${sites.length} of ${plan.sitesLimit} sites with ${creditsBalance} credits remaining. All prices are shown in ${resolvedCurrency}.`,
      veracity: 'measured',
      evidence,
      pendingAction,
      navigationHint: { view: 'pricing', label: lang === 'fr' ? 'Ouvrir Forfaits & Crédits' : 'Open Plans & Credits' },
      guideHint: {
        guideId: 'pricing',
        targetView: 'pricing',
        label: lang === 'fr' ? 'Me montrer à l’écran →' : 'Show me on screen →',
      },
      suggestedFollowUps:
        lang === 'fr'
          ? ['Quel est le meilleur choix pour moi ?', 'Montre-moi les packs de crédits', 'Quelles sont mes ventes ?']
          : ['What is the best choice for me?', 'Show me credit packs', 'What are my sales?'],
    });
  }

  // --------------------------------------------------------------------------
  // 5. No Site Fallback (Honest, Zero Hallucination!)
  // --------------------------------------------------------------------------
  if (!site) {
    return makeReply({
      text:
        lang === 'fr'
          ? `Vous n’avez pas encore de site enregistré dans votre espace, donc je n’invente aucune donnée.\n\nCollez simplement l’URL de votre site (ex. \`https://votre-site.com\`) et dites **« fais mon audit »** : je vous demanderai confirmation avant de l’ajouter et d’analyser votre site en direct.`
          : `You don't have any site registered in your workspace yet, so I won't invent any numbers.\n\nSimply paste your website URL (e.g. \`https://your-site.com\`) and say **"run my audit"**: I'll ask for your confirmation before adding and analyzing it live.`,
      spokenSummary:
        lang === 'fr'
          ? `Aucun site n'est encore enregistré. Collez votre lien et demandez-moi de lancer votre audit.`
          : `No site is registered yet. Paste your URL and ask me to run your audit.`,
      veracity: 'not_measured',
      evidence: [
        { label: lang === 'fr' ? 'Sites autorisés' : 'Authorized sites', value: '0', source: 'Portfolio', veracity: 'measured' },
      ],
      navigationHint: { view: 'overview', label: lang === 'fr' ? 'Aller sur Vue d’ensemble' : 'Go to Overview' },
      guideHint: {
        guideId: 'add_site',
        targetView: 'overview',
        label: lang === 'fr' ? 'Me guider pour ajouter mon site →' : 'Guide me to add my site →',
      },
    });
  }

  const snap = getCachedSnap(site);

  // --------------------------------------------------------------------------
  // 6. Traffic / Analytics / Drop Detective (Cause → Effect)
  // --------------------------------------------------------------------------
  if (/\b(trafic|visiteur|baisse|chute|hausse|evolution|courbe|analytics|conversion|rebond|pourquoi|cause|drop|traffic|visitor|bounce)\b/.test(norm)) {
    if (!perms.readAnalytics) {
      return makeReply({
        text: lang === 'fr' ? `La lecture de Genuis Analytics est désactivée dans mes permissions.` : `Analytics read permission is disabled.`,
        spokenSummary: lang === 'fr' ? `La lecture Analytics est désactivée.` : `Analytics read access is disabled.`,
        veracity: 'not_measured',
      });
    }
    if (snap.rollups.length === 0) {
      return makeReply({
        text:
          lang === 'fr'
            ? `Je ne peux pas encore mesurer le trafic de **${site.siteName}** : aucun rollup d’audience n’est remonté pour l’instant (statut de suivi : \`${site.trackingStatus}\`).\n\nPour activer la mesure réelle, installez la balise depuis **Intégrations & WordPress**.`
            : `I can't measure traffic for **${site.siteName}** yet: no audience rollups have arrived (tracking status: \`${site.trackingStatus}\`).\n\nInstall the tracking tag from **Integrations & WordPress** to begin measuring.`,
        spokenSummary:
          lang === 'fr'
            ? `Aucune donnée de trafic n'est encore mesurée sur ${site.siteName}. Installez la balise de suivi pour activer les mesures réelles.`
            : `No traffic data is measured yet on ${site.siteName}. Install the tracking tag to start measuring.`,
        veracity: 'not_measured',
        evidence: [
          { label: lang === 'fr' ? 'Statut suivi' : 'Tracking status', value: site.trackingStatus, source: 'Analytics', veracity: 'measured' },
          { label: lang === 'fr' ? 'Rollups (30j)' : 'Rollups (30d)', value: '0', source: 'Analytics', veracity: 'measured' },
        ],
        navigationHint: { view: 'integrations', siteId: site.id, label: lang === 'fr' ? 'Installer la balise' : 'Install tracking tag' },
      });
    }

    const correlates: string[] = [];
    if (snap.openIncidents.length > 0) {
      correlates.push(
        lang === 'fr'
          ? `Incident Recovery ouvert : « ${snap.openIncidents[0].title} » (${snap.openIncidents[0].dropPct}%) — causalité : ${snap.openIncidents[0].causalityStatus === 'verified' ? 'vérifiée' : 'hypothèse'}`
          : `Open Recovery incident: "${snap.openIncidents[0].title}" (${snap.openIncidents[0].dropPct}%) — causality: ${snap.openIncidents[0].causalityStatus}`
      );
    }
    if (snap.recentRegressions.length > 0) {
      correlates.push(
        lang === 'fr'
          ? `Alerte Diff Guard sur ${snap.recentRegressions[0].targetUrl} : « ${snap.recentRegressions[0].summary} »`
          : `Diff Guard alert on ${snap.recentRegressions[0].targetUrl}: "${snap.recentRegressions[0].summary}"`
      );
    }
    if (snap.appliedFixes.length > 0) {
      correlates.push(
        lang === 'fr'
          ? `${snap.appliedFixes.length} correction(s) SEO appliquée(s) récemment`
          : `${snap.appliedFixes.length} SEO fix(es) recently applied`
      );
    }

    const deltaStr =
      snap.metrics.visDeltaPct !== null
        ? `${snap.metrics.visDeltaPct >= 0 ? '+' : ''}${snap.metrics.visDeltaPct}%`
        : lang === 'fr'
          ? 'historique < 7j'
          : '< 7d history';

    const corrSection =
      correlates.length > 0
        ? `\n\n${lang === 'fr' ? '**Corrélations détectées (non inventées) :**' : '**Detected correlations:**'}\n${correlates.map((c) => `• ${c}`).join('\n')}`
        : `\n\n${lang === 'fr' ? 'Aucun incident ni changement SEO récent n’est enregistré pour corréler cette variation.' : 'No recent incident or SEO change is recorded to correlate this variation.'}`;

    return makeReply({
      text:
        lang === 'fr'
          ? `**Genuis Analytics — ${site.siteName}**\n\n• Visiteurs uniques (30j) : **${snap.metrics.vis30.toLocaleString('fr-FR')}** (${snap.metrics.pv30.toLocaleString('fr-FR')} pages vues)\n• Variation 7j vs 7j précédents : **${deltaStr}** (${snap.metrics.visPrev7} → ${snap.metrics.visLast7})\n• Conversions : **${snap.metrics.conv30}** · Rebond moyen : **${snap.metrics.avgBounce30 ?? '—'}%**\n• Passages bots enregistrés : **${snap.botHits.length}**${corrSection}`
          : `**Genuis Analytics — ${site.siteName}**\n\n• Unique visitors (30d): **${snap.metrics.vis30.toLocaleString('en-US')}** (${snap.metrics.pv30.toLocaleString('en-US')} pageviews)\n• 7d vs prior 7d change: **${deltaStr}** (${snap.metrics.visPrev7} → ${snap.metrics.visLast7})\n• Conversions: **${snap.metrics.conv30}** · Avg bounce: **${snap.metrics.avgBounce30 ?? '—'}%**\n• Recorded bot hits: **${snap.botHits.length}**${corrSection}`,
      spokenSummary:
        lang === 'fr'
          ? `Sur les 30 derniers jours, ${site.siteName} compte ${snap.metrics.vis30} visiteurs uniques et ${snap.metrics.conv30} conversions. La variation sur 7 jours est de ${deltaStr}.`
          : `Over the last 30 days, ${site.siteName} recorded ${snap.metrics.vis30} unique visitors and ${snap.metrics.conv30} conversions. The 7-day trend is ${deltaStr}.`,
      veracity: correlates.length > 0 ? 'correlated' : 'measured',
      evidence: [
        { label: lang === 'fr' ? 'Visiteurs 30j' : 'Visitors 30d', value: String(snap.metrics.vis30), source: 'Analytics rollups', veracity: 'measured' },
        { label: lang === 'fr' ? 'Delta 7j' : '7d Delta', value: deltaStr, source: 'Analytics rollups', veracity: snap.metrics.visDeltaPct !== null ? 'measured' : 'not_measured' },
        { label: lang === 'fr' ? 'Corrélations' : 'Correlations', value: String(correlates.length), source: 'Diff Guard / Recovery', veracity: correlates.length > 0 ? 'correlated' : 'measured' },
      ],
      navigationHint: { view: 'analytics', siteId: site.id, label: lang === 'fr' ? 'Ouvrir Genuis Analytics' : 'Open Genuis Analytics' },
      suggestedFollowUps:
        lang === 'fr'
          ? ['Scanne la récupération', 'Quelles sont mes erreurs critiques ?']
          : ['Scan recovery', 'What are my critical issues?'],
    });
  }

  // --------------------------------------------------------------------------
  // 7. Keywords / SERP Questions
  // --------------------------------------------------------------------------
  if (/\b(mot[\s-]?cle|keyword|serp|position|classement|ranking|google position)\b/.test(norm)) {
    if (!perms.readKeywords) {
      return makeReply({
        text: lang === 'fr' ? `La lecture des mots-clés est désactivée dans mes permissions.` : `Keywords read permission is disabled.`,
        spokenSummary: lang === 'fr' ? `Lecture des mots-clés désactivée.` : `Keywords read access disabled.`,
        veracity: 'not_measured',
      });
    }
    if (snap.keywords.length === 0) {
      return makeReply({
        text:
          lang === 'fr'
            ? `Aucun mot-clé n’est encore suivi pour **${site.siteName}**. Dites par exemple : *« Ajoute le mot-clé [votre terme] »* et je vous demanderai confirmation avant de l’enregistrer.`
            : `No keywords are tracked for **${site.siteName}** yet. Say e.g. *"Add keyword [your term]"* and I will ask for confirmation before saving it.`,
        spokenSummary:
          lang === 'fr'
            ? `Aucun mot-clé n'est encore suivi sur ${site.siteName}.`
            : `No keywords are tracked yet for ${site.siteName}.`,
        veracity: 'not_measured',
        navigationHint: { view: 'keywords', siteId: site.id, label: lang === 'fr' ? 'Ouvrir Genuis Keyword' : 'Open Genuis Keyword' },
      });
    }

    const topList = snap.keywords
      .slice(0, tone === 'expert' ? 8 : 5)
      .map((k) => {
        const pos = k.positionObserved !== null ? `#${k.positionObserved}` : lang === 'fr' ? 'non observée' : 'unobserved';
        const delta = k.positionDelta !== 0 ? ` (${k.positionDelta > 0 ? `+${k.positionDelta}` : k.positionDelta})` : '';
        return `• **${k.term}** : ${pos}${delta}${tone === 'expert' ? ` · vol ${k.volumeEst} · diff ${k.difficulty}` : ''}`;
      })
      .join('\n');

    return makeReply({
      text:
        lang === 'fr'
          ? `**Genuis Keyword — ${site.siteName}**\n\n• Total suivi : **${snap.keywords.length}** · Top 10 : **${snap.metrics.top10Count}** · Proches Top 10 (11–20) : **${snap.metrics.strikingCount}**\n\n${topList}`
          : `**Genuis Keyword — ${site.siteName}**\n\n• Total tracked: **${snap.keywords.length}** · Top 10: **${snap.metrics.top10Count}** · Striking (11–20): **${snap.metrics.strikingCount}**\n\n${topList}`,
      spokenSummary:
        lang === 'fr'
          ? `Vous suivez ${snap.keywords.length} mots-clés sur ${site.siteName}, dont ${snap.metrics.top10Count} dans le top 10 et ${snap.metrics.strikingCount} proches de la première page.`
          : `You track ${snap.keywords.length} keywords on ${site.siteName}, with ${snap.metrics.top10Count} in the top 10 and ${snap.metrics.strikingCount} near page one.`,
      veracity: 'measured',
      evidence: [
        { label: lang === 'fr' ? 'Mots-clés' : 'Keywords', value: String(snap.keywords.length), source: 'Genuis Keyword', veracity: 'measured' },
        { label: 'Top 10', value: String(snap.metrics.top10Count), source: 'SERP Observations', veracity: 'measured' },
        { label: '11–20', value: String(snap.metrics.strikingCount), source: 'SERP Observations', veracity: 'measured' },
      ],
      navigationHint: { view: 'keywords', siteId: site.id, label: lang === 'fr' ? 'Ouvrir Genuis Keyword' : 'Open Genuis Keyword' },
    });
  }

  // --------------------------------------------------------------------------
  // 8. Audits / Critical Issues / Speed / Repairs
  // --------------------------------------------------------------------------
  if (/\b(erreur|critique|audit|priorite|bug|probleme|lent|vitesse|pagespeed|lcp|cls|inp|correction|fix|repar|orphan|orphelin|doublon|image)\b/.test(norm)) {
    if (!perms.readAudits) {
      return makeReply({
        text: lang === 'fr' ? `La lecture des audits est désactivée dans mes permissions.` : `Audit read permission is disabled.`,
        spokenSummary: lang === 'fr' ? `La lecture des audits est désactivée.` : `Audit read access is disabled.`,
        veracity: 'not_measured',
      });
    }
    if (!snap.latestAudit) {
      const pending = perms.proposeActions
        ? buildPendingAction({
            type: 'run_audit',
            title: lang === 'fr' ? `Lancer le 1er audit de ${site.normalizedDomain}` : `Run 1st audit for ${site.normalizedDomain}`,
            summary: lang === 'fr' ? `Audit technique réel sur ${site.siteUrl}.` : `Live technical audit on ${site.siteUrl}.`,
            targetView: 'audit',
            targetSiteId: site.id,
            targetUrl: site.siteUrl,
            requiredPermission: 'executeAuditCrawl',
            directLinkLabel: lang === 'fr' ? 'Ouvrir Audit & Crawl' : 'Open Audit & Crawl',
            actionParams: { siteId: site.id, auditType: 'express' },
          })
        : undefined;
      return makeReply({
        text:
          lang === 'fr'
            ? `Aucun audit n’a encore été exécuté sur **${site.siteName}**. Je refuse d’inventer des erreurs. Confirmez-vous que je lance le premier audit en direct ?`
            : `No audit has been executed for **${site.siteName}** yet. I won't invent issues. Do you confirm launching the first live audit?`,
        spokenSummary:
          lang === 'fr'
            ? `Aucun audit n'existe encore sur ${site.siteName}. Confirmez-vous que je lance le premier audit ?`
            : `No audit exists yet for ${site.siteName}. Do you confirm running the first audit?`,
        veracity: 'not_measured',
        pendingAction: pending,
      });
    }

    const topIssues = [...snap.criticalIssues, ...snap.warningIssues].slice(0, tone === 'expert' ? 6 : 4);
    const issueLines = topIssues.length
      ? topIssues
          .map(
            (i, idx) =>
              `${idx + 1}. **[${i.severity === 'critical' ? 'CRITIQUE' : 'ALERTE'}]** ${i.title}${tone === 'expert' ? `\n   ↳ ${i.recommendation}` : ''}`
          )
          .join('\n')
      : lang === 'fr'
        ? '• Aucun problème critique ni avertissement dans le dernier audit.'
        : '• No critical issues or warnings in the latest audit.';

    const crawlNote = snap.latestCrawl
      ? lang === 'fr'
        ? `\n• Dernier crawl : ${snap.latestCrawl.pagesCrawled} pages (${snap.latestCrawl.orphanCount} orpheline(s), ${snap.latestCrawl.duplicateTitlesCount} titre(s) dupliqué(s))`
        : `\n• Latest crawl: ${snap.latestCrawl.pagesCrawled} pages (${snap.latestCrawl.orphanCount} orphan(s), ${snap.latestCrawl.duplicateTitlesCount} duplicate title(s))`
      : '';

    const fixNote =
      snap.pendingFixes.length > 0
        ? lang === 'fr'
          ? `\n• **${snap.pendingFixes.length}** correction(s) prête(s) à valider dans le studio.`
          : `\n• **${snap.pendingFixes.length}** fix(es) ready for review.`
        : '';

    return makeReply({
      text:
        lang === 'fr'
          ? `**Diagnostic technique — ${site.siteName}**\n\n• Score : **${site.seoScore}/100** · Vitesse mesurée : **${site.loadSpeedMs} ms**\n• Critiques : **${snap.metrics.criticalIssuesCount}** · Avertissements : **${snap.metrics.warningIssuesCount}**${crawlNote}${fixNote}\n\n${issueLines}`
          : `**Technical diagnostic — ${site.siteName}**\n\n• Score: **${site.seoScore}/100** · Load speed: **${site.loadSpeedMs} ms**\n• Critical: **${snap.metrics.criticalIssuesCount}** · Warnings: **${snap.metrics.warningIssuesCount}**${crawlNote}${fixNote}\n\n${issueLines}`,
      spokenSummary:
        lang === 'fr'
          ? `${site.siteName} a un score de ${site.seoScore} sur 100, un temps de réponse de ${site.loadSpeedMs} millisecondes et ${snap.metrics.criticalIssuesCount} erreur critique.`
          : `${site.siteName} scores ${site.seoScore} out of 100 with a load time of ${site.loadSpeedMs} milliseconds and ${snap.metrics.criticalIssuesCount} critical issue.`,
      veracity: 'measured',
      evidence: [
        { label: lang === 'fr' ? 'Score audit' : 'Audit score', value: `${snap.latestAudit.seoScore}/100`, source: `Audit ${snap.latestAudit.auditType}`, veracity: 'measured' },
        { label: lang === 'fr' ? 'Vitesse' : 'Speed', value: `${site.loadSpeedMs} ms`, source: 'Crawler live', veracity: 'measured' },
        { label: lang === 'fr' ? 'Critiques' : 'Critical', value: String(snap.metrics.criticalIssuesCount), source: 'Audit', veracity: 'measured' },
      ],
      navigationHint: { view: 'audit', siteId: site.id, label: lang === 'fr' ? 'Ouvrir Audit & Réparations' : 'Open Audit & Repairs' },
      suggestedFollowUps:
        lang === 'fr'
          ? ['Génère les correctifs', 'Lance un crawl multi-pages']
          : ['Generate fixes', 'Run multi-page crawl'],
    });
  }

  // --------------------------------------------------------------------------
  // 8b. Universal Site Toolkit (Legal, Privacy, Contact, Auto Sitemap, SSL, SPF/DMARC, Leads)
  // --------------------------------------------------------------------------
  if (/\b(mentions?\s*legal\w*|legal\s*notice|confidential\w*|rgpd|gdpr|privacy|page\s*contact|sitemap\s*auto|kit\s*web|uptime|ssl|spf|dmarc|delivrabilit|qr\s*code|link\s*in\s*bio|widget\w*|leads?\s*crm)\b/.test(norm)) {
    const tk = store.getSiteToolkit(site.id);
    const appBase = (params.appBaseUrl || process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
    const slug = encodeURIComponent(tk?.publicSlug || site.publicSlug || site.id);
    const health = store.getSiteHealthReport(site.id);
    const leadsCount = store.getSiteLeads(site.id).length;
    const linksBlock =
      `• **Contact** : ${appBase}/site/${slug}/contact\n` +
      `• **Mentions légales** : ${appBase}/site/${slug}/legal\n` +
      `• **Confidentialité** : ${appBase}/site/${slug}/privacy\n` +
      `• **Sitemap XML** : ${appBase}/site/${slug}/sitemap.xml\n` +
      `• **Carte Bio** : ${appBase}/site/${slug}/bio`;
    const healthLine = health
      ? lang === 'fr'
        ? `\n\n**Sentinelle** : HTTP ${health.httpStatus ?? '—'} (${health.responseMs ?? '—'} ms) · SSL ${health.sslValid ? 'OK' : 'À vérifier'} · SPF ${health.emailSpfOk ? 'OK' : 'Manquant'} · DMARC ${health.emailDmarcOk ? 'OK' : 'Manquant'} · Leads reçus : **${leadsCount}**`
        : `\n\n**Sentinel**: HTTP ${health.httpStatus ?? '—'} (${health.responseMs ?? '—'} ms) · SSL ${health.sslValid ? 'OK' : 'Check'} · SPF ${health.emailSpfOk ? 'OK' : 'Missing'} · DMARC ${health.emailDmarcOk ? 'OK' : 'Missing'} · Leads: **${leadsCount}**`
      : lang === 'fr'
        ? `\n\nLeads reçus : **${leadsCount}** · Ouvrez l’onglet **Sentinelle Santé & E-mail** pour tester SSL, Uptime et SPF/DMARC en 1 clic.`
        : `\n\nLeads received: **${leadsCount}** · Open **Health & Email Sentinel** to check SSL, Uptime, and SPF/DMARC in 1 click.`;

    return makeReply({
      text:
        lang === 'fr'
          ? `**Kit Web & Pages Auto — ${site.siteName}**\n\nVos liens prêts à partager immédiatement :\n${linksBlock}${healthLine}`
          : `**Web Kit & Auto Pages — ${site.siteName}**\n\nReady-to-use live URLs:\n${linksBlock}${healthLine}`,
      spokenSummary:
        lang === 'fr'
          ? `Vos pages automatiques Contact, Mentions légales, Confidentialité et Sitemap XML pour ${site.siteName} sont prêtes dans Kit Web.`
          : `Your auto Contact, Legal, Privacy, and XML Sitemap pages for ${site.siteName} are ready inside Web Kit.`,
      veracity: 'measured',
      navigationHint: { view: 'siteToolkit', siteId: site.id, label: lang === 'fr' ? 'Ouvrir Kit Web & Pages Auto' : 'Open Web Kit & Auto Pages' },
      guideHint: { guideId: 'siteToolkit', targetView: 'siteToolkit', label: lang === 'fr' ? 'Me montrer à l’écran →' : 'Show me on screen →' },
    });
  }

  // --------------------------------------------------------------------------
  // 9. Indexing / Search Control / Sitemaps
  // --------------------------------------------------------------------------
  if (/\b(index|sitemap|robots|search control|canonical|proof)\b/.test(norm)) {
    if (!perms.readSearch) {
      return makeReply({
        text: lang === 'fr' ? `La lecture Search Control est désactivée.` : `Search Control read permission is disabled.`,
        spokenSummary: lang === 'fr' ? `Lecture Search Control désactivée.` : `Search Control read access disabled.`,
        veracity: 'not_measured',
      });
    }
    const okSitemaps = snap.sitemaps.filter((s) => s.status === 'ok').length;
    const wasteRows = snap.proofRows.filter((r) => r.crawlWasteFlag).length;
    return makeReply({
      text:
        lang === 'fr'
          ? `**Genuis Search Control — ${site.siteName}**\n\n• Pages indexées connues : **${site.indexedPages}**\n• Sitemaps enregistrés : **${snap.sitemaps.length}** (${okSitemaps} OK)\n• Pages analysées Proof-of-Index : **${snap.proofRows.length}** (${wasteRows} signalée(s) en gaspillage crawl)\n• robots.txt présent (dernier audit) : **${snap.latestAudit ? (snap.latestAudit.summary.hasRobotsTxt ? 'Oui' : 'Non') : 'Non mesuré'}**`
          : `**Genuis Search Control — ${site.siteName}**\n\n• Known indexed pages: **${site.indexedPages}**\n• Registered sitemaps: **${snap.sitemaps.length}** (${okSitemaps} OK)\n• Proof-of-Index rows: **${snap.proofRows.length}** (${wasteRows} crawl waste flag(s))\n• robots.txt present (latest audit): **${snap.latestAudit ? (snap.latestAudit.summary.hasRobotsTxt ? 'Yes' : 'No') : 'Not measured'}**`,
      spokenSummary:
        lang === 'fr'
          ? `${site.siteName} compte ${site.indexedPages} pages indexées et ${snap.sitemaps.length} sitemap enregistré.`
          : `${site.siteName} has ${site.indexedPages} indexed pages and ${snap.sitemaps.length} registered sitemap.`,
      veracity: snap.latestAudit || snap.sitemaps.length > 0 ? 'measured' : 'not_measured',
      evidence: [
        { label: lang === 'fr' ? 'Pages indexées' : 'Indexed pages', value: String(site.indexedPages), source: 'Site profile', veracity: 'measured' },
        { label: 'Sitemaps', value: `${okSitemaps}/${snap.sitemaps.length}`, source: 'Search Control', veracity: 'measured' },
      ],
      navigationHint: { view: 'searchControl', siteId: site.id, label: lang === 'fr' ? 'Ouvrir Search Control' : 'Open Search Control' },
    });
  }

  // --------------------------------------------------------------------------
  // 9b. Competitors / Media B2 / Surveillance / Local / Diff Guard / Comparator / WordPress
  // --------------------------------------------------------------------------
  if (/\b(concurrents?|competitors?|rivals?|veille|market gap)\b/.test(norm)) {
    const list = snap.competitors.slice(0, 6).map((c) => `• **${c.domain}**`).join('\n');
    return makeReply({
      text:
        snap.competitors.length === 0
          ? lang === 'fr'
            ? `Aucun concurrent n’est encore suivi pour **${site.siteName}**. Dites **« détecte mes concurrents »** pour lancer une détection publique.`
            : `No competitors tracked yet for **${site.siteName}**. Say **"detect competitors"** to run auto-detection.`
          : lang === 'fr'
            ? `**Concurrents — ${site.siteName}**\n\n• Rivaux suivis : **${snap.competitors.length}**\n\n${list}`
            : `**Competitors — ${site.siteName}**\n\n• Tracked rivals: **${snap.competitors.length}**\n\n${list}`,
      spokenSummary:
        lang === 'fr'
          ? `${site.siteName} suit actuellement ${snap.competitors.length} concurrent.`
          : `${site.siteName} currently tracks ${snap.competitors.length} competitor.`,
      veracity: snap.competitors.length > 0 ? 'measured' : 'not_measured',
      evidence: [{ label: lang === 'fr' ? 'Concurrents' : 'Competitors', value: String(snap.competitors.length), source: 'Competitors', veracity: 'measured' }],
      navigationHint: { view: 'competitors', siteId: site.id, label: lang === 'fr' ? 'Ouvrir Concurrents' : 'Open Competitors' },
    });
  }

  if (/\b(medias?|images?|alt\b|stockage b2|b2|compression|brouillons?|editorial)\b/.test(norm)) {
    return makeReply({
      text:
        lang === 'fr'
          ? `**Médias B2 & Studio — ${site.siteName}**\n\n• Fichiers stockés : **${snap.b2Assets.length}**\n• Images sans texte \`alt\` : **${snap.missingAltAssets.length}**${snap.missingAltAssets.length > 0 ? `\n\nPriorité SEO image : complétez les ${snap.missingAltAssets.length} texte(s) alt manquant(s).` : ''}`
          : `**B2 Media & Studio — ${site.siteName}**\n\n• Stored files: **${snap.b2Assets.length}**\n• Images missing \`alt\` text: **${snap.missingAltAssets.length}**`,
      spokenSummary:
        lang === 'fr'
          ? `Vous avez ${snap.b2Assets.length} média stocké dont ${snap.missingAltAssets.length} sans texte alt.`
          : `You have ${snap.b2Assets.length} stored media files, ${snap.missingAltAssets.length} missing alt text.`,
      veracity: snap.b2Assets.length > 0 ? 'measured' : 'not_measured',
      evidence: [
        { label: lang === 'fr' ? 'Médias B2' : 'B2 Media', value: String(snap.b2Assets.length), source: 'Backblaze B2', veracity: 'measured' },
        { label: 'Alt manquant', value: String(snap.missingAltAssets.length), source: 'Media SEO', veracity: 'measured' },
      ],
      navigationHint: { view: 'media', siteId: site.id, label: lang === 'fr' ? 'Ouvrir Médias B2' : 'Open B2 Media' },
    });
  }

  if (/\b(opportunites?|semantique|faq|social|reseaux sociaux|surveillance)\b/.test(norm)) {
    return makeReply({
      text:
        lang === 'fr'
          ? `**Surveillance Sémantique — ${site.siteName}**\n\n• Opportunités détectées : **${snap.detectedOpps.length}** (${snap.opportunities.length} au total)\n• Chaînes sociales connectées : **${snap.socialChannels.length}**`
          : `**Semantic Surveillance — ${site.siteName}**\n\n• Detected opportunities: **${snap.detectedOpps.length}** (${snap.opportunities.length} total)\n• Connected social channels: **${snap.socialChannels.length}**`,
      spokenSummary:
        lang === 'fr'
          ? `${snap.detectedOpps.length} opportunité sémantique est détectée et ${snap.socialChannels.length} chaîne sociale est reliée.`
          : `${snap.detectedOpps.length} semantic opportunity detected and ${snap.socialChannels.length} social channel connected.`,
      veracity: snap.opportunities.length > 0 || snap.socialChannels.length > 0 ? 'measured' : 'not_measured',
      navigationHint: { view: 'surveillance', siteId: site.id, label: lang === 'fr' ? 'Ouvrir Surveillance' : 'Open Surveillance' },
    });
  }

  if (/\b(local|etablissements?|branches?|avis clients?|nap|geo\s*local)\b/.test(norm)) {
    const branches = snap.localData.branches?.length || 0;
    const pages = snap.localData.pages?.length || 0;
    const reviews = snap.localData.reviews?.length || 0;
    return makeReply({
      text:
        lang === 'fr'
          ? `**Local & Spécialisé — ${site.siteName}**\n\n• Établissements enregistrés : **${branches}**\n• Pages locales : **${pages}** · Avis suivis : **${reviews}**`
          : `**Local & Specialty — ${site.siteName}**\n\n• Registered branches: **${branches}**\n• Local pages: **${pages}** · Tracked reviews: **${reviews}**`,
      spokenSummary:
        lang === 'fr'
          ? `Vous suivez ${branches} établissement local et ${pages} page locale.`
          : `You manage ${branches} local branch and ${pages} local page.`,
      veracity: branches > 0 || pages > 0 ? 'measured' : 'not_measured',
      navigationHint: { view: 'specialty', siteId: site.id, label: lang === 'fr' ? 'Ouvrir Local & Spécialisé' : 'Open Local & Specialty' },
    });
  }

  if (/\b(diff guard|regressions?|rollback|garde-fou|changements? seo)\b/.test(norm)) {
    return makeReply({
      text:
        lang === 'fr'
          ? `**Diff Guard & Anti-Régression — ${site.siteName}**\n\n• Modifications suivies : **${snap.diffGuards.length}**\n• Alertes de régression actives : **${snap.recentRegressions.length}**${snap.recentRegressions[0] ? `\n\nDernière alerte : ${snap.recentRegressions[0].targetUrl} — ${snap.recentRegressions[0].summary}` : ''}`
          : `**Diff Guard & Rollback — ${site.siteName}**\n\n• Tracked changes: **${snap.diffGuards.length}**\n• Active regression alerts: **${snap.recentRegressions.length}**`,
      spokenSummary:
        lang === 'fr'
          ? `Diff Guard suit ${snap.diffGuards.length} changement avec ${snap.recentRegressions.length} alerte de régression.`
          : `Diff Guard tracks ${snap.diffGuards.length} change with ${snap.recentRegressions.length} regression alert.`,
      veracity: snap.diffGuards.length > 0 ? 'measured' : 'not_measured',
      navigationHint: { view: 'innovations', siteId: site.id, label: lang === 'fr' ? 'Ouvrir Suite SEO & GEO' : 'Open SEO & GEO Suite' },
    });
  }

  if (/\b(comparateur|ga4|google analytics|bing|yandex|multi-sources?)\b/.test(norm)) {
    return makeReply({
      text:
        lang === 'fr'
          ? `**Comparateur Multi-Sources — ${site.siteName}**\n\nCompare côte à côte :\n• **Genuis Analytics** vs **Google Analytics 4** (sources jamais fusionnées silencieusement)\n• **Genuis Search Control** vs **Google Search Console / Bing / Yandex**\n\nOuvrez le Comparateur pour confronter vos chiffres officiels.`
          : `**Multi-Source Comparator — ${site.siteName}**\n\nCompares side-by-side:\n• **Genuis Analytics** vs **GA4**\n• **Search Control** vs **Search Console / Bing / Yandex**`,
      spokenSummary:
        lang === 'fr'
          ? `Le Comparateur Multi-Sources confronte Genuis Analytics et Search Control aux connecteurs officiels.`
          : `The Multi-Source Comparator compares Genuis Analytics and Search Control against official connectors.`,
      veracity: 'measured',
      navigationHint: { view: 'comparator', siteId: site.id, label: lang === 'fr' ? 'Ouvrir Comparateur' : 'Open Comparator' },
    });
  }

  if (/\b(wordpress|plugin|extension|bridge|balise|script|tracking tag|integrations?)\b/.test(norm)) {
    return makeReply({
      text:
        lang === 'fr'
          ? `**Intégrations & WordPress — ${site.siteName}**\n\n• Statut de la balise de suivi : \`${site.trackingStatus}\`\n• Événements récents reçus : **${snap.eventsCount}**\n\nInstallez le plugin WordPress V1.0.0 ou copiez votre script léger depuis l’onglet **Intégrations** pour activer les mesures en direct.`
          : `**Integrations & WordPress — ${site.siteName}**\n\n• Tracking tag status: \`${site.trackingStatus}\`\n• Recent events received: **${snap.eventsCount}**\n\nInstall the WordPress plugin or copy your lightweight script from **Integrations**.`,
      spokenSummary:
        lang === 'fr'
          ? `Le statut de suivi pour ${site.siteName} est ${site.trackingStatus}.`
          : `Tracking status for ${site.siteName} is ${site.trackingStatus}.`,
      veracity: 'measured',
      navigationHint: { view: 'integrations', siteId: site.id, label: lang === 'fr' ? 'Ouvrir Intégrations' : 'Open Integrations' },
      guideHint: { guideId: 'integrations', targetView: 'integrations', label: lang === 'fr' ? 'Me montrer à l’écran →' : 'Show me on screen →' },
    });
  }

  // Direct "guide-moi ici" / "show me on screen" visual guide action
  if (/\b(guide[\s-]?moi|montre[\s-]?moi|guide me|show me how)\b/.test(norm)) {
    const safeGuide = guidedViewIds.has(activeView || '') ? activeView! : 'overview';
    return makeReply({
      text:
        lang === 'fr'
          ? `Je lance le **guidage visuel par flèches** directement sur votre écran actif. Suivez simplement la flèche — aucun blocage !`
          : `Ready to launch the **interactive arrow visual guide** on your current screen!`,
      spokenSummary:
        lang === 'fr' ? `Cliquez sur Me montrer à l'écran pour démarrer le guidage.` : `Click Show me on screen to start the guide.`,
      veracity: 'measured',
      guideHint: {
        guideId: safeGuide,
        targetView: safeGuide,
        label: lang === 'fr' ? 'Démarrer le guidage visuel →' : 'Start visual guide →',
      },
    });
  }

  // --------------------------------------------------------------------------
  // 10. Default Full-Site Executive Synthesis (Zero Hallucination!)
  // --------------------------------------------------------------------------
  const briefing = buildCopilotBriefing({ actor, siteId: site.id, lang: detectedLang });
  return makeReply({
    text:
      briefing.writtenSummary +
      (activeView && tone === 'expert' && !isExtraLang
        ? `\n\n_${lang === 'fr' ? `Contexte écran actif : ${activeView}` : `Active screen context: ${activeView}`}_`
        : '') +
      (isExtraLang
        ? ''
        : lang === 'fr'
          ? `\n\nVous pouvez aussi me coller un lien et dire **« fais mon audit »**, **« lance un crawl »**, **« ajoute le mot-clé … »**, ou me demander comment utiliser n’importe quelle section.`
          : `\n\nYou can also paste a link and say **"run my audit"**, **"run a crawl"**, **"add keyword …"**, or ask how to use any section.`),
    spokenSummary: briefing.spokenScript,
    veracity: snap.latestAudit || snap.rollups.length > 0 ? 'measured' : 'not_measured',
    evidence: briefing.evidence,
    navigationHint: { view: 'overview', siteId: site.id, label: getLocalizedViewLabel('overview', detectedLang) },
    suggestedFollowUps: getLocalizedFollowUps(detectedLang, 'audit'),
  });
}

// ============================================================================
// Confirmed Action Executor (Strict RBAC, Site Isolation & Immediate Flush)
// ============================================================================
export async function executeConfirmedCopilotAction(params: {
  actor: CopilotActorInfo;
  action: CopilotPendingAction;
  lang: Lang | CopilotLang;
}): Promise<{
  ok: boolean;
  resultSummary: string;
  spokenSummary: string;
  targetView: string;
  targetSiteId?: string;
  directLinkLabel: string;
  error?: string;
}> {
  const { actor, action } = params;
  const fullLang: CopilotLang = normalizeCopilotLang(params.lang, 'fr');
  const lang: Lang = fullLang === 'fr' ? 'fr' : 'en';
  const isExtraLang = fullLang !== 'fr' && fullLang !== 'en';
  const perms = store.getCopilotPermissions(actor.ownerKey);

  // Enforce user-granted Copilot permission toggle before running mutating action
  if (action.requiredPermission && action.requiredPermission !== 'autoNavigate' && !perms[action.requiredPermission]) {
    const errMsg = isExtraLang
      ? translateTopicLine(fullLang, 'error_permission_denied', { perm: action.requiredPermission })
      : lang === 'fr'
        ? `Action bloquée : la permission « ${action.requiredPermission} » est désactivée dans vos réglages Copilot.`
        : `Action blocked: permission "${action.requiredPermission}" is disabled in your Copilot settings.`;
    return {
      ok: false,
      resultSummary: errMsg,
      spokenSummary: errMsg,
      targetView: action.targetView,
      targetSiteId: action.targetSiteId,
      directLinkLabel: action.directLinkLabel || getLocalizedViewLabel(action.targetView, fullLang),
      error: 'copilot_permission_denied',
    };
  }

  // Enforce role: viewer cannot mutate (except open_view)
  if (action.type !== 'open_view' && action.type !== 'verify_tracking' && action.type !== 'scan_recovery' && actor.role === 'viewer') {
    const roleLabel = getLocalizedRoleLabel(actor.role, fullLang);
    const errMsg = isExtraLang
      ? translateTopicLine(fullLang, 'error_role_forbidden', { role: roleLabel })
      : lang === 'fr'
        ? `Votre rôle (lecteur) ne permet pas d’exécuter des actions de modification.`
        : `Your viewer role cannot execute modifying actions.`;
    return {
      ok: false,
      resultSummary: errMsg,
      spokenSummary: errMsg,
      targetView: action.targetView,
      targetSiteId: action.targetSiteId,
      directLinkLabel: action.directLinkLabel || getLocalizedViewLabel(action.targetView, fullLang),
      error: 'role_forbidden',
    };
  }

  const ensureSiteOwnership = (siteId?: string): SiteRecord | null => {
    if (!siteId) return null;
    const site = store.getSiteById(siteId);
    if (!site) return null;
    if (actor.allowedSiteIds !== null && !actor.allowedSiteIds.includes(site.id)) return null;
    return site;
  };

  const linkSiteToActor = (siteId: string) => {
    if (actor.isAdmin) return;
    const managed = store
      .getManagedUsers()
      .find((u) => u.id === actor.userId || (actor.email && u.email.toLowerCase() === actor.email.toLowerCase()));
    if (managed && !managed.assignedSiteIds?.includes(siteId)) {
      store.updateManagedUser(
        managed.id,
        { assignedSiteIds: [...(managed.assignedSiteIds || []), siteId] },
        actor.email
      );
    }
  };

  const maybeCreateSiteFromUrl = async (siteUrl: string, siteName?: string): Promise<SiteRecord> => {
    const safeUrl = await validateSafePublicUrl(siteUrl, { requireHttps: false, resolveDns: true });
    if (!safeUrl.ok || !safeUrl.normalizedUrl || !safeUrl.normalizedDomain) {
      throw new Error(lang === 'fr' ? `URL refusée (${safeUrl.reason})` : `URL rejected (${safeUrl.reason})`);
    }
    const existing = store.getSites(false).find((s) => s.normalizedDomain === safeUrl.normalizedDomain);
    if (existing) {
      if (actor.allowedSiteIds !== null && !actor.allowedSiteIds.includes(existing.id)) {
        throw new Error(lang === 'fr' ? `Ce domaine est déjà rattaché à un autre espace.` : `This domain is already claimed by another workspace.`);
      }
      return existing;
    }
    if (!actor.isAdmin) {
      const count = actor.allowedSiteIds ? actor.allowedSiteIds.length : store.getSites(false).length;
      if (count >= actor.plan.sitesLimit) {
        throw new Error(
          lang === 'fr'
            ? `Limite de sites du forfait ${actor.plan.name} atteinte (${actor.plan.sitesLimit}).`
            : `Site quota reached for plan ${actor.plan.name} (${actor.plan.sitesLimit}).`
        );
      }
    }
    const cleanName = (siteName || safeUrl.normalizedDomain.split('.')[0]).trim();
    const created = store.upsertSite({
      siteName: cleanName.charAt(0).toUpperCase() + cleanName.slice(1),
      normalizedDomain: safeUrl.normalizedDomain,
      siteUrl: safeUrl.normalizedUrl,
      sourceProduct: 'genius_seo',
      language: lang,
      countryCode: 'BJ',
    });
    linkSiteToActor(created.id);
    return created;
  };

  try {
    switch (action.type) {
      case 'open_view': {
        const view = String(action.params.view || action.targetView || 'overview');
        const label = action.directLinkLabel || view;
        const msg = isExtraLang
          ? translateTopicLine(fullLang, 'action_executed_nav', { label })
          : lang === 'fr' ? `Ouverture de **${label}**.` : `Opening **${label}**.`;
        return {
          ok: true,
          resultSummary: msg,
          spokenSummary: msg.replace(/\*\*/g, ''),
          targetView: view,
          targetSiteId: action.targetSiteId,
          directLinkLabel: label,
        };
      }

      case 'add_site': {
        const url = String(action.params.siteUrl || action.targetUrl || '');
        const created = await maybeCreateSiteFromUrl(url, action.params.siteName ? String(action.params.siteName) : undefined);
        invalidateCopilotSiteCache(created.id, store.getOwnerKeysForSite(created.id));
        store.invalidateCache('bootstrap');
        store.logAdminAction('copilot.add_site', 'site', `Site ajouté via Copilot: ${created.normalizedDomain}`, actor.email);
        const msg = isExtraLang
          ? translateTopicLine(fullLang, 'action_executed_site', { site: created.siteName, domain: created.normalizedDomain })
          : lang === 'fr'
            ? `Site **${created.siteName}** (${created.normalizedDomain}) créé avec succès.`
            : `Site **${created.siteName}** (${created.normalizedDomain}) created successfully.`;
        return {
          ok: true,
          resultSummary: msg,
          spokenSummary: msg.replace(/\*\*/g, ''),
          targetView: 'overview',
          targetSiteId: created.id,
          directLinkLabel: isExtraLang ? translateTopicLine(fullLang, 'nav_open', { label: created.siteName }) : lang === 'fr' ? `Voir ${created.siteName}` : `View ${created.siteName}`,
        };
      }

      case 'run_audit': {
        let site = ensureSiteOwnership(action.targetSiteId || (action.params.siteId ? String(action.params.siteId) : undefined));
        if (!site && action.params.autoCreateSite && action.params.siteUrl) {
          site = await maybeCreateSiteFromUrl(String(action.params.siteUrl), action.params.siteName ? String(action.params.siteName) : undefined);
        }
        if (!site) throw new Error(lang === 'fr' ? 'Site introuvable ou non autorisé.' : 'Site not found or unauthorized.');
        const auditType = action.params.auditType === 'deep' ? 'deep' : 'express';
        const report = await runRealSeoAudit(site, auditType);
        store.saveAudit(report);
        invalidateCopilotSiteCache(site.id, store.getOwnerKeysForSite(site.id));
        store.invalidateCache('bootstrap');
        store.logAdminAction('copilot.run_audit', 'audit', `Audit ${auditType} via Copilot: ${site.normalizedDomain} (${report.seoScore}/100)`, actor.email);
        const msg = isExtraLang
          ? translateTopicLine(fullLang, 'action_executed_audit', {
              site: site.siteName,
              score: report.seoScore,
              crit: report.criticalCount,
              warn: report.warningCount,
              speed: report.loadSpeedMs,
            })
          : lang === 'fr'
            ? `Audit terminé sur **${site.siteName}** : score **${report.seoScore}/100**, **${report.criticalCount}** erreur(s) critique(s), **${report.warningCount}** avertissement(s), vitesse **${report.loadSpeedMs} ms**.`
            : `Audit completed for **${site.siteName}**: score **${report.seoScore}/100**, **${report.criticalCount}** critical issue(s), **${report.warningCount}** warning(s), speed **${report.loadSpeedMs} ms**.`;
        return {
          ok: true,
          resultSummary: msg,
          spokenSummary: msg.replace(/\*\*/g, ''),
          targetView: 'audit',
          targetSiteId: site.id,
          directLinkLabel: isExtraLang ? translateTopicLine(fullLang, 'nav_open', { label: 'Audit' }) : lang === 'fr' ? 'Voir le rapport d’Audit' : 'View Audit Report',
        };
      }

      case 'run_crawl': {
        const site = ensureSiteOwnership(action.targetSiteId || (action.params.siteId ? String(action.params.siteId) : undefined));
        if (!site) throw new Error(lang === 'fr' ? 'Site introuvable ou non autorisé.' : 'Site not found or unauthorized.');
        const maxUrls = Math.min(12, Math.max(2, Number(action.params.maxUrls || 8)));
        const job = await runMultiPageCrawl(site, maxUrls);
        store.saveCrawlJob(job);
        invalidateCopilotSiteCache(site.id, store.getOwnerKeysForSite(site.id));
        store.invalidateCache('bootstrap');
        store.logAdminAction('copilot.run_crawl', 'crawl', `Crawl via Copilot: ${site.normalizedDomain} (${job.pagesCrawled} pages)`, actor.email);
        const msg = isExtraLang
          ? translateTopicLine(fullLang, 'action_executed_crawl', {
              site: site.siteName,
              pages: job.pagesCrawled,
              orphans: job.orphanCount,
              dups: job.duplicateTitlesCount,
            })
          : lang === 'fr'
            ? `Crawl terminé sur **${site.siteName}** : **${job.pagesCrawled}** page(s) explorée(s), **${job.orphanCount}** orpheline(s), **${job.duplicateTitlesCount}** titre(s) dupliqué(s), **${job.thinContentCount}** contenu(s) court(s).`
            : `Crawl completed for **${site.siteName}**: **${job.pagesCrawled}** page(s), **${job.orphanCount}** orphan(s), **${job.duplicateTitlesCount}** duplicate title(s), **${job.thinContentCount}** thin page(s).`;
        return {
          ok: true,
          resultSummary: msg,
          spokenSummary: msg.replace(/\*\*/g, ''),
          targetView: 'audit',
          targetSiteId: site.id,
          directLinkLabel: isExtraLang ? translateTopicLine(fullLang, 'nav_open', { label: 'Crawl' }) : lang === 'fr' ? 'Voir les résultats du Crawl' : 'View Crawl Results',
        };
      }

      case 'add_keyword': {
        const site = ensureSiteOwnership(action.targetSiteId || (action.params.siteId ? String(action.params.siteId) : undefined));
        if (!site) throw new Error(lang === 'fr' ? 'Site introuvable ou non autorisé.' : 'Site not found or unauthorized.');
        const term = String(action.params.term || '').trim();
        if (term.length < 2) throw new Error(lang === 'fr' ? 'Mot-clé trop court.' : 'Keyword too short.');
        const kw = store.addKeyword({
          siteId: site.id,
          term,
          intent: 'commercial',
          cluster: 'copilot',
          targetUrl: site.siteUrl,
          volumeEst: 0,
          difficulty: 0,
          cpcUsd: 0,
          positionObserved: null,
          positionDelta: 0,
          dataStatus: 'unverified',
          source: 'copilot',
        });
        invalidateCopilotSiteCache(site.id, store.getOwnerKeysForSite(site.id));
        store.invalidateCache('bootstrap');
        const msg = isExtraLang
          ? translateTopicLine(fullLang, 'action_executed_keyword', { term: kw.term, site: site.siteName })
          : lang === 'fr'
            ? `Mot-clé **« ${kw.term} »** ajouté au suivi de **${site.siteName}**.`
            : `Keyword **"${kw.term}"** added to **${site.siteName}**.`;
        return {
          ok: true,
          resultSummary: msg,
          spokenSummary: msg.replace(/\*\*/g, ''),
          targetView: 'keywords',
          targetSiteId: site.id,
          directLinkLabel: isExtraLang ? translateTopicLine(fullLang, 'nav_open', { label: 'Keywords' }) : lang === 'fr' ? 'Ouvrir Genuis Keyword' : 'Open Genuis Keyword',
        };
      }

      case 'scan_recovery': {
        const site = ensureSiteOwnership(action.targetSiteId || (action.params.siteId ? String(action.params.siteId) : undefined));
        if (!site) throw new Error(lang === 'fr' ? 'Site introuvable ou non autorisé.' : 'Site not found or unauthorized.');
        const scan = store.scanRecoveryAnomalies(site.id);
        invalidateCopilotSiteCache(site.id, store.getOwnerKeysForSite(site.id));
        store.invalidateCache('bootstrap');
        const msg = isExtraLang
          ? translateTopicLine(fullLang, 'action_executed_recovery', {
              site: site.siteName,
              status: scan.status,
              delta: `${scan.deltaPct >= 0 ? '+' : ''}${scan.deltaPct}`,
            })
          : lang === 'fr'
            ? scan.status === 'incident_detected'
              ? `Baisse détectée de **${Math.abs(scan.deltaPct)}%** (${scan.previousAvgVisitors} → ${scan.recentAvgVisitors} vis./j). Un incident a été ouvert en statut hypothèse.`
              : scan.status === 'insufficient_history'
                ? `Historique insuffisant (< 4 jours de rollups) pour calculer une variation fiable.`
                : `Tendance saine (**${scan.deltaPct >= 0 ? '+' : ''}${scan.deltaPct}%** : ${scan.previousAvgVisitors} → ${scan.recentAvgVisitors} vis./j).`
            : scan.status === 'incident_detected'
              ? `Drop detected: **${Math.abs(scan.deltaPct)}%** (${scan.previousAvgVisitors} → ${scan.recentAvgVisitors} vis./d). Incident logged as hypothesis.`
              : scan.status === 'insufficient_history'
                ? `Insufficient history (< 4 rollup days) to compute a reliable delta.`
                : `Healthy trend (**${scan.deltaPct >= 0 ? '+' : ''}${scan.deltaPct}%**: ${scan.previousAvgVisitors} → ${scan.recentAvgVisitors} vis./d).`;
        return {
          ok: true,
          resultSummary: msg,
          spokenSummary: msg.replace(/\*\*/g, ''),
          targetView: 'intelligence',
          targetSiteId: site.id,
          directLinkLabel: isExtraLang ? translateTopicLine(fullLang, 'nav_open', { label: 'Recovery' }) : lang === 'fr' ? 'Voir le Recovery Center' : 'View Recovery Center',
        };
      }

      case 'auto_detect_competitors': {
        const site = ensureSiteOwnership(action.targetSiteId || (action.params.siteId ? String(action.params.siteId) : undefined));
        if (!site) throw new Error(lang === 'fr' ? 'Site introuvable ou non autorisé.' : 'Site not found or unauthorized.');
        const list = store.autoDetectCompetitorsForSite(site.id);
        invalidateCopilotSiteCache(site.id, store.getOwnerKeysForSite(site.id));
        store.invalidateCache('bootstrap');
        const msg = isExtraLang
          ? translateTopicLine(fullLang, 'action_executed_competitors', { count: list.length, site: site.siteName })
          : lang === 'fr'
            ? `Détection terminée : **${list.length}** concurrent(s) public(s) suivi(s) pour **${site.siteName}**.`
            : `Detection finished: **${list.length}** public competitor(s) tracked for **${site.siteName}**.`;
        return {
          ok: true,
          resultSummary: msg,
          spokenSummary: msg.replace(/\*\*/g, ''),
          targetView: 'competitors',
          targetSiteId: site.id,
          directLinkLabel: isExtraLang ? translateTopicLine(fullLang, 'nav_open', { label: 'Competitors' }) : lang === 'fr' ? 'Voir les Concurrents' : 'View Competitors',
        };
      }

      case 'generate_standard_fixes': {
        const site = ensureSiteOwnership(action.targetSiteId || (action.params.siteId ? String(action.params.siteId) : undefined));
        if (!site) throw new Error(lang === 'fr' ? 'Site introuvable ou non autorisé.' : 'Site not found or unauthorized.');
        const latestAudit = store.getAudits(site.id)[0];
        if (!latestAudit) throw new Error(lang === 'fr' ? 'Lancez d’abord un audit sur ce site.' : 'Run an audit on this site first.');
        const generated = generateStandardFixesFromAudit(site, latestAudit);
        const merged = store.mergeGeneratedFixItems(site.id, generated);
        invalidateCopilotSiteCache(site.id, store.getOwnerKeysForSite(site.id));
        store.invalidateCache('bootstrap');
        const msg = isExtraLang
          ? translateTopicLine(fullLang, 'action_executed_fixes', { gen: generated.length, total: merged.length, site: site.siteName })
          : lang === 'fr'
            ? `**${generated.length}** proposition(s) générée(s) (${merged.length} correctif(s) au total dans le studio de **${site.siteName}**).`
            : `**${generated.length}** proposal(s) generated (${merged.length} total fixes in **${site.siteName}**'s studio).`;
        return {
          ok: true,
          resultSummary: msg,
          spokenSummary: msg.replace(/\*\*/g, ''),
          targetView: 'audit',
          targetSiteId: site.id,
          directLinkLabel: isExtraLang ? translateTopicLine(fullLang, 'nav_open', { label: 'Fixes' }) : lang === 'fr' ? 'Ouvrir les Réparations' : 'Open Repairs',
        };
      }

      case 'apply_safe_fix': {
        const site = ensureSiteOwnership(action.targetSiteId || (action.params.siteId ? String(action.params.siteId) : undefined));
        if (!site) throw new Error(lang === 'fr' ? 'Site introuvable ou non autorisé.' : 'Site not found or unauthorized.');
        const fixId = String(action.params.fixId || '');
        const item = store.getFixItemById(fixId);
        if (!item || item.siteId !== site.id) throw new Error(lang === 'fr' ? 'Correctif introuvable.' : 'Fix item not found.');
        store.updateFixItem(item.id, { status: 'applied', appliedAt: new Date().toISOString() });
        const updatedSite = store.recalculateSiteMetricsFromFixEngine(site.id);
        invalidateCopilotSiteCache(site.id, store.getOwnerKeysForSite(site.id));
        store.invalidateCache('bootstrap');
        const nextScore = updatedSite?.seoScore ?? site.seoScore;
        const msg = isExtraLang
          ? translateTopicLine(fullLang, 'action_executed_apply_fix', { title: item.title, score: nextScore })
          : lang === 'fr'
            ? `Correction **« ${item.title} »** appliquée (rollback conservé). Score SEO recalculé : **${nextScore}/100**.`
            : `Fix **"${item.title}"** applied (rollback kept). Updated SEO score: **${nextScore}/100**.`;
        return {
          ok: true,
          resultSummary: msg,
          spokenSummary: msg.replace(/\*\*/g, ''),
          targetView: 'audit',
          targetSiteId: site.id,
          directLinkLabel: isExtraLang ? translateTopicLine(fullLang, 'nav_open', { label: 'Audit' }) : lang === 'fr' ? 'Vérifier dans Audit & Réparations' : 'Verify in Audit & Repairs',
        };
      }

      case 'verify_tracking': {
        const site = ensureSiteOwnership(action.targetSiteId || (action.params.siteId ? String(action.params.siteId) : undefined));
        if (!site) throw new Error(lang === 'fr' ? 'Site introuvable ou non autorisé.' : 'Site not found or unauthorized.');
        const events = store.getEventsBuffer(site.id, 10).length;
        const rollups = store.getRollups(site.id, 7).length;
        const msg = isExtraLang
          ? translateTopicLine(fullLang, 'action_executed_tracking', {
              site: site.siteName,
              tracking: site.trackingStatus,
              events,
              rollups,
            })
          : lang === 'fr'
            ? `Statut du suivi pour **${site.siteName}** : \`${site.trackingStatus}\` · **${events}** événement(s) récent(s) · **${rollups}** jour(s) de rollups sur 7j.`
            : `Tracking status for **${site.siteName}**: \`${site.trackingStatus}\` · **${events}** recent event(s) · **${rollups}** rollup day(s) in 7d.`;
        return {
          ok: true,
          resultSummary: msg,
          spokenSummary: msg.replace(/\*\*/g, ''),
          targetView: 'analytics',
          targetSiteId: site.id,
          directLinkLabel: isExtraLang ? translateTopicLine(fullLang, 'nav_open', { label: 'Analytics' }) : lang === 'fr' ? 'Ouvrir Genuis Analytics' : 'Open Genuis Analytics',
        };
      }

      case 'switch_site': {
        const site = ensureSiteOwnership(action.targetSiteId || (action.params.siteId ? String(action.params.siteId) : undefined));
        if (!site) throw new Error(lang === 'fr' ? 'Site introuvable.' : 'Site not found.');
        const msg = isExtraLang
          ? translateTopicLine(fullLang, 'action_executed_switch', { site: site.siteName })
          : lang === 'fr' ? `Site actif basculé sur **${site.siteName}**.` : `Active site switched to **${site.siteName}**.`;
        return {
          ok: true,
          resultSummary: msg,
          spokenSummary: msg.replace(/\*\*/g, ''),
          targetView: String(action.params.view || 'overview'),
          targetSiteId: site.id,
          directLinkLabel: site.siteName,
        };
      }

      case 'start_guide': {
        const view = String(action.params.view || action.targetView || 'overview');
        const msg = isExtraLang
          ? translateTopicLine(fullLang, 'action_executed_guide', { label: view })
          : lang === 'fr' ? `Guidage visuel prêt sur **${view}**.` : `Visual guide ready on **${view}**.`;
        return {
          ok: true,
          resultSummary: msg,
          spokenSummary: msg.replace(/\*\*/g, ''),
          targetView: view,
          targetSiteId: action.targetSiteId,
          directLinkLabel: action.directLinkLabel || view,
        };
      }

      default:
        throw new Error('unsupported_action');
    }
  } catch (err) {
    const errText = err instanceof Error ? err.message : 'execution_failed';
    const summary = isExtraLang
      ? translateTopicLine(fullLang, 'error_failed', { err: errText })
      : lang === 'fr'
        ? `L’action a échoué : ${errText}`
        : `Action failed: ${errText}`;
    return {
      ok: false,
      resultSummary: summary,
      spokenSummary: summary,
      targetView: action.targetView,
      targetSiteId: action.targetSiteId,
      directLinkLabel: action.directLinkLabel || getLocalizedViewLabel(action.targetView, fullLang),
      error: errText,
    };
  }
}

// ============================================================================
// White-Label Agency Client Portal Copilot (Zero mention of Genuis SEO!)
// ============================================================================
export function generatePortalCopilotReply(params: {
  client: AgencyClient;
  agency: AgencyProfileConfig;
  config: AgencyCopilotConfig;
  message: string;
  lang: Lang | CopilotLang | string;
  previousLang?: CopilotLang;
  lastTopic?: string;
  siteId?: string;
}): { assistantMessage: CopilotMessage; detectedTopic: string } {
  const { client, agency, config, message, siteId, previousLang, lastTopic } = params;
  const assignedIds = new Set(client.assignedSiteIds || []);
  const clientSites = store.getSites(false).filter((s) => assignedIds.has(s.id));
  const site = (siteId && clientSites.find((s) => s.id === siteId)) || clientSites[0];
  const detectedLang = resolveTurnCopilotLang({
    message,
    siteLang: site?.language,
    uiLang: normalizeCopilotLang(params.lang, 'fr'),
    previousTurnLang: previousLang,
  });
  const lang: Lang = detectedLang === 'fr' ? 'fr' : 'en';
  const isExtraLang = detectedLang !== 'fr' && detectedLang !== 'en';
  const brandName = (config.assistantName || '').trim() || `Assistant ${agency.agencyName}`;
  const override = config.clientOverrides?.[client.id];
  const allowedModules = new Set<CopilotModuleScope>(
    override?.allowedModules?.length ? override.allowedModules : config.allowedModules
  );

  let norm = stripDiacritics(message);
  if (norm.split(/\s+/).filter(Boolean).length <= 3 && lastTopic) {
    if (/\b(details?|plus|more|si|oui|yes|ja|ok|نعم)\b/.test(norm)) {
      norm = `${norm} ${lastTopic}`;
    }
  }
  const now = new Date().toISOString();

  // Deterministic read-only portal cache (<1ms on repeated portal queries)
  const portalCacheKey = `portal:${client.id}:site:${site?.id || 'none'}:su:${site?.updatedAt || '0'}:l:${detectedLang}:mods:${Array.from(allowedModules).sort().join(',')}:b:${brandName}:q:${norm.slice(0, 120)}`;
  const cachedPortal = copilotReplyCache.get(portalCacheKey) as
    | { assistantMessage: CopilotMessage; detectedTopic: string }
    | undefined;
  if (cachedPortal) {
    return {
      ...cachedPortal,
      assistantMessage: {
        ...cachedPortal.assistantMessage,
        id: makeMsgId('p_asst'),
        createdAt: now,
      },
    };
  }

  const makePortalMsg = (
    text: string,
    spokenSummary: string,
    veracity: CopilotVeracity,
    evidence?: CopilotEvidenceItem[],
    suggestedFollowUps?: string[],
    topic = 'summary'
  ): { assistantMessage: CopilotMessage; detectedTopic: string } => {
    const out = {
      detectedTopic: topic,
      assistantMessage: {
        id: makeMsgId('p_asst'),
        role: 'assistant' as const,
        text,
        spokenSummary,
        veracity,
        tone: config.defaultTone || 'simple',
        detectedLang,
        dir: isRtlLang(detectedLang) ? ('rtl' as const) : ('ltr' as const),
        evidence,
        suggestedFollowUps,
        brandName,
        createdAt: now,
      },
    };
    copilotReplyCache.set(portalCacheKey, out);
    return out;
  };

  if (!site) {
    const emptyText = isExtraLang
      ? translateTopicLine(detectedLang, 'portal_no_site', { agency: agency.agencyName })
      : lang === 'fr'
        ? `Aucun site n’est encore rattaché à votre portail chez **${agency.agencyName}**. Contactez votre conseiller${agency.contactEmail ? ` (${agency.contactEmail})` : ''} pour finaliser la configuration.`
        : `No website is linked to your portal at **${agency.agencyName}** yet. Please reach out to your advisor${agency.contactEmail ? ` (${agency.contactEmail})` : ''}.`;
    return makePortalMsg(emptyText, emptyText.replace(/\*\*/g, ''), 'not_measured', undefined, undefined, 'no_site');
  }

  const latestAudit = allowedModules.has('audits') ? store.getAudits(site.id)[0] : undefined;
  const keywords = allowedModules.has('keywords') ? store.getKeywords(site.id) : [];
  const rollups = allowedModules.has('analytics') ? store.getRollups(site.id, 30) : [];
  const top10 = keywords.filter((k) => k.positionObserved !== null && k.positionObserved <= 10);
  const vis30 = rollups.reduce((s, r) => s + r.uniqueVisitors, 0);

  // Never disclose platform vendor, wholesale pricing, or margins!
  if (/\b(prix de gros|marge|tarif agence|fournisseur|qui fait le logiciel|wholesale|margin|vendor|mayorista|margen|groshandel|margem)\b/.test(norm)) {
    const msg = isExtraLang
      ? translateTopicLine(detectedLang, 'portal_vendor_block', { agency: agency.agencyName })
      : lang === 'fr'
        ? `Pour toute question commerciale ou contractuelle, votre interlocuteur dédié reste **${agency.agencyName}**${agency.contactEmail ? ` (${agency.contactEmail})` : ''}.`
        : `For any commercial or billing question, please contact **${agency.agencyName}** directly${agency.contactEmail ? ` (${agency.contactEmail})` : ''}.`;
    return makePortalMsg(msg, msg.replace(/\*\*/g, ''), 'measured', undefined, undefined, 'contact');
  }

  if (isExtraLang) {
    if (/\b(palabra|palabras|keyword|keywords|parola|parole|zoekwoord|zoekwoorden|schlussel)\b/.test(norm) || /كلمة|كلمات/.test(message)) {
      if (!allowedModules.has('keywords')) {
        const denied = translateTopicLine(detectedLang, 'portal_module_disabled', {
          module: getLocalizedViewLabel('keywords', detectedLang),
          agency: agency.agencyName,
        });
        return makePortalMsg(denied, denied.replace(/\*\*/g, ''), 'not_measured', undefined, undefined, 'keywords');
      }
      const msg = translateTopicLine(detectedLang, 'portal_keywords', { site: site.siteName, kw: keywords.length, top10: top10.length });
      return makePortalMsg(msg, msg.replace(/\*\*/g, ''), keywords.length > 0 ? 'measured' : 'not_measured', undefined, getLocalizedFollowUps(detectedLang), 'keywords');
    }
    if (/\b(audit|error|errores|fehler|erro|erros|errore|errori|fout|fouten)\b/.test(norm) || /تدقيق|خطأ/.test(message)) {
      if (!allowedModules.has('audits')) {
        const denied = translateTopicLine(detectedLang, 'portal_module_disabled', {
          module: getLocalizedViewLabel('audit', detectedLang),
          agency: agency.agencyName,
        });
        return makePortalMsg(denied, denied.replace(/\*\*/g, ''), 'not_measured', undefined, undefined, 'audit');
      }
      const msg = translateTopicLine(detectedLang, 'portal_audit', { site: site.siteName, score: site.seoScore, crit: site.criticalIssuesCount });
      return makePortalMsg(msg, msg.replace(/\*\*/g, ''), latestAudit ? 'measured' : 'not_measured', undefined, getLocalizedFollowUps(detectedLang, 'audit'), 'audit');
    }
    if (/\b(trafico|visitante|besucher|traffico|trafego|verkeer|traffic)\b/.test(norm) || /زوار|زيارات/.test(message)) {
      if (!allowedModules.has('analytics')) {
        const denied = translateTopicLine(detectedLang, 'portal_module_disabled', {
          module: getLocalizedViewLabel('analytics', detectedLang),
          agency: agency.agencyName,
        });
        return makePortalMsg(denied, denied.replace(/\*\*/g, ''), 'not_measured', undefined, undefined, 'traffic');
      }
      const msg = translateTopicLine(detectedLang, 'portal_traffic', { site: site.siteName, vis: vis30 });
      return makePortalMsg(msg, msg.replace(/\*\*/g, ''), rollups.length > 0 ? 'measured' : 'not_measured', undefined, getLocalizedFollowUps(detectedLang), 'traffic');
    }
    const msg = translateTopicLine(detectedLang, 'portal_summary', {
      site: site.siteName,
      agency: agency.agencyName,
      score: site.seoScore,
      vis: allowedModules.has('analytics') ? vis30 : '—',
      top10: allowedModules.has('keywords') ? top10.length : '—',
      kw: allowedModules.has('keywords') ? keywords.length : '—',
    });
    return makePortalMsg(msg, msg.replace(/\*\*/g, ''), latestAudit || rollups.length > 0 ? 'measured' : 'not_measured', undefined, getLocalizedFollowUps(detectedLang), 'summary');
  }

  if (/\b(mot[\s-]?cle|keyword|position|google|classement|ranking)\b/.test(norm)) {
    if (!allowedModules.has('keywords')) {
      const msg =
        lang === 'fr'
          ? `Le détail des mots-clés n’est pas activé sur votre portail. Demandez à **${agency.agencyName}** si vous souhaitez le consulter.`
          : `Keyword details are not enabled on your portal. Please ask **${agency.agencyName}** if you need access.`;
      return makePortalMsg(msg, msg.replace(/\*\*/g, ''), 'not_measured', undefined, undefined, 'keywords');
    }
    if (keywords.length === 0) {
      const msg =
        lang === 'fr'
          ? `Vos mots-clés prioritaires sont en cours de configuration par **${agency.agencyName}** pour **${site.siteName}**.`
          : `Your priority keywords are being configured by **${agency.agencyName}** for **${site.siteName}**.`;
      return makePortalMsg(msg, msg.replace(/\*\*/g, ''), 'not_measured', undefined, undefined, 'keywords');
    }
    const list = keywords
      .slice(0, 5)
      .map((k) => `• **${k.term}** : ${k.positionObserved ? `#${k.positionObserved}` : lang === 'fr' ? 'en suivi' : 'tracking'}`)
      .join('\n');
    return makePortalMsg(
      lang === 'fr'
        ? `Voici vos positions suivies par **${agency.agencyName}** pour **${site.siteName}** (${top10.length} en première page sur ${keywords.length}) :\n\n${list}`
        : `Here are your rankings tracked by **${agency.agencyName}** for **${site.siteName}** (${top10.length} on page one out of ${keywords.length}):\n\n${list}`,
      lang === 'fr'
        ? `Vous avez ${top10.length} mot-clé en première page sur ${keywords.length} suivis pour ${site.siteName}.`
        : `You have ${top10.length} keyword on page one out of ${keywords.length} tracked for ${site.siteName}.`,
      'measured',
      [{ label: lang === 'fr' ? 'Top 10' : 'Top 10', value: `${top10.length}/${keywords.length}`, source: agency.agencyName, veracity: 'measured' }],
      undefined,
      'keywords'
    );
  }

  if (/\b(trafic|visiteur|audience|analytics|conversion|visit)\b/.test(norm)) {
    if (!allowedModules.has('analytics')) {
      const msg =
        lang === 'fr'
          ? `La section trafic n’est pas activée sur votre portail. Demandez à **${agency.agencyName}** si vous souhaitez y accéder.`
          : `Traffic analytics are not enabled on your portal. Please ask **${agency.agencyName}** if you need access.`;
      return makePortalMsg(msg, msg.replace(/\*\*/g, ''), 'not_measured', undefined, undefined, 'traffic');
    }
    if (rollups.length === 0) {
      const msg =
        lang === 'fr'
          ? `Votre site **${site.siteName}** affiche **${site.monthlyVisitors.toLocaleString('fr-FR')}** visiteur(s) mensuel(s) estimé(s) sur votre tableau de bord **${agency.agencyName}**.`
          : `Your site **${site.siteName}** shows **${site.monthlyVisitors.toLocaleString('en-US')}** monthly visitor(s) on your **${agency.agencyName}** dashboard.`;
      return makePortalMsg(msg, msg.replace(/\*\*/g, ''), 'not_measured', undefined, undefined, 'traffic');
    }
    return makePortalMsg(
      lang === 'fr'
        ? `Sur les 30 derniers jours, **${site.siteName}** a enregistré **${vis30.toLocaleString('fr-FR')}** visiteur(s) unique(s) suivis par **${agency.agencyName}**.`
        : `Over the last 30 days, **${site.siteName}** recorded **${vis30.toLocaleString('en-US')}** unique visitor(s) tracked by **${agency.agencyName}**.`,
      lang === 'fr'
        ? `Votre site a reçu ${vis30} visiteurs uniques sur les 30 derniers jours.`
        : `Your website received ${vis30} unique visitors over the last 30 days.`,
      'measured',
      [{ label: lang === 'fr' ? 'Visiteurs 30j' : 'Visitors 30d', value: String(vis30), source: agency.agencyName, veracity: 'measured' }],
      undefined,
      'traffic'
    );
  }

  // Default executive white-label summary
  const evidence: CopilotEvidenceItem[] = [
    { label: lang === 'fr' ? 'Santé SEO' : 'SEO Health', value: `${site.seoScore}/100`, source: agency.agencyName, veracity: latestAudit ? 'measured' : 'not_measured' },
  ];
  if (allowedModules.has('keywords')) {
    evidence.push({ label: 'Top 10', value: `${top10.length}/${keywords.length}`, source: agency.agencyName, veracity: keywords.length > 0 ? 'measured' : 'not_measured' });
  }
  if (allowedModules.has('analytics') && rollups.length > 0) {
    evidence.push({ label: lang === 'fr' ? 'Visiteurs 30j' : 'Visitors 30d', value: String(vis30), source: agency.agencyName, veracity: 'measured' });
  }

  const text =
    lang === 'fr'
      ? `Synthèse **${agency.agencyName}** pour **${site.siteName}** :\n\n• Score de santé SEO : **${site.seoScore}/100**\n• Pages indexées : **${site.indexedPages}**\n${allowedModules.has('keywords') ? `• Mots-clés en 1ère page : **${top10.length}** sur ${keywords.length}\n` : ''}${allowedModules.has('audits') ? `• Alertes techniques en cours : **${site.criticalIssuesCount}**\n` : ''}\nPour toute demande d’intervention, contactez votre équipe **${agency.agencyName}**${agency.contactEmail ? ` (${agency.contactEmail})` : ''}.`
      : `**${agency.agencyName}** summary for **${site.siteName}**:\n\n• SEO health score: **${site.seoScore}/100**\n• Indexed pages: **${site.indexedPages}**\n${allowedModules.has('keywords') ? `• Page-1 keywords: **${top10.length}** of ${keywords.length}\n` : ''}${allowedModules.has('audits') ? `• Active technical alerts: **${site.criticalIssuesCount}**\n` : ''}\nFor any update request, contact your **${agency.agencyName}** team${agency.contactEmail ? ` (${agency.contactEmail})` : ''}.`;

  return makePortalMsg(
    text,
    lang === 'fr'
      ? `Bonjour ${client.clientName}. Sur ${site.siteName}, votre score SEO est de ${site.seoScore} sur 100 avec ${site.indexedPages} pages indexées.`
      : `Hello ${client.clientName}. On ${site.siteName}, your SEO score is ${site.seoScore} out of 100 with ${site.indexedPages} indexed pages.`,
    latestAudit || rollups.length > 0 ? 'measured' : 'not_measured',
    evidence,
    undefined,
    'summary'
  );
}
