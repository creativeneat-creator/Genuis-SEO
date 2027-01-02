import crypto from 'crypto';
import type {
  DuplicateCanonicalDecision,
  DuplicateCheckResult,
  DuplicateKind,
  DuplicateMatchItem,
  DuplicateSeverity,
  LocalBranchRecord,
  LocalPageRecord,
  SiteRecord,
  SmartLinkRecord,
  TwoVoiceRewriteResult,
} from '../shared/types.js';

const STOP_WORDS = new Set([
  'les', 'des', 'une', 'sur', 'pour', 'par', 'avec', 'dans', 'plus', 'est', 'sont', 'vous', 'votre', 'vos',
  'nous', 'notre', 'nos', 'tout', 'tous', 'toute', 'toutes', 'aux', 'qui', 'que', 'quoi', 'dont', 'mais',
  'donc', 'car', 'sans', 'sous', 'chez', 'vers', 'entre', 'comme', 'aussi', 'etre', 'être', 'avoir', 'faire',
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'your', 'you', 'our', 'are', 'was', 'were', 'have',
  'has', 'will', 'can', 'not', 'but', 'all', 'any', 'into', 'over', 'about', 'near',
]);

export function normalizePlainText(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractPlainTextFromHtml(html: string): string {
  return String(html || '')
    .slice(0, 150000)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 12000);
}

function tokenize(text: string): string[] {
  return normalizePlainText(text)
    .split(' ')
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

function buildShingles(tokens: string[], size = 3): Set<string> {
  const out = new Set<string>();
  if (tokens.length < size) {
    if (tokens.length > 0) out.add(tokens.join(' '));
    return out;
  }
  for (let i = 0; i <= tokens.length - size; i += 1) {
    out.add(tokens.slice(i, i + size).join(' '));
  }
  return out;
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const x of a) {
    if (b.has(x)) inter += 1;
  }
  const union = a.size + b.size - inter;
  return union > 0 ? inter / union : 0;
}

export function computeTextSimilarityPct(a: string, b: string): number {
  const normA = normalizePlainText(a);
  const normB = normalizePlainText(b);
  if (!normA || !normB) return 0;
  if (normA === normB) return 100;

  const tokA = tokenize(normA);
  const tokB = tokenize(normB);
  if (tokA.length === 0 || tokB.length === 0) return 0;

  const wordScore = jaccard(new Set(tokA), new Set(tokB));
  const shingleScore = jaccard(buildShingles(tokA, 3), buildShingles(tokB, 3));
  const blended = Math.min(1, wordScore * 0.55 + shingleScore * 0.45);
  return Math.round(blended * 100);
}

export function normalizeUrlKey(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  try {
    const u = new URL(trimmed.startsWith('http://') || trimmed.startsWith('https://') ? trimmed : `https://${trimmed}`);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const path = u.pathname.replace(/\/+$/, '').toLowerCase();
    return `${host}${path}`;
  } catch {
    return trimmed.toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  }
}

export function normalizePhoneDigits(raw: string): string {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (digits.length < 7) return '';
  return digits.slice(-11);
}

export function makePairKey(aKind: string, aId: string, bKind: string, bId: string): string {
  const pair = [`${aKind}:${aId}`, `${bKind}:${bId}`].sort();
  return crypto.createHash('sha1').update(pair.join('|')).digest('hex').slice(0, 16);
}

function severityFromScore(scorePct: number): DuplicateSeverity {
  if (scorePct >= 70) return 'duplicate';
  if (scorePct >= 42) return 'similar';
  return 'unique';
}

