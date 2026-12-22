# PHASE 0 — AUDIT COMPLET, INVENTAIRE & PLAN DE RÉALISATION
**Produit :** GENIUS SEO V4.0 (Groupe Genuis Box)  
**Plateformes sœurs autonomes :** WhatsAds (publicité multi-canaux) · Geniis (agents IA métiers)  
**Stack cible :** Supabase (PostgreSQL 500 Mo protégé + Auth) · Backblaze B2 (100 % des médias) · Render (Node/Express + React PWA)  
**Statut de la Phase 0 :** Validée et conforme (les variables d’environnement secrètes seront injectées lors du déploiement).

---

## 1. Inventaire technique complet (§3.1)
- **Runtime & Frameworks** : Node.js `v22.24.0`, Express `^4.21.2`, React `^19.0.1`, Vite `^8.3.0`, TypeScript `^7.0.2`, Tailwind CSS `^4.3.3` (`@tailwindcss/vite`).
- **Packages clés installés** : `@supabase/supabase-js` `^2.121.0`, `@aws-sdk/client-s3` & `@aws-sdk/s3-request-presigner` `^3.1195.0`, `@google/genai` `^2.4.0`, `recharts` `^3.11.3`, `lucide-react` `^0.546.0`, `zod` `^4.6.7`, `jszip` `^3.10.2`, `vite-plugin-pwa` `^2.0.0`, `dotenv` `^17.2.3`.
- **Structure réelle du dépôt** :
  - Frontend : `/src/App.tsx`, `/src/lib/api.ts`, `/src/lib/i18n.ts`, `/src/hooks/usePWAInstall.ts`, `/src/components/CommandPalette.tsx`, `/src/components/PWAControls.tsx`, `/src/components/views/*` (9 vues).
  - Backend : `/server.ts`, `/server/adapters.ts`, `/server/b2Service.ts`, `/server/crawlerService.ts`, `/server/geminiService.ts`, `/server/geniisTools.ts`, `/server/security.ts`, `/server/store.ts`, `/server/whatsadsBridge.ts`, `/server/wordpressPlugin.ts`.
  - Contrats partagés : `/shared/types.ts`.
  - Base SQL : `/supabase/migrations/001_genius_seo_v4_schema.sql`, `/supabase/migrations/002_genius_seo_v4_full_core.sql`.
  - Déploiement & config : `/render.yaml`, `/.env.example`, `/vite.config.ts`, `/package.json`, `/public/*` (manifeste PWA + icônes).
- **Authentification** : adaptateur `IdentityProviderAdapter` en mode `local_degraded` tant que les clés Supabase Auth ne sont pas injectées et que le client JWT frontend/backend n’est pas activé.
- **Cache, files, tâches & cron** :
  - Cache mémoire Render sur `/api/bootstrap` (TTL 10 s, ratio `cacheHitRatioPct` mesuré).
  - Outbox transactionnelle + Dead-Letter Queue (`integration_dlq`) avec rejeu contrôlé (`POST /api/integrations/dlq/:id/replay`).
  - Purge Supabase 7 jours (`prune_genius_seo_storage()` prévue en `pg_cron` SQL : `0 3 * * *`).
  - Pull de secours WhatsAds prévu toutes les 6 h (`GET /api/v1/bridge/assets`).
  - **Aucun** worker Redis / BullMQ séparé à ce stade (architecture modulaire sans microservices prématurés).

---

