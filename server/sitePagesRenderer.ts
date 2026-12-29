import type { SiteHealthReport, SiteRecord, SiteToolkitConfig, SiteToolkitLinks } from '../shared/types.js';
import { isRtlLang, normalizeCopilotLang } from '../shared/copilotLang.js';

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHttpUrl(raw?: string): string {
  const s = String(raw || '').trim();
  if (/^https?:\/\//i.test(s)) return s;
  if (s.startsWith('/') && !s.startsWith('//')) return s;
  return '';
}

function safeWhatsAppHref(raw?: string): string {
  const digits = String(raw || '').replace(/[^0-9+]/g, '');
  if (!digits || digits.length < 6) return '';
  return `https://wa.me/${digits.replace(/^\+/, '')}`;
}

function renderShellHtml(params: {
  title: string;
  description: string;
  site: SiteRecord;
  toolkit: SiteToolkitConfig;
  links: SiteToolkitLinks;
  activePage: 'legal' | 'privacy' | 'contact' | 'bio' | 'status';
  bodyHtml: string;
  scriptHtml?: string;
}): string {
  const { title, description, site, toolkit, links, activePage, bodyHtml, scriptHtml = '' } = params;
  const lang = normalizeCopilotLang(toolkit.language || site.language || 'fr', 'fr');
  const dir = isRtlLang(lang) ? 'rtl' : 'ltr';
  const accent = /^#[0-9a-f]{3,6}$/i.test(toolkit.widgets?.accentColor || '') ? toolkit.widgets.accentColor : '#0d9488';
  const siteName = escapeHtml(toolkit.companyName || site.siteName);
  const siteHref = escapeHtml(safeHttpUrl(site.siteUrl) || '#');

  const navLabels =
    lang === 'fr'
      ? { legal: 'Mentions légales', privacy: 'Confidentialité', contact: 'Contact', bio: 'Liens', status: 'Statut', back: 'Retour au site' }
      : { legal: 'Legal Notice', privacy: 'Privacy', contact: 'Contact', bio: 'Links', status: 'Status', back: 'Back to website' };

  const hosted = links.hostedUrls;
  const navItems: Array<{ key: 'contact' | 'legal' | 'privacy' | 'bio' | 'status'; label: string; href: string }> = [
    { key: 'contact', label: navLabels.contact, href: hosted?.contact || links.contactUrl },
    { key: 'legal', label: navLabels.legal, href: hosted?.legal || links.legalUrl },
    { key: 'privacy', label: navLabels.privacy, href: hosted?.privacy || links.privacyUrl },
    { key: 'bio', label: navLabels.bio, href: hosted?.bio || links.bioUrl },
    { key: 'status', label: navLabels.status, href: hosted?.status || links.statusUrl },
  ];

  return `<!DOCTYPE html>
<html lang="${escapeHtml(lang)}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)} — ${siteName}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <meta name="robots" content="index,follow" />
  <style>
    :root { --accent: ${accent}; --bg: #f8fafc; --card: #ffffff; --text: #0f172a; --muted: #64748b; --border: #e2e8f0; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: var(--bg); color: var(--text); line-height: 1.65; }
    header { background: var(--card); border-bottom: 1px solid var(--border); padding: 14px 20px; position: sticky; top: 0; z-index: 10; }
    .hdr-inner { max-width: 860px; margin: 0 auto; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
    .brand { font-weight: 700; font-size: 16px; color: var(--text); text-decoration: none; }
    nav { display: flex; flex-wrap: wrap; gap: 12px; font-size: 13px; }
    nav a { color: var(--muted); text-decoration: none; font-weight: 500; padding: 4px 2px; border-bottom: 2px solid transparent; }
    nav a.active, nav a:hover { color: var(--accent); border-bottom-color: var(--accent); }
    main { max-width: 860px; margin: 28px auto; padding: 0 20px 48px; }
    .card { background: var(--card); border: 1px solid var(--border); border-radius: 16px; padding: 28px; }
    h1 { margin: 0 0 8px; font-size: 24px; line-height: 1.25; }
    h2 { margin: 24px 0 8px; font-size: 17px; color: var(--text); }
    p, li { color: #334155; font-size: 15px; }
    .muted { color: var(--muted); font-size: 13px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin-top: 16px; }
    .box { border: 1px solid var(--border); border-radius: 12px; padding: 14px; background: #f8fafc; }
    .btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; background: var(--accent); color: #fff; border: 0; border-radius: 10px; padding: 11px 18px; font-size: 14px; font-weight: 600; cursor: pointer; text-decoration: none; min-height: 44px; }
    .btn:hover { opacity: 0.92; }
    .btn-outline { background: transparent; color: var(--text); border: 1px solid var(--border); }
    input, textarea { width: 100%; padding: 11px 12px; border: 1px solid #cbd5e1; border-radius: 10px; font-size: 14px; font-family: inherit; margin-top: 4px; background: #fff; color: var(--text); }
    label { display: block; font-size: 13px; font-weight: 600; margin-top: 14px; color: var(--text); }
    .ok { margin-top: 14px; padding: 12px 14px; border-radius: 10px; background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; font-size: 14px; }
    .err { margin-top: 14px; padding: 12px 14px; border-radius: 10px; background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; font-size: 14px; }
    .bio-link { display: flex; align-items: center; justify-content: space-between; padding: 14px 18px; border: 1px solid var(--border); border-radius: 12px; background: #fff; color: var(--text); text-decoration: none; font-weight: 600; margin-top: 10px; transition: border-color .15s; }
    .bio-link:hover { border-color: var(--accent); color: var(--accent); }
    footer { max-width: 860px; margin: 0 auto 32px; padding: 0 20px; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 10px; font-size: 12px; color: var(--muted); }
    footer a { color: var(--muted); }
  </style>
</head>
<body>
  <header>
    <div class="hdr-inner">
      <a class="brand" href="${siteHref}">${siteName}</a>
      <nav>
        ${navItems
          .map(
            (n) =>
              `<a href="${escapeHtml(n.href)}" class="${activePage === n.key ? 'active' : ''}">${escapeHtml(n.label)}</a>`
          )
          .join('')}
        <a href="${siteHref}" rel="noopener">${escapeHtml(navLabels.back)} ↗</a>
      </nav>
    </div>
  </header>
  <main>
    <div class="card">
      ${bodyHtml}
    </div>
  </main>
  <footer>
    <span>© ${new Date().getFullYear()} ${siteName} · ${escapeHtml(site.normalizedDomain)}</span>
    <span><a href="${escapeHtml(hosted?.sitemap || links.sitemapUrl)}">Sitemap XML</a> · <a href="${escapeHtml(hosted?.privacy || links.privacyUrl)}">${escapeHtml(navLabels.privacy)}</a></span>
  </footer>
  ${scriptHtml}
</body>
</html>`;
}

export function renderHostedLegalPage(site: SiteRecord, toolkit: SiteToolkitConfig, links: SiteToolkitLinks): string {
  const isFr = normalizeCopilotLang(toolkit.language || site.language || 'fr', 'fr') === 'fr';
  const publisher = escapeHtml(toolkit.companyName || site.siteName);
  const rep = escapeHtml(toolkit.legalRepresentative || (isFr ? 'Direction / Éditeur du site' : 'Site Owner / Publisher'));
  const email = escapeHtml(toolkit.contactEmail || (isFr ? 'Via le formulaire de contact officiel' : 'Via our official contact page'));
  const phone = escapeHtml(toolkit.phone || '—');
  const addr = escapeHtml(toolkit.address || toolkit.countryCode || site.countryCode || '—');
  const domain = escapeHtml(site.normalizedDomain);
  const updated = escapeHtml((toolkit.updatedAt || site.updatedAt).slice(0, 10));
  const contactHref = links.hostedUrls?.contact || links.contactUrl;

  const bodyHtml = isFr
    ? `
      <h1>Mentions légales</h1>
      <p class="muted">Document officiel généré pour <strong>${publisher}</strong> (${domain}) · Mise à jour : ${updated}</p>
      <h2>1. Éditeur du site</h2>
      <ul>
        <li><strong>Dénomination / Site :</strong> ${publisher}</li>
        <li><strong>Responsable de publication :</strong> ${rep}</li>
        <li><strong>Adresse / Pays :</strong> ${addr}</li>
        <li><strong>E-mail :</strong> ${email}</li>
        <li><strong>Téléphone :</strong> ${phone}</li>
      </ul>
      <h2>2. Hébergement & Accès</h2>
      <p>Le site <strong>${domain}</strong> est accessible en ligne en continu. L’éditeur met tout en œuvre pour assurer la fiabilité des informations publiées et la disponibilité technique du service.</p>
      <h2>3. Propriété intellectuelle</h2>
      <p>L’ensemble des textes, visuels, logos, marques et éléments graphiques présents sur ${publisher} sont protégés par le droit de la propriété intellectuelle. Toute reproduction non autorisée est interdite.</p>
      <h2>4. Contact & Signalement</h2>
      <p>Pour toute question ou signalement, utilisez notre <a href="${escapeHtml(contactHref)}">page Contact officielle</a>.</p>
    `
    : `
      <h1>Legal Notice</h1>
      <p class="muted">Official notice for <strong>${publisher}</strong> (${domain}) · Updated: ${updated}</p>
      <h2>1. Publisher</h2>
      <ul>
        <li><strong>Organization / Website:</strong> ${publisher}</li>
        <li><strong>Managing Editor:</strong> ${rep}</li>
        <li><strong>Address / Country:</strong> ${addr}</li>
        <li><strong>Email:</strong> ${email}</li>
        <li><strong>Phone:</strong> ${phone}</li>
      </ul>
      <h2>2. Hosting & Availability</h2>
      <p>The website <strong>${domain}</strong> is operated with continuous care to ensure accurate information and reliable uptime.</p>
      <h2>3. Intellectual Property</h2>
      <p>All content, branding, copy, and visual assets published by ${publisher} are protected under applicable intellectual property laws.</p>
      <h2>4. Inquiries</h2>
      <p>Please reach out via our <a href="${escapeHtml(contactHref)}">official Contact page</a>.</p>
    `;

  return renderShellHtml({
    title: isFr ? 'Mentions légales' : 'Legal Notice',
    description: isFr ? `Mentions légales officielles de ${toolkit.companyName || site.siteName}` : `Official legal notice for ${toolkit.companyName || site.siteName}`,
    site,
    toolkit,
    links,
    activePage: 'legal',
    bodyHtml,
  });
}

export function renderHostedPrivacyPage(site: SiteRecord, toolkit: SiteToolkitConfig, links: SiteToolkitLinks): string {
  const isFr = normalizeCopilotLang(toolkit.language || site.language || 'fr', 'fr') === 'fr';
  const publisher = escapeHtml(toolkit.companyName || site.siteName);
  const tools = (toolkit.detectedTools?.length ? toolkit.detectedTools : ['Genuis Analytics (Cookieless)'])
    .map((t) => `<li>${escapeHtml(t)}</li>`)
    .join('');
  const email = escapeHtml(toolkit.contactEmail || (isFr ? 'via notre page Contact' : 'via our Contact page'));
  const contactHref = links.hostedUrls?.contact || links.contactUrl;

  const bodyHtml = isFr
    ? `
      <h1>Politique de confidentialité & Cookies</h1>
      <p class="muted">Applicable au site <strong>${publisher}</strong> (${escapeHtml(site.normalizedDomain)})</p>
      <h2>1. Respect de la vie privée (Mesure sans cookie publicitaire)</h2>
      <p>${publisher} utilise une mesure d’audience respectueuse des visiteurs : aucune donnée personnelle sensible n’est revendue à des tiers et aucun suivi publicitaire invasif n’est activé par défaut.</p>
      <h2>2. Services & Technologies détectés sur le site</h2>
      <ul>${tools}</ul>
      <h2>3. Formulaires & Demandes de contact</h2>
      <p>Les informations envoyées via la <a href="${escapeHtml(contactHref)}">page Contact</a> (nom, e-mail, téléphone, message) servent uniquement à répondre à votre demande.</p>
      <h2>4. Vos droits (Accès, Rectification, Suppression)</h2>
      <p>Conformément au RGPD et aux lois locales sur la protection des données, vous pouvez demander l’accès ou la suppression de vos coordonnées en écrivant à : <strong>${email}</strong>.</p>
    `
    : `
      <h1>Privacy & Cookies Policy</h1>
      <p class="muted">Applies to <strong>${publisher}</strong> (${escapeHtml(site.normalizedDomain)})</p>
      <h2>1. Privacy-First Audience Measurement</h2>
      <p>${publisher} respects visitor privacy: no personal data is sold to third parties and strict cookieless analytics are prioritized.</p>
      <h2>2. Services & Technologies Active on This Site</h2>
      <ul>${tools}</ul>
      <h2>3. Contact & Inquiry Data</h2>
      <p>Details submitted through our <a href="${escapeHtml(contactHref)}">Contact page</a> are used strictly to reply to your request.</p>
      <h2>4. Your Rights</h2>
      <p>You can request access, correction, or deletion of your contact information at any time via: <strong>${email}</strong>.</p>
    `;

  return renderShellHtml({
    title: isFr ? 'Politique de confidentialité' : 'Privacy Policy',
    description: isFr ? `Politique de confidentialité de ${toolkit.companyName || site.siteName}` : `Privacy policy for ${toolkit.companyName || site.siteName}`,
    site,
    toolkit,
    links,
    activePage: 'privacy',
    bodyHtml,
  });
}

export function renderHostedContactPage(
  site: SiteRecord,
  toolkit: SiteToolkitConfig,
  links: SiteToolkitLinks,
  appUrl: string
): string {
  const isFr = normalizeCopilotLang(toolkit.language || site.language || 'fr', 'fr') === 'fr';
  const publisher = escapeHtml(toolkit.companyName || site.siteName);
  const waHref = safeWhatsAppHref(toolkit.whatsapp);
  const submitEndpoint = `${appUrl.replace(/\/$/, '')}/api/public/site/${encodeURIComponent(toolkit.publicSlug)}/contact`;

  const bodyHtml = `
    <h1>${isFr ? 'Contacter' : 'Contact'} ${publisher}</h1>
    <p class="muted">${
      isFr
        ? 'Envoyez-nous un message directement ci-dessous. Réponse rapide garantie.'
        : 'Send us a direct message below and we will get back to you promptly.'
    }</p>
    <div class="grid">
      ${toolkit.contactEmail ? `<div class="box"><div class="muted">${isFr ? 'E-mail' : 'Email'}</div><strong>${escapeHtml(toolkit.contactEmail)}</strong></div>` : ''}
      ${toolkit.phone ? `<div class="box"><div class="muted">${isFr ? 'Téléphone' : 'Phone'}</div><strong>${escapeHtml(toolkit.phone)}</strong></div>` : ''}
      ${waHref ? `<div class="box"><div class="muted">WhatsApp</div><a class="btn" style="margin-top:6px;" href="${escapeHtml(waHref)}" target="_blank" rel="noopener">${isFr ? 'Discuter sur WhatsApp' : 'Chat on WhatsApp'}</a></div>` : ''}
    </div>
    <form id="gseo-contact-form" style="margin-top:18px;">
      <input type="text" name="website_hp" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px;width:1px;height:1px;" aria-hidden="true" />
      <label>${isFr ? 'Nom complet' : 'Full name'} *<input type="text" name="name" required maxlength="100" /></label>
      <label>${isFr ? 'Adresse e-mail' : 'Email address'} *<input type="email" name="email" required maxlength="140" /></label>
      <label>${isFr ? 'Téléphone / WhatsApp (optionnel)' : 'Phone / WhatsApp (optional)'}<input type="text" name="phone" maxlength="40" /></label>
      <label>${isFr ? 'Message / Besoin' : 'Message / Request'} *<textarea name="message" rows="4" required maxlength="2000"></textarea></label>
      <div style="margin-top:16px;">
        <button type="submit" class="btn" id="gseo-submit-btn">${isFr ? 'Envoyer le message' : 'Send message'}</button>
      </div>
      <div id="gseo-form-msg"></div>
    </form>
  `;

  const scriptHtml = `<script>
  (function(){
    var f=document.getElementById('gseo-contact-form');
    var msg=document.getElementById('gseo-form-msg');
    var btn=document.getElementById('gseo-submit-btn');
    if(!f) return;
    f.addEventListener('submit', function(e){
      e.preventDefault();
      btn.disabled=true;
      msg.textContent='';
      msg.className='';
      var fd=new FormData(f);
      fetch(${JSON.stringify(submitEndpoint)}, {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({
          name:String(fd.get('name')||''),
          email:String(fd.get('email')||''),
          phone:String(fd.get('phone')||''),
          message:String(fd.get('message')||''),
          website_hp:String(fd.get('website_hp')||''),
          source:'hosted_contact'
        })
      }).then(function(r){ return r.json(); }).then(function(data){
        btn.disabled=false;
        if(data && data.ok){
          f.reset();
          msg.className='ok';
          msg.textContent=${JSON.stringify(isFr ? 'Message envoyé avec succès ! Nous vous répondrons rapidement.' : 'Message sent successfully! We will reply shortly.')};
        } else {
          msg.className='err';
          msg.textContent=${JSON.stringify(isFr ? 'Veuillez vérifier vos champs et réessayer.' : 'Please check your fields and try again.')};
        }
      }).catch(function(){
        btn.disabled=false;
        msg.className='err';
        msg.textContent=${JSON.stringify(isFr ? 'Erreur réseau, veuillez réessayer.' : 'Network error, please retry.')};
      });
    });
  })();
  </script>`;

  return renderShellHtml({
    title: isFr ? 'Contact' : 'Contact',
    description: isFr ? `Contactez ${toolkit.companyName || site.siteName}` : `Contact ${toolkit.companyName || site.siteName}`,
    site,
    toolkit,
    links,
    activePage: 'contact',
    bodyHtml,
    scriptHtml,
  });
}

export function renderHostedBioPage(site: SiteRecord, toolkit: SiteToolkitConfig, links: SiteToolkitLinks): string {
  const isFr = normalizeCopilotLang(toolkit.language || site.language || 'fr', 'fr') === 'fr';
  const publisher = escapeHtml(toolkit.companyName || site.siteName);
  const tagline = escapeHtml(toolkit.bioTagline || `${site.normalizedDomain}`);
  const customLinks = (toolkit.bioLinks || [])
    .map((item) => {
      const safe = safeHttpUrl(item.url);
      if (!safe) return '';
      return `<a class="bio-link" href="${escapeHtml(safe)}" target="_blank" rel="noopener"><span>${escapeHtml(item.label || safe)}</span><span>↗</span></a>`;
    })
    .filter(Boolean)
    .join('');

  const waHref = safeWhatsAppHref(toolkit.whatsapp);

  const bodyHtml = `
    <div style="text-align:center;">
      <h1>${publisher}</h1>
      <p class="muted">${tagline}</p>
    </div>
    <div style="margin-top:20px;">
      ${customLinks}
      <a class="bio-link" href="${escapeHtml(links.hostedUrls?.contact || links.contactUrl)}"><span>${isFr ? 'Envoyer un message / Devis' : 'Send a message / Quote'}</span><span>→</span></a>
      ${waHref ? `<a class="bio-link" href="${escapeHtml(waHref)}" target="_blank" rel="noopener"><span>WhatsApp Direct</span><span>↗</span></a>` : ''}
      <a class="bio-link" href="${escapeHtml(links.hostedUrls?.legal || links.legalUrl)}"><span>${isFr ? 'Mentions légales' : 'Legal Notice'}</span><span>→</span></a>
    </div>
  `;

  return renderShellHtml({
    title: isFr ? 'Liens & Carte' : 'Links',
    description: isFr ? `Liens officiels de ${toolkit.companyName || site.siteName}` : `Official links for ${toolkit.companyName || site.siteName}`,
    site,
    toolkit,
    links,
    activePage: 'bio',
    bodyHtml,
  });
}

export function renderHostedStatusPage(
  site: SiteRecord,
  toolkit: SiteToolkitConfig,
  links: SiteToolkitLinks,
  health?: SiteHealthReport
): string {
  const isFr = normalizeCopilotLang(toolkit.language || site.language || 'fr', 'fr') === 'fr';
  const publisher = escapeHtml(toolkit.companyName || site.siteName);
  const statusText = health
    ? health.isOnline
      ? isFr
        ? `Opérationnel (${health.responseMs ?? '—'} ms)`
        : `Operational (${health.responseMs ?? '—'} ms)`
      : isFr
        ? 'Incident détecté'
        : 'Incident detected'
    : isFr
      ? 'Première vérification en attente'
      : 'First check pending';

  const bodyHtml = `
    <h1>${isFr ? 'Statut du site' : 'Website Status'} — ${publisher}</h1>
    <p class="muted">${escapeHtml(site.normalizedDomain)} · ${health?.checkedAt ? escapeHtml(health.checkedAt.replace('T', ' ').slice(0, 16)) : '—'}</p>
    <div class="grid">
      <div class="box"><div class="muted">${isFr ? 'Disponibilité' : 'Uptime'}</div><strong>${escapeHtml(statusText)}</strong></div>
      <div class="box"><div class="muted">SSL / HTTPS</div><strong>${health ? (health.sslValid ? (isFr ? 'Valide' : 'Valid') : (isFr ? 'À vérifier' : 'Action needed')) : '—'}</strong></div>
      <div class="box"><div class="muted">${isFr ? 'E-mail (SPF/DMARC)' : 'Email (SPF/DMARC)'}</div><strong>${health ? (health.emailSpfOk && health.emailDmarcOk ? (isFr ? 'Protégé' : 'Protected') : (isFr ? 'À configurer' : 'Incomplete')) : '—'}</strong></div>
    </div>
  `;

  return renderShellHtml({
    title: isFr ? 'Statut du service' : 'Service Status',
    description: isFr ? `Statut en direct de ${site.normalizedDomain}` : `Live status for ${site.normalizedDomain}`,
    site,
    toolkit,
    links,
    activePage: 'status',
    bodyHtml,
  });
}

export function buildWpAutoPagesPayload(
  site: SiteRecord,
  toolkit: SiteToolkitConfig,
  links: SiteToolkitLinks
): Array<{ slug: string; title: string; content: string }> {
  const isFr = normalizeCopilotLang(toolkit.language || site.language || 'fr', 'fr') === 'fr';
  const company = escapeHtml(toolkit.companyName || site.siteName);
  const email = escapeHtml(toolkit.contactEmail || '');
  const phone = escapeHtml(toolkit.phone || '');
  const addr = escapeHtml(toolkit.address || toolkit.countryCode || site.countryCode || '');
  const tools = (toolkit.detectedTools || ['Genuis Analytics']).map((t) => `<li>${escapeHtml(t)}</li>`).join('');

  const hostedContactUrl = links.hostedUrls?.contact || links.contactUrl;

  return [
    {
      slug: 'mentions-legales',
      title: isFr ? 'Mentions légales' : 'Legal Notice',
      content: isFr
        ? `<p><strong>Éditeur :</strong> ${company}</p><p><strong>Responsable :</strong> ${escapeHtml(toolkit.legalRepresentative || 'Direction')}</p><p><strong>Adresse :</strong> ${addr}</p><p><strong>Contact :</strong> ${email} ${phone ? `· ${phone}` : ''}</p><p>Tous les contenus de ${escapeHtml(site.normalizedDomain)} sont protégés par le droit d’auteur.</p>`
        : `<p><strong>Publisher:</strong> ${company}</p><p><strong>Address:</strong> ${addr}</p><p><strong>Contact:</strong> ${email} ${phone ? `· ${phone}` : ''}</p><p>All content on ${escapeHtml(site.normalizedDomain)} is protected by copyright law.</p>`,
    },
    {
      slug: 'politique-de-confidentialite',
      title: isFr ? 'Politique de confidentialité' : 'Privacy Policy',
      content: isFr
        ? `<p><strong>${company}</strong> respecte la confidentialité de vos visiteurs et applique une mesure d’audience respectueuse du RGPD.</p><h3>Technologies utilisées</h3><ul>${tools}</ul><p>Pour exercer vos droits (accès, rectification, suppression), contactez : ${email || `<a href="${escapeHtml(hostedContactUrl)}">Page Contact</a>`}.</p>`
        : `<p><strong>${company}</strong> respects visitor privacy and applies privacy-first analytics.</p><h3>Active services</h3><ul>${tools}</ul><p>To request access or deletion of your data, contact: ${email || `<a href="${escapeHtml(hostedContactUrl)}">Contact page</a>`}.</p>`,
    },
    {
      slug: 'contact',
      title: isFr ? 'Contact' : 'Contact',
      content: isFr
        ? `<p>Besoin d’informations ou d’un devis ? Contactez <strong>${company}</strong> directement via notre formulaire sécurisé :</p><p><iframe src="${escapeHtml(hostedContactUrl)}" style="width:100%;min-height:540px;border:1px solid #e2e8f0;border-radius:12px;" title="Contact ${company}"></iframe></p>`
        : `<p>Need information or a quote? Reach out to <strong>${company}</strong> directly using our secure form:</p><p><iframe src="${escapeHtml(hostedContactUrl)}" style="width:100%;min-height:540px;border:1px solid #e2e8f0;border-radius:12px;" title="Contact ${company}"></iframe></p>`,
    },
  ];
}
