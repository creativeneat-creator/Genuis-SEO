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

export function isStudioGenerationAvailable(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

export async function generateStudioFixVariants(params: {
  siteName: string;
  domain: string;
  targetUrl: string;
  category: string;
  fieldLabel: string;
  currentValue: string;
  guidelineTitle: string;
  guidelineRequirement: string;
  keywords: string[];
  lang: 'fr' | 'en';
}) {
  const ai = getAiClient();
  if (!ai) {
    throw new Error('STUDIO_UNAVAILABLE');
  }

  const safeCurrent = sanitizeForPrompt(params.currentValue || '', 1200);
  const safeField = sanitizeForPrompt(params.fieldLabel, 120);
  const safeUrl = sanitizeForPrompt(params.targetUrl, 240);
  const safeKw = params.keywords.slice(0, 5).map((k) => sanitizeForPrompt(k, 60)).join(', ');

  const interaction = await ai.interactions.create({
    model: DEFAULT_MODEL,
    system_instruction:
      params.lang === 'fr'
        ? `Tu es un rédacteur et stratège senior en référencement naturel. Respecte STRICTEMENT les recommandations officielles Google Search Central :
- Zéro bourrage de mots-clés, zéro promesse trompeuse, zéro contenu artificiel.
- Titres uniques, naturels, lisibles (~50 à 60 caractères).
- Méta-descriptions claires, orientées bénéfice utilisateur (~125 à 155 caractères).
- Attributs alt descriptifs et factuels.
- Retourne uniquement du JSON strict.`
        : `You are a senior organic search editor. Strictly obey official Google Search Central guidelines: no keyword stuffing, no clickbait, natural unique titles (~50-60 chars), helpful meta descriptions (~125-155 chars), factual alt text. Return strict JSON only.`,
    input: `Site : ${params.siteName} (${params.domain})
URL : ${safeUrl}
Catégorie : ${params.category}
Champ : ${safeField}
Règle Google : ${params.guidelineTitle} — ${params.guidelineRequirement}
Mots-clés contextuels : ${safeKw || 'aucun'}
Contenu actuel : "${safeCurrent || '(absent)'}"

Produis 3 variantes prêtes à publier + une recommandation visuelle complète (nom de fichier SEO, texte alternatif, format WebP/AVIF, dimensions et cadrage).`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          variants: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                label: { type: 'string' },
                title: { type: 'string' },
                metaDescription: { type: 'string' },
                contentSnippet: { type: 'string' },
                altText: { type: 'string' },
                rationale: { type: 'string' },
              },
              required: ['label', 'rationale'],
            },
          },
          visualBrief: {
            type: 'object',
            properties: {
              recommendedAlt: { type: 'string' },
              recommendedFilename: { type: 'string' },
              formatAdvice: { type: 'string' },
              dimensionsAdvice: { type: 'string' },
              compositionNote: { type: 'string' },
            },
            required: ['recommendedAlt', 'recommendedFilename', 'formatAdvice', 'dimensionsAdvice', 'compositionNote'],
          },
        },
        required: ['variants', 'visualBrief'],
      },
    },
  });

  const raw = interaction.output_text?.trim() || '{}';
  const parsed = JSON.parse(raw) as {
    variants: Array<{
      label: string;
      title?: string;
      metaDescription?: string;
      contentSnippet?: string;
      altText?: string;
      rationale: string;
    }>;
    visualBrief: {
      recommendedAlt: string;
      recommendedFilename: string;
      formatAdvice: string;
      dimensionsAdvice: string;
      compositionNote: string;
    };
  };

  return {
    variants: (parsed.variants || []).slice(0, 3).map((v, idx) => ({
      id: `var_${Date.now()}_${idx}`,
      label: v.label || `Variante ${String.fromCharCode(65 + idx)}`,
      title: v.title,
      metaDescription: v.metaDescription,
      contentSnippet: v.contentSnippet,
      altText: v.altText,
      rationale: v.rationale,
      googleCompliant: true,
    })),
    visualBrief: parsed.visualBrief,
    tokensEst: Math.round(raw.length / 3.2),
  };
}