## 2. Cartographie des modules (10 couches logiques — Cahier des charges §3.1)
1. **GENIUS SEO Core** : `server/store.ts`, `shared/types.ts`, migrations SQL `001` & `002`.
2. **SEO API Gateway** : `server.ts`, `server/security.ts` (rate limiting, HMAC-SHA256, anti-rejeu 5 min, anti-SSRF).
3. **Data Collection** : `/api/tracking/script.js`, `/api/tracking/collect` (enveloppe 14 champs, consentement, déduplication).
4. **Data Processing** : rollups journaliers (`analytics_daily_rollups`), déduplication, buffer éphémère 7 j, DLQ.
5. **SEO Engines** : `server/crawlerService.ts`, `server/geminiService.ts`, `server/geniisTools.ts`.
6. **SaaS Web (PWA mobile-first)** : `src/App.tsx`, `src/components/CommandPalette.tsx`, 9 vues dans `src/components/views/`.
7. **WordPress Plugin** : `server/wordpressPlugin.ts` (ZIP téléchargeable `v4.0.0`).
8. **Integration Adapters** : `server/adapters.ts` (8 adaptateurs obligatoires remplaçables) + `server/whatsadsBridge.ts`.
9. **Observability** : `/api/health`, Resource Control Center (16 métriques), journaux d’audit sans jetons/signatures en clair.
10. **Administration** : `AdminInfraView.tsx` (infra SQL, 16 coûts, sécurité/propriété, plans/crédits, feature flags).

---

## 3. État honnête de chaque fonctionnalité (preuves à l’appui)

