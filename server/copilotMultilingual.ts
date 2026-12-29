import type { CopilotLang, PlanConfig } from '../shared/types';
import { parsePriceLabelToEur } from '../shared/pricing';
import { formatMoneyFromEur } from '../shared/worldData';

/**
 * Natural, zero-hallucination multilingual templates for ES, DE, PT, IT, AR, NL.
 * Covers chat intents, action confirmation cards, execution results, briefings,
 * portal replies, and navigation labels — so users never drop back into FR/EN unexpectedly.
 */

export type CopilotTopicKey =
  | 'no_site'
  | 'confirm_audit'
  | 'confirm_crawl'
  | 'confirm_add_site'
  | 'confirm_add_keyword'
  | 'confirm_recovery'
  | 'confirm_competitors'
  | 'confirm_fixes_gen'
  | 'confirm_fix'
  | 'confirm_guide'
  | 'confirm_site_switch'
  | 'summary_header'
  | 'traffic_header'
  | 'traffic_none'
  | 'keywords_header'
  | 'keywords_none'
  | 'audit_header'
  | 'audit_none'
  | 'search_control_header'
  | 'pagespeed_header'
  | 'pagespeed_none'
  | 'geo_header'
  | 'content_header'
  | 'ideas_header'
  | 'backlinks_header'
  | 'paid_services_header'
  | 'pricing_header'
  | 'agency_header'
  | 'competitors_header'
  | 'media_header'
  | 'opps_header'
  | 'local_header'
  | 'diff_header'
  | 'wp_header'
  | 'comparator_header'
  | 'confirm_yes_prompt'
  | 'action_cancelled'
  | 'action_executed_site'
  | 'action_executed_audit'
  | 'action_executed_crawl'
  | 'action_executed_keyword'
  | 'action_executed_recovery'
  | 'action_executed_competitors'
  | 'action_executed_fixes'
  | 'action_executed_apply_fix'
  | 'action_executed_tracking'
  | 'action_executed_switch'
  | 'action_executed_guide'
  | 'action_executed_nav'
  | 'error_permission_denied'
  | 'error_role_forbidden'
  | 'error_site_not_found'
  | 'error_failed'
  | 'briefing_no_site'
  | 'briefing_summary'
  | 'portal_no_site'
  | 'portal_vendor_block'
  | 'portal_summary'
  | 'portal_keywords'
  | 'portal_audit'
  | 'portal_traffic'
  | 'portal_module_disabled'
  | 'confirm_tracking'
  | 'nav_open';

export function getLocalizedFollowUps(lang: CopilotLang, topic?: string): string[] {
  const byLang: Record<CopilotLang, string[]> = {
    fr: ['Quelles sont mes erreurs critiques ?', 'Analyse mon trafic 30 jours', 'Quels sont mes tarifs et crédits ?'],
    en: ['What are my critical issues?', 'Analyze my 30-day traffic', 'What are my pricing plans and credits?'],
    es: ['¿Cuáles son mis errores críticos?', 'Analiza mi tráfico 30 días', '¿Cuáles son mis precios y créditos?'],
    de: ['Welche kritischen Fehler habe ich?', 'Zeige meinen Traffic 30 Tage', 'Welche Preise und Credits habe ich?'],
    pt: ['Quais são meus erros críticos?', 'Analise meu tráfego 30 dias', 'Quais são meus preços e créditos?'],
    it: ['Quali sono gli errori critici?', 'Analizza il mio traffico 30 giorni', 'Quali sono i miei prezzi e crediti?'],
    ar: ['ما هي أخطائي الحرجة؟', 'حلل الزيارات خلال 30 يوماً', 'ما هي أسعاري ورصيدي؟'],
    nl: ['Wat zijn mijn kritieke fouten?', 'Analyseer mijn verkeer 30 dagen', 'Wat zijn mijn prijzen en credits?'],
  };
  if (topic === 'audit') {
    const auditMap: Record<CopilotLang, string[]> = {
      fr: ['Génère des correctifs standard', 'Lance un crawl multipage', 'Analyse mon trafic 30 jours'],
      en: ['Generate standard fixes', 'Run a multi-page crawl', 'Analyze my 30-day traffic'],
      es: ['Genera correcciones estándar', 'Lanza un rastreo multipágina', 'Analiza mi tráfico 30 días'],
      de: ['Erstelle Standard-Fixes', 'Starte einen Multi-Page-Crawl', 'Zeige meinen Traffic 30 Tage'],
      pt: ['Gere correções padrão', 'Inicie um crawl multipágina', 'Analise meu tráfego 30 dias'],
      it: ['Genera correzioni standard', 'Avvia scansione multipagina', 'Analizza il mio traffico 30 giorni'],
      ar: ['أنشئ إصلاحات قياسية', 'ابدأ فحصاً متعدد الصفحات', 'حلل الزيارات خلال 30 يوماً'],
      nl: ['Genereer standaard fixes', 'Start een multi-page crawl', 'Analyseer mijn verkeer 30 dagen'],
    };
    return auditMap[lang] || auditMap.en;
  }
  return byLang[lang] || byLang.fr;
}

