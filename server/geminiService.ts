import { GoogleGenAI } from '@google/genai';
import { sanitizeForPrompt } from './security.js';

let client: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI | null {
  if (!process.env.GEMINI_API_KEY) return null;
  if (!client) {
    client = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return client;
}

const DEFAULT_MODEL = 'gemini-helium';

export async function runSeoAssistantChat(params: {
  question: string;
  siteContext: {
    siteName: string;
    domain: string;
    seoScore: number;
    criticalIssues: string[];
    topKeywords: string[];
    countryCode: string;
  };
  lang: 'fr' | 'en';
}) {
  const ai = getAiClient();
  if (!ai) {
    throw new Error('La clé GEMINI_API_KEY n’est pas configurée côté serveur.');
  }

  const safeQuestion = sanitizeForPrompt(params.question, 1500);
  const sys =
    params.lang === 'fr'
      ? `Tu es Genuis SEO AI Intelligence, consultant SEO senior. Réponds en français de manière directe, factuelle et actionnable. Ne promets jamais de position Google garantie. Distingue clairement les données observées des estimations.`
      : `You are Genuis SEO AI Intelligence, a senior SEO strategist. Answer in English clearly and factually. Never guarantee search rankings.`;

  const prompt = `Contexte site :
- Nom : ${params.siteContext.siteName} (${params.siteContext.domain}, ${params.siteContext.countryCode})
- Score SEO : ${params.siteContext.seoScore}/100
- Alertes : ${params.siteContext.criticalIssues.join(' | ') || 'Aucune'}
- Mots-clés : ${params.siteContext.topKeywords.join(', ') || 'Aucun'}

Question :
${safeQuestion}

Structure : 1) Diagnostic synthétique, 2) Actions prioritaires, 3) Vérification et limites.`;

  const interaction = await ai.interactions.create({
    model: DEFAULT_MODEL,
    system_instruction: sys,
    input: prompt,
    store: false,
  });

  const answer = interaction.output_text?.trim() || 'Aucune réponse générée.';
  return {
    model: DEFAULT_MODEL,
    answer,
    tokensEst: Math.round((prompt.length + answer.length) / 3.8),
    confidence: 'high' as const,
    source: 'gemini_interactions_api',
  };
}

export async function generateStructuredContentBrief(params: {
  targetKeyword: string;
  siteName: string;
  domain: string;
  kind: 'article' | 'landing' | 'product' | 'category' | 'service' | 'faq' | 'local_page' | 'multilingual';
  lang: 'fr' | 'en';
}) {
  const ai = getAiClient();
  if (!ai) {
    throw new Error('La clé GEMINI_API_KEY n’est pas configurée côté serveur.');
  }

  const safeKw = sanitizeForPrompt(params.targetKeyword, 180);
  const interaction = await ai.interactions.create({
    model: DEFAULT_MODEL,
    system_instruction: 'Produis un brief et brouillon SEO en JSON strict.',
    input: `Crée un contenu SEO de type "${params.kind}" pour "${params.siteName}" (${params.domain}) ciblant "${safeKw}". Langue : ${params.lang}.`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          metaDescription: { type: 'string' },
          searchIntent: { type: 'string' },
          outline: { type: 'array', items: { type: 'string' } },
          draftBody: { type: 'string' },
        },
        required: ['title', 'metaDescription', 'searchIntent', 'outline', 'draftBody'],
      },
    },
  });

  const raw = interaction.output_text?.trim() || '{}';
  const parsed = JSON.parse(raw) as {
    title: string;
    metaDescription: string;
    searchIntent: string;
    outline: string[];
    draftBody: string;
  };
  return {
    model: DEFAULT_MODEL,
    tokensEst: Math.round(raw.length / 3.2),
    ...parsed,
  };
}