| Module / Fonctionnalité | Statut réel | Preuves (fichiers / routes) | Limite actuelle |
| :--- | :--- | :--- | :--- |
| Comptes, organisations, sites, projets | **Partielle** | `supabase/migrations/001` & `002`, `server/store.ts`, `POST /api/sites`, `POST /api/projects` | Persistance actuelle en JSON local (`data/genius-seo-store.json`) ; requêtes PostgreSQL réelles + UI Supabase Auth à brancher. |
| Vérification de propriété site | **Partielle** | `POST /api/sites/:id/ownership-challenge`, `POST /api/sites/:id/verify-ownership`, `site_ownership_verifications` | Génération de challenge opérationnelle ; vérification DNS/HTTP distante automatique à finaliser en prod. |
| Audit Express & Technical SEO | **Opérationnelle (local)** | `server/crawlerService.ts`, `POST /api/audit/run`, `AuditView.tsx` | Crawl HTTP réel, anti-SSRF, 0 HTML brut stocké. |
| Search Crawler multi-URL | **Opérationnelle (local)** | `runMultiPageCrawl()`, `POST /api/crawl/run`, `crawl_jobs`, `crawl_pages` | Borné en nombre d’URLs, respect robots/sitemap, hash SHA-256. Pas de rendu JS navigateur headless. |
| Tracking hybride & Analytics natif | **Opérationnelle (local)** | `/api/tracking/script.js`, `/api/tracking/collect`, `AnalyticsView.tsx` | Enveloppe 14 champs, rollups journaliers, purge 7 j. À persister dans PostgreSQL + `pg_cron`. |
| GA4 (comparatif séparé) | **Bloquée (externe)** | `AnalyticsView.tsx` (onglets séparés), `adapters.ts` | Connecteur OAuth officiel Google non implémenté (affiché *indisponible*). |
| Search Control (GSC, Bing, Yandex) | **Bloquée (externe)** | `SearchKeywordsView.tsx`, `adapters.ts` | API officielles OAuth/clés non branchées. |
| Keyword & SERP Tracker | **Partielle** | `SearchKeywordsView.tsx`, `POST /api/keywords`, `serp_observations` | Gestion locale & observations datées ; aucun fournisseur SERP externe branché. |
| Image Lab (Backblaze B2) | **Partielle** | `server/b2Service.ts`, `POST /api/storage/b2/presign-upload`, `MediaContentView.tsx` | Presign S3 réel codé ; en attente des clés `B2_*` pour test live. Pas de compression serveur WebP/AVIF. |
| Video & Audio Lab | **Partielle** | `MediaContentView.tsx`, `b2_media_assets` | Inventaire métadonnées & VideoObject ; pas encore de transcription audio/vidéo réelle. |
| Idea Intelligence & Content Studio | **Opérationnelle (local)** | `server/geminiService.ts`, `POST /api/ai/idea-analyze`, `POST /api/ai/content-brief`, `POST /api/content/:id/approve` | Gemini actif via `@google/genai`, 8 formats, validation humaine. |
| AI Intelligence, Advisor & 10 outils Geniis | **Opérationnelle (local)** | `server/geniisTools.ts`, `POST /api/ai/chat`, `POST /api/integrations/geniis/tools/:toolName`, `IntelligenceHubView.tsx` | Blocage **HTTP 403** vérifié sur actions sensibles sans `humanApproved: true`. |
| Data Network | **Partielle** | `POST /api/data-network/consent`, `IntelligenceHubView.tsx` | Consentement opt-in granulaire et révocable ; agrégation multi-tenant réelle en attente de PostgreSQL. |
| Market Intelligence & Competitor Watch | **Partielle** | `POST /api/competitors`, `competitors`, `IntelligenceHubView.tsx` | Enregistrement domaines publics et vue dédiée ; veille planifiée automatique non active. |
| Business Intelligence & Recovery Center | **Partielle** | `IntelligenceHubView.tsx`, `recovery_incidents` | Revenus étiquetés comme estimés ; incidents distinguant `hypothesis` vs `verified`. |
| E-commerce SEO, Local & Video SEO | **Opérationnelle (local)** | `SpecialtyAgencyView.tsx` | Checklists WooCommerce, `Product` / `LocalBusiness` JSON-LD copiables, NAP. |
| Agency Multi-Clients | **Partielle** | `POST /api/agency/clients`, `agency_clients`, `SpecialtyAgencyView.tsx` | Quotas clients & marque blanche ; isolation RBAC réelle dépend de Supabase Auth + RLS. |
| Autopilot (11 étapes) | **Partielle** | `AuditView.tsx`, `PATCH /api/projects/:id/autopilot-mode`, `autopilot_runs` | Modes `assisté` / `safe_auto` / `avancé` et journalisation ; pas d’application/rollback CMS automatique externe. |
| Plugin WordPress ZIP v4.0.0 | **Partielle** | `server/wordpressPlugin.ts`, `GET /api/wordpress/download` | ZIP réel téléchargeable (2 574 octets vérifiés). Non testé sur un WordPress réel (Yoast/Rank Math/WooCommerce). |
| Spotify Visibility | **Bloquée (externe)** | `SpecialtyAgencyView.tsx` (isolé), `infrastructure.bridges.spotifyConfigured` | API officielle Spotify non branchée. |
| Pont Geniis ↔ GENIUS SEO (4 endpoints + SSO) | **Partielle** | `server.ts`, `server/security.ts`, `POST /api/integrations/geniis/*`, `GET /auth/geniis-sso` | HMAC-SHA256 `X-Geniis-Signature`, anti-rejeu 5 min, SSO 60 s. Non testé contre Geniis réel. |
| Pont WhatsAds ↔ GENIUS SEO | **Partielle** | `server/whatsadsBridge.ts`, `POST /api/v1/integrations/whatsads/webhook`, `GET /api/integrations/whatsads/oauth-specs` | `x-geniis-signature`, `client_id: geniis_native_bridge`, OAuth PKCE documenté, outbox + DLQ. Non testé contre WhatsAds réel. |
| Administration, Resource Control (16 coûts) & Sécurité | **Opérationnelle (local)** | `AdminInfraView.tsx`, `GET /api/admin/supabase-schema/:file`, `POST /api/admin/prune` | 16 métriques exposées, liste blanche SQL vérifiée (404 sur fichier non autorisé). |
| Abonnements, Quotas & Genuis Credits | **Partielle** | `plan_definitions`, `credit_transactions`, `ProductEntitlementAdapter` | Plans configurables non codés en dur, remboursement sur erreur IA ; passerelle de paiement non branchée. |
| PWA mobile native-like | **Opérationnelle (local)** | `vite.config.ts`, `PWAControls.tsx`, `usePWAInstall.ts`, `App.tsx` | Barre inférieure 5 onglets, tiroir *Plus*, `⌘K` / `Ctrl+K`, manifeste + service worker Workbox. |

