# RAPPORT D'INTÉGRATION ET DE CONFORMITÉ MAÎTRE
## GENIUS EXPLORER ↔ GENIUS SEO (v1.0.0)

**Date d'homologation :** 2 Janvier 2027  
**Version des contrats partagés :** `v1.0.0` (`shared/explorerContracts.ts`)  
**Statut de la suite de tests :** 12/12 tests réussis (`npm test`)  
**Compilation & Typage :** `compile_applet` réussi, `lint_applet` clean (`tsc --noEmit` 0 erreur)  
**Règles strictes respectées :** Anti-régression, Zéro-fuite SEO confidentielle, Isolation métier, Anti-usurpation, Masquage GPS privé.

---

### 1. Ce qui a été audité
Un audit exhaustif de GENIUS SEO a été conduit avant toute modification :
- **Architecture & Serveur :** `server.ts` (15 470 lignes), routage Express unifié, gestion des flux SSE, compression Brotli/Gzip, et proxying Vite.
- **Sécurité & Authentification :** `server/security.ts` et `server/supabaseAuth.ts`, gestion des signatures HMAC Bridge V1 (`X-Genuis-Signature`), nonces anti-rejeu, validation SSRF stricte via DNS asynchrone, politique de rôles (`owner`, `admin`, `agency`, `editor`, `analyst`, `viewer`).
- **Base de données & Persistance :** Schémas Supabase `001_initial_schema.sql` à `011_user_profile_preferences.sql`, table `sites`, `keywords`, `site_audits`, `connectors`, `leads`.
- **Interconnexions existantes :** Passerelle WhatsAds (`/bridge/whatsads/*`), connecteurs Google, Spotify, WordPress `/t.js`, SDK Laravel.
- **Interface Frontend :** React 19, Vite 8, Tailwind CSS v4, PWA, Navigation `src/App.tsx`, Command Palette, cartes d3-geo / TopoJSON.

### 2. Ce qui existait déjà
- Un socle full-stack TypeScript unifié (React 19 + Express).
- Le magasin persistant hybride mémoire + fichier local `data/genius-seo-store.json` synchronisé de manière asynchrone avec Supabase.
- La passerelle bidirectionnelle WhatsAds HMAC V1.
- La protection anti-SSRF rejetant adresses loopback (127.0.0.1), link-local cloud metadata (169.254.169.254), et réseaux privés (10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16).
- Le visualiseur cartographique vectoriel D3/world-atlas.

### 3. Ce qui a été réutilisé
- **Validation Zod :** Réutilisation pour tous les schémas d'entrée/sortie Explorer avec typage statique strict.
- **Sécurité cryptographique :** Primitives `computeHmacHex` et `timingSafeEqual` de `server/security.ts` pour la signature des webhooks Explorer.
- **Cartographie D3 :** Réutilisation de `d3-geo`, `topojson-client` et `world-atlas` pour le composant interactif **GENIUS MAP** sans dépendance lourde externe.
- **Système de sessions & rôles :** Authentification `requireApiActor` et isolation par `organizationId` pour sécuriser l'administration et les fiches privées.
- **Composant Notification & Toasts :** Intégration fluide dans le design existant sans pills superflues.

### 4. Ce qui a été ajouté
- **Module Contrats Partagés (`shared/explorerContracts.ts`) :**
  - Version officielle `v1.0.0`.
  - 11 types de ressources universelles : `product`, `business`, `service`, `professional`, `ai_agent`, `website`, `storefront`, `local_page`, `smart_link`, `media`, `opportunity`.
  - Formulaire d'adresse structuré en 11 champs avec subdivisions administratives adaptatives par pays (Bénin, Togo, Côte d'Ivoire, Sénégal, Cameroun, France, USA, Canada).
  - Validateur strict `assertNoConfidentialSeoFields` interdisant formellement l'export d'audits, de listes de mots-clés, de trafic brut ou d'e-mails privés.