export function checkLocalPageDraftDuplicates(opts: {
  siteId?: string;
  siteName?: string;
  city: string;
  district?: string;
  targetKeyword: string;
  title?: string;
  bodyParagraph?: string;
  existingPages: LocalPageRecord[];
  existingLinks: SmartLinkRecord[];
  existingBranches?: LocalBranchRecord[];
  excludePageId?: string;
  canonicalDecisions?: DuplicateCanonicalDecision[];
}): DuplicateCheckResult {
  const matches: DuplicateMatchItem[] = [];
  const normCity = normalizePlainText(opts.city);
  const normDist = normalizePlainText(opts.district || '');
  const normKw = normalizePlainText(opts.targetKeyword);
  const draftText = [opts.title, opts.bodyParagraph, opts.targetKeyword, opts.city, opts.district]
    .filter(Boolean)
    .join(' ');
  const decisionMap = new Map((opts.canonicalDecisions || []).map((d) => [d.pairKey, d]));

  for (const p of opts.existingPages) {
    if (opts.excludePageId && p.id === opts.excludePageId) continue;

    const pCity = normalizePlainText(p.city);
    const pDist = normalizePlainText(p.district || '');
    const pKw = normalizePlainText(p.targetKeyword);

    // 1. Local cannibalization (same city + district + very close keyword)
    if (normCity && normKw && pCity === normCity) {
      const kwSim = computeTextSimilarityPct(normKw, pKw);
      const exactKw = normKw === pKw;
      const sameDist = normDist === pDist || (!normDist && !pDist);
      if ((exactKw && sameDist) || (kwSim >= 75 && sameDist)) {
        const pairKey = makePairKey('local_page', 'draft', 'local_page', p.id);
        matches.push({
          id: `dup_can_${p.id}`,
          pairKey,
          kind: 'local_cannibalization',
          severity: exactKw ? 'duplicate' : 'similar',
          scorePct: exactKw ? 95 : Math.max(kwSim, 72),
          sourceKind: 'local_page',
          sourceId: 'draft',
          sourceLabel: `${opts.targetKeyword} (${opts.city}${opts.district ? ` · ${opts.district}` : ''})`,
          targetKind: 'local_page',
          targetId: p.id,
          targetLabel: p.title,
          targetUrl: p.slug,
          reason: exactKw
            ? `Une page locale vise déjà exactement « ${p.targetKeyword} » à ${p.city}${p.district ? ` (${p.district})` : ''}.`
            : `Mot-clé local très proche de la page « ${p.title} ».`,
          recommendation: 'Ciblez un autre quartier/service ou fusionnez dans la page existante pour éviter la cannibalisation SEO.',
          resolvedCanonicalId: decisionMap.get(pairKey)?.primaryId,
        });
        continue;
      }
    }

    // 2. Text overlap against existing local pages
    const existingText = [p.title, p.bodyParagraph, p.targetKeyword, p.city, p.district].filter(Boolean).join(' ');
    const sim = opts.bodyParagraph && opts.bodyParagraph.trim().length >= 25
      ? computeTextSimilarityPct(opts.bodyParagraph, p.bodyParagraph || existingText)
      : computeTextSimilarityPct(draftText, existingText);

    if (sim >= 48) {
      const pairKey = makePairKey('local_page', 'draft', 'local_page', p.id);
      matches.push({
        id: `dup_txt_${p.id}`,
        pairKey,
        kind: 'text_overlap',
        severity: severityFromScore(sim),
        scorePct: sim,
        sourceKind: 'local_page',
        sourceId: 'draft',
        sourceLabel: opts.title || opts.targetKeyword,
        targetKind: 'local_page',
        targetId: p.id,
        targetLabel: p.title,
        targetUrl: p.slug,
        reason: `Texte proche à ${sim} % de la page locale « ${p.title} ».`,
        recommendation: 'Utilisez le mode « Deux voix » pour reformuler un texte 100 % distinct.',
        resolvedCanonicalId: decisionMap.get(pairKey)?.primaryId,
      });
    }
  }

  // 3. Cross-check against synced WhatsAds storefronts
  for (const l of opts.existingLinks) {
    if (l.sourceProduct !== 'whatsads') continue;
    const storefrontText = `${l.title} ${l.channelLabel || ''} ${l.prefillMessage || ''}`;
    const sim = computeTextSimilarityPct(`${opts.title || ''} ${opts.targetKeyword} ${opts.city}`, storefrontText);
    const sameKeywordInTitle =
      normKw.length >= 4 && normalizePlainText(l.title).includes(normKw);
    if (sim >= 55 || sameKeywordInTitle) {
      const score = sameKeywordInTitle ? Math.max(sim, 62) : sim;
      const pairKey = makePairKey('local_page', opts.siteId || 'draft', 'whatsads_storefront', l.id);
      matches.push({
        id: `dup_wa_${l.id}`,
        pairKey,
        kind: 'cross_site_storefront',
        severity: score >= 75 ? 'duplicate' : 'similar',
        scorePct: score,
        sourceKind: 'local_page',
        sourceId: 'draft',
        sourceLabel: opts.title || `${opts.targetKeyword} · ${opts.city}`,
        targetKind: 'whatsads_storefront',
        targetId: l.id,
        targetLabel: l.title,
        targetUrl: l.destinationUrl,
        reason: `Une vitrine WhatsAds synchronisée existe déjà sur une offre similaire (« ${l.title} »).`,
        recommendation: 'Gardez la « Voix Google » sur votre site et la « Voix WhatsApp » sur la vitrine WhatsAds (ou désignez la page principale).',
        resolvedCanonicalId: decisionMap.get(pairKey)?.primaryId,
      });
    }
  }

  // 4. Optional NAP check on branches (only if title/city matches strongly)
  if (opts.existingBranches && opts.siteName) {
    const normSite = normalizePlainText(opts.siteName);
    const matchingBranches = opts.existingBranches.filter(
      (b) => normalizePlainText(b.city) === normCity && normDist && normalizePlainText(b.district || '') === normDist
    );
    if (matchingBranches.length > 1) {
      const b0 = matchingBranches[0];
      const b1 = matchingBranches[1];
      const pairKey = makePairKey('branch', b0.id, 'branch', b1.id);
      matches.push({
        id: `dup_nap_${b0.id}_${b1.id}`,
        pairKey,
        kind: 'nap_duplicate',
        severity: 'similar',
        scorePct: normalizePlainText(b0.name) === normSite ? 80 : 65,
        sourceKind: 'branch',
        sourceId: b0.id,
        sourceLabel: b0.name,
        targetKind: 'branch',
        targetId: b1.id,
        targetLabel: b1.name,
        reason: `Plusieurs établissements enregistrés dans le même secteur (${b0.city} · ${b0.district || 'Centre'}).`,
        recommendation: 'Vérifiez que les numéros et adresses NAP ne créent pas de fiche en double.',
        resolvedCanonicalId: decisionMap.get(pairKey)?.primaryId,
      });
    }
  }

  const maxScore = matches.length ? Math.max(...matches.map((m) => m.scorePct)) : 0;
  return {
    status: severityFromScore(maxScore),
    scorePct: maxScore,
    uniqueScorePct: Math.max(0, 100 - maxScore),
    matches: matches.sort((a, b) => b.scorePct - a.scorePct).slice(0, 8),
  };
}

