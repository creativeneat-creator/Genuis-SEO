# Rapport Complet — GENIUS SEO V4.0
**Architecture :** Supabase (PostgreSQL + Auth) · Backblaze B2 (Médias S3) · Render (Serveur Node/Express + React PWA)  
**Audit Phase 0 officiel (15 livrables) :** voir `PHASE_0_AUDIT_COMPLET.md`.

## 1. Principes absolus respectés
- **Autonomie des 3 plateformes** : GENIUS SEO, WhatsAds et Geniis ne fusionnent aucune base métier.
- **Exclusion définitive de GENUIS REACH** : aucune table, route, variable ou interface liée à l'ancien produit publicitaire n'a été créée.
- **Mobile 100 % natif (PWA)** : manifeste complet (`standalone`), icônes PNG 180/192/512/maskable, service worker Workbox, invite d'installation intégrée (Android/Desktop + guide iOS Safari), barre d'onglets fixe en zone pouce (`58px + safe-area`) et tiroir inférieur (`bottom sheet`).
- **Thème clair / sombre & Bilingue FR/EN**.

---

## 2. Protection stricte du disque Supabase (500 Mo) et de l'Egress

| Mesure technique | Fichier / Table | Effet concret |
| :--- | :--- | :--- |
| **Zéro binaire en base** | `server/b2Service.ts` · `b2_media_assets` | 100 % des images, vidéos, sons, PDF et ZIP sont envoyés directement navigateur → Backblaze B2 via URL signée PUT. |
| **Rollups journaliers** | `analytics_daily_rollups` | 1 ligne par site et par jour (~250 octets) au lieu de millions d'événements bruts. |
| **Tampon éphémère 7 jours** | `tracking_events_buffer` | Purgé automatiquement par `prune_genius_seo_storage()` (planification `pg_cron` incluse). |
| **HTML brut exclu** | `seo_audits` | Seules les métriques compactes et la clé `report_b2_key` sont stockées en PostgreSQL. |
| **Cache serveur Render** | `server.ts` (`/api/bootstrap`) | Cache mémoire 10s (`X-Cache: HIT/MISS`) + en-têtes `Cache-Control` limitant les lectures répétées vers Supabase. |
| **Déduplication médias** | `b2_media_assets (organization_id, sha256_hash)` | Empêche le double stockage de fichiers identiques. |
| **Recommandation egress B2** | `B2_PUBLIC_CDN_URL` | Placer Cloudflare devant le bucket B2 (Bandwidth Alliance) pour **0 $ d'egress**. |

Exécution SQL : importez `supabase/migrations/001_genius_seo_v4_schema.sql` dans l'éditeur SQL Supabase puis activez la tâche quotidienne :
```sql
SELECT cron.schedule('genius-seo-prune', '0 3 * * *', $$SELECT prune_genius_seo_storage();$$);
```

---

## 3. Documentation exacte du pont sécurisé Geniis ↔ GENIUS SEO

### Signature HMAC-SHA256 (obligatoire sur les 4 endpoints)
```ts
const timestamp = String(Math.floor(Date.now() / 1000));
const signature = crypto
  .createHmac('sha256', process.env.GENIIS_BRIDGE_SECRET)
  .update(`${timestamp}.${rawBody}`, 'utf8')
  .digest('hex');
// En-têtes :
// X-Geniis-Timestamp: <timestamp>   (fenêtre anti-rejeu : ±300 secondes)
// X-Geniis-Signature: <signature>
```

### Endpoint 1 — `POST /api/integrations/geniis/sync-site`
**Requête JSON :**
```json
{
  "externalOrgId": "geniis_org_789",
  "externalUserEmail": "contact@entreprise.com",
  "externalSiteId": "geniis_site_404",
  "siteName": "Cabinet Horizon Digital",
  "siteUrl": "https://horizon-digital.example.com",
  "provider": "WordPress",
  "language": "fr",
  "country": "FR",
  "action": "upsert"
}
```
**Réponse JSON :**
```json
{
  "ok": true,
  "genuisSeoSiteId": "site_geniis_hub",
  "status": "pending_verification",
  "trackingSnippetReady": true,
  "dashboardUrl": "https://genius-seo.onrender.com/?site=site_geniis_hub",
  "auditSummary": {
    "seoScore": 74,
    "criticalIssuesCount": 2,
    "estimatedTrafficUpsidePercent": 38
  }
}
```