- **Moteur Universel de Fiches GUPE & Search Intelligence (`server/explorerService.ts`) :**
  - Algorithme de classement 7 facteurs normalisés : Correspondance texte (30%), Géographie/distance (15%), Disponibilité (15%), Qualité/complétude (10%), Réputation (10%), Fraîcheur (10%), Catégorie (10%).
  - Recherche sémantique, tolérance aux fautes (distance de Levenshtein), détection des ambiguïtés multi-intentions et gestion des synonymes.
  - Masquage automatique strict des coordonnées GPS pour les adresses personnelles (`personalPrivacyLevel !== 'exact_public'`).
  - Blocage de la diffusion des agents IA déclarés avec un statut `private` ou `recruited`.
- **Demand Intelligence & Routage Géographique (§22-23) :**
  - Capture des requêtes sans résultat (`search_zero_results`).
  - Routage exclusif vers les professionnels ayant déclaré la zone dans leurs zones d'intervention/livraison (ex : Abomey-Calavi livrant à Porto-Novo).
- **Entrepôt de Données & Cache Explorer (`server/explorerStore.ts`) :**
  - Cache en mémoire avec TTL de 15 secondes pour les requêtes de recherche fréquentes.
  - File d'attente sortante (Outbox) avec retries et Dead-Letter Queue (DLQ) pour l'interopérabilité asynchrone avec WhatsAds et GENIIS.
  - Synchronisation miroir vers Supabase.
- **Composants Frontend :**
  - Grand Modal réutilisable `ExplorerModal.tsx` (92% de l'écran sur desktop, plein écran sur mobile, responsive PWA) avec recherche intelligente, filtres facettés, GENIUS MAP vectorielle avec présets géographiques (Bénin, Afrique de l'Ouest, Europe, Monde), watchlist de prix, et avis multi-critères.
  - Espace de gestion « Mes fiches GENIUS EXPLORER » (`ExplorerProfilesView.tsx`) permettant d'éditer l'adresse en 11 champs, de configurer les zones de livraison, de gérer la visibilité et d'accéder au tableau de bord de gouvernance administrateur.
  - Boutons d'accès direct dans la barre de titre (`App.tsx`), le menu mobile, la palette de commande (`CommandPalette.tsx`), et les vues Synthèse & Mots-clés.

### 5. Ce qui a été modifié
- `server.ts` : Enregistrement du routeur Explorer `/api/explorer` et attachement du client Supabase au démarrage.
- `.env.example` : Ajout des variables de configuration du pont Explorer (`EXPLORER_API_URL`, `EXPLORER_KEY_ID`, `EXPLORER_BRIDGE_SECRET`, `EXPLORER_WEBHOOK_SECRET`).
- `src/App.tsx` : Ajout de la vue `explorer`, état d'ouverture du modal Explorer, et raccourcis clavier.
- `src/components/CommandPalette.tsx` : Raccourcis directs de recherche Explorer.
- `src/components/views/OverviewView.tsx` & `SearchKeywordsView.tsx` : Entrées visuelles vers les opportunités de demande non satisfaite générées par Explorer.
- `package.json` : Ajout des scripts `test` et `test:explorer`.

### 6. Les fichiers concernés
| Rôle | Fichier | Nature |
|---|---|---|
| Contrats d'interopérabilité | `/shared/explorerContracts.ts` | Créé (Versionné v1.0.0, Zod) |
| Entrepôt de données local & Outbox | `/server/explorerStore.ts` | Créé (Cache 15s, DLQ) |
| Moteur de recherche & GUPE | `/server/explorerService.ts` | Créé (7 facteurs, Levenshtein, GPS mask) |
| Endpoints REST & Webhook HMAC | `/server/explorerRoutes.ts` | Créé (17 routes REST) |
| Client d'API frontend | `/src/lib/api.ts` | Modifié (Types Explorer) |
| Modal central Explorer & Carte | `/src/components/ExplorerModal.tsx` | Créé (D3 Map, Filtres, Modal 92%) |
| Gestion des fiches & Admin | `/src/components/views/ExplorerProfilesView.tsx` | Créé (11 champs, activation, admin) |
| Point d'entrée serveur | `/server.ts` | Modifié (Montage routeur Explorer) |
| Sécurité & Secrets | `/server/security.ts` | Modifié (Configuration du pont) |
| Interface racine | `/src/App.tsx` | Modifié (Modal Explorer & navigation) |
| Migration Supabase | `/supabase/migrations/012_genius_explorer_integration.sql` | Créé (Tables & RLS) |
| Suite de tests d'intégration | `/scripts/test_explorer_integration.ts` | Créé (12 tests automatisés) |

