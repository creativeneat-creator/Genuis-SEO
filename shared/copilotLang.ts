import type { CopilotLang } from './types';

export const SUPPORTED_COPILOT_LANGS: CopilotLang[] = ['fr', 'en', 'es', 'de', 'pt', 'it', 'ar', 'nl'];

export function normalizeCopilotLang(raw?: string | null, fallback: CopilotLang = 'fr'): CopilotLang {
  const code = String(raw || '').trim().toLowerCase().slice(0, 2);
  if (SUPPORTED_COPILOT_LANGS.includes(code as CopilotLang)) return code as CopilotLang;
  return fallback;
}

export function isRtlLang(lang?: CopilotLang | string): boolean {
  return String(lang || '').toLowerCase().startsWith('ar');
}

export function getSpeechLocale(lang?: CopilotLang | string): string {
  switch (normalizeCopilotLang(lang, 'fr')) {
    case 'en':
      return 'en-US';
    case 'es':
      return 'es-ES';
    case 'de':
      return 'de-DE';
    case 'pt':
      return 'pt-BR';
    case 'it':
      return 'it-IT';
    case 'ar':
      return 'ar-SA';
    case 'nl':
      return 'nl-NL';
    default:
      return 'fr-FR';
  }
}

export const LANG_SHORT_LABEL: Record<CopilotLang, string> = {
  fr: 'FR',
  en: 'EN',
  es: 'ES',
  de: 'DE',
  pt: 'PT',
  it: 'IT',
  ar: 'AR',
  nl: 'NL',
};

// Exclusive high-signal stopwords/verbs — intentionally EXCLUDES universal SEO nouns
// (audit, site, plugin, wordpress, credits, keywords, ga4, seo, url, google, traffic, etc.)
// so mixed queries like "haz un SEO audit" or "check mon site" never misclassify.
const STOPWORDS: Record<Exclude<CopilotLang, 'ar'>, string[]> = {
  fr: [
    'le', 'les', 'des', 'du', 'mon', 'ma', 'mes', 'ton', 'ta', 'votre', 'notre', 'nos',
    'est', 'sont', 'suis', 'dans', 'pour', 'avec', 'sans', 'sur', 'sous', 'mais', 'donc', 'comment',
    'quoi', 'quel', 'quelle', 'quels', 'quelles', 'pourquoi', 'combien', 'oui', 'non', 'merci', 'bcp',
    'bonjour', 'salut', 'fais', 'lance', 'ajoute', 'ouvre', 'montre', 'aide', 'tarifs', 'tarif', 'tarf',
    'forfait', 'prix', 'ventes', 'mots', 'cles', 'erreurs', 'critiques', 'trafic', 'baisse', 'chute',
    'point', 'monde', 'guide', 'moi', 'corrige', 'concurrents', 'medias', 'images', 'sil', 'svp',
  ],
  en: [
    'the', 'is', 'are', 'my', 'your', 'our', 'this', 'that', 'with', 'without', 'from', 'what',
    'how', 'why', 'where', 'when', 'who', 'which', 'can', 'could', 'please', 'pls', 'yes', 'thanks',
    'hello', 'hi', 'hey', 'run', 'add', 'open', 'show', 'help', 'pricing', 'plans', 'plan',
    'sales', 'revenue', 'errors', 'critical', 'drop', 'check', 'analyze', 'fix', 'guide', 'me',
    'competitors', 'media', 'missing', 'report', 'summary', 'score', 'speed',
  ],
  es: [
    'el', 'los', 'las', 'unos', 'unas', 'mi', 'mis', 'tu', 'tus', 'nuestro', 'nuestra', 'para', 'por', 'con',
    'sin', 'como', 'cual', 'cuanto', 'donde', 'cuando', 'hola', 'gracias', 'haz', 'hazme', 'muestrame', 'dime',
    'lanza', 'agrega', 'abre', 'muestra', 'ayuda', 'auditar', 'auditoria', 'precios', 'precio', 'tengo', 'quiero',
    'planes', 'ventas', 'venta', 'palabras', 'clave', 'errores', 'trafico', 'sitio', 'analiza', 'estadisticas',
    'busca', 'competidores', 'medios', 'imagenes', 'guiame', 'corrige', 'resumen', 'datos', 'paginas', 'hoy',
  ],
  de: [
    'der', 'die', 'das', 'ein', 'eine', 'mein', 'meine', 'meinen', 'meiner', 'dein', 'ihr', 'und', 'oder', 'mit',
    'ohne', 'fur', 'wie', 'was', 'warum', 'wo', 'wann', 'welche', 'bitte', 'danke', 'hallo', 'ja', 'habe',
    'nein', 'starte', 'zeige', 'zeig', 'offne', 'hilfe', 'preise', 'preis', 'tarife', 'guthaben', 'umsatz',
    'verkaufe', 'fehler', 'kritisch', 'schlusselworter', 'seite', 'seiten', 'prufe', 'analysiere', 'statistiken',
    'wettbewerber', 'medien', 'bilder', 'ubersicht', 'korrigiere', 'fuhr', 'daten', 'heute', 'besucher',
  ],
  pt: [
    'os', 'as', 'um', 'uma', 'meu', 'minha', 'meus', 'minhas', 'seu', 'sua', 'para', 'com', 'sem', 'como',
    'qual', 'quanto', 'onde', 'quando', 'ola', 'obrigado', 'obrigada', 'sim', 'nao', 'tenho', 'quero',
    'faca', 'lance', 'adicione', 'abra', 'mostre', 'ajuda', 'auditar', 'auditoria', 'estatisticas',
    'precos', 'preco', 'planos', 'vendas', 'venda', 'palavras', 'chave', 'erros', 'dados', 'paginas',
    'trafego', 'analise', 'concorrentes', 'midia', 'imagens', 'resumo', 'corrija', 'hoje', 'visitantes',
  ],
  it: [
    'il', 'lo', 'gli', 'mio', 'mia', 'mie', 'miei', 'tuo', 'tue', 'suo', 'nostro', 'nostre', 'delle', 'degli',
    'per', 'con', 'senza', 'che', 'come', 'quale', 'quanto', 'dove', 'quando', 'ciao', 'grazie', 'avvia',
    'aggiungi', 'apri', 'mostra', 'mostrami', 'controlla', 'dimmi', 'aiuto', 'prezzi', 'prezzo', 'piani',
    'vendite', 'parole', 'chiave', 'errori', 'traffico', 'sito', 'analizza', 'verifica', 'correggi',
    'concorrenti', 'immagini', 'riepilogo', 'guidami', 'statistiche', 'dati', 'pagine', 'oggi', 'adesso', 'visitatori',
  ],
  nl: [
    'het', 'een', 'mijn', 'jouw', 'uw', 'voor', 'met', 'zonder', 'van', 'wat', 'hoe', 'heeft', 'hebben',
    'waarom', 'waar', 'wanneer', 'welke', 'hallo', 'bedankt', 'ja', 'nee', 'voeg', 'toon', 'laat',
    'hulp', 'prijzen', 'prijs', 'plannen', 'verkoop', 'fouten', 'verkeer', 'zoekwoorden', 'statistieken',
    'analyseer', 'controleer', 'concurrenten', 'afbeeldingen', 'overzicht', 'gids', 'gegevens', 'paginas', 'vandaag',
  ],
};

// Light typo & stem/plural normalizer so "audt", "tarf", "drops", "rankings", "statistieken" score cleanly
function normalizeDetectorToken(tok: string): string {
  if (tok === 'tarf' || tok === 'trf') return 'tarif';
  if (tok === 'audt' || tok === 'adit' || tok === 'audits') return 'audit';
  if (tok === 'bcp') return 'merci';
  if (tok === 'pls' || tok === 'plz') return 'please';
  if (tok === 'drops' || tok === 'dropped' || tok === 'dropping') return 'drop';
  if (tok === 'rankings' || tok === 'ranks') return 'ranking';
  if (tok === 'visitors' || tok === 'visiteurs') return 'visit';
  if (tok === 'competitor') return 'competitors';
  if (tok === 'error' || tok === 'erros') return 'errors';
  if (tok === 'checks' || tok === 'checking' || tok === 'checked') return 'check';
  if (tok === 'analyzes' || tok === 'analyzing') return 'analyze';
  if (tok === 'websites' || tok === 'sites') return 'site';
  if (tok === 'foutes') return 'fouten';
  if (tok === 'fehlerhaft') return 'fehler';
  if (tok === 'zoekwoord') return 'zoekwoorden';
  if (tok === 'parola') return 'parole';
  if (tok === 'estadistica') return 'estadisticas';
  if (tok === 'estatistica') return 'estatisticas';
  return tok;
}