export function checkSmartLinkDraftDuplicates(opts: {
  platform: string;
  originalInput: string;
  title?: string;
  channelLabel?: string;
  existingLinks: SmartLinkRecord[];
  excludeLinkId?: string;
}): DuplicateCheckResult {
  const matches: DuplicateMatchItem[] = [];
  const rawInput = opts.originalInput.trim();
  if (!rawInput || rawInput.length < 4) {
    return { status: 'unique', scorePct: 0, uniqueScorePct: 100, matches: [] };
  }

  const isWa = opts.platform === 'whatsapp';
  const draftPhone = isWa ? normalizePhoneDigits(rawInput) : '';
  const draftUrlKey = !isWa ? normalizeUrlKey(rawInput) : '';

  for (const link of opts.existingLinks) {
    if (opts.excludeLinkId && link.id === opts.excludeLinkId) continue;

    if (isWa && link.platform === 'whatsapp') {
      const existingPhone = normalizePhoneDigits(link.originalInput || link.destinationUrl);
      if (draftPhone && existingPhone && draftPhone === existingPhone) {
        const sameChannel =
          normalizePlainText(opts.channelLabel || '') === normalizePlainText(link.channelLabel || '');
        const pairKey = makePairKey('smart_link', 'draft', 'smart_link', link.id);
        matches.push({
          id: `dup_wa_num_${link.id}`,
          pairKey,
          kind: 'link_duplicate',
          severity: sameChannel ? 'duplicate' : 'similar',
          scorePct: sameChannel ? 92 : 68,
          sourceKind: 'smart_link',
          sourceId: 'draft',
          sourceLabel: opts.title || rawInput,
          targetKind: 'smart_link',
          targetId: link.id,
          targetLabel: link.title,
          targetUrl: `/r/${link.slug}`,
          reason: `Ce numéro WhatsApp est déjà suivi par le lien « ${link.title} » (${link.humanClicks} clic(s) humain(s)).`,
          recommendation: sameChannel
            ? 'Réutilisez le lien existant pour ne pas disperser vos clics — ou ajoutez un libellé de campagne différent (ex. TikTok Bio, Flyer Comptoir).'
            : 'Variante de source détectée : un nouveau code [ref:...] séparera proprement vos statistiques.',
        });
      }
      continue;
    }

    const existingUrlKey = normalizeUrlKey(link.destinationUrl || link.originalInput);
    if (draftUrlKey && existingUrlKey && draftUrlKey === existingUrlKey) {
      const isWhatsAdsStorefront = link.sourceProduct === 'whatsads';
      const pairKey = makePairKey(
        'smart_link',
        'draft',
        isWhatsAdsStorefront ? 'whatsads_storefront' : 'smart_link',
        link.id
      );
      matches.push({
        id: `dup_url_${link.id}`,
        pairKey,
        kind: isWhatsAdsStorefront ? 'cross_site_storefront' : 'link_duplicate',
        severity: isWhatsAdsStorefront ? 'similar' : 'duplicate',
        scorePct: isWhatsAdsStorefront ? 78 : 96,
        sourceKind: 'smart_link',
        sourceId: 'draft',
        sourceLabel: opts.title || rawInput,
        targetKind: isWhatsAdsStorefront ? 'whatsads_storefront' : 'smart_link',
        targetId: link.id,
        targetLabel: link.title,
        targetUrl: `/r/${link.slug}`,
        reason: isWhatsAdsStorefront
          ? `Cette vitrine WhatsAds (« ${link.title} ») est déjà synchronisée automatiquement.`
          : `Un lien court pointe déjà vers cette adresse exacte (« ${link.title} »).`,
        recommendation: isWhatsAdsStorefront
          ? 'Ajoutez une source précise (ex. Bio TikTok, Post Facebook) pour créer une variante de campagne distincte, ou réutilisez le lien synchronisé.'
          : 'Utilisez le lien existant pour regrouper tous vos clics, ou ajoutez une étiquette de canal pour créer une variante traçable.',
      });
    }
  }

  const maxScore = matches.length ? Math.max(...matches.map((m) => m.scorePct)) : 0;
  return {
    status: severityFromScore(maxScore),
    scorePct: maxScore,
    uniqueScorePct: Math.max(0, 100 - maxScore),
    matches: matches.sort((a, b) => b.scorePct - a.scorePct).slice(0, 5),
  };
}