### Endpoint 2 — `POST /api/integrations/geniis/launch-token`
**Requête :** `{ "externalSiteId": "geniis_site_404", "externalUserEmail": "contact@entreprise.com" }`  
**Réponse :** `{ "ok": true, "expiresInSeconds": 60, "launchUrl": "https://genius-seo.onrender.com/auth/geniis-sso?token=..." }` (jeton à usage unique consommé par `GET /auth/geniis-sso`).

### Endpoint 3 — `GET /api/integrations/geniis/site-summary/:externalSiteId`
(Signer `${timestamp}.` avec chaîne vide en `rawBody`).  
**Réponse :** `{ "ok": true, "trackingStatus": "...", "monthlyVisitors": 9120, "rankedKeywords": 132, "seoScore": 74, "priorityAlertsCount": 2, "auditUrl": "..." }`

### Endpoint 4 — `POST /api/integrations/geniis/run-audit`
**Requête :** `{ "externalSiteId": "geniis_site_404" }`  
**Réponse :** `{ "ok": true, "auditId": "aud_...", "seoScore": 81, "criticalIssuesCount": 1, "warningCount": 3, "loadSpeedMs": 410, "source": "crawler_live" }`

---

## 4. Pont natif WhatsAds ↔ GENIUS SEO
- **Réception temps réel** : `POST /api/v1/integrations/whatsads/webhook` (en-tête `x-geniis-signature`, client OAuth `geniis_native_bridge`). Auto-provisionne les `local_store` (profil SEO local + LocalBusiness Schema.org) et les `website`.
- **Pull périodique de secours (6 h)** : `GET /api/v1/bridge/assets` (déclenchable aussi via `POST /api/v1/integrations/whatsads/pull`).
- **Boucle de feedback** : outbox transactionnelle idempotente vers `POST /api/v1/bridge/assets/events` (`seo.audit.completed`, `seo.issue.detected`, `seo.recommendation.created`).
- **Badge interface** : *« Actif synchronisé depuis WhatsAds »*.

---

## 5. Déploiement sur Render
Le fichier `render.yaml` est prêt à être importé directement comme **Blueprint** sur Render :
1. Build : `npm ci && npm run build` (compile React/PWA + bundle `dist/server.js`).
2. Start : `npm run start` (`node dist/server.js`).
3. Health check : `/api/health`.
4. Variables secrètes à renseigner dans Render : `GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `B2_ENDPOINT`, `B2_REGION`, `B2_BUCKET_NAME`, `B2_KEY_ID`, `B2_APPLICATION_KEY`, `B2_PUBLIC_CDN_URL`, `GENIIS_ALLOWED_ORIGIN`, `WHATSADS_API_URL`, `WHATSADS_BRIDGE_SECRET` (`GENIIS_BRIDGE_SECRET` et `SESSION_SIGNING_SECRET` sont auto-générés).

---

## 6. Extension complète V4.0 (Phases 1–13)
- **Migration SQL additionnelle** : `supabase/migrations/002_genius_seo_v4_full_core.sql` (projets, challenges de propriété DNS/HTML/Fichier/WP, crawler multi-URL, observations SERP, Idea Intelligence, veille concurrentielle, Recovery Center, Agency multi-clients, journaux de tâches IA, runs Autopilot, Dead-Letter Queue, logs d’audit admin).
- **8 adaptateurs obligatoires remplaçables** (`server/adapters.ts`) : `IdentityProviderAdapter`, `SiteRegistryAdapter`, `WhatsAdsIntegrationAdapter`, `GeniisIntegrationAdapter`, `AuthorizationAdapter`, `EventTransportAdapter`, `ProductEntitlementAdapter`, `AnalyticsSourceAdapter`.
- **10 outils structurés Geniis Agent** (`POST /api/integrations/geniis/tools/:toolName`) : les actions sensibles retournent **HTTP 403** sans validation humaine explicite (`humanApproved: true`).
- **Resource Control Center** : 16 métriques de coût suivies et ratio de cache serveur Render.
- **Plugin WordPress v4.0.0** (`GET /api/wordpress/download`) : 10 cartes locales hors-ligne, compatibilité WooCommerce, coexistence Yoast/Rank Math/AIOSEO.
- **Navigation SaaS & Mobile PWA** : 9 modules complets + palette d’accès rapide globale (`⌘K` / `Ctrl+K`).