export async function analyzeIdeaIntelligence(params: {
  inputKind: 'text' | 'question' | 'topic' | 'url' | 'offer' | 'document' | 'image' | 'video';
  content: string;
  siteName: string;
  lang: 'fr' | 'en';
}) {
  const ai = getAiClient();
  if (!ai) {
    throw new Error('La clé GEMINI_API_KEY n’est pas configurée côté serveur.');
  }
  const safeContent = sanitizeForPrompt(params.content, 1600);
  const interaction = await ai.interactions.create({
    model: DEFAULT_MODEL,
    system_instruction: 'Tu es expert Idea Intelligence SEO. Retourne une analyse structurée en JSON strict sans promettre de classement garanti.',
    input: `Analyse cette entrée (${params.inputKind}) pour le site "${params.siteName}" en ${params.lang} : "${safeContent}".`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          audience: { type: 'string' },
          searchIntent: { type: 'string' },
          differentiation: { type: 'string' },
          potentialLabel: { type: 'string' },
          cannibalizationRisk: { type: 'string', enum: ['low', 'medium', 'high'] },
          briefSummary: { type: 'string' },
        },
        required: ['audience', 'searchIntent', 'differentiation', 'potentialLabel', 'cannibalizationRisk', 'briefSummary'],
      },
    },
  });
  const raw = interaction.output_text?.trim() || '{}';
  return {
    model: DEFAULT_MODEL,
    tokensEst: Math.round(raw.length / 3.2),
    ...(JSON.parse(raw) as {
      audience: string;
      searchIntent: string;
      differentiation: string;
      potentialLabel: string;
      cannibalizationRisk: 'low' | 'medium' | 'high';
      briefSummary: string;
    }),
  };
}

export async function runAnalyticsAiQuery(params: {
  question: string;
  analyticsContext: {
    siteName: string;
    domain: string;
    totalPageviews: number;
    totalVisitors: number;
    totalConversions: number;
    avgBouncePct: number;
    topPaths: Array<{ path: string; hits: number }>;
    channels: Record<string, number>;
    botHitsCount: number;
  };
  lang: 'fr' | 'en';
}) {
  const ai = getAiClient();
  const ctx = params.analyticsContext;
  if (!ai) {
    // Deterministic local analytical synthesis grounded strictly on observed telemetry when GEMINI_API_KEY is absent
    const topPath = ctx.topPaths[0] ? `${ctx.topPaths[0].path} (${ctx.topPaths[0].hits} vues)` : 'aucune URL enregistrée';
    const convRate = ctx.totalVisitors > 0 ? ((ctx.totalConversions / ctx.totalVisitors) * 100).toFixed(2) : '0.00';
    return {
      model: 'deterministic_analytics_engine',
      answer:
        params.lang === 'fr'
          ? `Synthèse basée exclusivement sur les données observées de ${ctx.siteName} (${ctx.domain}) : ${ctx.totalPageviews} pages vues, ${ctx.totalVisitors} visiteurs uniques, ${ctx.totalConversions} conversions (${convRate}%), taux de rebond moyen ${ctx.avgBouncePct}%. URL principale : ${topPath}. Hits crawlers/bots détectés : ${ctx.botHitsCount}. (Connectez GEMINI_API_KEY côté serveur pour des réponses conversationnelles enrichies.)`
          : `Observed telemetry summary for ${ctx.siteName} (${ctx.domain}): ${ctx.totalPageviews} pageviews, ${ctx.totalVisitors} unique visitors, ${ctx.totalConversions} conversions (${convRate}%), avg bounce ${ctx.avgBouncePct}%. Top URL: ${topPath}. Observed bot hits: ${ctx.botHitsCount}.`,
      tokensEst: 0,
      confidence: 'high' as const,
      source: 'observed_tracker' as const,
    };
  }

  const safeQ = sanitizeForPrompt(params.question, 1200);
  const prompt = `Données réelles observées (source: observed_tracker) pour ${ctx.siteName} (${ctx.domain}):
- Pages vues: ${ctx.totalPageviews}
- Visiteurs uniques: ${ctx.totalVisitors}
- Conversions: ${ctx.totalConversions}
- Rebond moyen: ${ctx.avgBouncePct}%
- Canaux: ${JSON.stringify(ctx.channels)}
- Top URLs: ${ctx.topPaths.map((p) => `${p.path} (${p.hits})`).join(', ') || 'Aucune'}
- Hits bots: ${ctx.botHitsCount}

Question analytique: ${safeQ}
Réponds uniquement à partir des chiffres ci-dessus et signale toute donnée manquante comme non vérifiée.`;

  const interaction = await ai.interactions.create({
    model: DEFAULT_MODEL,
    system_instruction:
      params.lang === 'fr'
        ? 'Tu es Genuis AI Analytics. Cite uniquement les données réelles fournies et leur provenance (observed_tracker).'
        : 'You are Genuis AI Analytics. Only cite provided observed data and provenance (observed_tracker).',
    input: prompt,
    store: false,
  });

  const answer = interaction.output_text?.trim() || 'Aucune réponse générée.';
  return {
    model: DEFAULT_MODEL,
    answer,
    tokensEst: Math.round((prompt.length + answer.length) / 3.8),
    confidence: 'high' as const,
    source: 'observed_tracker' as const,
  };
}