export function buildTwoVoiceVariants(opts: {
  businessName: string;
  city: string;
  district?: string;
  targetKeyword: string;
  phone?: string;
  baseText?: string;
}): TwoVoiceRewriteResult {
  const name = opts.businessName.trim() || 'Notre commerce';
  const city = opts.city.trim() || 'votre ville';
  const dist = opts.district?.trim();
  const zone = dist ? `${city} (${dist})` : city;
  const kw = opts.targetKeyword.trim() || 'nos services';

  // Deterministic angle variation based on hash so repeated generations stay genuinely fresh
  const seed = crypto.createHash('sha1').update(`${name}|${zone}|${kw}|${opts.baseText || ''}`).digest()[0] % 3;

  const googleBodies = [
    `Implanté à ${zone}, ${name} présente son savoir-faire dédié à ${kw}. Retrouvez sur cette page les informations pratiques pour comparer les prestations, préparer votre déplacement en secteur ${dist || city} et consulter les réponses aux questions fréquentes de la clientèle locale.`,
    `Vous recherchez un professionnel fiable pour ${kw} à ${zone} ? ${name} détaille son approche locale, ses zones d’intervention autour de ${dist || city} ainsi que les repères utiles avant de solliciter un devis ou un rendez-vous.`,
    `À ${zone}, la qualité d’exécution fait la différence pour ${kw}. Cette fiche informative de ${name} récapitule les critères essentiels à vérifier, la couverture géographique de ${dist || city} et les modalités de prise de contact.`,
  ];

  const salesBodies = [
    `Besoin de ${kw} aujourd’hui à ${dist || city} ? Écrivez-nous sur WhatsApp pour connaître le tarif exact, vérifier la disponibilité immédiate et réserver sans attendre.`,
    `Prix clair, réponse rapide et commande confirmée en quelques messages. Notre équipe à ${dist || city} vous accompagne en direct sur WhatsApp dès maintenant.`,
    `Gagnez du temps : envoyez votre demande sur WhatsApp pour ${kw} et recevez une proposition concrète adaptée à votre budget à ${dist || city}.`,
  ];

  const googleVoice = {
    title: `${kw} à ${zone} — Guide & informations | ${name}`.slice(0, 90),
    h1: `${kw} à ${zone} : repères locaux et informations pratiques`,
    metaDescription: `Découvrez les informations utiles sur ${kw} à ${zone} avec ${name} : zone couverte, critères de choix et questions fréquentes.`.slice(0, 160),
    bodyParagraph: googleBodies[seed],
    faqQuestion: `Comment choisir un prestataire pour ${kw} à ${zone} ?`,
    faqAnswer: `Privilégiez un acteur réellement présent à ${dist || city} capable de confirmer sa zone de service, ses délais et ses conditions écrites. ${name} publie ces repères pour vous aider à décider sereinement.`,
  };

  const salesVoice = {
    headline: `${kw} dispo à ${dist || city} — Réponse directe sur WhatsApp`,
    bodyParagraph: salesBodies[seed],
    ctaLine: opts.phone
      ? `Touchez pour écrire à ${name} (${opts.phone}) et bloquer votre créneau.`
      : `Touchez pour démarrer la discussion WhatsApp avec ${name}.`,
    whatsappPrefill: `Bonjour ${name}, je vous écris pour ${kw} à ${dist || city}. Pouvez-vous me donner le tarif et la disponibilité ?`,
  };

  const similarityPct = computeTextSimilarityPct(
    `${googleVoice.h1} ${googleVoice.bodyParagraph} ${googleVoice.faqAnswer}`,
    `${salesVoice.headline} ${salesVoice.bodyParagraph} ${salesVoice.ctaLine}`
  );

  return { similarityPct, googleVoice, salesVoice };
}