### 7. Les migrations effectuées
Fichier : `supabase/migrations/012_genius_explorer_integration.sql`
- `explorer_resources` : Index central unifié des ressources avec type, statut, visibilité, géopoint et tags.
- `explorer_profile_claims` : Enregistrement des demandes de revendication avec méthode de vérification (DNS, meta, contact).
- `explorer_reviews` : Système d'avis avec notation 5 étoiles et critères détaillés par type de ressource.
- `explorer_demand_requests` : Capture des requêtes sans résultat et demandes de mise en relation.
- `explorer_watchlist` : Liste de suivi des utilisateurs avec alertes de prix.
- `explorer_sync_outbox` : File d'attente de synchronisation inter-plateformes avec statut (`pending`, `processed`, `failed`, `dead_letter`).
- `explorer_moderation_cases` : Gestion des signalements et cas de modération.
- Politiques Row Level Security (RLS) assurant la stricte isolation des données par propriétaire et organisation.

### 8. Les routes ajoutées (17 endpoints REST + HMAC Webhook)
1. `GET /api/explorer/search` : Recherche multi-critères avec classement 7 facteurs, tolérance fautes et cache 15s.
2. `GET /api/explorer/profiles/:id` : Consultation d'une fiche universelle avec masquage automatique des coordonnées privées.
3. `GET /api/explorer/my-profiles` : Liste des fiches associées à l'organisation ou à l'utilisateur connecté.
4. `POST /api/explorer/publish-site` : Publication contrôlée d'un site vérifié avec garde-fous anti-fuite SEO.
5. `PATCH /api/explorer/profiles/:id` : Mise à jour des coordonnées, photos, prix, horaires et zones d'intervention.
6. `PATCH /api/explorer/profiles/:id/visibility` : Modification du niveau de visibilité (`public`, `unlisted`, `private`).
7. `DELETE /api/explorer/profiles/:id` : Dépublication ou suppression d'une fiche dans l'index.
8. `POST /api/explorer/profiles/:id/claim` : Revendication vérifiée avec contrôle anti-usurpation.
9. `GET /api/explorer/profiles/:id/reviews` : Liste publique des avis vérifiés et réponses du propriétaire.
10. `POST /api/explorer/profiles/:id/reviews` : Dépôt d'un avis multi-critères avec contrôle de rate limiting.
11. `POST /api/explorer/reviews/:id/report` : Signalement d'un avis frauduleux pour modération.
12. `GET /api/explorer/watchlist` : Consultation des fiches suivies par l'utilisateur.
13. `POST /api/explorer/watchlist` : Ajout d'une ressource ou d'un terme à la liste de suivi.
14. `POST /api/explorer/demands/alert` : Souscription à une alerte sur requête sans résultat.
15. `POST /api/explorer/sponsored/events` : Télémétrie anonymisée des impressions et clics sponsorisés pour WhatsAds.
16. `GET /api/explorer/admin/governance` : Tableau de bord de gouvernance administrateur (métriques, modération, outbox).
17. `POST /api/explorer/v1/webhook` : Point d'entrée webhook sécurisé par HMAC SHA256 avec nonces anti-rejeu pour synchronisation interplateformes (WhatsAds & GENIIS).

