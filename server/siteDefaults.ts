import type {
  GeneralSettingsConfig,
  ManagedUserRecord,
  PublicPageRecord,
  SiteIdentityConfig,
} from '../shared/types.js';

export function buildDefaultSiteIdentity(): SiteIdentityConfig {
  const now = new Date().toISOString();
  return {
    siteName: 'Genuis SEO',
    brandDisplayMode: 'logo_and_text',
    showSiteNameWithLogo: true,
    tagline: 'Pilotage SEO, Analytics & Veille Concurrentielle',
    shortDescription:
      'Plateforme tout-en-un de mesure d’audience respectueuse de la vie privée, d’audit technique et de croissance organique.',
    logoLightUrl: '/icon.svg',
    logoDarkUrl: '/icon.svg',
    faviconUrl: '/icon.svg',
    contactEmail: 'contact@genuis-seo.com',
    supportEmail: 'support@genuis-seo.com',
    phone: '+229 01 90 00 00 00',
    whatsapp: '+229 01 90 00 00 00',
    address: 'Boulevard de la Marina, Immeuble Horizon',
    city: 'Cotonou',
    country: 'Bénin',
    openingHours: 'Lun – Sam · 08h30 – 19h00',
    companyLegalName: 'Groupe Genuis Box SAS',
    registrationNumber: 'RCCM RB/COT/25 B 40218',
    hostingProvider: 'Infrastructure cloud européenne sécurisée',
    socials: {
      facebook: 'https://facebook.com',
      instagram: 'https://instagram.com',
      linkedin: 'https://linkedin.com',
      twitter: 'https://x.com',
      youtube: 'https://youtube.com',
    },
    updatedAt: now,
  };
}

export function buildDefaultGeneralSettings(): GeneralSettingsConfig {
  const now = new Date().toISOString();
  return {
    defaultLanguage: 'fr',
    currency: 'XOF',
    timezone: 'Africa/Porto-Novo',
    maintenanceMode: false,
    maintenanceMessage:
      'Nous effectuons actuellement une opération de maintenance rapide. La plateforme sera de nouveau accessible dans quelques instants.',
    registrationEnabled: true,
    announcementEnabled: false,
    announcementText: '',
    autoTrackingDefault: true,
    cookieConsentBanner: true,
    updatedAt: now,
  };
}