export function runCrossEntityDuplicateScan(opts: {
  pages: LocalPageRecord[];
  links: SmartLinkRecord[];
  branches: LocalBranchRecord[];
  canonicalDecisions: DuplicateCanonicalDecision[];
  liveTexts?: Array<{ kind: 'site_url' | 'whatsads_storefront'; id: string; label: string; url: string; text: string }>;
}): DuplicateMatchItem[] {
  const matches: DuplicateMatchItem[] = [];
  const seenPairs = new Set<string>();
  const decisionMap = new Map(opts.canonicalDecisions.map((d) => [d.pairKey, d]));

  const pushUnique = (item: DuplicateMatchItem) => {
    if (seenPairs.has(item.pairKey)) return;
    seenPairs.add(item.pairKey);
    const resolved = decisionMap.get(item.pairKey);
    if (resolved) item.resolvedCanonicalId = resolved.primaryId;
    matches.push(item);
  };

  // 1. Local Page vs Local Page (cannibalization + text similarity)
  for (let i = 0; i < opts.pages.length; i += 1) {
    for (let j = i + 1; j < opts.pages.length; j += 1) {
      const a = opts.pages[i];
      const b = opts.pages[j];
      const pairKey = makePairKey('local_page', a.id, 'local_page', b.id);
      const sameCity = normalizePlainText(a.city) === normalizePlainText(b.city);
      const sameDist = normalizePlainText(a.district || '') === normalizePlainText(b.district || '');
      const kwSim = computeTextSimilarityPct(a.targetKeyword, b.targetKeyword);
      const bodySim = computeTextSimilarityPct(a.bodyParagraph || a.title, b.bodyParagraph || b.title);

      if (sameCity && sameDist && kwSim >= 75) {
        pushUnique({
          id: `scan_can_${pairKey}`,
          pairKey,
          kind: 'local_cannibalization',
          severity: kwSim >= 90 ? 'duplicate' : 'similar',
          scorePct: Math.max(kwSim, 80),
          sourceKind: 'local_page',
          sourceId: a.id,
          sourceLabel: a.title,
          sourceUrl: a.slug,
          targetKind: 'local_page',
          targetId: b.id,
          targetLabel: b.title,
          targetUrl: b.slug,
          reason: `Deux pages locales visent presque le même mot-clé (« ${a.targetKeyword} » / « ${b.targetKeyword} ») à ${a.city}${a.district ? ` (${a.district})` : ''}.`,
          recommendation: 'Fusionnez-les ou désignez une page principale pour Google.',
        });
      } else if (bodySim >= 50) {
        pushUnique({
          id: `scan_txt_${pairKey}`,
          pairKey,
          kind: 'text_overlap',
          severity: severityFromScore(bodySim),
          scorePct: bodySim,
          sourceKind: 'local_page',
          sourceId: a.id,
          sourceLabel: a.title,
          sourceUrl: a.slug,
          targetKind: 'local_page',
          targetId: b.id,
          targetLabel: b.title,
          targetUrl: b.slug,
          reason: `Similarité textuelle de ${bodySim} % détectée entre deux pages locales.`,
          recommendation: 'Différenciez les paragraphes avec le mode « Deux voix ».',
        });
      }
    }
  }

  // 2. Smart Link vs Smart Link (duplicate URL or WhatsApp phone)
  for (let i = 0; i < opts.links.length; i += 1) {
    for (let j = i + 1; j < opts.links.length; j += 1) {
      const a = opts.links[i];
      const b = opts.links[j];
      const pairKey = makePairKey('smart_link', a.id, 'smart_link', b.id);
      if (a.platform === 'whatsapp' && b.platform === 'whatsapp') {
        const pa = normalizePhoneDigits(a.originalInput || a.destinationUrl);
        const pb = normalizePhoneDigits(b.originalInput || b.destinationUrl);
        if (pa && pb && pa === pb && normalizePlainText(a.channelLabel || '') === normalizePlainText(b.channelLabel || '')) {
          pushUnique({
            id: `scan_wa_${pairKey}`,
            pairKey,
            kind: 'link_duplicate',
            severity: 'duplicate',
            scorePct: 92,
            sourceKind: 'smart_link',
            sourceId: a.id,
            sourceLabel: a.title,
            sourceUrl: `/r/${a.slug}`,
            targetKind: 'smart_link',
            targetId: b.id,
            targetLabel: b.title,
            targetUrl: `/r/${b.slug}`,
            reason: 'Même numéro WhatsApp et même libellé de canal suivis en double.',
            recommendation: 'Conservez un seul lien ou nommez distinctement chaque canal (ex. Bio TikTok vs Flyer).',
          });
        }
      } else {
        const ua = normalizeUrlKey(a.destinationUrl);
        const ub = normalizeUrlKey(b.destinationUrl);
        if (ua && ub && ua === ub) {
          const involvesWa = a.sourceProduct === 'whatsads' || b.sourceProduct === 'whatsads';
          pushUnique({
            id: `scan_lnk_${pairKey}`,
            pairKey,
            kind: involvesWa ? 'cross_site_storefront' : 'link_duplicate',
            severity: involvesWa ? 'similar' : 'duplicate',
            scorePct: involvesWa ? 78 : 95,
            sourceKind: a.sourceProduct === 'whatsads' ? 'whatsads_storefront' : 'smart_link',
            sourceId: a.id,
            sourceLabel: a.title,
            sourceUrl: `/r/${a.slug}`,
            targetKind: b.sourceProduct === 'whatsads' ? 'whatsads_storefront' : 'smart_link',
            targetId: b.id,
            targetLabel: b.title,
            targetUrl: `/r/${b.slug}`,
            reason: involvesWa
              ? 'Un lien manuel pointe vers la même adresse qu’une vitrine WhatsAds déjà synchronisée.'
              : 'Deux liens courts pointent vers la même URL de destination.',
            recommendation: 'Gardez la variante la plus claire ou précisez le canal de diffusion sur chaque lien.',
          });
        }
      }
    }
  }

  // 3. NAP duplicate branches
  for (let i = 0; i < opts.branches.length; i += 1) {
    for (let j = i + 1; j < opts.branches.length; j += 1) {
      const a = opts.branches[i];
      const b = opts.branches[j];
      const samePhone =
        normalizePhoneDigits(a.phone || '') &&
        normalizePhoneDigits(a.phone || '') === normalizePhoneDigits(b.phone || '');
      const nameSim = computeTextSimilarityPct(a.name, b.name);
      const sameCity = normalizePlainText(a.city) === normalizePlainText(b.city);
      if ((samePhone && sameCity) || (nameSim >= 80 && sameCity)) {
        const pairKey = makePairKey('branch', a.id, 'branch', b.id);
        pushUnique({
          id: `scan_nap_${pairKey}`,
          pairKey,
          kind: 'nap_duplicate',
          severity: samePhone && nameSim >= 80 ? 'duplicate' : 'similar',
          scorePct: samePhone && nameSim >= 80 ? 96 : Math.max(nameSim, 70),
          sourceKind: 'branch',
          sourceId: a.id,
          sourceLabel: a.name,
          targetKind: 'branch',
          targetId: b.id,
          targetLabel: b.name,
          reason: `Établissements locaux très proches à ${a.city}${samePhone ? ' (même téléphone)' : ''}.`,
          recommendation: 'Fusionnez ou supprimez le doublon pour préserver votre cohérence NAP.',
        });
      }
    }
  }

  // 4. Cross-scan live HTML text (Site URL vs WhatsAds Storefront vs Local Pages)
  const liveTexts = opts.liveTexts || [];
  for (let i = 0; i < liveTexts.length; i += 1) {
    const lt = liveTexts[i];
    if (!lt.text || lt.text.length < 60) continue;

    // Against other live texts (e.g. Website vs WhatsAds Storefront)
    for (let j = i + 1; j < liveTexts.length; j += 1) {
      const other = liveTexts[j];
      if (!other.text || other.text.length < 60) continue;
      const sim = computeTextSimilarityPct(lt.text, other.text);
      if (sim >= 45) {
        const pairKey = makePairKey(lt.kind, lt.id, other.kind, other.id);
        pushUnique({
          id: `scan_live_${pairKey}`,
          pairKey,
          kind: 'cross_site_storefront',
          severity: severityFromScore(sim),
          scorePct: sim,
          sourceKind: lt.kind,
          sourceId: lt.id,
          sourceLabel: lt.label,
          sourceUrl: lt.url,
          targetKind: other.kind,
          targetId: other.id,
          targetLabel: other.label,
          targetUrl: other.url,
          reason: `Contenu public similaire à ${sim} % entre « ${lt.label} » et « ${other.label} ».`,
          recommendation: 'Désignez la page principale pour Google (« Chef SEO ») et différenciez la voix de la vitrine.',
        });
      }
    }

    // Against Local Pages
    for (const p of opts.pages) {
      const pText = `${p.title} ${p.bodyParagraph} ${p.faqQuestion || ''} ${p.faqAnswer || ''}`;
      if (pText.length < 40) continue;
      const sim = computeTextSimilarityPct(lt.text, pText);
      if (sim >= 42) {
        const pairKey = makePairKey('local_page', p.id, lt.kind, lt.id);
        pushUnique({
          id: `scan_lp_live_${pairKey}`,
          pairKey,
          kind: 'cross_site_storefront',
          severity: severityFromScore(sim),
          scorePct: sim,
          sourceKind: 'local_page',
          sourceId: p.id,
          sourceLabel: p.title,
          sourceUrl: p.slug,
          targetKind: lt.kind,
          targetId: lt.id,
          targetLabel: lt.label,
          targetUrl: lt.url,
          reason: `La page locale « ${p.title} » partage ${sim} % de son texte avec « ${lt.label} ».`,
          recommendation: 'Adoptez le mode « Deux voix » ou désignez la page principale pour Google.',
        });
      }
    }
  }

  return matches.sort((a, b) => b.scorePct - a.scorePct);
}

export function buildSiteDuplicateStats(opts: {
  site?: SiteRecord;
  pages: LocalPageRecord[];
  links: SmartLinkRecord[];
  branches: LocalBranchRecord[];
  canonicalDecisions: DuplicateCanonicalDecision[];
}): { uniqueScorePct: number; matches: DuplicateMatchItem[] } {
  const matches = runCrossEntityDuplicateScan({
    pages: opts.pages,
    links: opts.links,
    branches: opts.branches,
    canonicalDecisions: opts.canonicalDecisions,
  });
  const unresolvedPenalty = matches
    .filter((m) => !m.resolvedCanonicalId)
    .reduce((sum, m) => sum + (m.severity === 'duplicate' ? 18 : 8), 0);
  const uniqueScorePct = Math.max(0, Math.min(100, 100 - unresolvedPenalty));
  return { uniqueScorePct, matches };
}

export function emptyByKind(): Record<DuplicateKind, number> {
  return {
    text_overlap: 0,
    local_cannibalization: 0,
    link_duplicate: 0,
    nap_duplicate: 0,
    cross_site_storefront: 0,
  };
}