/**
 * Instant (< 1ms) deterministic language detector.
 * Priority: explicit Arabic script -> quick single-word confirmations -> signature chars -> exclusive stopwords -> fallbackLang.
 */
export function detectMessageLang(rawText: string, fallbackLang: CopilotLang = 'fr'): CopilotLang {
  const text = String(rawText || '').trim();
  if (!text) return fallbackLang;

  // Strip slash-command prefix while keeping any trailing args
  const withoutSlash = text.replace(/^\/[a-z]+\s*/i, '').trim();
  const sample = withoutSlash || text;

  // Strip URLs and domain names so TLDs don't skew language
  const cleaned = sample
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\b[\w-]+\.(com|fr|org|net|io|bj|sn|ci|de|es|pt|it|nl|co|uk|us|br)\b/gi, ' ')
    .trim();

  // Bare slash command (e.g. "/audit") keeps current conversation/UI language
  if (!cleaned || cleaned.length < 2 || /^\/[a-z]+$/i.test(text)) return fallbackLang;

  // 1. Arabic Unicode script check
  if (/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(cleaned)) {
    return 'ar';
  }

  const lower = cleaned.toLowerCase();

  // Quick exact short confirmations
  if (/^(oui|d'accord|vas-y|vasy|lance|confirme|merci|salut|bonjour|annule)$/.test(lower)) return 'fr';
  if (/^(yes|yeah|yep|sure|confirm|thanks|thank you|hello|hi|hey|cancel)$/.test(lower)) return 'en';
  if (/^(sí|si|sì|claro|hola|gracias|dale|hazlo)$/.test(lower)) {
    if (lower === 'sì') return 'it';
    if (/[í¡¿ñ]/.test(lower) || /^(claro|hola|gracias|dale|hazlo)$/.test(lower)) return 'es';
    // Plain "si" respects Italian or Portuguese conversation context
    return fallbackLang === 'it' ? 'it' : 'es';
  }
  if (/^(ja|gerne|danke|hallo|los|nein|abbrechen)$/.test(lower)) {
    if (lower === 'ja' && fallbackLang === 'nl') return 'nl';
    return 'de';
  }
  if (/^(sim|obrigado|obrigada|olá|ola|nao|não)$/.test(lower)) return 'pt';
  if (/^(ciao|grazie|annulla)$/.test(lower)) return 'it';
  if (/^(nee|bedankt|hoi|doe maar|annuleren)$/.test(lower)) return 'nl';

  // Neutral inputs (ok, numbers, punctuation) preserve conversation language
  if (/^(ok|okay|go|no|123|\d+|[.,!?]+)$/i.test(lower)) return fallbackLang;

  const scores: Record<CopilotLang, number> = {
    fr: 0, en: 0, es: 0, de: 0, pt: 0, it: 0, ar: 0, nl: 0,
  };

  // 2. Signature characters
  if (/[¿¡ñ]/.test(lower)) scores.es += 5.5;
  if (/[ß]/.test(lower)) scores.de += 6;
  if (/[äöü]/.test(lower)) scores.de += 3;
  if (/[ãõ]/.test(lower)) scores.pt += 5.5;
  if (/[œçéèêëàâîïôùû]/.test(lower)) scores.fr += 1.4;
  if (/[áíóú]/.test(lower)) {
    scores.es += 0.9;
    scores.pt += 0.9;
  }
  if (/[ìò]/.test(lower)) scores.it += 2.2;
  if (/\b(ij|een|het)\b/.test(lower)) scores.nl += 2.0;

  // 3. Exclusive tokenized stopword/verb scoring
  const tokens = lower
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9']+/)
    .filter((t) => t.length >= 2)
    .map(normalizeDetectorToken);

  for (const tok of tokens) {
    for (const lang of Object.keys(STOPWORDS) as Array<Exclude<CopilotLang, 'ar'>>) {
      if (STOPWORDS[lang].includes(tok)) {
        scores[lang] += 2;
      }
    }
  }

  // Slight tie-break preference for active conversation/fallback language
  scores[fallbackLang] += 0.6;

  let best: CopilotLang = fallbackLang;
  let bestScore = scores[fallbackLang];
  for (const lang of SUPPORTED_COPILOT_LANGS) {
    if (scores[lang] > bestScore) {
      bestScore = scores[lang];
      best = lang;
    }
  }

  if (bestScore < 1.8) return fallbackLang;
  return best;
}

/**
 * Checks whether an input carries zero strong linguistic signal (URLs, pure numbers, "ok", bare "/cmd", short yes/no)
 * so the engine can preserve active conversation/site context rather than flapping unpredictably.
 */
export function isNeutralLanguageInput(rawText: string): boolean {
  const text = String(rawText || '').trim();
  if (!text) return true;
  if (/^\/[a-z]+$/i.test(text)) return true;
  const cleaned = text
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\b[\w-]+\.(com|fr|org|net|io|bj|sn|ci|de|es|pt|it|nl|co|uk|us|br)\b/gi, ' ')
    .trim();
  if (!cleaned || cleaned.length < 2) return true;
  if (/^(ok|okay|go|no|123|\d+|[.,!?]+)$/i.test(cleaned)) return true;
  return false;
}

/**
 * Site-First + Ping-Pong language resolver:
 * 1. Explicit user lock wins if set (not 'auto').
 * 2. Neutral/confirmation messages preserve previous turn language -> site language -> UI language.
 * 3. Substantive messages in any of the 8 languages immediately switch reply language to user's input.
 */
export function resolveTurnCopilotLang(params: {
  message: string;
  siteLang?: string | null;
  uiLang?: string | null;
  previousTurnLang?: string | null;
  lockedLang?: CopilotLang | 'auto' | null;
}): CopilotLang {
  const uiBase = normalizeCopilotLang(params.uiLang, 'fr');
  if (params.lockedLang && params.lockedLang !== 'auto') {
    return normalizeCopilotLang(params.lockedLang, uiBase);
  }
  const siteBase = params.siteLang ? normalizeCopilotLang(params.siteLang, uiBase) : uiBase;
  const prevBase = params.previousTurnLang ? normalizeCopilotLang(params.previousTurnLang, siteBase) : siteBase;

  if (isNeutralLanguageInput(params.message)) {
    return prevBase;
  }

  // Detect against siteBase on fresh substantive input so ambiguous short phrases respect site language,
  // while any explicit stopword/script in another language overrides siteBase immediately (ping-pong).
  const detectedAgainstSite = detectMessageLang(params.message, siteBase);
  if (detectedAgainstSite !== siteBase) {
    return detectedAgainstSite;
  }
  // If neutral score didn't trigger an explicit switch away from siteBase, still check vs prevBase for confirmations
  if (isAffirmativeMessage(params.message) || isNegativeMessage(params.message)) {
    return detectMessageLang(params.message, prevBase);
  }
  return detectedAgainstSite;
}