export function buildDefaultPublicPages(): PublicPageRecord[] {
  const now = new Date().toISOString();
  return [
    {
      slug: 'about',
      titleFr: 'À propos de {{siteName}}',
      titleEn: 'About {{siteName}}',
      kickerFr: 'Notre équipe, notre groupe & notre mission',
      kickerEn: 'Our team, group & mission',
      subtitleFr:
        '{{siteName}} fait partie du groupe Genuis Box ({{companyLegalName}}), également propriétaire de Geniis et de WhatsAds : une suite pensée pour suivre tout votre trafic, comprendre vos recherches et réparer votre site en un clic.',
      subtitleEn:
        '{{siteName}} is part of Groupe Genuis Box ({{companyLegalName}}), also owner of Geniis and WhatsAds: a unified suite built to track all your traffic, master search data, and fix your website in one click.',
      highlightsFr: [
        'Membre de {{companyLegalName}} (propriétaire de Geniis & WhatsAds)',
        'Conçu à {{city}} ({{country}}) pour l’Afrique et le monde',
        'Mesure directe, audit, réparation 1-clic & SEO local sans bots',
      ],
      highlightsEn: [
        'Part of {{companyLegalName}} (owner of Geniis & WhatsAds)',
        'Built in {{city}} ({{country}}) for Africa and worldwide',
        'Cookieless analytics, audit, 1-click fixes & local SEO',
      ],
      published: true,
      updatedAt: now,
      sectionsFr: [
        {
          heading: '1. Appartenance au groupe Genuis Box',
          body: '{{siteName}} fait partie du groupe Genuis Box ({{companyLegalName}}), société établie à {{city}}, {{country}}, qui est également propriétaire des plateformes Geniis (employés et automatisations IA) et WhatsAds (publicité et acquisition conversationnelle). Ensemble, ces solutions forment un écosystème cohérent tout en préservant l’indépendance et le cloisonnement de vos données SEO.',
        },
        {
          heading: '2. Notre mission et nos racines',
          body: 'Conçu au cœur de {{city}} ({{country}}), {{siteName}} accompagne les commerces locaux, boutiques en ligne, créateurs de contenu et agences digitales en Afrique et à l’international. Notre ambition est simple : offrir un outil clair, puissant et abordable qui remplace la jungle de tableaux complexes par des actions concrètes.',
        },
        {
          heading: '3. Bien plus qu’un outil d’analyse passif',
          body: 'La majorité des plateformes se contentent d’afficher des courbes ou des listes d’erreurs techniques. {{siteName}} réunit en un seul espace la mesure complète de tous vos liens (bio, campagnes, QR codes, WhatsApp, appels) sans cookies intrusifs, l’intelligence multi-moteurs (Google, Bing, Yandex et réponses IA), l’audit SEO aux rayons X, le Studio de Réparation en 1 clic avec bouton Annuler et le SEO local autonome en grille 5×5.',
        },
        {
          heading: '4. Un écosystème ouvert et modulaire',
          body: 'Installez notre plugin WordPress V1.0 libre en deux minutes, utilisez le script universel (< 2 Ko) sur n’importe quel site (Shopify, PrestaShop, Laravel, sur-mesure), connectez vos passerelles optionnelles Geniis et WhatsAds du groupe Genuis Box, ou pilotez vos clients depuis l’espace Agence Pro en marque blanche.',
        },
        {
          heading: '5. Transparence et données honnêtes',
          body: 'Nous refusons les statistiques gonflées par des robots ou les chiffres inventés : chaque indicateur distingue clairement son origine (mesure directe sans cookie, API officielle Google/Bing/Yandex ou crawl en direct). Notre bouclier qualité en 7 couches protège la véracité de vos conversions.',
        },
      ],
      sectionsEn: [
        {
          heading: '1. Part of Groupe Genuis Box',
          body: '{{siteName}} is part of Groupe Genuis Box ({{companyLegalName}}), headquartered in {{city}}, {{country}}, which also owns Geniis (AI teammates and automation) and WhatsAds (advertising and conversational acquisition). Together, these products form an integrated ecosystem while keeping your SEO data strictly isolated and under your control.',
        },
        {
          heading: '2. Our mission and roots',
          body: 'Built in {{city}}, {{country}}, {{siteName}} supports local businesses, online stores, content creators, and digital agencies across Africa and worldwide. Our mission is simple: replace confusing dashboards with clear, affordable, actionable tools.',
        },
        {
          heading: '3. More than passive analytics',
          body: 'Unlike legacy tools that only report issues, {{siteName}} unites full cookieless link tracking (bios, campaigns, QR codes, WhatsApp, phone calls), multi-engine search intelligence (Google, Bing, Yandex, and AI answers), X-ray SEO audits, a 1-click Fix Engine with instant rollback, and autonomous 5x5 local SEO.',
        },
        {
          heading: '4. An open, modular ecosystem',
          body: 'Install the free WordPress V1.0 plugin in two minutes, embed our lightweight universal script (< 2 KB) on any website, connect optional Geniis and WhatsAds bridges within Groupe Genuis Box, or launch your white-label Agency Pro portal.',
        },
        {
          heading: '5. Honest, verified data',
          body: 'We never inflate stats with bots or fabricated numbers: every metric clearly identifies its origin (cookieless tracker, official search API, or live crawler). Our 7-layer traffic quality shield keeps your conversion metrics trustworthy.',
        },
      ],
    },
    {
      slug: 'privacy',
      titleFr: 'Politique de confidentialité & Protection des données',
      titleEn: 'Privacy Policy & Data Protection',
      kickerFr: 'Vie privée, groupe Genuis Box & conformité',
      kickerEn: 'Privacy, Groupe Genuis Box & compliance',
      subtitleFr: 'Transparence totale sur le suivi sans cookie, la géolocalisation IP, l’écosystème Genuis Box (Geniis & WhatsAds) et vos droits.',
      subtitleEn: 'Full transparency on cookieless tracking, IP geolocation, the Genuis Box ecosystem (Geniis & WhatsAds), and your rights.',
      highlightsFr: [
        'Édité par {{companyLegalName}} · {{city}}, {{country}}',
        'Script < 2 Ko sans cookie publicitaire tiers ni revente',
        'Benchmarks anonymisés (k ≥ 5) & droits exercés sous 30 jours',
      ],
      highlightsEn: [
        'Operated by {{companyLegalName}} · {{city}}, {{country}}',
        'Sub-2 KB script with no third-party ad cookies or data resale',
        'Anonymous benchmarks (k ≥ 5) & 30-day data rights',
      ],
      published: true,
      updatedAt: now,
      sectionsFr: [
        {
          heading: '1. Responsable du traitement & Groupe Genuis Box',
          body: 'Le responsable du traitement des données de {{siteName}} est {{companyLegalName}} ({{registrationNumber}}), domicilié à {{fullAddress}}. {{siteName}} fait partie du groupe Genuis Box, également propriétaire des plateformes Geniis et WhatsAds. Vos données SEO ne sont jamais mélangées automatiquement avec des campagnes publicitaires : toute passerelle vers Geniis ou WhatsAds requiert une activation explicite et des clés signées (HMAC) révocables à tout moment.',
        },
        {
          heading: '2. Données collectées et finalités',
          body: 'Nous collectons uniquement les données strictement nécessaires à la fourniture du service : création et sécurisation du compte (nom, e-mail, rôle, pays, devise préférée), gestion des sites connectés, facturation et suivi d’audience agrégé de vos pages et liens.',
        },
        {
          heading: '3. Mesure directe sans cookies publicitaires (/t.js)',
          body: 'Notre script de suivi universel (< 2 Ko) ne dépose aucun cookie publicitaire tiers et ne suit jamais les internautes d’un site à l’autre. Il mesure les visites réelles, les liens cliqués, la profondeur de lecture et les interactions sur formulaires dans le respect strict de la vie privée.',
        },
        {
          heading: '4. Géolocalisation IP, langue et devise',
          body: 'Afin d’afficher automatiquement la langue et la devise adaptées à votre pays (par exemple le FCFA XOF au Bénin et dans l’UEMOA, ou l’Euro en Europe), l’adresse IP de connexion peut être utilisée temporairement côté serveur pour identifier le pays approximatif. Les adresses IP brutes ne sont ni revendues ni utilisées pour le ciblage publicitaire, et vous pouvez modifier pays, langue et devise manuellement à tout moment.',
        },
        {
          heading: '5. Bouclier qualité 7 couches & Benchmarks anonymisés',
          body: 'Le trafic automatisé (robots d’indexation légitimes comme Googlebot, aspirateurs de données ou faux clics) est classé séparément de vos visiteurs humains afin d’assainir vos rapports. Si vous activez volontairement le partage réseau (« Give-to-Get »), seules des tendances anonymisées et agrégées sur un seuil minimal de 5 domaines distincts (k-anonymité ≥ 5) sont utilisées.',
        },
        {
          heading: '6. Hébergement, sécurité et paiements',
          body: 'Les données sont hébergées sur {{hostingProvider}}. Les échanges sont chiffrés de bout en bout (TLS) et l’accès entre comptes utilisateurs, espaces agences en marque blanche et administration est strictement cloisonné. Les paiements (FeexPay / Mobile Money, portefeuilles crypto, virement bancaire) sont traités sans conservation de numéros de carte bancaire sur nos serveurs.',
        },
        {
          heading: '7. Conservation et exercice de vos droits',
          body: 'Conformément aux législations applicables (Code du numérique en République du Bénin, APDP et principes RGPD), vous disposez d’un droit d’accès, de rectification, d’exportation, d’opposition et d’effacement de vos données personnelles. Contactez notre équipe à {{contactEmail}} (ou support : {{supportEmail}}) : chaque demande est traitée sous 30 jours maximum.',
        },
      ],
      sectionsEn: [
        {
          heading: '1. Data controller & Groupe Genuis Box',
          body: 'The data controller for {{siteName}} is {{companyLegalName}} ({{registrationNumber}}), located at {{fullAddress}}. {{siteName}} is part of Groupe Genuis Box, which also owns Geniis and WhatsAds. Your SEO data is never silently merged with advertising campaigns: any bridge to Geniis or WhatsAds requires explicit opt-in and revocable signed credentials (HMAC).',
        },
        {
          heading: '2. Data we collect and why',
          body: 'We collect only the data strictly needed to run the platform: account identity and security (name, email, role, country, preferred currency), connected sites, billing records, and aggregated audience analytics for your pages and links.',
        },
        {
          heading: '3. Cookieless direct measurement (/t.js)',
          body: 'Our lightweight universal tracking script (< 2 KB) sets no third-party advertising cookies and never tracks visitors across unrelated websites. It measures real traffic, link clicks, scroll depth, and form interactions with privacy by design.',
        },
        {
          heading: '4. IP geolocation, language, and currency',
          body: 'To automatically display the right language and local currency for your country (for example XOF FCFA in Benin or EUR in Europe), your connection IP may be checked temporarily on the server solely to determine the approximate country. Raw IPs are never sold or used for ad targeting, and you can override country, language, and currency anytime.',
        },
        {
          heading: '5. 7-layer traffic shield & anonymous benchmarks',
          body: 'Automated traffic (legitimate crawlers such as Googlebot, scrapers, or click fraud) is separated from real human visits to keep conversion data clean. If you opt in to Give-to-Get benchmarks, only anonymized aggregates meeting a minimum threshold of 5 independent domains (k-anonymity ≥ 5) are computed.',
        },
        {
          heading: '6. Hosting, security, and payments',
          body: 'Data is hosted on {{hostingProvider}}. All communications are encrypted with TLS and strict role-based isolation separates user accounts, white-label agency portals, and platform administration. Payments (FeexPay / Mobile Money, crypto wallets, bank transfers) are processed without storing card numbers on our servers.',
        },
        {
          heading: '7. Retention and your privacy rights',
          body: 'In line with applicable data protection frameworks (Benin Digital Code / APDP and GDPR principles), you may request access, correction, export, objection, or deletion of your personal data by emailing {{contactEmail}} (or support: {{supportEmail}}). Requests are fulfilled within 30 days.',
        },
      ],
    },
    {
      slug: 'legal',
      titleFr: 'Mentions légales',
      titleEn: 'Legal Notice',
      kickerFr: 'Gouvernance, éditeur & groupe Genuis Box',
      kickerEn: 'Governance, publisher & Groupe Genuis Box',
      subtitleFr: 'Identification officielle de l’éditeur, appartenance au groupe Genuis Box (Geniis & WhatsAds), hébergement et propriété intellectuelle.',
      subtitleEn: 'Official publisher identification, Groupe Genuis Box ownership (Geniis & WhatsAds), hosting, and intellectual property.',
      highlightsFr: [
        '{{companyLegalName}} · {{city}}, {{country}}',
        'Groupe propriétaire de {{siteName}}, Geniis et WhatsAds',
        'Hébergement : {{hostingProvider}}',
      ],
      highlightsEn: [
        '{{companyLegalName}} · {{city}}, {{country}}',
        'Group owning {{siteName}}, Geniis, and WhatsAds',
        'Hosting: {{hostingProvider}}',
      ],
      published: true,
      updatedAt: now,
      sectionsFr: [
        {
          heading: '1. Éditeur et appartenance au groupe Genuis Box',
          body: 'La plateforme {{siteName}}, ses tableaux de bord, son API publique et son extension WordPress officielle V1.0 sont édités par {{companyLegalName}}, société immatriculée sous le numéro {{registrationNumber}}, située à {{fullAddress}}. {{siteName}} fait partie intégrante du groupe Genuis Box, qui est également le propriétaire des plateformes Geniis et WhatsAds.',
        },
        {
          heading: '2. Direction de la publication & contacts officiels',
          body: 'Le directeur de la publication est le représentant légal de {{companyLegalName}}. Pour toute notification légale, presse ou conformité, écrivez à {{contactEmail}}. Pour l’assistance technique : {{supportEmail}} · Téléphone : {{phone}} ({{openingHours}}).',
        },
        {
          heading: '3. Infrastructure & hébergement',
          body: 'L’application et les bases de données associées sont hébergées sur : {{hostingProvider}}. Les échanges sont chiffrés (TLS), les environnements isolés et les visuels générés (cartes 1200×630 WebP) sont conservés sur un stockage objet sécurisé.',
        },
        {
          heading: '4. Propriété intellectuelle & marques',
          body: 'L’ensemble de l’architecture logicielle, du design, des textes, des illustrations, des rapports générés et des marques {{siteName}}, Geniis, WhatsAds et Genuis Box demeure la propriété exclusive de {{companyLegalName}}. Google Analytics, Google Search Console, Bing, Yandex, WordPress, Shopify, WooCommerce, PrestaShop et ChatGPT sont des marques citées uniquement à titre d’interopérabilité et appartiennent à leurs propriétaires respectifs.',
        },
        {
          heading: '5. Plugin WordPress V1.0 & intégrité',
          body: 'L’extension téléchargeable gratuitement depuis notre site est distribuée avec son empreinte d’intégrité vérifiable (SHA-256) afin de garantir qu’aucun code non autorisé n’a été altéré. Elle coexiste sans conflit avec les extensions tierces telles que Yoast SEO, Rank Math et AIOSEO.',
        },
      ],
      sectionsEn: [
        {
          heading: '1. Publisher & Groupe Genuis Box ownership',
          body: 'The {{siteName}} platform, dashboards, public API, and official WordPress V1.0 connector are published by {{companyLegalName}}, registered under {{registrationNumber}}, located at {{fullAddress}}. {{siteName}} is part of Groupe Genuis Box, which also owns the Geniis and WhatsAds platforms.',
        },
        {
          heading: '2. Publication governance & official contacts',
          body: 'The publication director is the legal representative of {{companyLegalName}}. Official notices and compliance requests may be sent to {{contactEmail}}. Technical support: {{supportEmail}} · Phone: {{phone}} ({{openingHours}}).',
        },
        {
          heading: '3. Infrastructure & hosting',
          body: 'The application and databases are hosted on: {{hostingProvider}}, with encrypted TLS transport, strict environment isolation, and secure object storage for generated share visuals (1200x630 WebP).',
        },
        {
          heading: '4. Intellectual property & trademarks',
          body: 'All software architecture, interface design, copy, illustrations, generated reports, and the {{siteName}}, Geniis, WhatsAds, and Genuis Box brands are the exclusive property of {{companyLegalName}}. Google Analytics, Google Search Console, Bing, Yandex, WordPress, Shopify, WooCommerce, PrestaShop, and ChatGPT are referenced solely for interoperability and belong to their respective owners.',
        },
        {
          heading: '5. WordPress V1.0 plugin & integrity',
          body: 'The free downloadable WordPress connector ships with a verifiable SHA-256 integrity checksum to ensure authenticity and safely coexists alongside Yoast SEO, Rank Math, and AIOSEO.',
        },
      ],
    },
    {
      slug: 'terms',
      titleFr: 'Conditions générales d’utilisation',
      titleEn: 'Terms of Use',
      kickerFr: 'Règles claires & transparentes',
      kickerEn: 'Clear & fair terms',
      subtitleFr: 'Conditions d’accès à {{siteName}} (écosystème Genuis Box : Geniis & WhatsAds), facturation par crédits, réparation 1-clic et usage agence.',
      subtitleEn: 'Terms covering {{siteName}} (Groupe Genuis Box: Geniis & WhatsAds), credit billing, 1-click remediation, and agency use.',
      highlightsFr: [
        'Audit public en lecture seule & passerelles opt-in',
        'Sauvegarde & annulation 1-clic sur chaque correction',
        'Paiements FeexPay, Crypto & virement bancaire',
      ],
      highlightsEn: [
        'Read-only public audit & opt-in group bridges',
        'Snapshot & 1-click rollback on every fix',
        'FeexPay, Crypto & bank transfer billing',
      ],
      published: true,
      updatedAt: now,
      sectionsFr: [
        {
          heading: '1. Objet des services & écosystème Genuis Box',
          body: '{{siteName}} est un service SaaS exploité par {{companyLegalName}} au sein du groupe Genuis Box (également propriétaire de Geniis et de WhatsAds). Il regroupe le suivi de liens et de trafic sans cookie, l’analyse multi-moteurs (Google, Bing, Yandex), le bouclier anti-robots, l’audit SEO aux rayons X, le Studio de Réparation en 1 clic, le suivi SEO local autonome en grille 5×5, la visibilité dans les moteurs IA (/llms.txt) et un espace Agence Pro en marque blanche.',
        },
        {
          heading: '2. Propriété des sites & passerelles intra-groupe',
          body: 'Vous vous engagez à ne connecter, modifier ou automatiser des corrections que sur des sites dont vous êtes propriétaire ou dûment mandaté. L’audit express public disponible sans compte fonctionne strictement en lecture seule. Toute connexion vers Geniis ou WhatsAds demeure optionnelle et protégée par des clés signées (HMAC) révocables à tout moment.',
        },
        {
          heading: '3. Studio de Réparation (Fix Engine) & annulation',
          body: 'Avant toute application automatique de balises, schémas FAQ/Produits ou images de partage 1200×630, {{siteName}} génère une sauvegarde permettant un retour arrière en 1 clic (« Rollback »). Il appartient toutefois au propriétaire du site de valider les modifications stratégiques avant mise en ligne définitive.',
        },
        {
          heading: '4. Plans, Crédits Genuis et paiements',
          body: 'Certaines opérations (audits approfondis, générations visuelles, réparations automatisées ou sondes de visibilité) consomment un nombre transparent de Crédits Genuis inclus dans votre forfait ou achetés à la carte. Les règlements sont acceptés via FeexPay (Mobile Money / cartes prises en charge), cryptomonnaies et virement bancaire, avec affichage indicatif dans votre devise locale.',
        },
        {
          heading: '5. Espace Agence Pro & Marque blanche',
          body: 'Les comptes Agence Pro peuvent personnaliser leur logo, domaine client et propositions tarifaires, et utiliser le mode d’assistance discret avec l’accord préalable de leurs clients. L’agence demeure seule responsable de sa relation contractuelle et fiscale vis-à-vis de ses propres clients.',
        },
        {
          heading: '6. Disponibilité, prévisions, droit applicable et résiliation',
          body: 'Les estimations et projections futures affichées dans les tableaux de bord constituent des outils d’aide à la décision basés sur vos tendances historiques et ne garantissent pas un volume commercial futur. Vous pouvez résilier votre abonnement ou demander la clôture de votre compte à tout moment via {{contactEmail}}. Les présentes conditions sont régies par le droit applicable au siège de {{companyLegalName}} ({{country}}).',
        },
      ],
      sectionsEn: [
        {
          heading: '1. Scope of services & Groupe Genuis Box ecosystem',
          body: '{{siteName}} is a SaaS service operated by {{companyLegalName}} within Groupe Genuis Box (which also owns Geniis and WhatsAds). It unites cookieless link and traffic tracking, multi-engine search intelligence (Google, Bing, Yandex), a bot quality shield, X-ray SEO audits, a 1-click Fix Engine, autonomous 5x5 local SEO, AI visibility (/llms.txt), and a white-label Agency Pro workspace.',
        },
        {
          heading: '2. Site ownership & optional group bridges',
          body: 'You agree to connect and apply automated fixes only to websites you own or are explicitly authorized to manage. The public express audit operates strictly in read-only mode. Any bridge connecting to Geniis or WhatsAds is optional and protected by revocable signed credentials (HMAC).',
        },
        {
          heading: '3. Fix Engine remediation & rollback',
          body: 'Before applying automated tags, FAQ/Product schemas, or 1200x630 share images, {{siteName}} stores a snapshot enabling 1-click rollback. Site owners remain responsible for reviewing strategic changes before final approval.',
        },
        {
          heading: '4. Plans, Genuis Credits, and billing',
          body: 'Certain actions (deep audits, generated visuals, automated fixes, or visibility probes) consume a transparent number of Genuis Credits included in your plan or purchased separately. Payments are accepted via FeexPay (Mobile Money / supported cards), crypto wallets, and bank transfer, with pricing converted transparently into your local currency.',
        },
        {
          heading: '5. Agency Pro & white-label portals',
          body: 'Agency Pro accounts may customize branding, client domains, and quotes, and use assisted access strictly with client authorization. The agency remains solely responsible for its contractual and tax obligations toward its clients.',
        },
        {
          heading: '6. Availability, forecasts, governing law, and termination',
          body: 'Future forecasts displayed in dashboards are planning projections grounded in historical trends and do not guarantee future revenue or rankings. You may cancel or request account closure at any time via {{contactEmail}}. These terms are governed by the laws applicable at {{companyLegalName}} headquarters ({{country}}).',
        },
      ],
    },
  ];
}

