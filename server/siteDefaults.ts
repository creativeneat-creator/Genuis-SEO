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
    currency: 'EUR',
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
      titleFr: 'À propos de Genuis SEO',
      titleEn: 'About Genuis SEO',
      subtitleFr: 'Notre mission : rendre le référencement et la mesure d’audience simples, fiables et accessibles.',
      subtitleEn: 'Our mission: make search visibility and audience analytics simple, reliable, and accessible.',
      published: true,
      updatedAt: now,
      sectionsFr: [
        {
          heading: 'Notre vision',
          body: 'Genuis SEO est conçu par le Groupe Genuis Box pour offrir aux entreprises, commerces locaux, créateurs et agences une plateforme unifiée capable d’analyser un site en profondeur, de suivre les vrais visiteurs en direct et d’agir concrètement sur le positionnement naturel.',
        },
        {
          heading: 'Une approche transparente et orientée résultats',
          body: 'Fini les tableaux obscurs et le jargon incompréhensible : chaque indicateur, chaque audit technique et chaque alerte est traduit en actions claires et mesurables, avec la possibilité d’analyser les périodes passées, présentes et prévisionnelles.',
        },
        {
          heading: 'Un écosystème complet',
          body: 'Connectée naturellement à WordPress V1.0, WhatsAds et Geniis, notre solution accompagne aussi bien le lancement d’un premier site que le pilotage multi-clients à grande échelle.',
        },
      ],
      sectionsEn: [
        {
          heading: 'Our vision',
          body: 'Genuis SEO is built by Groupe Genuis Box to give businesses, local shops, creators, and agencies a unified workspace to audit websites, measure real visitors live, and grow organic visibility.',
        },
        {
          heading: 'Clear and actionable analytics',
          body: 'No confusing jargon: every metric, technical audit, and alert is translated into clear, practical next steps across past, present, and forecasted periods.',
        },
        {
          heading: 'A connected ecosystem',
          body: 'Seamlessly paired with WordPress V1.0, WhatsAds, and Geniis, our platform supports both first-time site owners and large multi-client agencies.',
        },
      ],
    },
    {
      slug: 'privacy',
      titleFr: 'Politique de confidentialité',
      titleEn: 'Privacy Policy',
      subtitleFr: 'Comment nous protégeons vos données personnelles et celles de vos visiteurs.',
      subtitleEn: 'How we protect your personal data and your visitors’ privacy.',
      published: true,
      updatedAt: now,
      sectionsFr: [
        {
          heading: '1. Données collectées',
          body: 'Nous collectons uniquement les informations nécessaires au bon fonctionnement de votre compte (nom, adresse e-mail, rôle, sites gérés) et à la mesure d’audience agrégée de vos sites (page visitée, provenance, appareil, pays approximatif).',
        },
        {
          heading: '2. Mesure respectueuse de la vie privée',
          body: 'Notre script de suivi unique fonctionne sans cookie publicitaire intrusif ni revente de données personnelles. Les visiteurs humains sont séparés des passages automatiques (robots) afin de préserver la fiabilité de vos statistiques.',
        },
        {
          heading: '3. Sécurité et conservation',
          body: 'Toutes les communications sont chiffrées. L’accès aux espaces utilisateur et administrateur est strictement cloisonné selon les rôles attribués. Vous pouvez demander la modification ou la suppression de vos données à tout moment via notre adresse de contact.',
        },
        {
          heading: '4. Vos droits',
          body: 'Conformément aux réglementations en vigueur sur la protection des données, vous disposez d’un droit d’accès, de rectification, de portabilité et d’effacement de vos informations personnelles.',
        },
      ],
      sectionsEn: [
        {
          heading: '1. Data we collect',
          body: 'We collect only the information required to operate your account (name, email, role, managed sites) and aggregated site analytics (visited page, referrer, device type, approximate country).',
        },
        {
          heading: '2. Privacy-first measurement',
          body: 'Our unique tracking script runs without intrusive advertising cookies or resale of personal data. Human visits are separated from automated traffic to preserve accurate reporting.',
        },
        {
          heading: '3. Security and retention',
          body: 'All traffic is encrypted and access between user and administrator dashboards is strictly enforced by role. You may request updates or deletion of your data at any time via our contact address.',
        },
        {
          heading: '4. Your rights',
          body: 'Under applicable data protection laws, you have the right to access, correct, export, and delete your personal information.',
        },
      ],
    },
    {
      slug: 'legal',
      titleFr: 'Mentions légales',
      titleEn: 'Legal Notice',
      subtitleFr: 'Informations d’identification de l’éditeur, du responsable de publication et de l’hébergement.',
      subtitleEn: 'Publisher identification, publication responsibility, and hosting details.',
      published: true,
      updatedAt: now,
      sectionsFr: [
        {
          heading: 'Éditeur de la plateforme',
          body: 'Genuis SEO est édité par Groupe Genuis Box SAS, immatriculé sous le numéro RCCM RB/COT/25 B 40218. Les coordonnées complètes (adresse, téléphone, e-mail) affichées sur cette page sont gérées directement depuis l’espace d’administration.',
        },
        {
          heading: 'Propriété intellectuelle',
          body: 'L’ensemble des interfaces, contenus, textes, logos, visuels, rapports et modules logiciels présents sur la plateforme sont protégés par le droit de la propriété intellectuelle. Toute reproduction non autorisée est interdite.',
        },
        {
          heading: 'Hébergement & disponibilité',
          body: 'La plateforme est hébergée sur une infrastructure cloud sécurisée à haute disponibilité avec sauvegardes régulières. Des opérations de maintenance peuvent occasionnellement être planifiées afin d’améliorer la qualité de service.',
        },
      ],
      sectionsEn: [
        {
          heading: 'Platform publisher',
          body: 'Genuis SEO is published by Groupe Genuis Box SAS (registration RCCM RB/COT/25 B 40218). Complete contact details displayed on this page are maintained directly from the admin panel.',
        },
        {
          heading: 'Intellectual property',
          body: 'All interfaces, copy, logos, visual assets, reports, and software modules are protected under intellectual property law. Unauthorized reproduction is prohibited.',
        },
        {
          heading: 'Hosting & availability',
          body: 'The platform runs on secure, high-availability cloud infrastructure with regular backups. Scheduled maintenance may occasionally occur to improve service quality.',
        },
      ],
    },
    {
      slug: 'terms',
      titleFr: 'Conditions générales d’utilisation',
      titleEn: 'Terms of Use',
      subtitleFr: 'Règles d’utilisation de la plateforme Genuis SEO et des services associés.',
      subtitleEn: 'Terms governing use of the Genuis SEO platform and related services.',
      published: true,
      updatedAt: now,
      sectionsFr: [
        {
          heading: '1. Objet du service',
          body: 'Genuis SEO fournit des outils en ligne de suivi de trafic, d’audit de sites web, d’analyse de mots-clés, de veille concurrentielle et de gestion de contenus. L’accès à certaines fonctions dépend de votre offre active et de votre rôle.',
        },
        {
          heading: '2. Responsabilité de l’utilisateur',
          body: 'Vous vous engagez à n’ajouter et à n’analyser que des sites web dont vous êtes propriétaire ou pour lesquels vous disposez d’une autorisation explicite. L’installation du script unique permet de confirmer votre autorisation de suivi.',
        },
        {
          heading: '3. Prévisions & estimations',
          body: 'Les périodes futures affichées dans les statistiques représentent des projections tendancielles calculées à partir de vos données historiques. Elles constituent un outil d’aide à la décision et ne garantissent pas un résultat commercial futur.',
        },
        {
          heading: '4. Comptes, rôles et suspension',
          body: 'L’administrateur de la plateforme peut gérer les accès, modifier les rôles ou suspendre un compte en cas d’usage abusif ou contraire aux présentes conditions.',
        },
      ],
      sectionsEn: [
        {
          heading: '1. Purpose of the service',
          body: 'Genuis SEO provides online tools for traffic measurement, website audits, keyword analysis, competitive watch, and content management. Feature access depends on your active plan and assigned role.',
        },
        {
          heading: '2. User responsibility',
          body: 'You agree to add and analyze only websites that you own or are explicitly authorized to monitor. Installing the unique tracking script confirms authorization.',
        },
        {
          heading: '3. Forecasts & estimates',
          body: 'Future date ranges displayed inside analytics represent trend projections calculated from historical observations. They support planning and do not guarantee future commercial outcomes.',
        },
        {
          heading: '4. Accounts, roles, and suspension',
          body: 'Platform administrators may manage access, adjust roles, or suspend accounts in case of misuse or violation of these terms.',
        },
      ],
    },
  ];
}