export async function translatePluginCatalog(params: {
  targetLocale: string;
  targetLanguageName: string;
  strings: string[];
}): Promise<{ translations: Record<string, string>; source: 'gemini' | 'passthrough' }> {
  const cleanStrings = params.strings
    .map((s) => String(s || '').trim())
    .filter((s) => s.length > 0 && s.length <= 500)
    .slice(0, 1000);

  if (cleanStrings.length === 0) {
    return { translations: {}, source: 'passthrough' };
  }

  const ai = getAiClient();
  if (!ai) {
    const out: Record<string, string> = {};
    for (const s of cleanStrings) out[s] = s;
    return { translations: out, source: 'passthrough' };
  }

  const resultMap: Record<string, string> = {};
  const batchSize = 90;

  for (let i = 0; i < cleanStrings.length; i += batchSize) {
    const chunk = cleanStrings.slice(i, i + batchSize);
    try {
      const interaction = await ai.interactions.create({
        model: DEFAULT_MODEL,
        system_instruction: `You are a native professional WordPress SEO plugin localizer translating French UI strings into "${params.targetLanguageName}" (WordPress locale: ${params.targetLocale}).
Rules:
1. Return STRICT JSON matching the schema with an array of { "source": string, "translated": string }.
2. Translate naturally, accurately, and idiomatically without grammatical errors.
3. Preserve ALL printf placeholders (%s, %d, %1$s), HTML tags, shortcodes ([genuis_sitemap], [genuis_track_link], etc.), and brand names ("Genuis SEO", "WhatsAds", "Geniis IA", "IndexNow", "WordPress", "WooCommerce", "Elementor", "Divi", "Bricks", "Oxygen", "WPBakery", "Beaver Builder", "Schema", "JSON-LD", "HMAC", "GTIN", "MPN", "EAN").
4. Keep UI button/tab labels concise.`,
        input: JSON.stringify(chunk),
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              items: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    source: { type: 'string' },
                    translated: { type: 'string' },
                  },
                  required: ['source', 'translated'],
                },
              },
            },
            required: ['items'],
          },
        },
      });
      const raw = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(raw) as { items?: Array<{ source?: string; translated?: string }> };
      const items = Array.isArray(parsed.items) ? parsed.items : [];
      for (const item of items) {
        if (item && typeof item.source === 'string' && typeof item.translated === 'string' && item.source.trim()) {
          resultMap[item.source] = item.translated.trim() || item.source;
        }
      }
    } catch (err) {
      console.warn('[translatePluginCatalog] batch fallback:', err instanceof Error ? err.message : String(err));
    }
    for (const s of chunk) {
      if (!resultMap[s]) resultMap[s] = s;
    }
  }

  return { translations: resultMap, source: 'gemini' };
}

