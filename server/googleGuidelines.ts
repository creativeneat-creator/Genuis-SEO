import type { FixCategory, GoogleGuidelineRef } from '../shared/types.js';

export const GOOGLE_GUIDELINES: Record<string, GoogleGuidelineRef> = {
  title_link: {
    code: 'GSC-TITLE-01',
    domain: 'Liens de titre',
    title: 'Balises <title> uniques, descriptives et concises',
    requirement:
      'Chaque page doit posséder un titre unique, fidèle au contenu, sans bourrage de mots-clés ni répétition superflue (~50–60 caractères / ≤ 580 px).',
    officialUrl: 'https://developers.google.com/search/docs/appearance/title-link',
    policyNote: 'Zéro suroptimisation : éviter les promesses trompeuses ou l’empilement de mots-clés.',
  },
  meta_description: {
    code: 'GSC-SNIPPET-01',
    domain: 'Extraits & descriptions',
    title: 'Méta-descriptions informatives et uniques',
    requirement:
      'Résumer clairement la valeur de la page en 120–155 caractères pour aider l’internaute à comprendre si la page répond à son besoin.',
    officialUrl: 'https://developers.google.com/search/docs/appearance/snippet',
    policyNote: 'Google réécrit l’extrait s’il est vide, dupliqué ou sans lien avec la requête.',
  },
  canonical: {
    code: 'GSC-CANON-01',
    domain: 'Canonisation',
    title: 'URL canonique auto-référente cohérente',
    requirement:
      'Déclarer une URL absolue en HTTPS dans <link rel="canonical"> pour consolider les signaux entre variantes, paramètres et doublons.',
    officialUrl: 'https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls',
    policyNote: 'Ne jamais canoniser une page unique vers l’accueil si son contenu est différent.',
  },
  robots_sitemap: {
    code: 'GSC-CRAWL-01',
    domain: 'Exploration & indexation',
    title: 'Accessibilité robots.txt, sitemap.xml et directives claires',
    requirement:
      'Le sitemap XML ne doit lister que des URL canoniques en code 200 indexables. Ne pas bloquer CSS/JS utiles au rendu dans robots.txt.',
    officialUrl: 'https://developers.google.com/search/docs/crawling-indexing/sitemaps/overview',
    policyNote: 'Utiliser noindex (et non robots.txt seul) pour retirer une URL des résultats.',
  },
  redirects_status: {
    code: 'GSC-HTTP-01',
    domain: 'Codes HTTP & redirections',
    title: 'Redirections 301 directes et traitement propre des 404',
    requirement:
      'Rediriger les anciennes URL déplacées vers l’équivalent le plus pertinent avec un code 301 permanent, sans chaîne ni boucle.',
    officialUrl: 'https://developers.google.com/search/docs/crawling-indexing/301-redirects',
    policyNote: 'Éviter les « soft 404 » et les redirections massives hors sujet vers la page d’accueil.',
  },
  structured_data: {
    code: 'GSC-SCHEMA-01',
    domain: 'Données structurées',
    title: 'JSON-LD fidèle au contenu visible',
    requirement:
      'Utiliser Schema.org (JSON-LD) uniquement pour décrire des éléments réellement visibles sur la page (Organization, LocalBusiness, Product, Article, BreadcrumbList).',
    officialUrl: 'https://developers.google.com/search/docs/appearance/structured-data/sd-policies',
    policyNote: 'Interdiction stricte de baliser des avis, prix ou FAQ invisibles à l’utilisateur.',
  },
  core_web_vitals: {
    code: 'WEB-CWV-01',
    domain: 'Expérience de page (Core Web Vitals)',
    title: 'Seuils recommandés LCP, INP et CLS',
    requirement:
      'Viser LCP ≤ 2,5 s, INP ≤ 200 ms et CLS ≤ 0,1 sur mobile et ordinateur. Ne jamais mettre loading="lazy" sur l’image principale (LCP).',
    officialUrl: 'https://developers.google.com/search/docs/appearance/core-web-vitals',
    policyNote: 'Privilégier fetchpriority="high" sur l’image visible au-dessus de la ligne de flottaison.',
  },
  image_seo: {
    code: 'GSC-IMG-01',
    domain: 'Images & accessibilité',
    title: 'Texte alternatif utile, formats modernes et dimensions explicites',
    requirement:
      'Fournir un attribut alt descriptif (sans bourrage), des attributs width/height, un nom de fichier lisible et un format léger (WebP/AVIF).',
    officialUrl: 'https://developers.google.com/search/docs/appearance/google-images',
    policyNote: 'Les images purement décoratives doivent utiliser alt="" plutôt que des mots-clés.',
  },
  mobile_viewport: {
    code: 'GSC-MOBILE-01',
    domain: 'Indexation mobile-first',
    title: 'Mise en page réactive et balise viewport',
    requirement:
      'Déclarer <meta name="viewport" content="width=device-width, initial-scale=1"> et assurer une parité de contenu entre mobile et ordinateur.',
    officialUrl: 'https://developers.google.com/search/docs/crawling-indexing/mobile/mobile-sites-mobile-first-indexing',
    policyNote: 'Aucun texte ni lien stratégique ne doit être masqué sur la version mobile.',
  },
  https_security: {
    code: 'GSC-SEC-01',
    domain: 'Sécurité & HTTPS',
    title: 'HTTPS généralisé et en-têtes de protection HTTP',
    requirement:
      'Servir 100 % des pages et ressources en HTTPS avec HSTS, X-Content-Type-Options: nosniff et Referrer-Policy adaptés.',
    officialUrl: 'https://developers.google.com/search/docs/crawling-indexing/https',
    policyNote: 'Éliminer tout contenu mixte HTTP sur des pages HTTPS.',
  },
  helpful_content: {
    code: 'GSC-EEAT-01',
    domain: 'Contenu utile & E-E-A-T',
    title: 'Contenu original centré sur l’humain et maillage interne',
    requirement:
      'Créer des pages complètes, fiables et sourcées destinées avant tout aux visiteurs (expérience, expertise, autorité, confiance), avec un unique H1 clair.',
    officialUrl: 'https://developers.google.com/search/docs/fundamentals/creating-helpful-content',
    policyNote: 'Respect strict des règles anti-spam : zéro contenu dupliqué à la chaîne, zéro page satellite.',
  },
  anti_spam: {
    code: 'GSC-SPAM-01',
    domain: 'Règles contre le spam',
    title: 'Transparence et parité entre visiteurs et robots',
    requirement:
      'Afficher la même intention et les mêmes informations essentielles aux utilisateurs et à Googlebot. Toute optimisation doit rester naturelle et vérifiable.',
    officialUrl: 'https://developers.google.com/search/docs/essentials/spam-policies',
    policyNote: 'Zéro cloaking, zéro texte caché, zéro bourrage de mots-clés, zéro lien manipulé.',
  },
};