---

## 4. Cartographie des données (protection Supabase 500 Mo & egress)
- **Migration `001_genius_seo_v4_schema.sql`** : `seo_organizations`, `seo_memberships`, `seo_sites` (avec `genuis_site_key`), `analytics_daily_rollups`, `tracking_events_buffer` (purge 7 j), `seo_audits` (0 HTML brut), `seo_issues`, `seo_keywords`, `b2_media_assets` (métadonnées uniquement, 0 binaire, dédup `sha256_hash`), `bridge_sso_tokens`, `integration_outbox`, `integration_audit_logs`. RLS activé sur `seo_sites`, `seo_audits`, `b2_media_assets`.
- **Migration `002_genius_seo_v4_full_core.sql`** : `seo_projects`, `site_ownership_verifications`, `external_account_links`, `integration_connections`, `integration_grants`, `integration_dlq`, `crawl_jobs`, `crawl_pages`, `serp_observations`, `analytics_anomalies`, `media_variants`, `idea_analyses`, `content_versions`, `competitors`, `recovery_incidents`, `autopilot_runs`, `ai_tasks`, `agency_clients`, `cost_metrics_daily`, `plan_definitions`, `admin_audit_logs`.
- **Fonction de maintenance** : `prune_genius_seo_storage()` (purge événements > 7 j, jetons SSO expirés, logs > 30 j).
- **Médias binaires** : **100 % sur Backblaze B2** via URLs pré-signées PUT/GET (`0` octet binaire en PostgreSQL).

---

## 5. Cartographie des flux
1. **Collecte tracking** : Site client (`script.js` léger) → `POST /api/tracking/collect` → déduplication & buffer 7 j → rollup journalier.
2. **Médias B2** : Navigateur → `POST /api/storage/b2/presign-upload` → PUT direct vers Backblaze B2 → lecture via `B2_PUBLIC_CDN_URL` (Cloudflare recommandé = 0 $ egress).
3. **Geniis → GENIUS SEO** : `POST /api/integrations/geniis/sync-site` / `launch-token` / `site-summary/:id` / `run-audit` signés `X-Geniis-Signature` + `X-Geniis-Timestamp` (±300 s) → SSO `GET /auth/geniis-sso?token=...` (60 s, usage unique).
4. **Agents Geniis → Outils SEO** : `POST /api/integrations/geniis/tools/:toolName` (10 outils bornés ; HTTP 403 si action sensible sans `humanApproved: true`).
5. **WhatsAds ↔ GENIUS SEO** : webhook temps réel `POST /api/v1/integrations/whatsads/webhook` (`x-geniis-signature`) + pull de secours 6 h `GET /api/v1/bridge/assets` + feedback outbox `POST /api/v1/bridge/assets/events` (`seo.audit.completed`, `seo.issue.detected`, `seo.recommendation.created`) + OAuth 2.0 PKCE (`client_id: geniis_native_bridge`).

---

## 6. Matrice des permissions (RBAC/ABAC & agents Geniis)
- **Rôles organisation** : `owner`, `admin`, `editor`, `analyst`, `viewer` (isolation stricte par `organization_id` / RLS Supabase).
- **Scopes Geniis granulaires** : `seo:site:read`, `seo:audit:run`, `seo:analytics:read`, `seo:keyword:read`, `seo:recommendations:read`, `seo:content:draft`, `seo:content:publish`, `seo:technical:propose`, `seo:technical:apply`, `seo:report:export`.
- **13 actions sensibles soumises à validation humaine obligatoire (`SENSITIVE_HUMAN_SCOPES` dans `server/adapters.ts`)** : publication/mise à jour de contenu, suppression de page/média, modification massive de métadonnées, canonical, robots/noindex, redirections, changement d’URL, données structurées critiques, config serveur, paramètres d’indexation, export massif, impact commercial/juridique.