export function buildDefaultManagedUsers(): ManagedUserRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'usr_test_admin',
      fullName: 'Compte Test Admin',
      email: 'admin@genuis-seo.test',
      role: 'admin',
      status: 'active',
      planCode: 'agency',
      company: 'Groupe Genuis Box',
      countryCode: 'BJ',
      sitesCount: 0,
      lastLoginAt: now,
      createdAt: now,
      notes: 'Compte test administrateur plateforme (tous droits, remises grossistes agence).',
    },
    {
      id: 'usr_test_agency',
      fullName: 'Compte Test Agence',
      email: 'agence@genuis-seo.test',
      role: 'agency',
      status: 'active',
      planCode: 'agency',
      company: 'Agence Test Pro',
      countryCode: 'BJ',
      sitesCount: 0,
      lastLoginAt: now,
      createdAt: now,
      notes: 'Compte test Agence Pro (marque blanche, clients, devis, factures, non-admin).',
    },
    {
      id: 'usr_test_user',
      fullName: 'Compte Test User',
      email: 'user@genuis-seo.test',
      role: 'editor',
      status: 'active',
      planCode: 'professional',
      company: 'Espace Client Test',
      countryCode: 'BJ',
      sitesCount: 0,
      lastLoginAt: now,
      createdAt: now,
      notes: 'Compte test utilisateur standard (SEO, audits, médias, sans accès agence ni admin).',
    },
  ];
}
