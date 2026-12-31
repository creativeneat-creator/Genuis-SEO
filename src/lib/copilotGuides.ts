import { getLocalizedViewLabel, normalizeCopilotLang } from '../../shared/copilotLang';
import type { CopilotLang, Lang } from '../../shared/types';

export interface GuideStepTranslation {
  title: string;
  tip: string;
  spoken: string;
}

export interface CopilotGuideStep {
  id: string;
  selector: string;
  titleFr: string;
  titleEn: string;
  tipFr: string;
  tipEn: string;
  spokenFr: string;
  spokenEn: string;
  translations?: Partial<Record<Exclude<CopilotLang, 'fr' | 'en'>, GuideStepTranslation>>;
  preferredSide?: 'right' | 'left' | 'bottom' | 'top';
  advanceOnClick?: boolean;
}

export interface CopilotGuideDefinition {
  id: string;
  labelFr: string;
  labelEn: string;
  targetView: string;
  steps: CopilotGuideStep[];
}

export const VIEW_LABELS: Record<string, { fr: string; en: string }> = {
  overview: { fr: 'Vue d’ensemble', en: 'Overview' },
  analytics: { fr: 'Genuis Analytics', en: 'Genuis Analytics' },
  searchControl: { fr: 'Genuis Search Control', en: 'Genuis Search Control' },
  comparator: { fr: 'Comparateur Multi-Sources', en: 'Multi-Source Comparator' },
  comparateur: { fr: 'Comparateur Multi-Sources', en: 'Multi-Source Comparator' },
  audit: { fr: 'Audit, Crawl & Réparations', en: 'Audit, Crawl & Repairs' },
  keywords: { fr: 'Genuis Keyword', en: 'Genuis Keyword' },
  competitors: { fr: 'Sites Concurrents', en: 'Competitors' },
  surveillance: { fr: 'Surveillance Sémantique', en: 'Semantic Surveillance' },
  media: { fr: 'Médias Cloud & Studio', en: 'Cloud Media & Studio' },
  innovations: { fr: 'Suite SEO & GEO', en: 'SEO & GEO Suite' },
  intelligence: { fr: 'Copilot, Veille & Recovery', en: 'Copilot, Watch & Recovery' },
  specialty: { fr: 'Local & Spécialisé', en: 'Local & Specialty' },
  siteToolkit: { fr: 'Kit Web & Pages Auto', en: 'Web Kit & Auto Pages' },
  integrations: { fr: 'Intégrations & WordPress', en: 'Integrations & WordPress' },
  pricing: { fr: 'Forfaits & Crédits', en: 'Plans & Credits' },
  agencyHome: { fr: 'Cockpit Agence', en: 'Agency Cockpit' },
  agencyStudio: { fr: 'Studio Agence', en: 'Agency Studio' },
  admin: { fr: 'Administration', en: 'Administration' },
  adminHome: { fr: 'Administration', en: 'Administration' },
};