---

## 7. Audit des références obsolètes (`GENUIS REACH`)
- **Résultat du scan dépôt complet** (`grep -rni 'genuis.?reach|genius.?reach|reach_'`) : **0 occurrence active** dans `src/`, `server/`, `shared/`, `supabase/`, `.env.example`, `render.yaml`.
- **Faute de frappe corrigée** : toutes les occurrences erronées `geniiss_native_bridge` et `x-geniiss-signature` ont été remplacées par **`geniis_native_bridge`** et **`x-geniis-signature`** (`.env.example`, `render.yaml`, `server.ts`, `server/store.ts`, `server/whatsadsBridge.ts`, `RAPPORT_ARCHITECTURE_GENIUS_SEO_V4.md`).
- **Correction UI associée** : `src/App.tsx` lit désormais `data.infrastructure.bridges.spotifyConfigured`.

---

## 8. Risques de migration & mitigations
| Risque | Impact | Mitigation prévue |
| :--- | :--- | :--- |
| Saturation disque Supabase (500 Mo) | Critique | 0 binaire en DB, 0 HTML brut, rollups journaliers, `pg_cron` purge 7 j, alerte à 70 %. |
| Croissance egress Supabase (5 Go) | Élevé | Médias sur B2 + Cloudflare CDN, cache mémoire Render 10 s sur `/api/bootstrap`. |
| Fuite inter-tenant | Critique | Activer RLS sur **toutes** les tables `002` (pas uniquement 3 tables de `001`) avant ouverture multi-clients. |
| Échec migration JSON local → PostgreSQL | Moyen | Exécuter `001` puis `002` dans un projet Supabase de staging avant production. |
| Indisponibilité WhatsAds / Geniis | Faible | Adaptateurs locaux + circuit breaker + outbox + DLQ (mode dégradé autonome). |
| Cold start Render Free | Moyen | Health check `/api/health` + passage recommandé à Render Starter si besoin de cron interne permanent. |

---

## 9. Dépendances externes (et audit requis §3.5)
- **Supabase** (PostgreSQL + Auth) : variables à fournir ultérieurement.
- **Backblaze B2 + Cloudflare CDN** : variables `B2_*` à fournir ultérieurement.
- **Render** : Blueprint `render.yaml` aligné avec `.env.example`.
- **Gemini AI** (`@google/genai`) : clé `GEMINI_API_KEY` côté serveur uniquement.
- **OAuth tiers** (GA4, Search Console, Bing, Yandex, Spotify) : clés et implémentations API REST à finaliser.
- **Dépendance externe critique (§3.5 du Prompt Maître)** : le **code source et la documentation technique réelle du pont WhatsAds–Geniis existant** ne sont **pas accessibles** dans cet espace. Les contrats implémentés reposent strictement sur les 2 PDF d’interconnexion fournis et devront être testés contre les instances réelles avant mise en production.

---

## 10. Estimation indicative des coûts (démarrage MVP)
- **Supabase Free Tier** : `0 $ / mois` (500 Mo DB, 5 Go egress — protégé par rollups + B2 + purge 7 j).
- **Backblaze B2** : `0 $ / mois` jusqu’à 10 Go stockés (puis `~0,006 $ / Go / mois`), **0 $ egress** si placé derrière Cloudflare (Bandwidth Alliance).
- **Render** : `0 $ / mois` en plan Free (avec mise en veille) ou `~7 $ / mois` en plan Starter pour disponibilité continue sans cold start.
- **Gemini AI** : variable selon volume de tâches IA (suivi via `ai_tasks` et `resourceCosts` dans le Resource Control Center).

---