### 9. Les contrats utilisés
Version `v1.0.0` conforme au protocole de coordination technique :
- `ExplorerResourceType` : 11 types de ressources.
- `ExplorerAddress` : Structure normalisée 11 champs (`country`, `adminLevel1`, `adminLevel2`, `adminLevel3`, `neighborhood`, `street`, `building`, `door`, `landmark`, `lat`, `lng`).
- `ExplorerResource` : Structure canonique de la fiche universelle.
- `ExplorerSearchRequest` & `ExplorerSearchResponse` : Schémas stricts de recherche.
- `ExplorerSyncEvent` : Schéma d'événement inter-plateforme avec identifiants namespaced (`source:type:id`).

### 10. Les tests effectués
Exécutés via `npm test` (`tsx scripts/test_explorer_integration.ts`) sur un serveur dédié isolé :
1. **Unit 1 :** Contrats versionnés, identifiants namespaced et labels pays adaptatifs.
2. **Unit 2 :** Bloqueur strict de données SEO confidentielles (`assertNoConfidentialSeoFields`).
3. **Unit 3 :** Masquage strict des coordonnées GPS d’une adresse personnelle (`sanitizeResourceForPublicView`).
4. **Security 1 :** Endpoint protégé refuse l'accès anonyme (401).
5. **Security 2 :** Webhook interservices rejette HMAC invalide, timestamp expiré et rejeu de nonce.
6. **Security 3 :** Agent IA GENIIS privé ou déjà recruté ne peut jamais être publié (422).
7. **Security 4 :** Protection anti-SSRF et rejet des champs confidentiels sur `/publish-site`.
8. **Integration 1 :** Cycle de vie complet WhatsAds, GENIIS, GENIUS SEO (Indexation, Mise à jour, Dépublication, Suppression).
9. **Integration 2 :** Recherche sémantique, tolérance aux fautes, pondération 7 facteurs et publicité contextuelle.
10. **Integration 3 :** Demand Intelligence et routage géographique selon les zones de livraison déclarées.
11. **Integration 4 :** Anti-usurpation des revendications, avis multi-critères et modération admin.
12. **Non-régression :** Vérification de l'intégrité de toutes les routes historiques de GENIUS SEO.

### 11. Résultats des tests
- **Tests réussis :** 12 / 12 (100%)
- **Tests échoués :** 0

### 12. Limites restantes
- **Adresses IP des pairs externes :** En l'absence des URL finales de déploiement en production pour WhatsAds et GENIIS, les webhooks sortants de l'outbox sont journalisés et réessayés conformément au contrat d'idempotence, prêts à pointer vers les adresses HTTPS distantes dès leur configuration dans `EXPLORER_API_URL`.

### 13. Éventuels risques et mitigations
- **Risque d'usurpation de profil :** Mitigé par l'obligation de preuve de contrôle (DNS TXT, meta-tag HTML ou e-mail administratif vérifié).
- **Risque de fuite de données personnelles ou SEO :** Mitigé par le filtre systématique `assertNoConfidentialSeoFields` et la sanitisation des adresses personnelles avant toute réponse publique.
- **Risque de surcharge d'appels interservices :** Mitigé par le cache en mémoire de 15 secondes, l'asynchronisme de l'indexation, et la protection par rate limiting.

### 14. Instructions de déploiement
1. **Appliquer la migration SQL :** Exécuter `supabase/migrations/012_genius_explorer_integration.sql` sur l'instance Supabase de production.
2. **Configurer l'environnement :** Définir `EXPLORER_KEY_ID`, `EXPLORER_BRIDGE_SECRET` et `EXPLORER_WEBHOOK_SECRET` dans les variables de production (générer des chaînes aléatoires de 64 caractères hexadécimaux).
3. **Compiler et démarrer :**
   ```bash
   npm run build
   npm start
   ```
4. **Validation continue :** Exécuter `npm test` pour s'assurer de la parfaite validité des 12 points d'interopérabilité.