export function translateTopicLine(
  lang: CopilotLang,
  topic: CopilotTopicKey,
  vars: Record<string, string | number> = {}
): string {
  const s = (k: string) => String(vars[k] ?? '');
  const table: Record<Exclude<CopilotLang, 'fr' | 'en'>, Record<CopilotTopicKey, string>> = {
    es: {
      no_site: `Todavía no hay ningún sitio registrado en tu espacio, así que no invento datos.\n\nPega la URL de tu sitio (ej. \`https://tu-sitio.com\`) y escribe **"auditar"** para añadirlo y analizarlo en directo.`,
      confirm_audit: `¿Confirmas lanzar una **auditoría SEO en directo** para **${s('site')}** (${s('domain')})? Al terminar abriré automáticamente el informe.`,
      confirm_crawl: `¿Confirmas lanzar un **rastreo multipágina** (hasta 8 URLs) en **${s('domain')}**?`,
      confirm_add_site: `¿Confirmas añadir el sitio **${s('domain')}** (${s('url')}) a tu espacio?`,
      confirm_add_keyword: `¿Confirmas añadir la palabra clave **« ${s('term')} »** al seguimiento de **${s('site')}**?`,
      confirm_recovery: `¿Confirmas ejecutar un **análisis Recovery** en **${s('site')}** para detectar posibles caídas?`,
      confirm_competitors: `¿Confirmas detectar y registrar automáticamente **competidores** para **${s('site')}**?`,
      confirm_fixes_gen: `¿Confirmas generar **propuestas de corrección seguras** para los errores detectados en **${s('site')}**?`,
      confirm_fix: `¿Confirmas aplicar la corrección **« ${s('title')} »** en **${s('site')}** (con rollback guardado)?`,
      confirm_guide: `Puedo guiarte paso a paso con flechas interactivas en **${s('label')}**. ¿Empezamos?`,
      confirm_site_switch: `¿Confirmas cambiar el sitio activo a **${s('site')}** (${s('domain')})?`,
      summary_header: `**Resumen en directo — ${s('site')}** (${s('domain')})\n\n• Puntuación SEO: **${s('score')}/100** · Alertas críticas: **${s('crit')}**\n• Visitantes (30d): **${s('vis')}**\n• Palabras clave: **${s('kw')}** (${s('top10')} en Top 10)\n• Incidentes abiertos: **${s('inc')}** · Correcciones pendientes: **${s('fix')}**`,
      traffic_header: `**Genuis Analytics — ${s('site')}**\n\n• Visitantes únicos (30d): **${s('vis')}** (${s('pv')} páginas vistas)\n• Tendencia 7d: **${s('delta')}**\n• Conversiones: **${s('conv')}** · Rebote medio: **${s('bounce')}%**`,
      traffic_none: `Aún no hay datos de tráfico medidos para **${s('site')}**. Instala la etiqueta de seguimiento para empezar.`,
      keywords_header: `**Genuis Keyword — ${s('site')}**\n\n• Total seguidas: **${s('kw')}** · Top 10: **${s('top10')}** · Posiciones 11–20: **${s('strike')}**\n\n${s('list')}`,
      keywords_none: `Todavía no sigues palabras clave en **${s('site')}**.`,
      audit_header: `**Diagnóstico técnico — ${s('site')}**\n\n• Puntuación: **${s('score')}/100** · Velocidad: **${s('speed')} ms**\n• Críticos: **${s('crit')}** · Avisos: **${s('warn')}**\n\n${s('list')}`,
      audit_none: `Aún no se ha ejecutado ninguna auditoría en **${s('site')}**. ¿Quieres que lance la primera ahora?`,
      search_control_header: `**Genuis Search Control — ${s('site')}**\n\n• Páginas indexadas: **${s('indexed')}**\n• Sitemaps declarados: **${s('sitemaps')}**\n• Visitas de bots IA / buscadores: **${s('bots')}**`,
      pagespeed_header: `**Core Web Vitals & Velocidad — ${s('site')}**\n\n• Rendimiento: **${s('perf')}/100** · LCP: **${s('lcp')} ms** · CLS: **${s('cls')}** · TTFB: **${s('ttfb')} ms**`,
      pagespeed_none: `Aún no hay medición PageSpeed/Core Web Vitals registrada para **${s('site')}**. Lanza una auditoría de rendimiento desde Audit.`,
      geo_header: `**GEO & Citaciones IA — ${s('site')}**\n\n• Menciones IA detectadas: **${s('total')}** (positivas: **${s('pos')}**)`,
      content_header: `**Content Studio — ${s('site')}**\n\n• Borradores generados: **${s('count')}**\n${s('list')}`,
      ideas_header: `**Idea Intelligence — ${s('site')}**\n\n• Ideas evaluadas: **${s('count')}**`,
      backlinks_header: `**Netlinking & Backlinks — ${s('site')}**\n\n• Prospectos identificados: **${s('count')}**`,
      paid_services_header: `**Servicios Expertos y Misiones (${s('cur')})**\n\n${s('list')}`,
      pricing_header: `**Tu cuenta y precios (${s('cur')})**\n\n• Nivel / rol: **${s('role')}**\n• Plan activo: **${s('plan')}** · Sitios: **${s('sites')}/${s('limit')}**\n• Saldo de créditos: **${s('credits')} cr.**\n• Pagos: Mobile Money (FeexPay), tarjeta, cripto o transferencia.\n\n${s('catalog')}`,
      agency_header: `**Cartera Agencia — ${s('agency')}**\n\n• Clientes: **${s('clients')}** · Sitios: **${s('sites')}**\n• Presupuestos: **${s('quotes')}** · Facturas: **${s('invoices')}** (${s('unpaid')} pendientes)\n• Total cobrado: **${s('paid')}**`,
      competitors_header: `**Competidores — ${s('site')}**\n\n• Rivales seguidos: **${s('count')}**\n${s('list')}`,
      media_header: `**Medios B2 y Studio — ${s('site')}**\n\n• Archivos almacenados: **${s('count')}**\n• Imágenes sin texto alt: **${s('missingAlt')}**`,
      opps_header: `**Vigilancia semántica — ${s('site')}**\n\n• Oportunidades detectadas: **${s('count')}**\n• Canales sociales conectados: **${s('social')}**`,
      local_header: `**SEO Local — ${s('site')}**\n\n• Estableimientos registrados: **${s('branches')}** · Páginas locales: **${s('pages')}**`,
      diff_header: `**Diff Guard & Regresiones — ${s('site')}**\n\n• Cambios registrados: **${s('total')}** · Alertas de regresión: **${s('alerts')}**`,
      wp_header: `**Integraciones y WordPress — ${s('site')}**\n\n• Estado de seguimiento: \`${s('tracking')}\`\n• Descarga el plugin WordPress o copia tu script desde Integraciones.`,
      comparator_header: `**Comparador Multi-Fuentes — ${s('site')}**\n\n• Compara Genuis Analytics vs GA4 y Search Control vs Search Console / Bing / Yandex.`,
      confirm_yes_prompt: `Responde **sí** o pulsa el botón para confirmar.`,
      action_cancelled: `Acción cancelada.`,
      action_executed_site: `Sitio **${s('site')}** (${s('domain')}) creado correctamente.`,
      action_executed_audit: `Auditoría completada en **${s('site')}**: puntuación **${s('score')}/100**, **${s('crit')}** crítico(s), **${s('warn')}** aviso(s), velocidad **${s('speed')} ms**.`,
      action_executed_crawl: `Rastreo completado en **${s('site')}**: **${s('pages')}** página(s), **${s('orphans')}** huérfana(s), **${s('dups')}** título(s) duplicado(s).`,
      action_executed_keyword: `Palabra clave **« ${s('term')} »** añadida al seguimiento de **${s('site')}**.`,
      action_executed_recovery: `Escaneo Recovery finalizado en **${s('site')}**: **${s('status')}** (${s('delta')}%).`,
      action_executed_competitors: `Detección finalizada: **${s('count')}** competidor(es) seguido(s) para **${s('site')}**.`,
      action_executed_fixes: `**${s('gen')}** propuesta(s) generada(s) (**${s('total')}** en total en **${s('site')}**).`,
      action_executed_apply_fix: `Corrección **« ${s('title')} »** aplicada (rollback guardado). Nuevo score: **${s('score')}/100**.`,
      action_executed_tracking: `Seguimiento de **${s('site')}**: \`${s('tracking')}\` · **${s('events')}** evento(s) reciente(s) · **${s('rollups')}** día(s) en 7d.`,
      action_executed_switch: `Sitio activo cambiado a **${s('site')}**.`,
      action_executed_guide: `Guía visual lista en **${s('label')}**.`,
      action_executed_nav: `Abriendo **${s('label')}**.`,
      error_permission_denied: `Acción bloqueada: el permiso « ${s('perm')} » está desactivado en los ajustes del Copilot.`,
      error_role_forbidden: `Tu rol (${s('role')}) no permite ejecutar acciones de modificación.`,
      error_site_not_found: `Sitio no encontrado o acceso no autorizado.`,
      error_failed: `La acción falló: ${s('err')}`,
      briefing_no_site: `Aún no hay sitios registrados en tu espacio. Pega tu URL en el chat para preparar tu primera auditoría.`,
      briefing_summary: `Briefing para ${s('site')}: puntuación SEO ${s('score')} sobre 100, ${s('crit')} alerta(s) crítica(s), ${s('vis')} visitante(s) en 30 días y ${s('kw')} palabra(s) clave seguidas.`,
      portal_no_site: `Aún no hay ningún sitio vinculado a tu portal en **${s('agency')}**.`,
      portal_vendor_block: `Para cualquier consulta comercial o contractual, tu contacto dedicado sigue siendo **${s('agency')}**.`,
      portal_summary: `**Resumen en directo — ${s('site')}** (${s('agency')})\n\n• Score SEO: **${s('score')}/100** · Visitantes (30d): **${s('vis')}** · Top 10: **${s('top10')}**/${s('kw')}`,
      portal_keywords: `**Palabras clave — ${s('site')}**: **${s('kw')}** seguidas (**${s('top10')}** en Top 10).`,
      portal_audit: `**Auditoría — ${s('site')}**: puntuación **${s('score')}/100**, **${s('crit')}** crítico(s).`,
      portal_traffic: `**Tráfico (30d) — ${s('site')}**: **${s('vis')}** visitante(s) medido(s).`,
      portal_module_disabled: `Esta sección (**${s('module')}**) no está activada en tu portal. Consulta con **${s('agency')}** para habilitarla.`,
      confirm_tracking: `¿Confirmas verificar en directo la etiqueta de seguimiento en **${s('site')}**?`,
      nav_open: `Abrir ${s('label')}`,
    },
    de: {
      no_site: `Es ist noch keine Website in deinem Bereich hinterlegt, daher erfinde ich keine Daten.\n\nFüge deine URL ein (z. B. \`https://deine-seite.de\`) und schreibe **"Audit starten"**.`,
      confirm_audit: `Bestätigst du den Start eines **Live-SEO-Audits** für **${s('site')}** (${s('domain')})?`,
      confirm_crawl: `Bestätigst du einen **Multi-Page-Crawl** (bis zu 8 URLs) für **${s('domain')}**?`,
      confirm_add_site: `Möchtest du **${s('domain')}** (${s('url')}) zu deinem Bereich hinzufügen?`,
      confirm_add_keyword: `Möchtest du das Keyword **„${s('term')}“** für **${s('site')}** verfolgen?`,
      confirm_recovery: `Soll ich einen **Recovery-Scan** für **${s('site')}** starten?`,
      confirm_competitors: `Soll ich automatisch **Wettbewerber** für **${s('site')}** erkennen?`,
      confirm_fixes_gen: `Soll ich **sichere Korrekturvorschläge** für erkannte Probleme auf **${s('site')}** erstellen?`,
      confirm_fix: `Möchtest du den Fix **„${s('title')}“** auf **${s('site')}** anwenden (mit Rollback)?`,
      confirm_guide: `Ich kann dich mit interaktiven Pfeilen durch **${s('label')}** führen. Starten?`,
      confirm_site_switch: `Möchtest du zur Website **${s('site')}** (${s('domain')}) wechseln?`,
      summary_header: `**Live-Übersicht — ${s('site')}** (${s('domain')})\n\n• SEO-Score: **${s('score')}/100** · Kritische Fehler: **${s('crit')}**\n• Besucher (30T): **${s('vis')}**\n• Keywords: **${s('kw')}** (${s('top10')} in Top 10)\n• Offene Vorfälle: **${s('inc')}** · Offene Fixes: **${s('fix')}**`,
      traffic_header: `**Genuis Analytics — ${s('site')}**\n\n• Besucher (30T): **${s('vis')}** (${s('pv')} Seitenaufrufe)\n• 7T-Trend: **${s('delta')}**\n• Conversions: **${s('conv')}** · Absprungrate: **${s('bounce')}%**`,
      traffic_none: `Für **${s('site')}** liegen noch keine gemessenen Traffic-Daten vor. Installiere das Tracking-Tag.`,
      keywords_header: `**Genuis Keyword — ${s('site')}**\n\n• Verfolgt: **${s('kw')}** · Top 10: **${s('top10')}** · Plätze 11–20: **${s('strike')}**\n\n${s('list')}`,
      keywords_none: `Für **${s('site')}** sind noch keine Keywords hinterlegt.`,
      audit_header: `**Technischer Bericht — ${s('site')}**\n\n• Score: **${s('score')}/100** · Ladezeit: **${s('speed')} ms**\n• Kritisch: **${s('crit')}** · Warnungen: **${s('warn')}**\n\n${s('list')}`,
      audit_none: `Für **${s('site')}** wurde noch kein Audit durchgeführt. Soll ich jetzt das erste starten?`,
      search_control_header: `**Genuis Search Control — ${s('site')}**\n\n• Indexierte Seiten: **${s('indexed')}**\n• Sitemaps: **${s('sitemaps')}** · Bot-Zugriffe: **${s('bots')}**`,
      pagespeed_header: `**Core Web Vitals & Speed — ${s('site')}**\n\n• Leistung: **${s('perf')}/100** · LCP: **${s('lcp')} ms** · CLS: **${s('cls')}** · TTFB: **${s('ttfb')} ms**`,
      pagespeed_none: `Noch keine Core Web Vitals für **${s('site')}** gemessen. Starte ein Performance-Audit unter Audit.`,
      geo_header: `**GEO & KI-Erwähnungen — ${s('site')}**\n\n• Erfasste KI-Zitate: **${s('total')}** (positiv: **${s('pos')}**)`,
      content_header: `**Content Studio — ${s('site')}**\n\n• Entwürfe: **${s('count')}**\n${s('list')}`,
      ideas_header: `**Idea Intelligence — ${s('site')}**\n\n• Analysierte Ideen: **${s('count')}**`,
      backlinks_header: `**Backlinks & Netlinking — ${s('site')}**\n\n• Gefundene Prospects: **${s('count')}**`,
      paid_services_header: `**Experten-Services (${s('cur')})**\n\n${s('list')}`,
      pricing_header: `**Dein Konto & Preise (${s('cur')})**\n\n• Stufe / Rolle: **${s('role')}**\n• Aktiver Plan: **${s('plan')}** · Seiten: **${s('sites')}/${s('limit')}**\n• Credit-Guthaben: **${s('credits')} cr.**\n• Zahlung: Mobile Money (FeexPay), Karte, Krypto oder Überweisung.\n\n${s('catalog')}`,
      agency_header: `**Agentur-Portfolio — ${s('agency')}**\n\n• Kunden: **${s('clients')}** · Websites: **${s('sites')}**\n• Angebote: **${s('quotes')}** · Rechnungen: **${s('invoices')}** (${s('unpaid')} offen)\n• Bezahlt: **${s('paid')}**`,
      competitors_header: `**Wettbewerber — ${s('site')}**\n\n• Verfolgte Rivalen: **${s('count')}**\n${s('list')}`,
      media_header: `**B2 Medien & Studio — ${s('site')}**\n\n• Gespeicherte Dateien: **${s('count')}**\n• Bilder ohne Alt-Text: **${s('missingAlt')}**`,
      opps_header: `**Semantische Überwachung — ${s('site')}**\n\n• Erkannte Chancen: **${s('count')}**\n• Sociale Kanäle: **${s('social')}**`,
      local_header: `**Lokales SEO — ${s('site')}**\n\n• Standorte: **${s('branches')}** · Lokale Seiten: **${s('pages')}**`,
      diff_header: `**Diff Guard & Regressionen — ${s('site')}**\n\n• Änderungen: **${s('total')}** · Regressionswarnungen: **${s('alerts')}**`,
      wp_header: `**Integrationen & WordPress — ${s('site')}**\n\n• Tracking-Status: \`${s('tracking')}\`\n• Du kannst das WordPress-Plugin unter Integrationen laden.`,
      comparator_header: `**Multi-Quellen-Vergleich — ${s('site')}**\n\n• Vergleiche Genuis Analytics mit GA4 sowie Search Control mit Search Console / Bing / Yandex.`,
      confirm_yes_prompt: `Antworte mit **ja** oder klicke zum Bestätigen.`,
      action_cancelled: `Aktion abgebrochen.`,
      action_executed_site: `Website **${s('site')}** (${s('domain')}) erfolgreich erstellt.`,
      action_executed_audit: `Audit für **${s('site')}** fertig: Score **${s('score')}/100**, **${s('crit')}** kritisch, **${s('warn')}** Warnungen, **${s('speed')} ms**.`,
      action_executed_crawl: `Crawl für **${s('site')}** fertig: **${s('pages')}** Seiten, **${s('orphans')}** verwaist, **${s('dups')}** doppelte Titel.`,
      action_executed_keyword: `Keyword **„${s('term')}“** zu **${s('site')}** hinzugefügt.`,
      action_executed_recovery: `Recovery-Scan für **${s('site')}** abgeschlossen: **${s('status')}** (${s('delta')}%).`,
      action_executed_competitors: `**${s('count')}** Wettbewerber für **${s('site')}** werden jetzt verfolgt.`,
      action_executed_fixes: `**${s('gen')}** Korrekturvorschläge erstellt (**${s('total')}** gesamt auf **${s('site')}**).`,
      action_executed_apply_fix: `Fix **„${s('title')}“** angewendet (Rollback aktiv). Neuer Score: **${s('score')}/100**.`,
      action_executed_tracking: `Tracking für **${s('site')}**: \`${s('tracking')}\` · **${s('events')}** aktuelle Events · **${s('rollups')}** Tage in 7T.`,
      action_executed_switch: `Aktive Website gewechselt zu **${s('site')}**.`,
      action_executed_guide: `Visuelle Führung bereit in **${s('label')}**.`,
      action_executed_nav: `Öffne **${s('label')}**.`,
      error_permission_denied: `Aktion blockiert: Berechtigung „${s('perm')}“ ist in den Copilot-Einstellungen deaktiviert.`,
      error_role_forbidden: `Deine Rolle (${s('role')}) darf keine Änderungen ausführen.`,
      error_site_not_found: `Website nicht gefunden oder Zugriff nicht erlaubt.`,
      error_failed: `Aktion fehlgeschlagen: ${s('err')}`,
      briefing_no_site: `Noch keine Website hinterlegt. Füge deine URL in den Chat ein, um dein erstes Audit zu starten.`,
      briefing_summary: `Briefing für ${s('site')}: SEO-Score ${s('score')} von 100, ${s('crit')} kritische Fehler, ${s('vis')} Besucher in 30 Tagen und ${s('kw')} Keywords.`,
      portal_no_site: `Noch keine Website mit deinem Portal bei **${s('agency')}** verknüpft.`,
      portal_vendor_block: `Für geschäftliche Fragen ist weiterhin **${s('agency')}** dein Ansprechpartner.`,
      portal_summary: `**Live-Übersicht — ${s('site')}** (${s('agency')})\n\n• SEO-Score: **${s('score')}/100** · Besucher (30T): **${s('vis')}** · Top 10: **${s('top10')}**/${s('kw')}`,
      portal_keywords: `**Keywords — ${s('site')}**: **${s('kw')}** verfolgt (**${s('top10')}** in Top 10).`,
      portal_audit: `**Audit — ${s('site')}**: Score **${s('score')}/100**, **${s('crit')}** kritisch.`,
      portal_traffic: `**Traffic (30T) — ${s('site')}**: **${s('vis')}** Besucher gemessen.`,
      portal_module_disabled: `Dieser Bereich (**${s('module')}**) ist in deinem Portal nicht aktiviert. Kontaktiere **${s('agency')}** für den Zugriff.`,
      confirm_tracking: `Soll ich das Tracking-Tag für **${s('site')}** jetzt live prüfen?`,
      nav_open: `${s('label')} öffnen`,
    },
    pt: {
      no_site: `Ainda não há nenhum site cadastrado no seu espaço, então não invento dados.\n\nCole sua URL (ex. \`https://seu-site.com\`) e digite **"auditar"**.`,
      confirm_audit: `Confirma iniciar uma **auditoria SEO ao vivo** em **${s('site')}** (${s('domain')})?`,
      confirm_crawl: `Confirma um **crawl multipágina** (até 8 URLs) em **${s('domain')}**?`,
      confirm_add_site: `Confirma adicionar **${s('domain')}** (${s('url')}) ao seu espaço?`,
      confirm_add_keyword: `Confirma adicionar a palavra-chave **« ${s('term')} »** em **${s('site')}**?`,
      confirm_recovery: `Confirma executar uma **análise Recovery** em **${s('site')}**?`,
      confirm_competitors: `Confirma detectar **concorrentes** automaticamente para **${s('site')}**?`,
      confirm_fixes_gen: `Confirma gerar **sugestões de correção seguras** para os erros de **${s('site')}**?`,
      confirm_fix: `Confirma aplicar a correção **« ${s('title')} »** em **${s('site')}** (com rollback)?`,
      confirm_guide: `Posso guiar você com setas interativas em **${s('label')}**. Começamos?`,
      confirm_site_switch: `Confirma mudar o site ativo para **${s('site')}** (${s('domain')})?`,
      summary_header: `**Resumo ao vivo — ${s('site')}** (${s('domain')})\n\n• Pontuação SEO: **${s('score')}/100** · Alertas críticos: **${s('crit')}**\n• Visitantes (30d): **${s('vis')}**\n• Palavras-chave: **${s('kw')}** (${s('top10')} no Top 10)\n• Incidentes abertos: **${s('inc')}** · Correções pendentes: **${s('fix')}**`,
      traffic_header: `**Genuis Analytics — ${s('site')}**\n\n• Visitantes únicos (30d): **${s('vis')}** (${s('pv')} visualizações)\n• Tendência 7d: **${s('delta')}**\n• Conversões: **${s('conv')}** · Rejeição média: **${s('bounce')}%**`,
      traffic_none: `Ainda não há dados de tráfego medidos para **${s('site')}**.`,
      keywords_header: `**Genuis Keyword — ${s('site')}**\n\n• Total: **${s('kw')}** · Top 10: **${s('top10')}** · Posições 11–20: **${s('strike')}**\n\n${s('list')}`,
      keywords_none: `Nenhuma palavra-chave monitorada em **${s('site')}** ainda.`,
      audit_header: `**Diagnóstico técnico — ${s('site')}**\n\n• Pontuação: **${s('score')}/100** · Velocidade: **${s('speed')} ms**\n• Críticos: **${s('crit')}** · Alertas: **${s('warn')}**\n\n${s('list')}`,
      audit_none: `Nenhuma auditoria foi executada em **${s('site')}** ainda. Quer iniciar a primeira agora?`,
      search_control_header: `**Genuis Search Control — ${s('site')}**\n\n• Páginas indexadas: **${s('indexed')}**\n• Sitemaps: **${s('sitemaps')}** · Bots: **${s('bots')}**`,
      pagespeed_header: `**Core Web Vitals & Velocidade — ${s('site')}**\n\n• Performance: **${s('perf')}/100** · LCP: **${s('lcp')} ms** · CLS: **${s('cls')}** · TTFB: **${s('ttfb')} ms**`,
      pagespeed_none: `Ainda não há medição PageSpeed para **${s('site')}**. Execute um teste na aba Auditoria.`,
      geo_header: `**GEO e Citações IA — ${s('site')}**\n\n• Menções IA: **${s('total')}** (positivas: **${s('pos')}**)`,
      content_header: `**Content Studio — ${s('site')}**\n\n• Rascunhos gerados: **${s('count')}**\n${s('list')}`,
      ideas_header: `**Idea Intelligence — ${s('site')}**\n\n• Ideias analisadas: **${s('count')}**`,
      backlinks_header: `**Backlinks — ${s('site')}**\n\n• Prospects identificados: **${s('count')}**`,
      paid_services_header: `**Serviços Especializados (${s('cur')})**\n\n${s('list')}`,
      pricing_header: `**Sua conta e preços (${s('cur')})**\n\n• Nível / função: **${s('role')}**\n• Plano ativo: **${s('plan')}** · Sites: **${s('sites')}/${s('limit')}**\n• Saldo de créditos: **${s('credits')} cr.**\n• Pagamentos: Mobile Money (FeexPay), cartão, cripto ou transferência.\n\n${s('catalog')}`,
      agency_header: `**Portfólio Agência — ${s('agency')}**\n\n• Clientes: **${s('clients')}** · Sites: **${s('sites')}**\n• Orçamentos: **${s('quotes')}** · Faturas: **${s('invoices')}** (${s('unpaid')} pendentes)\n• Total recebido: **${s('paid')}**`,
      competitors_header: `**Concorrentes — ${s('site')}**\n\n• Rivais seguidos: **${s('count')}**\n${s('list')}`,
      media_header: `**Mídia B2 e Studio — ${s('site')}**\n\n• Arquivos armazenados: **${s('count')}**\n• Imagens sem alt: **${s('missingAlt')}**`,
      opps_header: `**Monitoramento semântico — ${s('site')}**\n\n• Oportunidades: **${s('count')}**\n• Canais sociais: **${s('social')}**`,
      local_header: `**SEO Local — ${s('site')}**\n\n• Unidades: **${s('branches')}** · Páginas locais: **${s('pages')}**`,
      diff_header: `**Diff Guard — ${s('site')}**\n\n• Alterações: **${s('total')}** · Alertas: **${s('alerts')}**`,
      wp_header: `**Integrações e WordPress — ${s('site')}**\n\n• Status de rastreamento: \`${s('tracking')}\``,
      comparator_header: `**Comparador Multifontes — ${s('site')}**\n\n• Compare Genuis Analytics com GA4 e Search Control com Search Console / Bing / Yandex.`,
      confirm_yes_prompt: `Responda **sim** ou clique para confirmar.`,
      action_cancelled: `Ação cancelada.`,
      action_executed_site: `Site **${s('site')}** (${s('domain')}) criado com sucesso.`,
      action_executed_audit: `Auditoria concluída em **${s('site')}**: score **${s('score')}/100**, **${s('crit')}** crítico(s), **${s('warn')}** alerta(s), **${s('speed')} ms**.`,
      action_executed_crawl: `Crawl concluído em **${s('site')}**: **${s('pages')}** páginas, **${s('orphans')}** órfãs, **${s('dups')}** títulos duplicados.`,
      action_executed_keyword: `Palavra-chave **« ${s('term')} »** adicionada em **${s('site')}**.`,
      action_executed_recovery: `Scan Recovery concluído em **${s('site')}**: **${s('status')}** (${s('delta')}%).`,
      action_executed_competitors: `**${s('count')}** concorrente(s) monitorado(s) para **${s('site')}**.`,
      action_executed_fixes: `**${s('gen')}** proposta(s) gerada(s) (**${s('total')}** no total em **${s('site')}**).`,
      action_executed_apply_fix: `Correção **« ${s('title')} »** aplicada (rollback salvo). Novo score: **${s('score')}/100**.`,
      action_executed_tracking: `Rastreamento de **${s('site')}**: \`${s('tracking')}\` · **${s('events')}** evento(s) · **${s('rollups')}** dias.`,
      action_executed_switch: `Site ativo alterado para **${s('site')}**.`,
      action_executed_guide: `Guia visual pronto em **${s('label')}**.`,
      action_executed_nav: `Abrindo **${s('label')}**.`,
      error_permission_denied: `Ação bloqueada: a permissão « ${s('perm')} » está desativada no Copilot.`,
      error_role_forbidden: `Sua função (${s('role')}) não permite executar alterações.`,
      error_site_not_found: `Site não encontrado ou acesso não autorizado.`,
      error_failed: `Falha na ação: ${s('err')}`,
      briefing_no_site: `Nenhum site cadastrado ainda. Cole sua URL no chat para preparar sua primeira auditoria.`,
      briefing_summary: `Resumo de ${s('site')}: pontuação SEO ${s('score')} de 100, ${s('crit')} alerta(s) crítico(s), ${s('vis')} visitante(s) em 30 dias e ${s('kw')} palavras-chave.`,
      portal_no_site: `Nenhum site vinculado ao seu portal em **${s('agency')}** ainda.`,
      portal_vendor_block: `Para questões comerciais, fale diretamente com **${s('agency')}**.`,
      portal_summary: `**Resumo ao vivo — ${s('site')}** (${s('agency')})\n\n• Score SEO: **${s('score')}/100** · Visitantes (30d): **${s('vis')}** · Top 10: **${s('top10')}**/${s('kw')}`,
      portal_keywords: `**Palavras-chave — ${s('site')}**: **${s('kw')}** (**${s('top10')}** no Top 10).`,
      portal_audit: `**Auditoria — ${s('site')}**: score **${s('score')}/100**, **${s('crit')}** crítico(s).`,
      portal_traffic: `**Tráfego (30d) — ${s('site')}**: **${s('vis')}** visitante(s).`,
      portal_module_disabled: `Esta seção (**${s('module')}**) não está ativada no seu portal. Fale com **${s('agency')}** para liberar o acesso.`,
      confirm_tracking: `Confirma verificar ao vivo a tag de rastreamento em **${s('site')}**?`,
      nav_open: `Abrir ${s('label')}`,
    },
    it: {
      no_site: `Non c'è ancora nessun sito registrato nel tuo spazio.\n\nIncolla il tuo link (es. \`https://tuo-sito.it\`) e scrivi **"audit"**.`,
      confirm_audit: `Confermi l'avvio di un **audit SEO dal vivo** per **${s('site')}** (${s('domain')})?`,
      confirm_crawl: `Confermi una **scansione multipagina** (fino a 8 URL) su **${s('domain')}**?`,
      confirm_add_site: `Confermi di aggiungere **${s('domain')}** (${s('url')}) al tuo spazio?`,
      confirm_add_keyword: `Confermi di aggiungere la parola chiave **« ${s('term')} »** su **${s('site')}**?`,
      confirm_recovery: `Confermi una **scansione Recovery** su **${s('site')}**?`,
      confirm_competitors: `Confermi il rilevamento automatico dei **concorrenti** per **${s('site')}**?`,
      confirm_fixes_gen: `Confermi di generare **proposte di correzione sicure** per gli errori di **${s('site')}**?`,
      confirm_fix: `Confermi di applicare la correzione **« ${s('title')} »** su **${s('site')}** (con rollback)?`,
      confirm_guide: `Posso guidarti passo passo con frecce in **${s('label')}**. Iniziamo?`,
      confirm_site_switch: `Confermi il passaggio al sito **${s('site')}** (${s('domain')})?`,
      summary_header: `**Riepilogo live — ${s('site')}** (${s('domain')})\n\n• Punteggio SEO: **${s('score')}/100** · Critici: **${s('crit')}**\n• Visitatori (30g): **${s('vis')}**\n• Parole chiave: **${s('kw')}** (${s('top10')} in Top 10)\n• Incidenti: **${s('inc')}** · Correzioni: **${s('fix')}**`,
      traffic_header: `**Genuis Analytics — ${s('site')}**\n\n• Visitatori (30g): **${s('vis')}** (${s('pv')} pagine viste)\n• Trend 7g: **${s('delta')}**\n• Conversioni: **${s('conv')}** · Rimbalzo: **${s('bounce')}%**`,
      traffic_none: `Nessun dato di traffico misurato per **${s('site')}** ancora.`,
      keywords_header: `**Genuis Keyword — ${s('site')}**\n\n• Monitorate: **${s('kw')}** · Top 10: **${s('top10')}** · 11–20: **${s('strike')}**\n\n${s('list')}`,
      keywords_none: `Nessuna parola chiave monitorata per **${s('site')}**.`,
      audit_header: `**Diagnosi tecnica — ${s('site')}**\n\n• Punteggio: **${s('score')}/100** · Velocità: **${s('speed')} ms**\n• Critici: **${s('crit')}** · Avvisi: **${s('warn')}**\n\n${s('list')}`,
      audit_none: `Nessun audit eseguito su **${s('site')}**. Vuoi avviare il primo?`,
      search_control_header: `**Genuis Search Control — ${s('site')}**\n\n• Pagine indicizzate: **${s('indexed')}**\n• Sitemaps: **${s('sitemaps')}** · Visite bot: **${s('bots')}**`,
      pagespeed_header: `**Core Web Vitals & Velocità — ${s('site')}**\n\n• Performance: **${s('perf')}/100** · LCP: **${s('lcp')} ms** · CLS: **${s('cls')}** · TTFB: **${s('ttfb')} ms**`,
      pagespeed_none: `Nessuna misurazione PageSpeed ancora registrata per **${s('site')}**. Avvia un test da Audit.`,
      geo_header: `**GEO & Citazioni IA — ${s('site')}**\n\n• Menzioni IA rilevate: **${s('total')}** (positive: **${s('pos')}**)`,
      content_header: `**Content Studio — ${s('site')}**\n\n• Bozze create: **${s('count')}**\n${s('list')}`,
      ideas_header: `**Idea Intelligence — ${s('site')}**\n\n• Idee analizzate: **${s('count')}**`,
      backlinks_header: `**Backlink — ${s('site')}**\n\n• Prospect individuati: **${s('count')}**`,
      paid_services_header: `**Servizi Esperti (${s('cur')})**\n\n${s('list')}`,
      pricing_header: `**Il tuo account e prezzi (${s('cur')})**\n\n• Livello / ruolo: **${s('role')}**\n• Piano attivo: **${s('plan')}** · Siti: **${s('sites')}/${s('limit')}**\n• Saldo crediti: **${s('credits')} cr.**\n• Pagamenti: Mobile Money (FeexPay), carta, crypto o bonifico.\n\n${s('catalog')}`,
      agency_header: `**Portafoglio Agenzia — ${s('agency')}**\n\n• Clienti: **${s('clients')}** · Siti: **${s('sites')}**\n• Preventivi: **${s('quotes')}** · Fatture: **${s('invoices')}** (${s('unpaid')} in attesa)\n• Incassato: **${s('paid')}**`,
      competitors_header: `**Concorrenti — ${s('site')}**\n\n• Rivali seguiti: **${s('count')}**\n${s('list')}`,
      media_header: `**Media B2 e Studio — ${s('site')}**\n\n• File salvati: **${s('count')}**\n• Immagini senza alt: **${s('missingAlt')}**`,
      opps_header: `**Monitoraggio semantico — ${s('site')}**\n\n• Opportunità: **${s('count')}**\n• Canali social: **${s('social')}**`,
      local_header: `**SEO Locale — ${s('site')}**\n\n• Sedi: **${s('branches')}** · Pagine locali: **${s('pages')}**`,
      diff_header: `**Diff Guard — ${s('site')}**\n\n• Modifiche: **${s('total')}** · Allarmi: **${s('alerts')}**`,
      wp_header: `**Integrazioni e WordPress — ${s('site')}**\n\n• Stato tracciamento: \`${s('tracking')}\``,
      comparator_header: `**Comparatore Multi-Sorgente — ${s('site')}**\n\n• Confronta Genuis Analytics con GA4 e Search Control con Search Console / Bing / Yandex.`,
      confirm_yes_prompt: `Rispondi **sì** o clicca per confermare.`,
      action_cancelled: `Azione annullata.`,
      action_executed_site: `Sito **${s('site')}** (${s('domain')}) creato con successo.`,
      action_executed_audit: `Audit completato per **${s('site')}**: score **${s('score')}/100**, **${s('crit')}** critici, **${s('warn')}** avvisi, **${s('speed')} ms**.`,
      action_executed_crawl: `Scansione completata per **${s('site')}**: **${s('pages')}** pagine, **${s('orphans')}** orfane, **${s('dups')}** titoli duplicati.`,
      action_executed_keyword: `Parola chiave **« ${s('term')} »** aggiunta su **${s('site')}**.`,
      action_executed_recovery: `Scansione Recovery su **${s('site')}**: **${s('status')}** (${s('delta')}%).`,
      action_executed_competitors: `**${s('count')}** concorrenti monitorati per **${s('site')}**.`,
      action_executed_fixes: `**${s('gen')}** proposte generate (**${s('total')}** totali su **${s('site')}**).`,
      action_executed_apply_fix: `Correzione **« ${s('title')} »** applicata (rollback salvato). Nuovo score: **${s('score')}/100**.`,
      action_executed_tracking: `Tracciamento **${s('site')}**: \`${s('tracking')}\` · **${s('events')}** eventi · **${s('rollups')}** giorni.`,
      action_executed_switch: `Sito attivo cambiato in **${s('site')}**.`,
      action_executed_guide: `Guida visiva pronta in **${s('label')}**.`,
      action_executed_nav: `Apertura di **${s('label')}**.`,
      error_permission_denied: `Azione bloccata: il permesso « ${s('perm')} » è disattivato nelle impostazioni Copilot.`,
      error_role_forbidden: `Il tuo ruolo (${s('role')}) non consente azioni di modifica.`,
      error_site_not_found: `Sito non trovato o accesso non autorizzato.`,
      error_failed: `Azione non riuscita: ${s('err')}`,
      briefing_no_site: `Nessun sito registrato. Incolla la tua URL in chat per iniziare.`,
      briefing_summary: `Briefing per ${s('site')}: punteggio SEO ${s('score')} su 100, ${s('crit')} critici, ${s('vis')} visitatori in 30 giorni e ${s('kw')} parole chiave.`,
      portal_no_site: `Nessun sito collegato al tuo portale presso **${s('agency')}**.`,
      portal_vendor_block: `Per domande commerciali contatta direttamente **${s('agency')}**.`,
      portal_summary: `**Riepilogo live — ${s('site')}** (${s('agency')})\n\n• Score SEO: **${s('score')}/100** · Visitatori (30g): **${s('vis')}** · Top 10: **${s('top10')}**/${s('kw')}`,
      portal_keywords: `**Parole chiave — ${s('site')}**: **${s('kw')}** (**${s('top10')}** in Top 10).`,
      portal_audit: `**Audit — ${s('site')}**: score **${s('score')}/100**, **${s('crit')}** critici.`,
      portal_traffic: `**Traffico (30g) — ${s('site')}**: **${s('vis')}** visitatori.`,
      portal_module_disabled: `Questa sezione (**${s('module')}**) non è abilitata sul tuo portale. Contatta **${s('agency')}** per attivarla.`,
      confirm_tracking: `Confermi la verifica dal vivo del tag di tracciamento su **${s('site')}**?`,
      nav_open: `Apri ${s('label')}`,
    },
    ar: {
      no_site: `لا يوجد أي موقع مسجل في مساحتك بعد، لذلك لا أختلق أي أرقام.\n\nالصق رابط موقعك (مثال: \`https://example.com\`) واكتب **"تدقيق"**.`,
      confirm_audit: `هل تؤكد بدء **تدقيق SEO مباشر** للموقع **${s('site')}** (${s('domain')})؟`,
      confirm_crawl: `هل تؤكد **فحص متعدد الصفحات** (حتى 8 روابط) للموقع **${s('domain')}**؟`,
      confirm_add_site: `هل تؤكد إضافة الموقع **${s('domain')}** (${s('url')}) إلى مساحتك؟`,
      confirm_add_keyword: `هل تؤكد إضافة الكلمة المفتاحية **« ${s('term')} »** للموقع **${s('site')}**؟`,
      confirm_recovery: `هل تؤكد تشغيل **فحص Recovery** للموقع **${s('site')}**؟`,
      confirm_competitors: `هل تؤكد اكتشاف **المنافسين** تلقائياً للموقع **${s('site')}**؟`,
      confirm_fixes_gen: `هل تؤكد إنشاء **مقترحات إصلاح آمنة** للأخطاء المكتشفة في **${s('site')}**؟`,
      confirm_fix: `هل تؤكد تطبيق الإصلاح **« ${s('title')} »** على **${s('site')}** (مع حفظ التراجع)؟`,
      confirm_guide: `يمكنني إرشادك بالأسهم التفاعلية في **${s('label')}**. هل نبدأ؟`,
      confirm_site_switch: `هل تؤكد التبديل إلى الموقع **${s('site')}** (${s('domain')})؟`,
      summary_header: `**ملخص مباشر — ${s('site')}** (${s('domain')})\n\n• نتيجة SEO: **${s('score')}/100** · أخطاء حرجة: **${s('crit')}**\n• الزوار (30 يوماً): **${s('vis')}**\n• الكلمات المفتاحية: **${s('kw')}** (${s('top10')} في أول 10)\n• حوادث مفتوحة: **${s('inc')}** · إصلاحات منتظرة: **${s('fix')}**`,
      traffic_header: `**Genuis Analytics — ${s('site')}**\n\n• الزوار (30 يوماً): **${s('vis')}** (${s('pv')} مشاهدة)\n• تغير 7 أيام: **${s('delta')}**\n• التحويلات: **${s('conv')}** · الارتداد: **${s('bounce')}%**`,
      traffic_none: `لا توجد بيانات زيارات مقاسة للموقع **${s('site')}** بعد.`,
      keywords_header: `**Genuis Keyword — ${s('site')}**\n\n• الإجمالي: **${s('kw')}** · أول 10: **${s('top10')}** · 11–20: **${s('strike')}**\n\n${s('list')}`,
      keywords_none: `لا توجد كلمات مفتاحية متابعة للموقع **${s('site')}** بعد.`,
      audit_header: `**التشخيص التقني — ${s('site')}**\n\n• النتيجة: **${s('score')}/100** · السرعة: **${s('speed')} ms**\n• حرجة: **${s('crit')}** · تحذيرات: **${s('warn')}**\n\n${s('list')}`,
      audit_none: `لم يتم تنفيذ أي تدقيق على **${s('site')}** بعد. هل أبدأ الأول الآن؟`,
      search_control_header: `**Genuis Search Control — ${s('site')}**\n\n• الصفحات المفهرسة: **${s('indexed')}**\n• خرائط الموقع: **${s('sitemaps')}** · زيارات الروبوتات: **${s('bots')}**`,
      pagespeed_header: `**مؤشرات الأداء والسرعة — ${s('site')}**\n\n• الأداء: **${s('perf')}/100** · LCP: **${s('lcp')} ms** · CLS: **${s('cls')}** · TTFB: **${s('ttfb')} ms**`,
      pagespeed_none: `لا توجد قياسات سرعة مسجلة للموقع **${s('site')}** بعد.`,
      geo_header: `**الظهور في الذكاء الاصطناعي (GEO) — ${s('site')}**\n\n• الإشارات المكتشفة: **${s('total')}** (إيجابية: **${s('pos')}**)`,
      content_header: `**استوديو المحتوى — ${s('site')}**\n\n• المسودات المنشأة: **${s('count')}**\n${s('list')}`,
      ideas_header: `**تحليل الأفكار — ${s('site')}**\n\n• الأفكار المقيمة: **${s('count')}**`,
      backlinks_header: `**الروابط الخلفية — ${s('site')}**\n\n• الفرص المتاحة: **${s('count')}**`,
      paid_services_header: `**خدمات الخبراء (${s('cur')})**\n\n${s('list')}`,
      pricing_header: `**حسابك والأسعار (${s('cur')})**\n\n• المستوى / الصلاحية: **${s('role')}**\n• الباقة النشطة: **${s('plan')}** · المواقع: **${s('sites')}/${s('limit')}**\n• رصيد النقاط: **${s('credits')} cr.**\n• الدفع: Mobile Money (FeexPay)، بطاقة، عملات رقمية أو تحويل بنكي.\n\n${s('catalog')}`,
      agency_header: `**محفظة الوكالة — ${s('agency')}**\n\n• العملاء: **${s('clients')}** · المواقع: **${s('sites')}**\n• عروض الأسعار: **${s('quotes')}** · الفواتير: **${s('invoices')}** (${s('unpaid')} معلقة)\n• المحصل: **${s('paid')}**`,
      competitors_header: `**المنافسون — ${s('site')}**\n\n• المنافسون المتابعون: **${s('count')}**\n${s('list')}`,
      media_header: `**وسائط B2 — ${s('site')}**\n\n• الملفات المخزنة: **${s('count')}**\n• صور بدون alt: **${s('missingAlt')}**`,
      opps_header: `**الفرص الدلالية — ${s('site')}**\n\n• الفرص: **${s('count')}**\n• القنوات الاجتماعية: **${s('social')}**`,
      local_header: `**SEO المحلي — ${s('site')}**\n\n• الفروع: **${s('branches')}** · الصفحات المحلية: **${s('pages')}**`,
      diff_header: `**حماية Diff والتراجعات — ${s('site')}**\n\n• التغييرات: **${s('total')}** · التنبيهات: **${s('alerts')}**`,
      wp_header: `**التكاملات و WordPress — ${s('site')}**\n\n• حالة التتبع: \`${s('tracking')}\``,
      comparator_header: `**المقارن متعدد المصادر — ${s('site')}**\n\n• قارن بين Genuis Analytics و GA4 وكذلك Search Control مع محركات البحث.`,
      confirm_yes_prompt: `اكتب **نعم** أو اضغط زر التأكيد.`,
      action_cancelled: `تم إلغاء الإجراء.`,
      action_executed_site: `تم إنشاء الموقع **${s('site')}** (${s('domain')}) بنجاح.`,
      action_executed_audit: `اكتمل تدقيق **${s('site')}**: النتيجة **${s('score')}/100**، **${s('crit')}** حرجة، **${s('warn')}** تحذيرات، السرعة **${s('speed')} ms**.`,
      action_executed_crawl: `اكتمل فحص **${s('site')}**: **${s('pages')}** صفحات، **${s('orphans')}** يتيمة، **${s('dups')}** عناوين مكررة.`,
      action_executed_keyword: `تمت إضافة الكلمة المفتاحية **« ${s('term')} »** إلى **${s('site')}**.`,
      action_executed_recovery: `اكتمل فحص Recovery للموقع **${s('site')}**: **${s('status')}** (${s('delta')}%).`,
      action_executed_competitors: `يتم الآن متابعة **${s('count')}** منافس للموقع **${s('site')}**.`,
      action_executed_fixes: `تم توليد **${s('gen')}** مقترح إصلاح (**${s('total')}** إجمالاً على **${s('site')}**).`,
      action_executed_apply_fix: `تم تطبيق الإصلاح **« ${s('title')} »** (مع حفظ التراجع). النتيجة الجديدة: **${s('score')}/100**.`,
      action_executed_tracking: `تتبع **${s('site')}**: \`${s('tracking')}\` · **${s('events')}** أحداث · **${s('rollups')}** أيام.`,
      action_executed_switch: `تم التبديل إلى الموقع **${s('site')}**.`,
      action_executed_guide: `الدليل المرئي جاهز في **${s('label')}**.`,
      action_executed_nav: `جارٍ فتح **${s('label')}**.`,
      error_permission_denied: `تم حظر الإجراء: الإذن « ${s('perm')} » معطل في إعدادات Copilot.`,
      error_role_forbidden: `دورك الحالي (${s('role')}) لا يسمح بإجراء تعديلات.`,
      error_site_not_found: `الموقع غير موجود أو غير مصرح به.`,
      error_failed: `فشل الإجراء: ${s('err')}`,
      briefing_no_site: `لا يوجد موقع مسجل بعد. الصق رابط موقعك في المحادثة للبدء.`,
      briefing_summary: `ملخص ${s('site')}: نتيجة SEO هي ${s('score')} من 100، ${s('crit')} أخطاء حرجة، ${s('vis')} زائر خلال 30 يوماً و ${s('kw')} كلمة مفتاحية.`,
      portal_no_site: `لا يوجد موقع مرتبط ببوابتك لدى **${s('agency')}** بعد.`,
      portal_vendor_block: `لأي استفسار تجاري تواصل مباشرة مع **${s('agency')}**.`,
      portal_summary: `**ملخص مباشر — ${s('site')}** (${s('agency')})\n\n• نتيجة SEO: **${s('score')}/100** · الزوار (30ي): **${s('vis')}** · أول 10: **${s('top10')}**/${s('kw')}`,
      portal_keywords: `**الكلمات المفتاحية — ${s('site')}**: **${s('kw')}** (**${s('top10')}** في أول 10).`,
      portal_audit: `**التدقيق — ${s('site')}**: النتيجة **${s('score')}/100**، **${s('crit')}** حرجة.`,
      portal_traffic: `**الزيارات (30ي) — ${s('site')}**: **${s('vis')}** زائر.`,
      portal_module_disabled: `هذا القسم (**${s('module')}**) غير مفعل في بوابتك حالياً. تواصل مع **${s('agency')}** لتفعيله.`,
      confirm_tracking: `هل تؤكد فحص وسم التتبع مباشرة على الموقع **${s('site')}**؟`,
      nav_open: `فتح ${s('label')}`,
    },
    nl: {
      no_site: `Er is nog geen website toegevoegd, dus ik verzin geen gegevens.\n\nPlak je URL (bijv. \`https://jouw-site.nl\`) en typ **"audit"**.`,
      confirm_audit: `Bevestig je de start van een **live SEO-audit** voor **${s('site')}** (${s('domain')})?`,
      confirm_crawl: `Bevestig je een **multi-page crawl** (tot 8 URL's) voor **${s('domain')}**?`,
      confirm_add_site: `Bevestig je het toevoegen van **${s('domain')}** (${s('url')})?`,
      confirm_add_keyword: `Bevestig je het toevoegen van zoekwoord **« ${s('term')} »** op **${s('site')}**?`,
      confirm_recovery: `Wil je een **Recovery-scan** uitvoeren op **${s('site')}**?`,
      confirm_competitors: `Zal ik automatisch **concurrenten** detecteren voor **${s('site')}**?`,
      confirm_fixes_gen: `Wil je **veilige fix-voorstellen** genereren voor gedetecteerde fouten op **${s('site')}**?`,
      confirm_fix: `Bevestig je het toepassen van **« ${s('title')} »** op **${s('site')}** (met rollback)?`,
      confirm_guide: `Ik kan je stap voor stap begeleiden in **${s('label')}**. Starten?`,
      confirm_site_switch: `Wil je wisselen naar **${s('site')}** (${s('domain')})?`,
      summary_header: `**Live overzicht — ${s('site')}** (${s('domain')})\n\n• SEO-score: **${s('score')}/100** · Kritiek: **${s('crit')}**\n• Bezoekers (30d): **${s('vis')}**\n• Zoekwoorden: **${s('kw')}** (${s('top10')} in Top 10)\n• Incidenten: **${s('inc')}** · Fixes: **${s('fix')}**`,
      traffic_header: `**Genuis Analytics — ${s('site')}**\n\n• Bezoekers (30d): **${s('vis')}** (${s('pv')} paginaweergaven)\n• 7d-trend: **${s('delta')}**\n• Conversies: **${s('conv')}** · Bounce: **${s('bounce')}%**`,
      traffic_none: `Er zijn nog geen gemeten verkeersgegevens voor **${s('site')}**.`,
      keywords_header: `**Genuis Keyword — ${s('site')}**\n\n• Gevolgd: **${s('kw')}** · Top 10: **${s('top10')}** · 11–20: **${s('strike')}**\n\n${s('list')}`,
      keywords_none: `Nog geen zoekwoorden gevolgd voor **${s('site')}**.`,
      audit_header: `**Technische diagnose — ${s('site')}**\n\n• Score: **${s('score')}/100** · Snelheid: **${s('speed')} ms**\n• Kritiek: **${s('crit')}** · Waarschuwingen: **${s('warn')}**\n\n${s('list')}`,
      audit_none: `Er is nog geen audit uitgevoerd op **${s('site')}**. Zal ik de eerste starten?`,
      search_control_header: `**Genuis Search Control — ${s('site')}**\n\n• Geïndexeerde pagina's: **${s('indexed')}**\n• Sitemaps: **${s('sitemaps')}** · Bots: **${s('bots')}**`,
      pagespeed_header: `**Core Web Vitals & Snelheid — ${s('site')}**\n\n• Prestatie: **${s('perf')}/100** · LCP: **${s('lcp')} ms** · CLS: **${s('cls')}** · TTFB: **${s('ttfb')} ms**`,
      pagespeed_none: `Nog geen PageSpeed-meting geregistreerd voor **${s('site')}**.`,
      geo_header: `**GEO & AI-vermeldingen — ${s('site')}**\n\n• Gevonden vermeldingen: **${s('total')}** (positief: **${s('pos')}**)`,
      content_header: `**Content Studio — ${s('site')}**\n\n• Aantal concepten: **${s('count')}**\n${s('list')}`,
      ideas_header: `**Idea Intelligence — ${s('site')}**\n\n• Geanalyseerde ideeën: **${s('count')}**`,
      backlinks_header: `**Backlinks — ${s('site')}**\n\n• Gevonden prospects: **${s('count')}**`,
      paid_services_header: `**Expertdiensten (${s('cur')})**\n\n${s('list')}`,
      pricing_header: `**Jouw account & prijzen (${s('cur')})**\n\n• Niveau / rol: **${s('role')}**\n• Actief plan: **${s('plan')}** · Sites: **${s('sites')}/${s('limit')}**\n• Creditsaldo: **${s('credits')} cr.**\n• Betalingen: Mobile Money (FeexPay), kaart, crypto of overschrijving.\n\n${s('catalog')}`,
      agency_header: `**Agency-portfolio — ${s('agency')}**\n\n• Klanten: **${s('clients')}** · Sites: **${s('sites')}**\n• Offertes: **${s('quotes')}** · Facturen: **${s('invoices')}** (${s('unpaid')} open)\n• Betaald: **${s('paid')}**`,
      competitors_header: `**Concurrenten — ${s('site')}**\n\n• Gevolgde rivalen: **${s('count')}**\n${s('list')}`,
      media_header: `**B2 Media & Studio — ${s('site')}**\n\n• Opgeslagen bestanden: **${s('count')}**\n• Afbeeldingen zonder alt: **${s('missingAlt')}**`,
      opps_header: `**Semantische bewaking — ${s('site')}**\n\n• Kansen: **${s('count')}**\n• Sociale kanalen: **${s('social')}**`,
      local_header: `**Lokale SEO — ${s('site')}**\n\n• Vestigingen: **${s('branches')}** · Lokale pagina's: **${s('pages')}**`,
      diff_header: `**Diff Guard — ${s('site')}**\n\n• Wijzigingen: **${s('total')}** · Waarschuwingen: **${s('alerts')}**`,
      wp_header: `**Integraties & WordPress — ${s('site')}**\n\n• Trackingstatus: \`${s('tracking')}\``,
      comparator_header: `**Multi-source vergelijker — ${s('site')}**\n\n• Vergelijk Genuis Analytics met GA4 en Search Control met Search Console.`,
      confirm_yes_prompt: `Antwoord **ja** of klik om te bevestigen.`,
      action_cancelled: `Actie geannuleerd.`,
      action_executed_site: `Site **${s('site')}** (${s('domain')}) succesvol aangemaakt.`,
      action_executed_audit: `Audit voltooid voor **${s('site')}**: score **${s('score')}/100**, **${s('crit')}** kritiek, **${s('warn')}** waarschuwingen, **${s('speed')} ms**.`,
      action_executed_crawl: `Crawl voltooid voor **${s('site')}**: **${s('pages')}** pagina's, **${s('orphans')}** weespagina's, **${s('dups')}** dubbele titels.`,
      action_executed_keyword: `Zoekwoord **« ${s('term')} »** toegevoegd aan **${s('site')}**.`,
      action_executed_recovery: `Recovery-scan voltooid voor **${s('site')}**: **${s('status')}** (${s('delta')}%).`,
      action_executed_competitors: `**${s('count')}** concurrent(en) gevolgd voor **${s('site')}**.`,
      action_executed_fixes: `**${s('gen')}** voorstellen gegenereerd (**${s('total')}** totaal op **${s('site')}**).`,
      action_executed_apply_fix: `Fix **« ${s('title')} »** toegepast (rollback bewaard). Nieuwe score: **${s('score')}/100**.`,
      action_executed_tracking: `Tracking **${s('site')}**: \`${s('tracking')}\` · **${s('events')}** events · **${s('rollups')}** dagen.`,
      action_executed_switch: `Actieve site gewijzigd naar **${s('site')}**.`,
      action_executed_guide: `Visuele gids klaar in **${s('label')}**.`,
      action_executed_nav: `Openen van **${s('label')}**.`,
      error_permission_denied: `Actie geblokkeerd: machtiging « ${s('perm')} » is uitgeschakeld in Copilot.`,
      error_role_forbidden: `Jouw rol (${s('role')}) staat geen wijzigingen toe.`,
      error_site_not_found: `Site niet gevonden of geen toegang.`,
      error_failed: `Actie mislukt: ${s('err')}`,
      briefing_no_site: `Nog geen site geregistreerd. Plak je URL in de chat om te starten.`,
      briefing_summary: `Briefing voor ${s('site')}: SEO-score ${s('score')} van 100, ${s('crit')} kritiek, ${s('vis')} bezoekers in 30 dagen en ${s('kw')} zoekwoorden.`,
      portal_no_site: `Nog geen site gekoppeld aan je portaal bij **${s('agency')}**.`,
      portal_vendor_block: `Voor commerciële vragen kun je terecht bij **${s('agency')}**.`,
      portal_summary: `**Live overzicht — ${s('site')}** (${s('agency')})\n\n• SEO-score: **${s('score')}/100** · Bezoekers (30d): **${s('vis')}** · Top 10: **${s('top10')}**/${s('kw')}`,
      portal_keywords: `**Zoekwoorden — ${s('site')}**: **${s('kw')}** (**${s('top10')}** in Top 10).`,
      portal_audit: `**Audit — ${s('site')}**: score **${s('score')}/100**, **${s('crit')}** kritiek.`,
      portal_traffic: `**Verkeer (30d) — ${s('site')}**: **${s('vis')}** bezoekers.`,
      portal_module_disabled: `Deze sectie (**${s('module')}**) is niet ingeschakeld in je portaal. Vraag **${s('agency')}** om toegang.`,
      confirm_tracking: `Wil je de trackingtag op **${s('site')}** nu live controleren?`,
      nav_open: `${s('label')} openen`,
    },
  };

  if (lang === 'fr' || lang === 'en') {
    return table.es[topic];
  }
  return table[lang][topic];
}

export function formatPlanCatalogLine(
  plans: PlanConfig[],
  activePlanCode: string,
  currency: string,
  lang: CopilotLang
): string {
  const locale =
    lang === 'ar'
      ? 'ar-SA'
      : lang === 'de'
        ? 'de-DE'
        : lang === 'es'
          ? 'es-ES'
          : lang === 'pt'
            ? 'pt-BR'
            : lang === 'it'
              ? 'it-IT'
              : lang === 'nl'
                ? 'nl-NL'
                : lang === 'en'
                  ? 'en-US'
                  : 'fr-FR';
  return plans
    .map((p) => {
      const eur = parsePriceLabelToEur(p.priceMonthlyLabel);
      const price = eur <= 0 ? '0' : `${formatMoneyFromEur(eur, currency, locale)}/m`;
      const mark = p.code === activePlanCode ? ' ★' : '';
      return `• **${p.name}**${mark}: **${price}** — ${p.sitesLimit} sites, ${p.keywordsLimit} kw, ${p.creditsIncluded} cr.`;
    })
    .join('\n');
}