export const COPILOT_GUIDES: Record<string, CopilotGuideDefinition> = {
  add_site: {
    id: 'add_site',
    labelFr: 'Ajouter votre premier site',
    labelEn: 'Add your first site',
    targetView: 'overview',
    steps: [
      {
        id: 'open-overview',
        selector: '[data-guide="nav-overview"]',
        titleFr: 'Ouvrir Vue d’ensemble',
        titleEn: 'Open Overview',
        tipFr: 'C’est votre tableau de bord principal pour ajouter et piloter vos sites.',
        tipEn: 'This is your main dashboard to add and manage websites.',
        spokenFr: 'Ouvrez la Vue d’ensemble.',
        spokenEn: 'Open the Overview tab.',
        translations: {
          es: { title: 'Abrir Resumen', tip: 'Es tu panel principal para añadir y gestionar tus sitios.', spoken: 'Abre el Resumen.' },
          de: { title: 'Übersicht öffnen', tip: 'Hier verwaltest du deine Websites und fügst neue hinzu.', spoken: 'Öffne die Übersicht.' },
          pt: { title: 'Abrir Visão geral', tip: 'Seu painel principal para cadastrar e gerenciar sites.', spoken: 'Abra a Visão geral.' },
          it: { title: 'Apri Panoramica', tip: 'La dashboard principale per aggiungere e gestire i tuoi siti.', spoken: 'Apri la Panoramica.' },
          ar: { title: 'فتح النظرة العامة', tip: 'لوحتك الرئيسية لإضافة مواقعك وإدارتها.', spoken: 'افتح النظرة العامة.' },
          nl: { title: 'Overzicht openen', tip: 'Je hoofdpaneel om websites toe te voegen en te beheren.', spoken: 'Open Overzicht.' },
        },
        preferredSide: 'right',
        advanceOnClick: true,
      },
      {
        id: 'click-add-site',
        selector: '[data-guide="btn-add-site"]',
        titleFr: 'Ajoutez votre site ici',
        titleEn: 'Add your site here',
        tipFr: 'Cliquez ici pour enregistrer votre domaine et activer vos premiers audits réels.',
        tipEn: 'Click here to register your domain and unlock live audits.',
        spokenFr: 'Cliquez sur Ajouter un site pour enregistrer votre domaine.',
        spokenEn: 'Click Add site to register your domain.',
        translations: {
          es: { title: 'Añade tu sitio aquí', tip: 'Haz clic aquí para registrar tu dominio y activar auditorías reales.', spoken: 'Haz clic en Añadir sitio para registrar tu dominio.' },
          de: { title: 'Website hier hinzufügen', tip: 'Klicke hier, um deine Domain einzutragen und Live-Audits freizuschalten.', spoken: 'Klicke auf Website hinzufügen.' },
          pt: { title: 'Adicione seu site aqui', tip: 'Clique para registrar seu domínio e liberar auditorias ao vivo.', spoken: 'Clique em Adicionar site.' },
          it: { title: 'Aggiungi qui il tuo sito', tip: 'Clicca qui per registrare il dominio e avviare audit reali.', spoken: 'Clicca su Aggiungi sito.' },
          ar: { title: 'أضف موقعك هنا', tip: 'اضغط هنا لتسجيل نطاقك وتفعيل التدقيق المباشر.', spoken: 'اضغط على إضافة موقع لتسجيل نطاقك.' },
          nl: { title: 'Voeg hier je site toe', tip: 'Klik hier om je domein te registreren en live audits te starten.', spoken: 'Klik op Site toevoegen.' },
        },
        preferredSide: 'bottom',
        advanceOnClick: true,
      },
    ],
  },
  onboarding: {
    id: 'onboarding',
    labelFr: 'Démarrage rapide',
    labelEn: 'Quick start',
    targetView: 'overview',
    steps: [
      {
        id: 'ob-add-site',
        selector: '[data-guide="btn-add-site"]',
        titleFr: '1. Ajouter un site',
        titleEn: '1. Add a site',
        tipFr: 'Enregistrez votre domaine pour démarrer la mesure et les audits.',
        tipEn: 'Register your domain to start live measurement and audits.',
        spokenFr: 'Première étape : ajoutez votre site web.',
        spokenEn: 'Step one: add your website.',
        translations: {
          es: { title: '1. Añadir un sitio', tip: 'Registra tu dominio para iniciar mediciones y auditorías.', spoken: 'Paso uno: añade tu sitio web.' },
          de: { title: '1. Website hinzufügen', tip: 'Trage deine Domain ein, um Messungen und Audits zu starten.', spoken: 'Schritt eins: Website hinzufügen.' },
          pt: { title: '1. Adicionar um site', tip: 'Registre seu domínio para iniciar medições e auditorias.', spoken: 'Passo um: adicione seu site.' },
          it: { title: '1. Aggiungi un sito', tip: 'Registra il dominio per avviare misurazioni e audit.', spoken: 'Primo passo: aggiungi il tuo sito.' },
          ar: { title: '1. إضافة موقع', tip: 'سجل نطاقك لبدء القياس والتدقيق الفعلي.', spoken: 'الخطوة الأولى: أضف موقعك.' },
          nl: { title: '1. Site toevoegen', tip: 'Registreer je domein om metingen en audits te starten.', spoken: 'Stap één: voeg je site toe.' },
        },
        preferredSide: 'bottom',
        advanceOnClick: true,
      },
      {
        id: 'ob-install-script',
        selector: '[data-guide="btn-install-script"]',
        titleFr: '2. Installer la balise',
        titleEn: '2. Install tracking tag',
        tipFr: 'Placez le script léger pour capter vos vrais visiteurs et conversions.',
        tipEn: 'Place the lightweight tag to capture real visitors and conversions.',
        spokenFr: 'Deuxième étape : installez la balise de suivi.',
        spokenEn: 'Step two: install the tracking tag.',
        translations: {
          es: { title: '2. Instalar etiqueta', tip: 'Coloca el script ligero para medir visitas y conversiones reales.', spoken: 'Paso dos: instala la etiqueta.' },
          de: { title: '2. Tracking-Tag einbauen', tip: 'Binde das leichte Skript ein, um echte Besucher zu messen.', spoken: 'Schritt zwei: Tracking-Tag einbauen.' },
          pt: { title: '2. Instalar tag', tip: 'Adicione o script leve para medir visitas e conversões reais.', spoken: 'Passo dois: instale a tag.' },
          it: { title: '2. Installa il tag', tip: 'Inserisci lo script leggero per tracciare visitatori reali.', spoken: 'Secondo passo: installa il tag.' },
          ar: { title: '2. تثبيت رمز التتبع', tip: 'أضف الرمز الخفيف لرصد الزوار والتحويلات الفعلية.', spoken: 'الخطوة الثانية: ثبت رمز التتبع.' },
          nl: { title: '2. Tracking-tag plaatsen', tip: 'Plaats het lichte script om echte bezoekers te meten.', spoken: 'Stap twee: plaats de tracking-tag.' },
        },
        preferredSide: 'bottom',
        advanceOnClick: true,
      },
      {
        id: 'ob-run-audit',
        selector: '[data-guide="btn-run-audit"]',
        titleFr: '3. Lancer votre audit',
        titleEn: '3. Run your audit',
        tipFr: 'Obtenez votre score SEO réel et vos erreurs prioritaires en direct.',
        tipEn: 'Get your live SEO score and priority issues.',
        spokenFr: 'Troisième étape : lancez votre premier audit.',
        spokenEn: 'Step three: run your first audit.',
        translations: {
          es: { title: '3. Lanzar auditoría', tip: 'Obtén tu puntuación SEO real y errores prioritarios.', spoken: 'Paso tres: lanza tu primera auditoría.' },
          de: { title: '3. Audit starten', tip: 'Erhalte deinen Live-SEO-Score und dringende Fehler.', spoken: 'Schritt drei: starte dein erstes Audit.' },
          pt: { title: '3. Iniciar auditoria', tip: 'Veja sua pontuação SEO real e erros prioritários.', spoken: 'Passo três: inicie sua primeira auditoria.' },
          it: { title: '3. Avvia audit', tip: 'Ottieni il punteggio SEO reale e gli errori prioritari.', spoken: 'Terzo passo: avvia il primo audit.' },
          ar: { title: '3. تشغيل التدقيق', tip: 'احصل على درجة السيو الفعلية وأهم الأخطاء مباشرة.', spoken: 'الخطوة الثالثة: شغّل أول تدقيق.' },
          nl: { title: '3. Audit starten', tip: 'Ontvang direct je echte SEO-score en topprioriteiten.', spoken: 'Stap drie: start je eerste audit.' },
        },
        preferredSide: 'bottom',
        advanceOnClick: true,
      },
    ],
  },
  overview: {
    id: 'overview',
    labelFr: 'Guide Vue d’ensemble',
    labelEn: 'Overview guide',
    targetView: 'overview',
    steps: [
      {
        id: 'ov-add',
        selector: '[data-guide="btn-add-site"]',
        titleFr: 'Ajouter un site',
        titleEn: 'Add a site',
        tipFr: 'Ajoutez autant de domaines que votre forfait le permet.',
        tipEn: 'Add as many domains as your plan allows.',
        spokenFr: 'Ici vous pouvez ajouter un nouveau site.',
        spokenEn: 'Here you can add a new site.',
        translations: {
          es: { title: 'Añadir un sitio', tip: 'Añade tantos dominios como permita tu plan.', spoken: 'Aquí puedes añadir un nuevo sitio.' },
          de: { title: 'Website hinzufügen', tip: 'Füge so viele Domains hinzu, wie dein Tarif erlaubt.', spoken: 'Hier kannst du eine neue Website hinzufügen.' },
          pt: { title: 'Adicionar um site', tip: 'Adicione quantos domínios seu plano permitir.', spoken: 'Aqui você pode adicionar um novo site.' },
          it: { title: 'Aggiungi un sito', tip: 'Aggiungi tutti i domini consentiti dal tuo piano.', spoken: 'Qui puoi aggiungere un nuovo sito.' },
          ar: { title: 'إضافة موقع', tip: 'أضف النطاقات المسموح بها في خطتك.', spoken: 'من هنا يمكنك إضافة موقع جديد.' },
          nl: { title: 'Site toevoegen', tip: 'Voeg zoveel domeinen toe als je plan toestaat.', spoken: 'Hier kun je een nieuwe site toevoegen.' },
        },
        preferredSide: 'bottom',
      },
      {
        id: 'ov-audit',
        selector: '[data-guide="btn-run-audit"]',
        titleFr: 'Lancer un audit réel',
        titleEn: 'Run a live audit',
        tipFr: 'Contrôle votre vitesse, balises, indexation et erreurs critiques.',
        tipEn: 'Checks your speed, meta tags, indexing, and critical errors.',
        spokenFr: 'Cliquez ici pour lancer un audit en direct.',
        spokenEn: 'Click here to run a live audit.',
        translations: {
          es: { title: 'Lanzar auditoría real', tip: 'Comprueba velocidad, etiquetas meta, indexación y errores.', spoken: 'Haz clic para lanzar una auditoría.' },
          de: { title: 'Live-Audit starten', tip: 'Prüft Ladezeit, Meta-Tags, Indexierung und kritische Fehler.', spoken: 'Klicke hier für ein Live-Audit.' },
          pt: { title: 'Iniciar auditoria ao vivo', tip: 'Verifica velocidade, meta tags, indexação e erros críticos.', spoken: 'Clique aqui para iniciar uma auditoria.' },
          it: { title: 'Avvia audit live', tip: 'Controlla velocità, meta tag, indicizzazione ed errori critici.', spoken: 'Clicca qui per avviare un audit.' },
          ar: { title: 'تشغيل تدقيق فعلي', tip: 'يفحص السرعة والوسوم والفهرسة والأخطاء الحرجة.', spoken: 'اضغط هنا لتشغيل تدقيق مباشر.' },
          nl: { title: 'Live audit starten', tip: 'Controleert snelheid, metatags, indexering en kritieke fouten.', spoken: 'Klik hier om een audit te starten.' },
        },
        preferredSide: 'bottom',
      },
      {
        id: 'ov-analytics',
        selector: '[data-guide="nav-analytics"]',
        titleFr: 'Suivre votre trafic',
        titleEn: 'Track your traffic',
        tipFr: 'Consultez visiteurs uniques, conversions et passages de robots.',
        tipEn: 'Inspect unique visitors, conversions, and bot crawls.',
        spokenFr: 'Retrouvez votre audience dans Genuis Analytics.',
        spokenEn: 'Find your audience in Genuis Analytics.',
        translations: {
          es: { title: 'Seguir tu tráfico', tip: 'Consulta visitantes únicos, conversiones y bots.', spoken: 'Consulta tu audiencia en Genuis Analytics.' },
          de: { title: 'Traffic verfolgen', tip: 'Prüfe Besucher, Conversions und Bot-Besuche.', spoken: 'Sieh dir deine Besucher in Genuis Analytics an.' },
          pt: { title: 'Acompanhar tráfego', tip: 'Veja visitantes únicos, conversões e acessos de robôs.', spoken: 'Confira sua audiência no Genuis Analytics.' },
          it: { title: 'Monitora il traffico', tip: 'Controlla visitatori unici, conversioni e passaggi dei bot.', spoken: 'Trova la tua audience in Genuis Analytics.' },
          ar: { title: 'تتبع الزيارات', tip: 'راجع الزوار الفريدين والتحويلات وزيارات العناكب.', spoken: 'تابع جمهورك في Genuis Analytics.' },
          nl: { title: 'Verkeer volgen', tip: 'Bekijk unieke bezoekers, conversies en botbezoeken.', spoken: 'Bekijk je publiek in Genuis Analytics.' },
        },
        preferredSide: 'right',
        advanceOnClick: true,
      },
    ],
  },
  analytics: {
    id: 'analytics',
    labelFr: 'Guide Genuis Analytics',
    labelEn: 'Genuis Analytics guide',
    targetView: 'analytics',
    steps: [
      {
        id: 'an-nav',
        selector: '[data-guide="nav-analytics"]',
        titleFr: 'Genuis Analytics',
        titleEn: 'Genuis Analytics',
        tipFr: 'Mesure visiteurs uniques, conversions, rebond et bots IA en temps réel.',
        tipEn: 'Measures unique visitors, conversions, bounce, and AI bots live.',
        spokenFr: 'Vous êtes dans Genuis Analytics.',
        spokenEn: 'You are in Genuis Analytics.',
        translations: {
          es: { title: 'Genuis Analytics', tip: 'Mide visitantes únicos, conversiones, rebote y bots IA en vivo.', spoken: 'Estás en Genuis Analytics.' },
          de: { title: 'Genuis Analytics', tip: 'Misst Besucher, Conversions, Absprungrate und KI-Bots live.', spoken: 'Du bist in Genuis Analytics.' },
          pt: { title: 'Genuis Analytics', tip: 'Mede visitantes únicos, conversões, rejeição e bots de IA ao vivo.', spoken: 'Você está no Genuis Analytics.' },
          it: { title: 'Genuis Analytics', tip: 'Misura visitatori unici, conversioni, rimbalzo e bot IA dal vivo.', spoken: 'Sei in Genuis Analytics.' },
          ar: { title: 'تحليلات Genuis', tip: 'يقيس الزوار الفريدين والتحويلات ومعدل الارتداد وروبوتات الذكاء الاصطناعي مباشرة.', spoken: 'أنت الآن في تحليلات Genuis.' },
          nl: { title: 'Genuis Analytics', tip: 'Meet unieke bezoekers, conversies, bouncepercentage en AI-bots live.', spoken: 'Je bent in Genuis Analytics.' },
        },
        preferredSide: 'right',
      },
      {
        id: 'an-search',
        selector: '[data-guide="nav-searchControl"]',
        titleFr: 'Étape suivante : Search Control',
        titleEn: 'Next: Search Control',
        tipFr: 'Vérifiez ensuite l’indexation, vos sitemaps et votre robots.txt.',
        tipEn: 'Next, inspect indexing, sitemaps, and robots.txt.',
        spokenFr: 'Passez sur Search Control pour vérifier votre indexation.',
        spokenEn: 'Jump to Search Control to inspect indexing.',
        translations: {
          es: { title: 'Siguiente: Search Control', tip: 'Comprueba la indexación, sitemaps y robots.txt.', spoken: 'Pasa a Search Control para revisar tu indexación.' },
          de: { title: 'Nächster Schritt: Search Control', tip: 'Prüfe als Nächstes Indexierung, Sitemaps und robots.txt.', spoken: 'Gehe zu Search Control zur Indexprüfung.' },
          pt: { title: 'Próximo: Search Control', tip: 'Depois verifique indexação, sitemaps e robots.txt.', spoken: 'Acesse Search Control para checar a indexação.' },
          it: { title: 'Prossimo: Search Control', tip: 'Poi verifica indicizzazione, sitemap e robots.txt.', spoken: 'Passa a Search Control per l’indicizzazione.' },
          ar: { title: 'التالي: مراقبة البحث', tip: 'تحقق من الفهرسة وخرائط المواقع وملف robots.txt.', spoken: 'انتقل إلى مراقبة البحث لفحص الفهرسة.' },
          nl: { title: 'Volgende: Search Control', tip: 'Controleer daarna indexering, sitemaps en robots.txt.', spoken: 'Ga naar Search Control voor indexering.' },
        },
        preferredSide: 'right',
        advanceOnClick: true,
      },
    ],
  },
  searchControl: {
    id: 'searchControl',
    labelFr: 'Guide Search Control',
    labelEn: 'Search Control guide',
    targetView: 'searchControl',
    steps: [
      {
        id: 'sc-nav',
        selector: '[data-guide="nav-searchControl"]',
        titleFr: 'Genuis Search Control',
        titleEn: 'Genuis Search Control',
        tipFr: 'Inspectez une URL, testez robots.txt et suivez Proof-of-Index.',
        tipEn: 'Inspect URLs, test robots.txt, and monitor Proof-of-Index.',
        spokenFr: 'Voici Search Control pour piloter votre indexation.',
        spokenEn: 'This is Search Control for indexing.',
        translations: {
          es: { title: 'Genuis Search Control', tip: 'Inspecciona URLs, prueba robots.txt y sigue Proof-of-Index.', spoken: 'Aquí gestionas tu indexación.' },
          de: { title: 'Genuis Search Control', tip: 'Prüfe URLs, teste robots.txt und überwache Proof-of-Index.', spoken: 'Hier steuerst du deine Indexierung.' },
          pt: { title: 'Genuis Search Control', tip: 'Inspecione URLs, teste robots.txt e acompanhe Proof-of-Index.', spoken: 'Este é o Search Control.' },
          it: { title: 'Genuis Search Control', tip: 'Ispeziona URL, testa robots.txt e monitora Proof-of-Index.', spoken: 'Ecco Search Control.' },
          ar: { title: 'مراقبة البحث Genuis', tip: 'افحص الروابط واختبر robots.txt وتابع حالة الفهرسة.', spoken: 'هنا لوحة مراقبة الفهرسة.' },
          nl: { title: 'Genuis Search Control', tip: 'Inspecteer URL’s, test robots.txt en volg Proof-of-Index.', spoken: 'Dit is Search Control.' },
        },
        preferredSide: 'right',
      },
      {
        id: 'sc-audit',
        selector: '[data-guide="nav-audit"]',
        titleFr: 'Corriger les blocages',
        titleEn: 'Fix technical blockers',
        tipFr: 'Ouvrez Audit & Réparations pour traiter les erreurs détectées.',
        tipEn: 'Open Audit & Repairs to resolve detected issues.',
        spokenFr: 'Ouvrez Audit et Réparations pour corriger les blocages.',
        spokenEn: 'Open Audit and Repairs to fix blockers.',
        translations: {
          es: { title: 'Corregir bloqueos', tip: 'Abre Auditoría y Reparaciones para resolver errores.', spoken: 'Abre Auditoría y Reparaciones.' },
          de: { title: 'Blocker beheben', tip: 'Öffne Audit & Fixes zur Fehlerbehebung.', spoken: 'Öffne Audit & Fixes.' },
          pt: { title: 'Corrigir bloqueios', tip: 'Abra Auditoria e Correções para resolver falhas.', spoken: 'Abra Auditoria e Correções.' },
          it: { title: 'Correggi i blocchi', tip: 'Apri Audit e Correzioni per risolvere i problemi.', spoken: 'Apri Audit e Correzioni.' },
          ar: { title: 'إصلاح المعوقات', tip: 'افتح التدقيق والإصلاحات لمعالجة الأخطاء.', spoken: 'افتح التدقيق والإصلاحات.' },
          nl: { title: 'Blokkades oplossen', tip: 'Open Audit & Fixes om fouten op te lossen.', spoken: 'Open Audit & Fixes.' },
        },
        preferredSide: 'right',
        advanceOnClick: true,
      },
    ],
  },
  audit: {
    id: 'audit',
    labelFr: 'Guide Audit & Réparations',
    labelEn: 'Audit & Repairs guide',
    targetView: 'audit',
    steps: [
      {
        id: 'au-nav',
        selector: '[data-guide="nav-audit"]',
        titleFr: 'Audit, Crawl & Réparations',
        titleEn: 'Audit, Crawl & Repairs',
        tipFr: 'Lancez un audit, explorez vos pages et préparez des correctifs sécurisés.',
        tipEn: 'Run an audit, crawl pages, and generate safe fixes.',
        spokenFr: 'Ici vous lancez vos audits et gérez les réparations.',
        spokenEn: 'Here you run audits and manage repairs.',
        translations: {
          es: { title: 'Auditoría y Reparaciones', tip: 'Lanza auditorías, rastrea páginas y prepara correcciones seguras.', spoken: 'Aquí ejecutas auditorías y correcciones.' },
          de: { title: 'Audit, Crawl & Fixes', tip: 'Starte Audits, crawle Seiten und bereite sichere Fixes vor.', spoken: 'Hier verwaltest du Audits und Fixes.' },
          pt: { title: 'Auditoria e Correções', tip: 'Execute auditorias, rastreie páginas e gere correções seguras.', spoken: 'Aqui você executa auditorias.' },
          it: { title: 'Audit e Correzioni', tip: 'Avvia audit, esplora pagine e genera correzioni sicure.', spoken: 'Qui gestisci audit e correzioni.' },
          ar: { title: 'التدقيق والفحص والإصلاح', tip: 'شغّل التدقيق وافحص الصفحات وجهّز الإصلاحات الآمنة.', spoken: 'من هنا تشغّل التدقيق والإصلاحات.' },
          nl: { title: 'Audit, Crawl & Fixes', tip: 'Start audits, crawl pagina’s en bereid veilige fixes voor.', spoken: 'Hier beheer je audits en fixes.' },
        },
        preferredSide: 'right',
      },
      {
        id: 'au-kw',
        selector: '[data-guide="nav-keywords"]',
        titleFr: 'Suivre vos mots-clés',
        titleEn: 'Track your keywords',
        tipFr: 'Enregistrez vos requêtes stratégiques après vos corrections.',
        tipEn: 'Track your target queries after applying fixes.',
        spokenFr: 'Ensuite, suivez vos positions dans Genuis Keyword.',
        spokenEn: 'Next, track rankings in Genuis Keyword.',
        translations: {
          es: { title: 'Seguir palabras clave', tip: 'Registra tus consultas clave tras aplicar correcciones.', spoken: 'Sigue tus posiciones en Palabras clave.' },
          de: { title: 'Keywords verfolgen', tip: 'Überwache deine Zielbegriffe nach den Korrekturen.', spoken: 'Prüfe Rankings unter Keywords.' },
          pt: { title: 'Acompanhar palavras-chave', tip: 'Registre termos estratégicos após as correções.', spoken: 'Acompanhe em Palavras-chave.' },
          it: { title: 'Monitora parole chiave', tip: 'Registra le query strategiche dopo le correzioni.', spoken: 'Segui le posizioni in Parole chiave.' },
          ar: { title: 'تتبع الكلمات المفتاحية', tip: 'سجل كلماتك الاستراتيجية بعد تطبيق الإصلاحات.', spoken: 'تتبع الترتيب في الكلمات المفتاحية.' },
          nl: { title: 'Zoekwoorden volgen', tip: 'Registreer je doelzoekwoorden na de fixes.', spoken: 'Volg je posities bij Zoekwoorden.' },
        },
        preferredSide: 'right',
        advanceOnClick: true,
      },
    ],
  },
  run_audit: {
    id: 'run_audit',
    labelFr: 'Lancer un audit SEO',
    labelEn: 'Run an SEO audit',
    targetView: 'overview',
    steps: [
      {
        id: 'ra-overview',
        selector: '[data-guide="nav-overview"]',
        titleFr: 'Retour Vue d’ensemble',
        titleEn: 'Back to Overview',
        tipFr: 'Le bouton d’audit rapide se trouve en haut de la Vue d’ensemble.',
        tipEn: 'The quick audit button sits at the top of Overview.',
        spokenFr: 'Ouvrez la Vue d’ensemble.',
        spokenEn: 'Open Overview.',
        translations: {
          es: { title: 'Ir a Resumen', tip: 'El botón de auditoría rápida está arriba en Resumen.', spoken: 'Abre el Resumen.' },
          de: { title: 'Zur Übersicht', tip: 'Der Schnell-Audit-Button liegt oben in der Übersicht.', spoken: 'Öffne die Übersicht.' },
          pt: { title: 'Ir para Visão geral', tip: 'O botão de auditoria rápida fica no topo da Visão geral.', spoken: 'Abra a Visão geral.' },
          it: { title: 'Torna a Panoramica', tip: 'Il pulsante di audit rapido è in alto nella Panoramica.', spoken: 'Apri la Panoramica.' },
          ar: { title: 'العودة إلى النظرة العامة', tip: 'زر التدقيق السريع في أعلى النظرة العامة.', spoken: 'افتح النظرة العامة.' },
          nl: { title: 'Naar Overzicht', tip: 'De snelle auditknop staat bovenaan Overzicht.', spoken: 'Open Overzicht.' },
        },
        preferredSide: 'right',
        advanceOnClick: true,
      },
      {
        id: 'ra-btn',
        selector: '[data-guide="btn-run-audit"]',
        titleFr: 'Lancer l’audit ici',
        titleEn: 'Launch audit here',
        tipFr: 'Un clic déclenche l’analyse réelle de votre page d’accueil et de vos balises.',
        tipEn: 'One click triggers a live scan of your page and tags.',
        spokenFr: 'Cliquez ici pour lancer votre audit SEO.',
        spokenEn: 'Click here to run your SEO audit.',
        translations: {
          es: { title: 'Lanzar auditoría aquí', tip: 'Un clic inicia el análisis real de tu página y etiquetas.', spoken: 'Haz clic para lanzar tu auditoría SEO.' },
          de: { title: 'Audit hier starten', tip: 'Ein Klick startet den Live-Scan deiner Seite und Tags.', spoken: 'Klicke hier für dein SEO-Audit.' },
          pt: { title: 'Iniciar auditoria aqui', tip: 'Um clique dispara a análise real da sua página.', spoken: 'Clique aqui para rodar a auditoria.' },
          it: { title: 'Avvia l’audit qui', tip: 'Un clic avvia la scansione reale della tua pagina.', spoken: 'Clicca qui per avviare l’audit.' },
          ar: { title: 'ابدأ التدقيق هنا', tip: 'نقرة واحدة تفحص صفحتك الرئيسية والوسوم مباشرة.', spoken: 'اضغط هنا لتشغيل تدقيق السيو.' },
          nl: { title: 'Audit hier starten', tip: 'Eén klik start de live scan van je pagina en tags.', spoken: 'Klik hier om je SEO-audit te starten.' },
        },
        preferredSide: 'bottom',
        advanceOnClick: true,
      },
    ],
  },
  keywords: {
    id: 'keywords',
    labelFr: 'Guide Genuis Keyword',
    labelEn: 'Genuis Keyword guide',
    targetView: 'keywords',
    steps: [
      {
        id: 'kw-nav',
        selector: '[data-guide="nav-keywords"]',
        titleFr: 'Genuis Keyword',
        titleEn: 'Genuis Keyword',
        tipFr: 'Ajoutez vos termes cibles et suivez ceux classés entre #11 et #20.',
        tipEn: 'Add target terms and focus on rankings between #11 and #20.',
        spokenFr: 'Suivez vos mots-clés stratégiques ici.',
        spokenEn: 'Track your target keywords here.',
        translations: {
          es: { title: 'Palabras clave', tip: 'Añade términos objetivo y prioriza los puestos #11 a #20.', spoken: 'Sigue aquí tus palabras clave.' },
          de: { title: 'Keywords', tip: 'Füge Zielbegriffe hinzu und fokussiere Plätze #11–#20.', spoken: 'Verfolge hier deine Keywords.' },
          pt: { title: 'Palavras-chave', tip: 'Adicione termos alvo e foque nas posições #11 a #20.', spoken: 'Acompanhe aqui suas palavras-chave.' },
          it: { title: 'Parole chiave', tip: 'Aggiungi termini target e punta alle posizioni #11–#20.', spoken: 'Monitora qui le parole chiave.' },
          ar: { title: 'الكلمات المفتاحية', tip: 'أضف كلماتك المستهدفة وركز على المراتب 11 إلى 20.', spoken: 'تتبع كلماتك المفتاحية هنا.' },
          nl: { title: 'Zoekwoorden', tip: 'Voeg doelzoekwoorden toe en focus op posities #11–#20.', spoken: 'Volg hier je zoekwoorden.' },
        },
        preferredSide: 'right',
      },
    ],
  },
  pricing: {
    id: 'pricing',
    labelFr: 'Guide Forfaits & Crédits',
    labelEn: 'Plans & Credits guide',
    targetView: 'pricing',
    steps: [
      {
        id: 'pr-nav',
        selector: '[data-guide="nav-pricing"]',
        titleFr: 'Forfaits & Crédits',
        titleEn: 'Plans & Credits',
        tipFr: 'Comparez les quotas et rechargez des crédits dans votre devise locale.',
        tipEn: 'Compare quotas and top up credits in your local currency.',
        spokenFr: 'Consultez ici vos forfaits et packs de crédits.',
        spokenEn: 'Check your plans and credit packs here.',
        translations: {
          es: { title: 'Planes y Créditos', tip: 'Compara cuotas y recarga créditos en tu moneda.', spoken: 'Consulta tus planes y créditos.' },
          de: { title: 'Tarife & Credits', tip: 'Vergleiche Kontingente und lade Credits in deiner Währung auf.', spoken: 'Prüfe hier deine Tarife.' },
          pt: { title: 'Planos e Créditos', tip: 'Compare cotas e recarregue créditos na sua moeda.', spoken: 'Confira planos e créditos.' },
          it: { title: 'Piani e Crediti', tip: 'Confronta le quote e ricarica crediti nella tua valuta.', spoken: 'Controlla piani e crediti.' },
          ar: { title: 'الباقات والرصيد', tip: 'قارن الحصص واشحن الرصيد بعملتك المحلية.', spoken: 'اطلع هنا على الباقات والرصيد.' },
          nl: { title: 'Plannen & Credits', tip: 'Vergelijk quota en koop credits in jouw valuta.', spoken: 'Bekijk hier plannen en credits.' },
        },
        preferredSide: 'right',
      },
    ],
  },
  integrations: {
    id: 'integrations',
    labelFr: 'Guide Intégrations',
    labelEn: 'Integrations guide',
    targetView: 'integrations',
    steps: [
      {
        id: 'in-nav',
        selector: '[data-guide="nav-integrations"]',
        titleFr: 'Intégrations & WordPress',
        titleEn: 'Integrations & WordPress',
        tipFr: 'Installez la balise de suivi ou le plugin WordPress pour activer les mesures.',
        tipEn: 'Install the tracking tag or WordPress plugin to activate live data.',
        spokenFr: 'Connectez votre site ici via le script ou le plugin WordPress.',
        spokenEn: 'Connect your site here via script or WordPress plugin.',
        translations: {
          es: { title: 'Integraciones y WordPress', tip: 'Instala la etiqueta o el plugin WordPress para activar datos.', spoken: 'Conecta tu sitio con el plugin WordPress.' },
          de: { title: 'Integrationen & WordPress', tip: 'Installiere den Tag oder das WordPress-Plugin.', spoken: 'Verbinde deine Website hier.' },
          pt: { title: 'Integrações e WordPress', tip: 'Instale a tag ou plugin WordPress para ativar medições.', spoken: 'Conecte seu site aqui.' },
          it: { title: 'Integrazioni e WordPress', tip: 'Installa il tag o il plugin WordPress.', spoken: 'Collega il tuo sito qui.' },
          ar: { title: 'التكاملات و ووردبريس', tip: 'ثبت رمز التتبع أو إضافة ووردبريس لتفعيل البيانات.', spoken: 'اربط موقعك عبر ووردبريس من هنا.' },
          nl: { title: 'Integraties & WordPress', tip: 'Installeer de tag of WordPress-plugin.', spoken: 'Koppel je site hier.' },
        },
        preferredSide: 'right',
      },
    ],
  },
  innovations: {
    id: 'innovations',
    labelFr: 'Guide Suite SEO & GEO',
    labelEn: 'SEO & GEO Suite guide',
    targetView: 'innovations',
    steps: [
      {
        id: 'geo-nav',
        selector: '[data-guide="nav-innovations"]',
        titleFr: 'Suite SEO & GEO',
        titleEn: 'SEO & GEO Suite',
        tipFr: 'Suivez vos citations IA (ChatGPT, Perplexity, Gemini) et protégez vos déploiements.',
        tipEn: 'Track AI citations and safeguard SEO deployments.',
        spokenFr: 'Voici la Suite SEO et GEO pour votre visibilité IA.',
        spokenEn: 'This is the SEO and GEO Suite for AI visibility.',
        translations: {
          es: { title: 'Suite SEO y GEO', tip: 'Sigue tus citas en IA y protege tus despliegues SEO.', spoken: 'Esta es la Suite SEO y GEO.' },
          de: { title: 'SEO & GEO Suite', tip: 'Verfolge KI-Nennungen und schütze SEO-Änderungen.', spoken: 'Das ist die SEO & GEO Suite.' },
          pt: { title: 'Suíte SEO e GEO', tip: 'Acompanhe citações em IA e proteja publicações SEO.', spoken: 'Esta é a Suíte SEO e GEO.' },
          it: { title: 'Suite SEO e GEO', tip: 'Monitora citazioni IA e proteggi le modifiche SEO.', spoken: 'Questa è la Suite SEO e GEO.' },
          ar: { title: 'باقة SEO و GEO', tip: 'تتبع ظهورك في نماذج الذكاء الاصطناعي واحمِ تعديلاتك.', spoken: 'هذه باقة SEO و GEO.' },
          nl: { title: 'SEO & GEO Suite', tip: 'Volg AI-vermeldingen en bescherm SEO-wijzigingen.', spoken: 'Dit is de SEO & GEO Suite.' },
        },
        preferredSide: 'right',
      },
    ],
  },
  agencyHome: {
    id: 'agencyHome',
    labelFr: 'Guide Cockpit Agence',
    labelEn: 'Agency Cockpit guide',
    targetView: 'agencyHome',
    steps: [
      {
        id: 'ag-nav',
        selector: '[data-guide="nav-agencyHome"]',
        titleFr: 'Cockpit Agence',
        titleEn: 'Agency Cockpit',
        tipFr: 'Gérez vos clients, factures, marges et portails marque blanche.',
        tipEn: 'Manage clients, invoices, margins, and white-label portals.',
        spokenFr: 'Pilotez tout votre portefeuille depuis le Cockpit Agence.',
        spokenEn: 'Manage your full portfolio from the Agency Cockpit.',
        translations: {
          es: { title: 'Panel de Agencia', tip: 'Gestiona clientes, facturas, márgenes y portales propios.', spoken: 'Gestiona toda tu cartera desde el Panel de Agencia.' },
          de: { title: 'Agentur-Cockpit', tip: 'Verwalte Kunden, Rechnungen, Margen und White-Label-Portale.', spoken: 'Steuere dein Portfolio im Agentur-Cockpit.' },
          pt: { title: 'Painel Agência', tip: 'Gerencie clientes, faturas, margens e portais white-label.', spoken: 'Gerencie sua carteira no Painel Agência.' },
          it: { title: 'Pannello Agenzia', tip: 'Gestisci clienti, fatture, margini e portali white-label.', spoken: 'Gestisci il portfolio dal Pannello Agenzia.' },
          ar: { title: 'لوحة الوكالة', tip: 'أدر العملاء والفواتير والهوامش وبوابات العلامة البيضاء.', spoken: 'أدر محفظتك من لوحة الوكالة.' },
          nl: { title: 'Agency Cockpit', tip: 'Beheer klanten, facturen, marges en white-label portalen.', spoken: 'Beheer je portfolio in Agency Cockpit.' },
        },
        preferredSide: 'right',
      },
    ],
  },
  siteToolkit: {
    id: 'siteToolkit',
    labelFr: 'Guide Kit Web & Pages Auto',
    labelEn: 'Web Kit & Auto Pages guide',
    targetView: 'siteToolkit',
    steps: [
      {
        id: 'tk-nav',
        selector: '[data-guide="nav-siteToolkit"]',
        titleFr: 'Kit Web & Pages Auto',
        titleEn: 'Web Kit & Auto Pages',
        tipFr: 'Copiez vos liens Contact, Mentions légales, Confidentialité et Sitemap XML prêts à l’emploi, ou lancez le contrôle SSL / E-mail.',
        tipEn: 'Copy your ready-to-use Contact, Legal, Privacy, and XML Sitemap URLs, or run an SSL & Email check.',
        spokenFr: 'Ouvrez Kit Web et Pages Auto pour accéder à vos liens prêts et widgets.',
        spokenEn: 'Open Web Kit and Auto Pages for your ready URLs and widgets.',
        translations: {
          es: { title: 'Kit Web y Páginas Auto', tip: 'Copia tus enlaces de Contacto, Aviso Legal, Privacidad y Sitemap XML listos para usar.', spoken: 'Abre Kit Web para ver tus páginas automáticas.' },
          de: { title: 'Web-Kit & Auto-Seiten', tip: 'Kopiere fertige Links für Kontakt, Impressum, Datenschutz und XML-Sitemap.', spoken: 'Öffne Web-Kit für automatische Seiten.' },
          pt: { title: 'Kit Web e Páginas Auto', tip: 'Copie seus links de Contato, Aviso Legal, Privacidade e Sitemap XML.', spoken: 'Abra o Kit Web.' },
          it: { title: 'Kit Web e Pagine Auto', tip: 'Copia subito i link Contatti, Note Legali, Privacy e Sitemap XML.', spoken: 'Apri Kit Web.' },
          ar: { title: 'حقيبة الموقع والصفحات', tip: 'انسخ روابط الاتصال والخصوصية وخريطة الموقع الجاهزة فوراً.', spoken: 'افتح حقيبة الموقع.' },
          nl: { title: 'Web Kit & Auto-pagina’s', tip: 'Kopieer direct je Contact-, Privacy- en XML-sitemaplinks.', spoken: 'Open Web Kit.' },
        },
        preferredSide: 'right',
      },
    ],
  },
};

export function getViewLabel(view: string, lang: Lang | CopilotLang = 'fr'): string {
  return getLocalizedViewLabel(view, lang);
}

export function getLocalizedGuideStep(step: CopilotGuideStep, lang: Lang | CopilotLang = 'fr'): GuideStepTranslation {
  const safe = normalizeCopilotLang(lang, 'fr');
  if (safe === 'fr') {
    return { title: step.titleFr, tip: step.tipFr, spoken: step.spokenFr };
  }
  if (safe === 'en') {
    return { title: step.titleEn, tip: step.tipEn, spoken: step.spokenEn };
  }
  const t = step.translations?.[safe];
  if (t) return t;
  return { title: step.titleEn, tip: step.tipEn, spoken: step.spokenEn };
}

export function getGuideForView(view: string): string {
  if (COPILOT_GUIDES[view]) return view;
  return 'overview';
}