## 11. Plan de sauvegarde
- **Base Supabase** : activer les sauvegardes quotidiennes automatisées + export `pg_dump` chiffré avant chaque migration de schéma.
- **Médias Backblaze B2** : activer le *Object Versioning* sur le bucket et la politique de rétention contre suppressions accidentelles.
- **Code & infra** : dépôt Git versionné (GitHub) incluant `render.yaml` et `supabase/migrations/`.
- **Bac à sable local** : copie de `data/genius-seo-store.json` avant toute opération destructive.

---

## 12. Plan de retour arrière (Rollback)
- **Code / Render** : rollback en 1 clic vers le déploiement précédent depuis le tableau de bord Render (`git revert`).
- **Base SQL** : aucune migration destructive sans script de retour arrière associé ; tester chaque nouvelle migration `003+` sur staging avant prod.
- **Autopilot SEO** : workflow obligatoire incluant `snapshot` avant application et action `rollback` dédiée.
- **Ponts externes** : coupure instantanée via révocation de secret (`GENIIS_BRIDGE_SECRET` / `WHATSADS_BRIDGE_SECRET`) ou feature flags sans bloquer l’application principale.

---

## 13. Plan de développement (Phases 0 à 13)
- **Phase 0** : Audit complet, inventaire, zéro GENUIS REACH, correction `geniis` *(terminée)*.
- **Phase 1** : Brancher réellement Supabase PostgreSQL + Supabase Auth (JWT + RLS sur toutes les tables).
- **Phase 2** : Brancher collecte hybride, rollups et `pg_cron` sur PostgreSQL.
- **Phase 3** : Connecter OAuth GA4 réel (comparatif séparé).
- **Phase 4** : Connecter Search Console, Bing et Yandex officiels.
- **Phase 5** : Fournisseur SERP réel + durcissement crawler.
- **Phase 6** : Test live Backblaze B2 + compression WebP/AVIF + transcription Video/Audio Lab.
- **Phase 7–8** : Veille concurrentielle planifiée + agrégation Data Network réelle en PostgreSQL.
- **Phase 9** : Test réel plugin WordPress v4.0.0 (WooCommerce, Yoast/Rank Math, Gutenberg/Elementor) + Spotify OAuth.
- **Phase 10** : Application CMS réelle Autopilot avec snapshot & rollback vérifiés.
- **Phase 11–12** : Recette en direct contre les vraies instances WhatsAds et Geniis (auditer le pont existant).
- **Phase 13** : Déploiement Render, tests de charge, pentest anti-SSRF/CSRF/XSS/rejeu, non-régression bout-en-bout.

---

## 14. Critères d’acceptation (§35 du Cahier des charges)
- Isolation multi-tenant RLS vérifiée entre 2 organisations distinctes.
- Zéro octet média binaire et zéro HTML brut stockés dans Supabase.
- Signatures HMAC (`X-Geniis-Signature` / `x-geniis-signature`), fenêtre anti-rejeu ±300 s et blocage HTTP 403 sans validation humaine validés en direct.
- Déduplication événements, idempotence outbox, DLQ + replay, mode dégradé sans WhatsAds/Geniis fonctionnels.
- Coexistence plugin WordPress vérifiée sans désactiver Yoast ni Rank Math.
- Aucune fonction simulée présentée comme opérationnelle en production.

---

## 15. Décisions humaines attendues avant la Phase 1 / production
1. Valider la stratégie de passage **Render Free → Starter** selon le besoin de disponibilité 24/7.
2. Fournir les identifiants **Supabase**, **Backblaze B2 (+ Cloudflare CDN)**, **Geniis** et **WhatsAds** le moment voulu (après déploiement staging).
3. Donner accès à la documentation/code réel du **pont WhatsAds–Geniis** (§3.5) pour audit contractuel final.
4. Valider les grilles tarifaires finales des plans (`Free`, `Starter`, `Professional`, `Agency`) et les coûts en *Genuis Credits* par tâche IA.
5. Activer ou non les connecteurs optionnels (GA4, GSC, Bing, Yandex, Spotify) pour le lancement initial.