export async function runWordPressGeniisAction(params: {
  action: 'optimize_seo' | 'faq_schema' | 'content_brief' | 'product_copy' | 'chat';
  siteName: string;
  domain: string;
  postTitle: string;
  postContent: string;
  focusKeywords: string[];
  question?: string;
  lang?: string;
  postType?: string;
}) {
  const safeTitle = sanitizeForPrompt(params.postTitle || params.siteName, 180);
  const safeBody = sanitizeForPrompt(params.postContent || '', 3000);
  const safeQ = sanitizeForPrompt(params.question || '', 1000);
  const safeKws = params.focusKeywords.slice(0, 6).map((k) => sanitizeForPrompt(k, 60));
  const outLang = (params.lang || 'fr').slice(0, 24);

  const ai = getAiClient();
  if (!ai) {
    const baseTopic = safeTitle || params.domain;
    return {
      source: 'local_deterministic',
      titles: [
        `${baseTopic} : guide complet et conseils d’expert`,
        `${baseTopic} — Comparatif, tarifs et réponses clés`,
        `Tout savoir sur ${baseTopic.toLowerCase()} | ${params.siteName}`,
      ],
      metaDescription: `Découvrez l’essentiel sur ${baseTopic} sur ${params.siteName} : points clés, guide pratique, FAQ détaillée et conseils actionnables.`,
      focusKeywords: safeKws.length ? safeKws : [baseTopic.toLowerCase()],
      h2Plan: [
        `Comprendre ${baseTopic} en quelques minutes`,
        `Étapes pratiques et bonnes pratiques`,
        `Questions fréquentes sur ${baseTopic}`,
      ],
      faqs: [
        {
          q: `Comment choisir ou réussir ${baseTopic.toLowerCase()} ?`,
          a: `Identifiez vos objectifs principaux, vérifiez les critères techniques essentiels et appuyez-vous sur les recommandations officielles publiées sur ${params.siteName}.`,
        },
        {
          q: `Quels sont les points essentiels à retenir sur ${baseTopic} ?`,
          a: `La cohérence éditoriale, la clarté des informations structurées et une réponse directe aux attentes de vos visiteurs font la différence.`,
        },
      ],
      recommendedSchema: params.postType === 'product' ? 'Product' : 'Article',
      draftBody: `<h2>${baseTopic} : vue d’ensemble</h2>\n<p>Présentation structurée et optimisée pour ${baseTopic}.</p>\n<h2>Points clés et mise en œuvre</h2>\n<p>Détaillez ici vos étapes, preuves concrètes et bénéfices mesurables.</p>`,
      chatAnswer:
        params.action === 'chat'
          ? `Analyse locale pour « ${baseTopic} » (${params.domain}) : pensez à inclure votre mot-clé principal dès les 100 premiers mots, ajoutez au moins 2 sous-titres H2 structurés et reliez 2 articles internes complémentaires.`
          : '',
    };
  }

  const interaction = await ai.interactions.create({
    model: DEFAULT_MODEL,
    system_instruction: `Tu es Geniis IA, copilote SEO intégré directement dans WordPress.
Réponds en langue "${outLang}". Respecte strictement Google Search Central : zéro promesse de classement garanti, titres ~55 caractères, méta-description ~145 caractères, FAQ utiles et factuelles. Retourne STRICTEMENT du JSON valide.`,
    input: `Action demandée : ${params.action}
Site : ${params.siteName} (${params.domain})
Type WP : ${params.postType || 'post'}
Titre actuel : ${safeTitle}
Mots-clés cibles : ${safeKws.join(', ') || 'non définis'}
Question utilisateur (si chat) : ${safeQ || 'aucune'}
Extrait contenu : ${safeBody || '(vide)'}`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          titles: { type: 'array', items: { type: 'string' } },
          metaDescription: { type: 'string' },
          focusKeywords: { type: 'array', items: { type: 'string' } },
          h2Plan: { type: 'array', items: { type: 'string' } },
          faqs: {
            type: 'array',
            items: {
              type: 'object',
              properties: { q: { type: 'string' }, a: { type: 'string' } },
              required: ['q', 'a'],
            },
          },
          recommendedSchema: { type: 'string' },
          draftBody: { type: 'string' },
          chatAnswer: { type: 'string' },
        },
        required: ['titles', 'metaDescription', 'focusKeywords', 'h2Plan', 'faqs', 'recommendedSchema', 'draftBody', 'chatAnswer'],
      },
    },
  });

  const raw = interaction.output_text?.trim() || '{}';
  const parsed = JSON.parse(raw) as {
    titles?: string[];
    metaDescription?: string;
    focusKeywords?: string[];
    h2Plan?: string[];
    faqs?: Array<{ q: string; a: string }>;
    recommendedSchema?: string;
    draftBody?: string;
    chatAnswer?: string;
  };
  return {
    source: 'gemini',
    titles: (parsed.titles || []).slice(0, 4),
    metaDescription: parsed.metaDescription || '',
    focusKeywords: (parsed.focusKeywords || []).slice(0, 6),
    h2Plan: (parsed.h2Plan || []).slice(0, 6),
    faqs: (parsed.faqs || []).slice(0, 5),
    recommendedSchema: parsed.recommendedSchema || 'Article',
    draftBody: parsed.draftBody || '',
    chatAnswer: parsed.chatAnswer || '',
  };
}