export function resolveGuidelineForIssue(text: string, fallbackCategory: FixCategory): GoogleGuidelineRef {
  const s = text.toLowerCase();
  if (/title|titre|\bmeta title\b/.test(s)) return GOOGLE_GUIDELINES.title_link;
  if (/description|snippet|extrait/.test(s)) return GOOGLE_GUIDELINES.meta_description;
  if (/canonical|canonique|dupli|param/.test(s)) return GOOGLE_GUIDELINES.canonical;
  if (/robots|sitemap|index|noindex|crawl/.test(s)) return GOOGLE_GUIDELINES.robots_sitemap;
  if (/404|301|redirect|chaîne|soft 404/.test(s)) return GOOGLE_GUIDELINES.redirects_status;
  if (/schema|json-ld|structur|rich result|opengraph/.test(s)) return GOOGLE_GUIDELINES.structured_data;
  if (/lcp|inp|cls|cwv|vitals|vitesse|speed|tbt|ttfb|js|render/.test(s)) return GOOGLE_GUIDELINES.core_web_vitals;
  if (/image|\balt\b|webp|avif|dimension|lazy|hero|img/.test(s)) return GOOGLE_GUIDELINES.image_seo;
  if (/viewport|mobile|responsive/.test(s)) return GOOGLE_GUIDELINES.mobile_viewport;
  if (/https|hsts|csp|nosniff|referrer|séc|secu|mixed|ssl/.test(s)) return GOOGLE_GUIDELINES.https_security;
  if (/h1|contenu|thin|faq|maillage|link|e-e-a-t|word/.test(s)) return GOOGLE_GUIDELINES.helpful_content;

  switch (fallbackCategory) {
    case 'title_meta':
      return GOOGLE_GUIDELINES.title_link;
    case 'canonical_index':
      return GOOGLE_GUIDELINES.canonical;
    case 'crawl_redirects':
      return GOOGLE_GUIDELINES.redirects_status;
    case 'structured_data':
      return GOOGLE_GUIDELINES.structured_data;
    case 'images_media':
      return GOOGLE_GUIDELINES.image_seo;
    case 'core_web_vitals':
      return GOOGLE_GUIDELINES.core_web_vitals;
    case 'security_headers':
      return GOOGLE_GUIDELINES.https_security;
    default:
      return GOOGLE_GUIDELINES.helpful_content;
  }
}

export function listAllGoogleGuidelines(): GoogleGuidelineRef[] {
  return Object.values(GOOGLE_GUIDELINES);
}