export function isAffirmativeMessage(rawText: string): boolean {
  const norm = String(rawText || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  return /^(oui|ok|okay|vas y|vas-y|go|yes|yep|yeah|sure|do it|confirm|confirme|confirmer|d'accord|daccord|lance|fais le|fais-le|execute|si|claro|dale|hazlo|ja|gerne|los|mach es|sim|pode|faca|vai|avvia|procedi|ja graag|نعم|موافق|اكيد|نفذ)[.!?]*$/i.test(
    norm
  );
}

export function isNegativeMessage(rawText: string): boolean {
  const norm = String(rawText || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  return /^(non|no|annule|annuler|cancel|stop|nope|nein|abbrechen|cancelar|nao|annulla|nee|لا|الغاء|توقف)[.!?]*$/i.test(
    norm
  );
}

export const VIEW_LABELS_8L: Record<string, Record<CopilotLang, string>> = {
  overview: { fr: 'Vue d’ensemble', en: 'Overview', es: 'Resumen', de: 'Übersicht', pt: 'Visão geral', it: 'Panoramica', ar: 'نظرة عامة', nl: 'Overzicht' },
  analytics: { fr: 'Genuis Analytics', en: 'Genuis Analytics', es: 'Genuis Analytics', de: 'Genuis Analytics', pt: 'Genuis Analytics', it: 'Genuis Analytics', ar: 'تحليلات Genuis', nl: 'Genuis Analytics' },
  searchControl: { fr: 'Search Control', en: 'Search Control', es: 'Search Control', de: 'Search Control', pt: 'Search Control', it: 'Search Control', ar: 'مراقبة البحث', nl: 'Search Control' },
  comparator: { fr: 'Comparateur Multi-Sources', en: 'Multi-Source Comparator', es: 'Comparador Multifuentes', de: 'Multi-Quellen-Vergleich', pt: 'Comparador Multifontes', it: 'Comparatore Multi-Sorgente', ar: 'المقارن متعدد المصادر', nl: 'Multi-source vergelijker' },
  comparateur: { fr: 'Comparateur Multi-Sources', en: 'Multi-Source Comparator', es: 'Comparador Multifuentes', de: 'Multi-Quellen-Vergleich', pt: 'Comparador Multifontes', it: 'Comparatore Multi-Sorgente', ar: 'المقارن متعدد المصادر', nl: 'Multi-source vergelijker' },
  audit: { fr: 'Audit, Crawl & Réparations', en: 'Audit, Crawl & Repairs', es: 'Auditoría y Reparaciones', de: 'Audit, Crawl & Fixes', pt: 'Auditoria e Correções', it: 'Audit e Correzioni', ar: 'التدقيق والإصلاحات', nl: 'Audit, Crawl & Fixes' },
  keywords: { fr: 'Genuis Keyword', en: 'Genuis Keyword', es: 'Palabras clave', de: 'Keywords', pt: 'Palavras-chave', it: 'Parole chiave', ar: 'الكلمات المفتاحية', nl: 'Zoekwoorden' },
  competitors: { fr: 'Sites Concurrents', en: 'Competitors', es: 'Competidores', de: 'Wettbewerber', pt: 'Concorrentes', it: 'Concorrenti', ar: 'المنافسون', nl: 'Concurrenten' },
  surveillance: { fr: 'Surveillance Sémantique', en: 'Semantic Surveillance', es: 'Vigilancia Semántica', de: 'Semantische Überwachung', pt: 'Monitoramento Semântico', it: 'Monitoraggio Semantico', ar: 'المراقبة الدلالية', nl: 'Semantische bewaking' },
  media: { fr: 'Médias & Studio', en: 'Media & Studio', es: 'Medios y Studio', de: 'Medien & Studio', pt: 'Mídia e Studio', it: 'Media e Studio', ar: 'الوسائط والاستوديو', nl: 'Media & Studio' },
  innovations: { fr: 'Suite SEO & GEO', en: 'SEO & GEO Suite', es: 'Suite SEO y GEO', de: 'SEO & GEO Suite', pt: 'Suíte SEO e GEO', it: 'Suite SEO e GEO', ar: 'باقة SEO و GEO', nl: 'SEO & GEO Suite' },
  intelligence: { fr: 'Copilot, Veille & Recovery', en: 'Copilot, Watch & Recovery', es: 'Copilot y Recovery', de: 'Copilot & Recovery', pt: 'Copilot e Recovery', it: 'Copilot e Recovery', ar: 'الاسترداد والمراقبة', nl: 'Copilot & Recovery' },
  specialty: { fr: 'Local & Spécialisé', en: 'Local & Specialty', es: 'SEO Local', de: 'Lokales SEO', pt: 'SEO Local', it: 'SEO Locale', ar: 'SEO المحلي', nl: 'Lokale SEO' },
  siteToolkit: { fr: 'Kit Web & Pages Auto', en: 'Web Kit & Auto Pages', es: 'Kit Web y Páginas Auto', de: 'Web-Kit & Auto-Seiten', pt: 'Kit Web e Páginas Auto', it: 'Kit Web e Pagine Auto', ar: 'حقيبة الموقع والصفحات التلقائية', nl: 'Web Kit & Auto-pagina’s' },
  integrations: { fr: 'Intégrations & WordPress', en: 'Integrations & WordPress', es: 'Integraciones y WordPress', de: 'Integrationen & WordPress', pt: 'Integrações e WordPress', it: 'Integrazioni e WordPress', ar: 'التكاملات و ووردبريس', nl: 'Integraties & WordPress' },
  pricing: { fr: 'Forfaits & Crédits', en: 'Plans & Credits', es: 'Planes y Créditos', de: 'Tarife & Credits', pt: 'Planos e Créditos', it: 'Piani e Crediti', ar: 'الباقات والرصيد', nl: 'Plannen & Credits' },
  agencyHome: { fr: 'Cockpit Agence', en: 'Agency Cockpit', es: 'Panel de Agencia', de: 'Agentur-Cockpit', pt: 'Painel Agência', it: 'Pannello Agenzia', ar: 'لوحة الوكالة', nl: 'Agency Cockpit' },
  agencyStudio: { fr: 'Studio Agence', en: 'Agency Studio', es: 'Estudio Agencia', de: 'Agentur-Studio', pt: 'Estúdio Agência', it: 'Studio Agenzia', ar: 'استوديو الوكالة', nl: 'Agency Studio' },
  admin: { fr: 'Administration', en: 'Administration', es: 'Administración', de: 'Administration', pt: 'Administração', it: 'Amministrazione', ar: 'الإدارة', nl: 'Beheer' },
  adminHome: { fr: 'Administration', en: 'Administration', es: 'Administration', de: 'Administration', pt: 'Administração', it: 'Amministrazione', ar: 'الإدارة', nl: 'Beheer' },
};

export function getLocalizedViewLabel(view: string, lang: CopilotLang | string = 'fr'): string {
  const safe = normalizeCopilotLang(lang, 'fr');
  const entry = VIEW_LABELS_8L[view];
  if (entry) return entry[safe] || entry.en;
  const fallbackWorkspace: Record<CopilotLang, string> = {
    fr: 'Espace de travail', en: 'Workspace', es: 'Espacio de trabajo', de: 'Arbeitsbereich',
    pt: 'Área de trabalho', it: 'Area di lavoro', ar: 'مساحة العمل', nl: 'Werkruimte',
  };
  return fallbackWorkspace[safe];
}

export function getLocalizedRoleLabel(role: string, lang: CopilotLang | string = 'fr'): string {
  const safe = normalizeCopilotLang(lang, 'fr');
  const dict: Record<string, Record<CopilotLang, string>> = {
    owner: { fr: 'Propriétaire (Admin)', en: 'Owner (Admin)', es: 'Propietario (Admin)', de: 'Eigentümer (Admin)', pt: 'Proprietário (Admin)', it: 'Titolare (Admin)', ar: 'المالك (مدير)', nl: 'Eigenaar (Admin)' },
    admin: { fr: 'Administrateur', en: 'Administrator', es: 'Administrador', de: 'Administrator', pt: 'Administrador', it: 'Amministratore', ar: 'مدير النظام', nl: 'Beheerder' },
    agency: { fr: 'Compte Agence', en: 'Agency Account', es: 'Cuenta Agencia', de: 'Agentur-Konto', pt: 'Conta Agência', it: 'Account Agenzia', ar: 'حساب وكالة', nl: 'Agency-account' },
    editor: { fr: 'Utilisateur / Éditeur', en: 'User / Editor', es: 'Usuario / Editor', de: 'Nutzer / Editor', pt: 'Usuário / Editor', it: 'Utente / Editor', ar: 'مستخدم / محرر', nl: 'Gebruiker / Editor' },
    analyst: { fr: 'Analyste', en: 'Analyst', es: 'Analista', de: 'Analyst', pt: 'Analista', it: 'Analista', ar: 'محلل', nl: 'Analist' },
    viewer: { fr: 'Lecteur', en: 'Viewer', es: 'Lector', de: 'Betrachter', pt: 'Leitor', it: 'Lettore', ar: 'قارئ', nl: 'Lezer' },
  };
  return (dict[role] || dict.viewer)[safe];
}

export const COPILOT_VOICE_ERRORS: Record<CopilotLang, { unsupported: string; denied: string; micError: string; startFailed: string }> = {
  fr: {
    unsupported: 'Dictée vocale non prise en charge par ce navigateur.',
    denied: 'Accès micro refusé. Autorisez le microphone dans votre navigateur.',
    micError: 'Erreur microphone détectée.',
    startFailed: 'Impossible de démarrer la dictée vocale.',
  },
  en: {
    unsupported: 'Voice dictation is not supported in this browser.',
    denied: 'Microphone permission denied.',
    micError: 'Microphone error.',
    startFailed: 'Could not start voice dictation.',
  },
  es: {
    unsupported: 'El dictado por voz no es compatible con este navegador.',
    denied: 'Permiso de micrófono denegado.',
    micError: 'Error de micrófono detectado.',
    startFailed: 'No se pudo iniciar el dictado por voz.',
  },
  de: {
    unsupported: 'Spracheingabe wird von diesem Browser nicht unterstützt.',
    denied: 'Mikrofonzugriff verweigert.',
    micError: 'Mikrofonfehler erkannt.',
    startFailed: 'Spracheingabe konnte nicht gestartet werden.',
  },
  pt: {
    unsupported: 'Ditado por voz não suportado neste navegador.',
    denied: 'Permissão de microfone negada.',
    micError: 'Erro no microfone detectado.',
    startFailed: 'Não foi possível iniciar o ditado por voz.',
  },
  it: {
    unsupported: 'La dettatura vocale non è supportata in questo browser.',
    denied: 'Permesso microfono negato.',
    micError: 'Errore del microfono.',
    startFailed: 'Impossibile avviare la dettatura vocale.',
  },
  ar: {
    unsupported: 'الإملاء الصوتي غير مدعوم في هذا المتصفح.',
    denied: 'تم رفض إذن الميكروفون.',
    micError: 'حدث خطأ في الميكروفون.',
    startFailed: 'تعذر بدء الإملاء الصوتي.',
  },
  nl: {
    unsupported: 'Spraakdictatie wordt niet ondersteund in deze browser.',
    denied: 'Microfoontoegang geweigerd.',
    micError: 'Microfoonfout gedetecteerd.',
    startFailed: 'Kan spraakdictatie niet starten.',
  },
};

export const COPILOT_PERMISSION_LABELS: Array<{
  key: 'readAnalytics' | 'readSearch' | 'readKeywords' | 'readAudits' | 'readRepairs' | 'readAgency' | 'proposeActions' | 'executeSiteCreate' | 'executeAuditCrawl' | 'executeKeywords' | 'executeRepairs' | 'autoNavigate' | 'visualGuideEnabled';
  labels: Record<CopilotLang, string>;
}> = [
  { key: 'readAnalytics', labels: { fr: 'Lire Genuis Analytics', en: 'Read Analytics', es: 'Leer Analytics', de: 'Analytics lesen', pt: 'Ler Analytics', it: 'Leggi Analytics', ar: 'قراءة التحليلات', nl: 'Analytics lezen' } },
  { key: 'readSearch', labels: { fr: 'Lire Search Control', en: 'Read Search Control', es: 'Leer Search Control', de: 'Search Control lesen', pt: 'Ler Search Control', it: 'Leggi Search Control', ar: 'قراءة مراقبة البحث', nl: 'Search Control lezen' } },
  { key: 'readKeywords', labels: { fr: 'Lire Genuis Keyword', en: 'Read Keywords', es: 'Leer Palabras clave', de: 'Keywords lesen', pt: 'Ler Palavras-chave', it: 'Leggi Parole chiave', ar: 'قراءة الكلمات المفتاحية', nl: 'Zoekwoorden lezen' } },
  { key: 'readAudits', labels: { fr: 'Lire Audits & Crawl', en: 'Read Audits & Crawl', es: 'Leer Auditorías y Crawl', de: 'Audits & Crawl lesen', pt: 'Ler Auditorias e Crawl', it: 'Leggi Audit e Crawl', ar: 'قراءة التدقيق والفحص', nl: 'Audits & Crawl lezen' } },
  { key: 'readRepairs', labels: { fr: 'Lire Corrections & Diff Guard', en: 'Read Repairs & Diff Guard', es: 'Leer Correcciones', de: 'Fixes & Diff Guard lesen', pt: 'Ler Correções', it: 'Leggi Correzioni', ar: 'قراءة الإصلاحات', nl: 'Fixes & Diff Guard lezen' } },
  { key: 'readAgency', labels: { fr: 'Lire Cockpit Agence', en: 'Read Agency Cockpit', es: 'Leer Panel Agencia', de: 'Agentur-Cockpit lesen', pt: 'Ler Painel Agência', it: 'Leggi Pannello Agenzia', ar: 'قراءة لوحة الوكالة', nl: 'Agency Cockpit lezen' } },
  { key: 'proposeActions', labels: { fr: 'Proposer des actions à valider', en: 'Propose actions to confirm', es: 'Proponer acciones a confirmar', de: 'Aktionen zur Freigabe vorschlagen', pt: 'Propor ações para confirmar', it: 'Proponi azioni da confermare', ar: 'اقتراح إجراءات للتأكيد', nl: 'Acties voorstellen ter bevestiging' } },
  { key: 'executeSiteCreate', labels: { fr: 'Créer un site (après validation)', en: 'Add sites (with approval)', es: 'Añadir sitios (con acuerdo)', de: 'Websites hinzufügen (mit Freigabe)', pt: 'Adicionar sites (com aprovação)', it: 'Aggiungi siti (con conferma)', ar: 'إضافة مواقع (بعد الموافقة)', nl: 'Sites toevoegen (na akkoord)' } },
  { key: 'executeAuditCrawl', labels: { fr: 'Lancer audits & crawls (après validation)', en: 'Run audits/crawls (with approval)', es: 'Lanzar auditorías (con acuerdo)', de: 'Audits/Crawls starten (mit Freigabe)', pt: 'Iniciar auditorias (com aprovação)', it: 'Avvia audit/crawl (con conferma)', ar: 'تشغيل التدقيق (بعد الموافقة)', nl: 'Audits/crawls starten (na akkoord)' } },
  { key: 'executeKeywords', labels: { fr: 'Ajouter des mots-clés (après validation)', en: 'Add keywords (with approval)', es: 'Añadir palabras clave (con acuerdo)', de: 'Keywords hinzufügen (mit Freigabe)', pt: 'Adicionar palavras-chave', it: 'Aggiungi parole chiave', ar: 'إضافة كلمات مفتاحية', nl: 'Zoekwoorden toevoegen' } },
  { key: 'executeRepairs', labels: { fr: 'Préparer / appliquer corrections (après validation)', en: 'Prepare/apply fixes (with approval)', es: 'Aplicar correcciones (con acuerdo)', de: 'Fixes anwenden (mit Freigabe)', pt: 'Aplicar correções (com aprovação)', it: 'Applica correzioni (con conferma)', ar: 'تطبيق الإصلاحات (بعد الموافقة)', nl: 'Fixes toepassen (na akkoord)' } },
  { key: 'autoNavigate', labels: { fr: 'Ouvrir automatiquement la section résultat', en: 'Auto-open result section', es: 'Abrir automáticamente la sección', de: 'Ergebnisbereich automatisch öffnen', pt: 'Abrir seção automaticamente', it: 'Apri sezione automaticamente', ar: 'فتح القسم تلقائياً', nl: 'Resultaatsectie automatisch openen' } },
  { key: 'visualGuideEnabled', labels: { fr: 'Guidage visuel par flèches interactives', en: 'Interactive arrow visual guide', es: 'Guía visual con flechas', de: 'Interaktive Pfeil-Führung', pt: 'Guia visual com setas', it: 'Guida visiva con frecce', ar: 'الإرشاد المرئي بالأسهم', nl: 'Visuele gids met pijlen' } },
];

export const COPILOT_EXTRA_COPY: Record<
  CopilotLang,
  {
    briefingBtn: string;
    briefingTooltip: string;
    deleteLabel: string;
    criticalWord: (n: number) => string;
    alertWord: (n: number) => string;
    emptySectionNudge: string;
    emptySectionCta: string;
    portalPlaceholder: string;
    portalThinking: string;
    portalGreeting: (clientName: string, agencyName: string) => string;
    portalFallbackError: (agencyName: string) => string;
  }
> = {
  fr: {
    briefingBtn: 'Briefing',
    briefingTooltip: 'Briefing audio 45s',
    deleteLabel: 'Supprimer',
    criticalWord: (n) => `${n} critique(s)`,
    alertWord: (n) => `${n} alerte(s)`,
    emptySectionNudge: 'Aucune donnée pour cet onglet tant qu’aucun site n’est ajouté.',
    emptySectionCta: 'Guider l’ajout',
    portalPlaceholder: 'Posez une question sur vos résultats…',
    portalThinking: 'Vérification en cours…',
    portalGreeting: (c, a) => `Bonjour ${c} ! Posez une question sur la santé SEO, les positions Google ou le trafic de vos sites suivis par ${a}.`,
    portalFallbackError: (a) => `Une erreur est survenue. Veuillez contacter ${a}.`,
  },
  en: {
    briefingBtn: 'Briefing',
    briefingTooltip: '45s audio briefing',
    deleteLabel: 'Delete',
    criticalWord: (n) => `${n} critical`,
    alertWord: (n) => `${n} alert(s)`,
    emptySectionNudge: 'No data in this tab until a site is added.',
    emptySectionCta: 'Guide site setup',
    portalPlaceholder: 'Ask a question about your results…',
    portalThinking: 'Checking live data…',
    portalGreeting: (c, a) => `Hello ${c}! Ask a question about SEO health, rankings, or traffic tracked by ${a}.`,
    portalFallbackError: (a) => `An error occurred. Please contact ${a}.`,
  },
  es: {
    briefingBtn: 'Briefing',
    briefingTooltip: 'Resumen de audio 45s',
    deleteLabel: 'Eliminar',
    criticalWord: (n) => `${n} crítica(s)`,
    alertWord: (n) => `${n} alerta(s)`,
    emptySectionNudge: 'Sin datos en esta pestaña hasta añadir un sitio.',
    emptySectionCta: 'Guiar alta',
    portalPlaceholder: 'Haz una pregunta sobre tus resultados…',
    portalThinking: 'Verificando en directo…',
    portalGreeting: (c, a) => `¡Hola ${c}! Pregunta sobre el estado SEO, posiciones o tráfico seguidos por ${a}.`,
    portalFallbackError: (a) => `Ocurrió un error. Contacta con ${a}.`,
  },
  de: {
    briefingBtn: 'Briefing',
    briefingTooltip: '45s Audio-Briefing',
    deleteLabel: 'Löschen',
    criticalWord: (n) => `${n} kritisch`,
    alertWord: (n) => `${n} Warnung(en)`,
    emptySectionNudge: 'Keine Daten in diesem Tab ohne hinterlegte Website.',
    emptySectionCta: 'Führung starten',
    portalPlaceholder: 'Stelle eine Frage zu deinen Ergebnissen…',
    portalThinking: 'Live-Daten werden geprüft…',
    portalGreeting: (c, a) => `Hallo ${c}! Stelle Fragen zu SEO-Status, Rankings oder Traffic bei ${a}.`,
    portalFallbackError: (a) => `Ein Fehler ist aufgetreten. Bitte kontaktiere ${a}.`,
  },
  pt: {
    briefingBtn: 'Briefing',
    briefingTooltip: 'Briefing de áudio 45s',
    deleteLabel: 'Excluir',
    criticalWord: (n) => `${n} crítico(s)`,
    alertWord: (n) => `${n} alerta(s)`,
    emptySectionNudge: 'Sem dados nesta aba até adicionar um site.',
    emptySectionCta: 'Guiar cadastro',
    portalPlaceholder: 'Faça uma pergunta sobre seus resultados…',
    portalThinking: 'Verificando dados…',
    portalGreeting: (c, a) => `Olá ${c}! Pergunte sobre saúde SEO, posições ou tráfego acompanhados por ${a}.`,
    portalFallbackError: (a) => `Ocorreu um erro. Entre em contato com ${a}.`,
  },
  it: {
    briefingBtn: 'Briefing',
    briefingTooltip: 'Briefing audio 45s',
    deleteLabel: 'Elimina',
    criticalWord: (n) => `${n} critico/i`,
    alertWord: (n) => `${n} avviso/i`,
    emptySectionNudge: 'Nessun dato in questa scheda finché non aggiungi un sito.',
    emptySectionCta: 'Guida aggiunta',
    portalPlaceholder: 'Fai una domanda sui tuoi risultati…',
    portalThinking: 'Verifica in corso…',
    portalGreeting: (c, a) => `Ciao ${c}! Chiedi sullo stato SEO, posizionamento o traffico seguiti da ${a}.`,
    portalFallbackError: (a) => `Si è verificato un errore. Contatta ${a}.`,
  },
  ar: {
    briefingBtn: 'ملخص صوتي',
    briefingTooltip: 'ملخص صوتي 45 ثانية',
    deleteLabel: 'حذف',
    criticalWord: (n) => `${n} حرجة`,
    alertWord: (n) => `${n} تنبيهات`,
    emptySectionNudge: 'لا توجد بيانات في هذا التبويب حتى تتم إضافة موقع.',
    emptySectionCta: 'إرشاد الإضافة',
    portalPlaceholder: 'اطرح سؤالاً حول نتائجك…',
    portalThinking: 'جارٍ التحقق…',
    portalGreeting: (c, a) => `مرحباً ${c}! اسأل عن صحة SEO والترتيب والزيارات المتابعة من ${a}.`,
    portalFallbackError: (a) => `حدث خطأ. يرجى التواصل مع ${a}.`,
  },
  nl: {
    briefingBtn: 'Briefing',
    briefingTooltip: '45s audiobriefing',
    deleteLabel: 'Verwijderen',
    criticalWord: (n) => `${n} kritiek`,
    alertWord: (n) => `${n} melding(en)`,
    emptySectionNudge: 'Geen gegevens op dit tabblad totdat er een site is toegevoegd.',
    emptySectionCta: 'Start gids',
    portalPlaceholder: 'Stel een vraag over je resultaten…',
    portalThinking: 'Gegevens controleren…',
    portalGreeting: (c, a) => `Hallo ${c}! Stel vragen over je SEO-status, posities of verkeer via ${a}.`,
    portalFallbackError: (a) => `Er is een fout opgetreden. Neem contact op met ${a}.`,
  },
};

export interface CopilotUiStrings {
  internalBadge: string;
  subtitle: string;
  measured: string;
  correlated: string;
  notMeasured: string;
  listen: string;
  stop: string;
  copy: string;
  copied: string;
  voiceNote: string;
  confirmBtn: string;
  cancelBtn: string;
  cancelledLabel: string;
  history: string;
  newConversation: string;
  searchHistory: string;
  noSessions: string;
  youAreHere: string;
  guideMeHere: string;
  setupLabel: string;
  setupSteps: string;
  startBtn: string;
  placeholder: string;
  listeningPlaceholder: string;
  analyzing: string;
  emptyTitle: string;
  emptyDesc: string;
  simpleTone: string;
  expertTone: string;
  autoVoice: string;
  closeLabel: string;
  permsTitle: string;
  autoLangLabel: string;
  offlineError: string;
  guideDone: string;
  guideClose: string;
  guideNext: string;
  guideSkip: string;
  guideNeverHere: string;
  guideMobileTip: string;
  slashTitle: string;
}

export const COPILOT_UI_COPY: Record<CopilotLang, CopilotUiStrings> = {
  fr: {
    internalBadge: '100 % interne',
    subtitle: 'Preuves réelles · Actions sous accord · Multilingue auto',
    measured: 'Mesuré',
    correlated: 'Corrélé',
    notMeasured: 'Non mesuré',
    listen: 'Écouter',
    stop: 'Stop',
    copy: 'Copier',
    copied: 'Copié',
    voiceNote: 'Note vocale',
    confirmBtn: 'Oui, confirmer & exécuter',
    cancelBtn: 'Annuler',
    cancelledLabel: 'Action annulée.',
    history: 'Historique',
    newConversation: 'Nouvelle conversation',
    searchHistory: 'Filtrer l’historique…',
    noSessions: 'Aucune session enregistrée.',
    youAreHere: 'Vous êtes ici : ',
    guideMeHere: 'Me guider ici',
    setupLabel: 'Démarrage',
    setupSteps: '1. Site → 2. Balise → 3. Audit → 4. Mots-clés',
    startBtn: 'Démarrer →',
    placeholder: 'Question, /commande ou URL (8 langues)…',
    listeningPlaceholder: 'Écoute en cours…',
    analyzing: 'Analyse rapide de vos données réelles…',
    emptyTitle: 'Posez une question ou tapez /',
    emptyDesc: 'Écrivez dans votre langue, collez un lien ou dictez une note vocale. Rien n’est exécuté sans votre accord.',
    simpleTone: 'Clair',
    expertTone: 'Expert',
    autoVoice: 'Voix auto',
    closeLabel: 'Fermer',
    permsTitle: 'Accès & autorisations du Copilot',
    autoLangLabel: 'Auto',
    offlineError: 'Connexion interrompue. Réessayez dès le retour du réseau.',
    guideDone: 'Guide terminé !',
    guideClose: 'Fermer le guide',
    guideNext: 'Suivant',
    guideSkip: 'Passer',
    guideNeverHere: 'Ne plus guider ici',
    guideMobileTip: 'Astuce mobile : ouvrez le menu « Plus » en bas pour accéder à cette section.',
    slashTitle: 'Commandes express',
  },
  en: {
    internalBadge: '100% internal',
    subtitle: 'Live evidence · Approval-gated · Auto-multilingual',
    measured: 'Measured',
    correlated: 'Correlated',
    notMeasured: 'Not measured',
    listen: 'Listen',
    stop: 'Stop',
    copy: 'Copy',
    copied: 'Copied',
    voiceNote: 'Voice note',
    confirmBtn: 'Yes, confirm & execute',
    cancelBtn: 'Cancel',
    cancelledLabel: 'Action cancelled.',
    history: 'History',
    newConversation: 'New conversation',
    searchHistory: 'Search history…',
    noSessions: 'No saved sessions yet.',
    youAreHere: 'You are here: ',
    guideMeHere: 'Guide me here',
    setupLabel: 'Setup',
    setupSteps: '1. Site → 2. Tag → 3. Audit → 4. Keywords',
    startBtn: 'Start →',
    placeholder: 'Question, /command or URL (8 languages)…',
    listeningPlaceholder: 'Listening…',
    analyzing: 'Analyzing your live data…',
    emptyTitle: 'Ask a question or type /',
    emptyDesc: 'Type in any language, paste a URL, or dictate a voice note. Nothing executes without your approval.',
    simpleTone: 'Simple',
    expertTone: 'Expert',
    autoVoice: 'Auto voice',
    closeLabel: 'Close',
    permsTitle: 'Copilot access & permissions',
    autoLangLabel: 'Auto',
    offlineError: 'Connection lost. Retry once back online.',
    guideDone: 'Guide completed!',
    guideClose: 'Close guide',
    guideNext: 'Next',
    guideSkip: 'Next',
    guideNeverHere: 'Don’t guide here',
    guideMobileTip: 'Mobile tip: open the "More" menu at the bottom to reach this section.',
    slashTitle: 'Quick commands',
  },
  es: {
    internalBadge: '100 % interno',
    subtitle: 'Pruebas reales · Acciones confirmadas · Multilingüe',
    measured: 'Medido',
    correlated: 'Correlacionado',
    notMeasured: 'No medido',
    listen: 'Escuchar',
    stop: 'Detener',
    copy: 'Copiar',
    copied: 'Copiado',
    voiceNote: 'Nota de voz',
    confirmBtn: 'Sí, confirmar y ejecutar',
    cancelBtn: 'Cancelar',
    cancelledLabel: 'Acción cancelada.',
    history: 'Historial',
    newConversation: 'Nueva conversación',
    searchHistory: 'Buscar en el historial…',
    noSessions: 'Aún no hay sesiones guardadas.',
    youAreHere: 'Estás aquí: ',
    guideMeHere: 'Guíame aquí',
    setupLabel: 'Inicio',
    setupSteps: '1. Sitio → 2. Etiqueta → 3. Auditoría → 4. Palabras clave',
    startBtn: 'Empezar →',
    placeholder: 'Pregunta, /comando o URL…',
    listeningPlaceholder: 'Escuchando…',
    analyzing: 'Analizando tus datos reales…',
    emptyTitle: 'Haz una pregunta o escribe /',
    emptyDesc: 'Escribe en tu idioma, pega un enlace o dicta una nota de voz. Nada se ejecuta sin tu acuerdo.',
    simpleTone: 'Claro',
    expertTone: 'Experto',
    autoVoice: 'Voz auto',
    closeLabel: 'Cerrar',
    permsTitle: 'Permisos del Copilot',
    autoLangLabel: 'Auto',
    offlineError: 'Conexión interrumpida. Reintenta cuando vuelva la red.',
    guideDone: '¡Guía completada!',
    guideClose: 'Cerrar guía',
    guideNext: 'Siguiente',
    guideSkip: 'Siguiente',
    guideNeverHere: 'No guiar aquí',
    guideMobileTip: 'Consejo móvil: abre el menú «Más» abajo para acceder.',
    slashTitle: 'Comandos rápidos',
  },
  de: {
    internalBadge: '100 % intern',
    subtitle: 'Echte Daten · Freigabe erforderlich · Mehrsprachig',
    measured: 'Gemessen',
    correlated: 'Korreliert',
    notMeasured: 'Nicht gemessen',
    listen: 'Anhören',
    stop: 'Stopp',
    copy: 'Kopieren',
    copied: 'Kopiert',
    voiceNote: 'Sprachnotiz',
    confirmBtn: 'Ja, bestätigen & starten',
    cancelBtn: 'Abbrechen',
    cancelledLabel: 'Aktion abgebrochen.',
    history: 'Verlauf',
    newConversation: 'Neue Unterhaltung',
    searchHistory: 'Verlauf durchsuchen…',
    noSessions: 'Noch keine Sitzungen gespeichert.',
    youAreHere: 'Du bist hier: ',
    guideMeHere: 'Hier führen',
    setupLabel: 'Start',
    setupSteps: '1. Website → 2. Tag → 3. Audit → 4. Keywords',
    startBtn: 'Start →',
    placeholder: 'Frage, /Befehl oder URL…',
    listeningPlaceholder: 'Hört zu…',
    analyzing: 'Echte Daten werden geprüft…',
    emptyTitle: 'Frage stellen oder / tippen',
    emptyDesc: 'Schreibe in deiner Sprache oder füge eine URL ein. Nichts startet ohne deine Freigabe.',
    simpleTone: 'Klar',
    expertTone: 'Experte',
    autoVoice: 'Auto-Stimme',
    closeLabel: 'Schließen',
    permsTitle: 'Copilot-Berechtigungen',
    autoLangLabel: 'Auto',
    offlineError: 'Verbindung unterbrochen. Bitte später erneut versuchen.',
    guideDone: 'Anleitung fertig!',
    guideClose: 'Schließen',
    guideNext: 'Weiter',
    guideSkip: 'Weiter',
    guideNeverHere: 'Hier nicht zeigen',
    guideMobileTip: 'Mobil-Tipp: Öffne unten das Menü „Mehr“.',
    slashTitle: 'Schnellbefehle',
  },
  pt: {
    internalBadge: '100 % interno',
    subtitle: 'Dados reais · Ações confirmadas · Multilíngue',
    measured: 'Medido',
    correlated: 'Correlacionado',
    notMeasured: 'Não medido',
    listen: 'Ouvir',
    stop: 'Parar',
    copy: 'Copiar',
    copied: 'Copiado',
    voiceNote: 'Nota de voz',
    confirmBtn: 'Sim, confirmar e executar',
    cancelBtn: 'Cancelar',
    cancelledLabel: 'Ação cancelada.',
    history: 'Histórico',
    newConversation: 'Nova conversa',
    searchHistory: 'Pesquisar histórico…',
    noSessions: 'Nenhuma sessão salva ainda.',
    youAreHere: 'Você está aqui: ',
    guideMeHere: 'Guiar aqui',
    setupLabel: 'Início',
    setupSteps: '1. Site → 2. Tag → 3. Auditoria → 4. Palavras-chave',
    startBtn: 'Iniciar →',
    placeholder: 'Pergunta, /comando ou URL…',
    listeningPlaceholder: 'Ouvindo…',
    analyzing: 'Analisando seus dados reais…',
    emptyTitle: 'Faça uma pergunta ou digite /',
    emptyDesc: 'Escreva no seu idioma ou cole um link. Nada é executado sem sua confirmação.',
    simpleTone: 'Claro',
    expertTone: 'Especialista',
    autoVoice: 'Voz auto',
    closeLabel: 'Fechar',
    permsTitle: 'Permissões do Copilot',
    autoLangLabel: 'Auto',
    offlineError: 'Conexão perdida. Tente novamente online.',
    guideDone: 'Guia concluído!',
    guideClose: 'Fechar guia',
    guideNext: 'Próximo',
    guideSkip: 'Próximo',
    guideNeverHere: 'Não guiar aqui',
    guideMobileTip: 'Dica móvel: abra o menu «Mais» abaixo.',
    slashTitle: 'Comandos rápidos',
  },
  it: {
    internalBadge: '100 % interno',
    subtitle: 'Dati reali · Azioni confermate · Multilingua',
    measured: 'Misurato',
    correlated: 'Correlato',
    notMeasured: 'Non misurato',
    listen: 'Ascolta',
    stop: 'Stop',
    copy: 'Copia',
    copied: 'Copiato',
    voiceNote: 'Nota vocale',
    confirmBtn: 'Sì, conferma ed esegui',
    cancelBtn: 'Annulla',
    cancelledLabel: 'Azione annullata.',
    history: 'Cronologia',
    newConversation: 'Nuova conversazione',
    searchHistory: 'Cerca nella cronologia…',
    noSessions: 'Nessuna sessione salvata.',
    youAreHere: 'Sei qui: ',
    guideMeHere: 'Guidami qui',
    setupLabel: 'Avvio',
    setupSteps: '1. Sito → 2. Tag → 3. Audit → 4. Parole chiave',
    startBtn: 'Inizia →',
    placeholder: 'Domanda, /comando o URL…',
    listeningPlaceholder: 'In ascolto…',
    analyzing: 'Analisi dei tuoi dati reali…',
    emptyTitle: 'Fai una domanda o digita /',
    emptyDesc: 'Scrivi nella tua lingua o incolla un link. Nullo viene eseguito senza il tuo consenso.',
    simpleTone: 'Chiaro',
    expertTone: 'Esperto',
    autoVoice: 'Voce auto',
    closeLabel: 'Chiudi',
    permsTitle: 'Permessi Copilot',
    autoLangLabel: 'Auto',
    offlineError: 'Connessione interrotta. Riprova quando sei online.',
    guideDone: 'Guida completata!',
    guideClose: 'Chiudi guida',
    guideNext: 'Avanti',
    guideSkip: 'Avanti',
    guideNeverHere: 'Non mostrare qui',
    guideMobileTip: 'Suggerimento mobile: apri il menu «Altro» in basso.',
    slashTitle: 'Comandi rapidi',
  },
  ar: {
    internalBadge: 'داخلي 100%',
    subtitle: 'بيانات حقيقية · تأكيد قبل التنفيذ · متعدد اللغات',
    measured: 'مقاس',
    correlated: 'مرتبط',
    notMeasured: 'غير مقاس',
    listen: 'استمع',
    stop: 'إيقاف',
    copy: 'نسخ',
    copied: 'تم النسخ',
    voiceNote: 'رسالة صوتية',
    confirmBtn: 'نعم، تأكيد وتنفيذ',
    cancelBtn: 'إلغاء',
    cancelledLabel: 'تم إلغاء الإجراء.',
    history: 'السجل',
    newConversation: 'محادثة جديدة',
    searchHistory: 'البحث في السجل…',
    noSessions: 'لا توجد محادثات محفوظة بعد.',
    youAreHere: 'أنت هنا: ',
    guideMeHere: 'أرشدني هنا',
    setupLabel: 'البداية',
    setupSteps: '1. الموقع ← 2. التتبع ← 3. التدقيق ← 4. الكلمات',
    startBtn: 'ابدأ ←',
    placeholder: 'سؤال، /أمر أو رابط موقع…',
    listeningPlaceholder: 'جارٍ الاستماع…',
    analyzing: 'جارٍ تحليل بياناتك الحقيقية…',
    emptyTitle: 'اطرح سؤالاً أو اكتب /',
    emptyDesc: 'اكتب بلغتك أو الصق رابط موقعك. لا يتم تنفيذ أي إجراء بدون موافقتك.',
    simpleTone: 'واضح',
    expertTone: 'خبير',
    autoVoice: 'صوت تلقائي',
    closeLabel: 'إغلاق',
    permsTitle: 'صلاحيات Copilot',
    autoLangLabel: 'تلقائي',
    offlineError: 'انقطع الاتصال. أعد المحاولة عند عودة الإنترنت.',
    guideDone: 'اكتمل الدليل!',
    guideClose: 'إغلاق الدليل',
    guideNext: 'التالي',
    guideSkip: 'التالي',
    guideNeverHere: 'عدم الإرشاد هنا',
    guideMobileTip: 'نصيحة للجوال: افتح قائمة «المزيد» بالأسفل.',
    slashTitle: 'أوامر سريعة',
  },
  nl: {
    internalBadge: '100% intern',
    subtitle: 'Echte data · Goedkeuring vereist · Meertalig',
    measured: 'Gemeten',
    correlated: 'Gecorreleerd',
    notMeasured: 'Niet gemeten',
    listen: 'Luisteren',
    stop: 'Stop',
    copy: 'Kopiëren',
    copied: 'Gekopieerd',
    voiceNote: 'Spraaknotitie',
    confirmBtn: 'Ja, bevestigen & uitvoeren',
    cancelBtn: 'Annuleren',
    cancelledLabel: 'Actie geannuleerd.',
    history: 'Geschiedenis',
    newConversation: 'Nieuw gesprek',
    searchHistory: 'Geschiedenis doorzoeken…',
    noSessions: 'Nog geen sessies opgeslagen.',
    youAreHere: 'Je bent hier: ',
    guideMeHere: 'Gids mij hier',
    setupLabel: 'Start',
    setupSteps: '1. Site → 2. Tag → 3. Audit → 4. Zoekwoorden',
    startBtn: 'Start →',
    placeholder: 'Vraag, /opdracht of URL…',
    listeningPlaceholder: 'Luistert…',
    analyzing: 'Echte data worden geanalyseerd…',
    emptyTitle: 'Stel een vraag of typ /',
    emptyDesc: 'Typ in jouw taal of plak een link. Niets start zonder jouw akkoord.',
    simpleTone: 'Duidelijk',
    expertTone: 'Expert',
    autoVoice: 'Auto-stem',
    closeLabel: 'Sluiten',
    permsTitle: 'Copilot-machtigingen',
    autoLangLabel: 'Auto',
    offlineError: 'Verbinding verbroken. Probeer opnieuw zodra je online bent.',
    guideDone: 'Gids voltooid!',
    guideClose: 'Gids sluiten',
    guideNext: 'Volgende',
    guideSkip: 'Volgende',
    guideNeverHere: 'Hier niet tonen',
    guideMobileTip: 'Mobiele tip: open onderaan het menu „Meer“.',
    slashTitle: 'Snelle opdrachten',
  },
};

export interface CopilotSlashCommand {
  cmd: string;
  query: Record<CopilotLang, string>;
  label: Record<CopilotLang, string>;
}

export const COPILOT_SLASH_COMMANDS: CopilotSlashCommand[] = [
  {
    cmd: '/audit',
    label: { fr: 'Lancer un audit SEO', en: 'Run SEO audit', es: 'Lanzar auditoría SEO', de: 'SEO-Audit starten', pt: 'Iniciar auditoria SEO', it: 'Avvia audit SEO', ar: 'بدء تدقيق SEO', nl: 'SEO-audit starten' },
    query: { fr: 'Lance mon audit', en: 'Run my audit', es: 'Lanza mi auditoría', de: 'Starte mein Audit', pt: 'Inicie minha auditoria', it: 'Avvia il mio audit', ar: 'ابدأ التدقيق', nl: 'Start mijn audit' },
  },
  {
    cmd: '/trafic',
    label: { fr: 'Analyser le trafic 30j', en: '30-day traffic stats', es: 'Tráfico 30 días', de: 'Traffic 30 Tage', pt: 'Tráfego 30 dias', it: 'Traffico 30 giorni', ar: 'زيارات 30 يوماً', nl: 'Verkeer 30 dagen' },
    query: { fr: 'Analyse mon trafic 30 jours', en: 'Analyze my 30-day traffic', es: 'Analiza mi tráfico 30 días', de: 'Zeige meinen Traffic 30 Tage', pt: 'Analise meu tráfego 30 dias', it: 'Analizza il mio traffico 30 giorni', ar: 'حلل الزيارات خلال 30 يوماً', nl: 'Analyseer mijn verkeer 30 dagen' },
  },
  {
    cmd: '/prix',
    label: { fr: 'Tarifs, crédits & solde', en: 'Pricing, credits & balance', es: 'Precios y créditos', de: 'Preise & Guthaben', pt: 'Preços e créditos', it: 'Prezzi e crediti', ar: 'الأسعار والرصيد', nl: 'Prijzen & credits' },
    query: { fr: 'Quels sont mes tarifs et crédits ?', en: 'What are my pricing plans and credits?', es: '¿Cuáles son mis precios y créditos?', de: 'Welche Preise und Credits habe ich?', pt: 'Quais são meus preços e créditos?', it: 'Quali sono i miei prezzi e crediti?', ar: 'ما هي أسعاري ورصيدي؟', nl: 'Wat zijn mijn prijzen en credits?' },
  },
  {
    cmd: '/keywords',
    label: { fr: 'Voir mes mots-clés', en: 'Tracked keywords', es: 'Palabras clave', de: 'Meine Keywords', pt: 'Palavras-chave', it: 'Parole chiave', ar: 'الكلمات المفتاحية', nl: 'Zoekwoorden' },
    query: { fr: 'Montre mes mots-clés', en: 'Show my keywords', es: 'Muestra mis palabras clave', de: 'Zeige meine Keywords', pt: 'Mostre minhas palavras-chave', it: 'Mostra le mie parole chiave', ar: 'اعرض كلماتي المفتاحية', nl: 'Toon mijn zoekwoorden' },
  },
  {
    cmd: '/concurrents',
    label: { fr: 'Sites concurrents', en: 'Competitors', es: 'Competidores', de: 'Wettbewerber', pt: 'Concorrentes', it: 'Concorrenti', ar: 'المنافسون', nl: 'Concurrenten' },
    query: { fr: 'Montre mes concurrents', en: 'Show my competitors', es: 'Muestra mis competidores', de: 'Zeige meine Wettbewerber', pt: 'Mostre meus concorrentes', it: 'Mostra i miei concorrenti', ar: 'اعرض المنافسين', nl: 'Toon mijn concurrenten' },
  },
  {
    cmd: '/guide',
    label: { fr: 'Guidage visuel ici', en: 'Visual arrow guide here', es: 'Guía visual aquí', de: 'Visuelle Führung hier', pt: 'Guia visual aqui', it: 'Guida visiva qui', ar: 'إرشاد مرئي هنا', nl: 'Visuele gids hier' },
    query: { fr: 'Guide-moi ici', en: 'Guide me here', es: 'Guíame aquí', de: 'Führ mich hier', pt: 'Guia-me aqui', it: 'Guidami qui', ar: 'أرشدني هنا', nl: 'Gids mij hier' },
  },
  {
    cmd: '/wp',
    label: { fr: 'Plugin WordPress & suivi', en: 'WordPress & tracking', es: 'WordPress y seguimiento', de: 'WordPress & Tracking', pt: 'WordPress e tracking', it: 'WordPress e tracking', ar: 'ووردبريس والتتبع', nl: 'WordPress & tracking' },
    query: { fr: 'Statut WordPress et suivi', en: 'WordPress and tracking status', es: 'Estado de WordPress y seguimiento', de: 'WordPress und Tracking Status', pt: 'Status WordPress e tracking', it: 'Stato WordPress e tracking', ar: 'حالة ووردبريس والتتبع', nl: 'WordPress en tracking status' },
  },
  {
    cmd: '/media',
    label: { fr: 'Médias & alt manquants', en: 'Media & missing alt', es: 'Medios y alt', de: 'Medien & Alt-Text', pt: 'Mídia e alt', it: 'Media e alt', ar: 'الوسائط والنص البديل', nl: 'Media & alt-tekst' },
    query: { fr: 'Vérifie mes médias et alt manquants', en: 'Check my media and missing alt', es: 'Revisa mis medios e imágenes sin alt', de: 'Prüfe meine Medien und Bilder ohne Alt', pt: 'Verifique minha mídia e alt', it: 'Controlla media e alt mancanti', ar: 'تحقق من الوسائط والصور بدون نص بديل', nl: 'Controleer media en alt' },
  },
];

export const COPILOT_QUICK_PROMPTS: Record<CopilotLang, string[]> = {
  fr: ['Fais le point sur mon site', 'Quelles sont mes erreurs critiques ?', 'Analyse mon trafic 30 jours', 'Lance mon audit'],
  en: ['Give me a site status summary', 'What are my critical issues?', 'Analyze my 30-day traffic', 'Run my audit'],
  es: ['Resumen de mi sitio', '¿Cuáles son mis errores críticos?', 'Analiza mi tráfico 30 días', 'Lanza mi auditoría'],
  de: ['Übersicht meiner Website', 'Welche kritischen Fehler habe ich?', 'Zeige meinen Traffic 30 Tage', 'Starte mein Audit'],
  pt: ['Resumo do meu site', 'Quais são meus erros críticos?', 'Analise meu tráfego 30 dias', 'Inicie minha auditoria'],
  it: ['Riepilogo del mio sito', 'Quali sono gli errori critici?', 'Analizza il mio traffico 30 giorni', 'Avvia il mio audit'],
  ar: ['ملخص عن موقعي', 'ما هي أخطائي الحرجة؟', 'حلل الزيارات خلال 30 يوماً', 'ابدأ التدقيق'],
  nl: ['Overzicht van mijn site', 'Wat zijn mijn kritieke fouten?', 'Analyseer mijn verkeer 30 dagen', 'Start mijn audit'],
};