export function buildDefaultManagedUsers(): ManagedUserRecord[] {
  const now = new Date();
  const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();
  return [
    {
      id: 'usr_admin_01',
      fullName: 'Administrateur Principal',
      email: 'admin.demo@genuis-seo.com',
      role: 'admin',
      status: 'active',
      planCode: 'agency',
      company: 'Groupe Genuis Box',
      phone: '+229 01 90 00 00 01',
      countryCode: 'BJ',
      sitesCount: 3,
      lastLoginAt: daysAgo(0),
      createdAt: daysAgo(120),
      notes: 'Compte administrateur complet (accès démo admin).',
    },
    {
      id: 'usr_demo_01',
      fullName: 'Utilisateur Démo',
      email: 'user.demo@genuis-seo.com',
      role: 'editor',
      status: 'active',
      planCode: 'professional',
      company: 'Boutique Cotonou Chic',
      phone: '+229 01 96 12 34 56',
      countryCode: 'BJ',
      sitesCount: 2,
      lastLoginAt: daysAgo(0),
      createdAt: daysAgo(45),
      notes: 'Compte utilisateur standard (accès démo utilisateur).',
    },
    {
      id: 'usr_client_02',
      fullName: 'Nadia Diallo',
      email: 'nadia@atelier-kora.example.com',
      role: 'editor',
      status: 'active',
      planCode: 'starter',
      company: 'Atelier Kora',
      phone: '+221 77 000 00 02',
      countryCode: 'SN',
      sitesCount: 1,
      lastLoginAt: daysAgo(2),
      createdAt: daysAgo(30),
    },
    {
      id: 'usr_client_03',
      fullName: 'Marc Laurent',
      email: 'marc@horizon-digital.example.com',
      role: 'analyst',
      status: 'invited',
      planCode: 'free',
      company: 'Cabinet Horizon Digital',
      phone: '+33 6 00 00 00 03',
      countryCode: 'FR',
      sitesCount: 1,
      createdAt: daysAgo(5),
    },
  ];
}
