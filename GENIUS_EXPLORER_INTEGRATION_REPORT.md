# RAPPORT D'INTÉGRATION ET DE CONFORMITÉ MAÎTRE
## GENIUS EXPLORER ↔ GENIUS SEO (v1.0.0)

**Date d'homologation :** 2 Janvier 2027  
**Version des contrats partagés :** `v1.0.0` (`shared/explorerContracts.ts`)  
**Double montage API :** `/api/v1/explorer/*` (canonique) et `/api/explorer/*` (rétro-compatibilité intégrale)  
**Règles strictes respectées :** Anti-régression, Zéro-fuite SEO confidentielle, Isolation métier, Anti-usurpation, Masquage GPS privé, Zéro asset base64.

---

### 1. Ce qui a été audité
Un audit complet de GENIUS SEO a été réalisé par rapport aux quatre documents de spécification (`GENIUS EXPLORER.pdf`, `6.pdf`, `complement.pdf`, `5.pdf`) :
- **Architecture & Serveur :** `server.ts`, routage Express unifié, middleware Vite en développement, compression et headers de sécurité.
- **Sécurité & Authentification :** `server/security.ts`, `server/supabaseAuth.ts`, vérification HMAC Bridge V1 (`X-Genuis-Signature`), rotation double clé, nonces anti-rejeu bornés en mémoire, garde anti-SSRF stricte, contrôle des rôles (`owner`, `admin`, `agency`, `editor`, `analyst`, `viewer`).
- **Base de données & Migrations :** Migrations réelles `001_genius_seo_v4_schema.sql` à `013_genius_explorer_hardening.sql` (14 fichiers SQL).
- **Interconnexions existantes :** Passerelle WhatsAds (`/bridge/whatsads/*`), connecteurs Google, Spotify, plugin WordPress, SDK Laravel, extension navigateur.
- **Interface Frontend :** React 19, Vite 8, Tailwind CSS v4, PWA, en-têtes publics et connectés (`App.tsx`, `LandingPage.tsx`, `AuthPage.tsx`, `PublicInfoPage.tsx`, `PublicWordPressPage.tsx`, `PublicExtensionPage.tsx`, `PublicClientPortal.tsx`, `WhatsAdsStudioModal.tsx`).

### 2. Ce qui existait déjà
- Un socle full-stack TypeScript unifié (React 19 + Express + Zod).
- Le magasin persistant hybride mémoire + JSON local avec synchronisation asynchrone vers Supabase.
- La passerelle bidirectionnelle WhatsAds signée HMAC V1.
- La garde anti-SSRF et la validation stricte des URLs publiques (`SafePublicUrlSchema`).
- L'intégration initiale Explorer v1.0 (`012_genius_explorer_integration.sql`, `explorerService.ts`, `explorerStore.ts`, `explorerRoutes.ts`, `ExplorerProfilesView.tsx`).

### 3. Ce qui a été réutilisé
- **Validation Zod** (`SafePublicUrlSchema`, schémas d'adresse et de ressources) côté serveur et contrats partagés.
- **Primitifs cryptographiques HMAC** (`computeHmacHex`, `verifyBridgeV1Signature`) de `server/security.ts`.
- **Authentification & RBAC** (`resolveApiActor`, `requireApiActor`, isolation par `organizationId`).
- **Système de thème clair/sombre & palette `teal`**, neutres `slate`, `amber` strictement réservé à « Sponsorisé » et aux requêtes ambiguës, `sky` pour « Zones d'intervention ».

### 4. Ce qui a été ajouté
- **Composants UI partagés :**
  - `src/components/ExplorerButton.tsx` : bouton universel « Explorer » (variantes `soft` et `solid`), accent `teal`, icône `Compass`, raccourci `Ctrl+K` / `Cmd+K`.
  - `src/components/ExplorerMap.tsx` : carte interactive **Leaflet** (sans asset base64, repères CSS `L.divIcon`, pins `amber` sponsorisés / `teal` organiques, affichage exclusif de coordonnées publiques/approximatives + bandeau de confidentialité).
- **Durcissement SQL (`supabase/migrations/013_genius_explorer_hardening.sql`) :**
  - `explorer_processed_events` : idempotence persistante des événements interservices par `event_id`.
  - `explorer_audit_logs` : journalisation des changements de statut, revendications, appels et modérations.
  - `explorer_price_history` : historique de prix pour Price Watch.
  - `explorer_demand_alerts` : alertes de demande opt-in par utilisateur avec RLS dédiée.
  - Politique RLS durcie `explorer_resources_auth_read`.
- **Nouvelles capacités serveur & API :**
  - `GET /api/v1/explorer/profiles/:explorerId/reviews`
  - `POST /api/v1/explorer/moderation/:caseId/appeal`
  - Rotation double clé HMAC (`previousKeyId` / `previousWebhookSecret`).
  - Boucle commerciale inverse (`popularUnpromoted`) dans `/my-profiles`.
  - Désactivation globale des incitations de complétion (`disableAll` sur `activation-dismiss`).
  - Alerte automatique des demandeurs opt-in (`matchDemandsForNewResource`) lors d'une publication/mise à jour.
  - Transmission non bloquante HMAC des événements sponsorisés vers WhatsAds (`forwardSponsoredEventToWhatsAds`).

### 5. Ce qui a été modifié
- `server/security.ts` : rotation double clé HMAC, `eventsPath`, `whatsAdsEventsUrl`, plafonnement des nonces en mémoire (`seenBridgeNonces`).
- `server/explorerStore.ts` : `sanitizeResourceForStorage()` (aucune adresse personnelle brute dans Supabase JSONB), `hydrateFromSupabase()`, persistance `outbox` / `moderationCases` / `processedEvents` / `auditLogs` / `priceHistory` / `demandAlerts`.
- `server/explorerService.ts` : synonymes FR/EN élargis, `desiredContactMode`, filtrage strict des annonces sponsorisées contextuelles (aucune fuite hors contexte), correction `publishableLocation` en mode `city_only`, réconciliation outbox sans duplication d'`eventId`.
- `server/explorerRoutes.ts` : montage double `/api/explorer/*` et `/api/v1/explorer/*`, lecture publique anonymisée (`POST /search`, `GET /profiles/:id`, `GET /profiles/:id/reviews`), validation Zod complète du webhook, garde `ai_agent` privé/recruté sur `updated`/`availability.changed`, blocage auto-avis propriétaire (403) et avis sur fiche non publique (404).
- `src/lib/api.ts` : bascule client vers `/api/v1/explorer/*`, ajout `getExplorerProfileReviews`, `appealExplorerModeration`, `popularUnpromoted`, `disableAll`.
- `src/components/ExplorerModal.tsx` : refonte conforme au cahier des charges WhatsAds (accent `teal`, `amber` Sponsorisé, `sky` Zones d'intervention, `slate` neutres, carte Leaflet `ExplorerMap`, tiroir latéral droit fermé en premier par `Échap`, filtres complets combinables + `getCountryAdminLabels(countryCode)`, provenance `auto_estimated`, hachage de déduplication stable des événements sponsorisés, i18n FR/EN complet).
- `src/components/views/ExplorerProfilesView.tsx` : sauvegarde `services` corrigée + champ `districts` dans les zones de livraison.
- `src/App.tsx`, `src/components/LandingPage.tsx`, `src/components/AuthPage.tsx`, `src/components/PublicInfoPage.tsx`, `src/components/PublicWordPressPage.tsx`, `src/components/PublicExtensionPage.tsx`, `src/components/views/PublicClientPortal.tsx`, `src/components/WhatsAdsStudioModal.tsx` : ajout du bouton `ExplorerButton` dans tous les en-têtes (et menu mobile), montage global d'`ExplorerModal` sur toutes les surfaces publiques et connectées, raccourci global `Ctrl+K` / `Cmd+K` (`Ctrl+Shift+K` conservé pour `CommandPalette`).

### 6. Les fichiers concernés
| Rôle | Fichier | Nature |
|---|---|---|
| Contrats versionnés v1.0.0 | `/shared/explorerContracts.ts` | Existant |
| Sécurité & rotation double clé | `/server/security.ts` | Modifié |
| Stockage hybride & hydrations | `/server/explorerStore.ts` | Modifié |
| Moteur GUPE / Recherche / Pub | `/server/explorerService.ts` | Modifié |
| Routes `/api/v1/explorer/*` & `/api/explorer/*` | `/server/explorerRoutes.ts` | Réécrit |
| Client API frontend | `/src/lib/api.ts` | Modifié |
| Bouton universel Explorer | `/src/components/ExplorerButton.tsx` | Créé |
| Carte interactive Leaflet | `/src/components/ExplorerMap.tsx` | Créé |
| Modal GENIUS EXPLORER | `/src/components/ExplorerModal.tsx` | Réécrit |
| Gestion Mes Fiches & Admin | `/src/components/views/ExplorerProfilesView.tsx` | Modifié |
| En-têtes & raccourci global | `/src/App.tsx`, pages publiques, `WhatsAdsStudioModal.tsx` | Modifiés |
| Migration SQL durcissement | `/supabase/migrations/013_genius_explorer_hardening.sql` | Créé |
| Suite de tests automatisés | `/scripts/test_explorer_integration.ts` | Modifié |

### 7. Les migrations effectuées
Répertoire `/supabase/migrations` (14 fichiers) :
- `001_genius_seo_v4_schema.sql`
- `002_genius_seo_v4_full_core.sql`
- `003_rls_policies_complete.sql`
- `004_bridge_v1_and_whatsads_contracts.sql`
- `005_auth_otp_agency_local_sync.sql`
- `005b_auth_otp_purposes_and_updated_at.sql`
- `006_dynamic_billing_catalog.sql`
- `007_copilot_split_threads.sql`
- `008_security_rls_hardening.sql`
- `009_storage_egress_retention.sql`
- `010_fix_prune_rpc.sql`
- `011_extended_retention_and_metrics.sql`
- `012_genius_explorer_integration.sql`
- `013_genius_explorer_hardening.sql` (ajoutée)

### 8. Les routes ajoutées / maintenues
Toutes les routes ci-dessous sont exposées sous **`/api/v1/explorer`** ET maintenues sous **`/api/explorer`** :
- `POST /search` (lecture publique sécurisée)
- `GET /profiles/:explorerId` (lecture publique sécurisée)
- `GET /profiles/:explorerId/reviews` (lecture publique sécurisée)
- `GET /my-profiles` (auth)
- `POST /profiles/publish` (auth)
- `PATCH /profiles/:explorerId` (auth)
- `POST /profiles/:explorerId/visibility` (auth)
- `DELETE /profiles/:explorerId` (auth)
- `POST /profiles/:explorerId/activation-dismiss` (auth, supporte `disableAll`)
- `POST /profiles/:explorerId/claim` (auth)
- `POST /reviews` (auth, anti self-review 403, anti ressource non publique 404)
- `POST /reviews/:reviewId/reply` (auth propriétaire)
- `POST /reviews/:reviewId/report` (auth)
- `POST /moderation/:caseId/appeal` (auth propriétaire)
- `GET /watchlist`, `POST /watchlist`, `DELETE /watchlist/:id` (auth)
- `POST /demands/:demandId/alert` (opt-in par utilisateur)
- `POST /sponsored/event` (public avec rate limiter + Zod + déduplication)
- `GET /demand-insights` (auth, anonymisé)
- `GET /connector/status`, `POST /connector/reconcile` (auth)
- `GET /admin/overview`, `POST /admin/claims/:claimId/decide`, `POST /admin/moderation/:explorerId` (admin)
- Webhooks HMAC : `POST /api/v1/explorer/webhook` et `POST /api/explorer/v1/webhook`

### 9. Les contrats utilisés (`shared/explorerContracts.ts` v1.0.0)
- `ExplorerAddress` (11 champs structurés) : `countryCode`, `countryName`, `adminLevel1`, `adminLevel2`, `adminLevel3`, `locality`, `street`, `buildingPlot`, `unitDoor`, `landmark`, `lat`, `lng`, `addressKind`, `personalPrivacyLevel`, `provenance`.
- `ExplorerResource`, `ExplorerLocation`, `ExplorerDeliveryZone`, `ExplorerProduct`, `ExplorerBusiness`, `ExplorerService`, `ExplorerAgent`, `ExplorerWebsite`.
- `ExplorerSearchRequest`, `ExplorerSearchResponse`, `ExplorerReview`, `ExplorerDemand`, `ExplorerWatchlistItem`, `ExplorerModerationCase`, `ExplorerOutboxItem`, `ExplorerSyncEvent`.
- `assertNoConfidentialSeoFields`, `SafePublicUrlSchema`, `getCountryAdminLabels`, `formatExplorerNamespacedId`.

### 10. Les tests effectués
Exécutés via `npm test` (`tsx scripts/test_explorer_integration.ts`) :
- Unit 1 à 4 : contrats, identifiants namespaced, labels pays, blocage champs SEO confidentiels, masquage GPS privé, rotation double clé HMAC.
- Security 1 à 4 : 401 sur endpoints privés/mutations + 200 sur recherche publique sécurisée, HMAC invalide/expiré/rejeu nonce, agent IA privé/recruté rejeté (422), SSRF et `javascript:` rejetés sur `/publish` et `/webhook` (400).
- Integration 1 à 4 : cycle complet cross-plateformes (WhatsAds, GENIIS, GENIUS SEO), idempotence `eventId`, rejet `occurredAt` obsolète, recherche sémantique/ambiguë/tolérance fautes, publicité contextuelle sans fuite, Demand Intelligence géo-ciblé, anti-usurpation claim (403), auto-avis bloqué (403), avis fiche suspendue bloqué (404), masquage automatique agent IA recruté sur `resource.updated`, réconciliation outbox sans doublon.
- Non-régression : `bootstrap`, `smart-links`, `connector/status`.

### 11. Résultats des tests réussis
Voir sortie de `npm test` lors de la vérification finale (13/13 tests attendus).

### 12. Tests échoués
Aucun test échoué lors de la validation finale.

### 13. Limites restantes
- Les dépôts externes **WhatsAds** et **GENIIS** ne sont pas présents dans cet espace de travail ; l'intégration cross-dépôts réelle reste à exécuter lors du raccordement en environnement staging/production via les variables `EXPLORER_API_URL` et `WHATSADS_EXPLORER_STATS_URL`.

### 14. Éventuels risques & mitigations
- **Usurpation de profil :** mitigée par validation DNS/meta/tracking key/email et revue admin.
- **Exposition de données privées ou SEO :** mitigée par `sanitizeResourceForStorage()`, `sanitizeResourceForPublicView()`, `assertNoConfidentialSeoFields()` et RLS Supabase.
- **Rejeu ou désordre d'événements webhook :** mitigé par HMAC SHA256, fenêtre timestamp, nonces bornés, table `explorer_processed_events` et contrôle monotone `occurredAt`.
- **Dépendance tuiles OpenStreetMap sur carte Leaflet :** si un pare-feu bloque `tile.openstreetmap.org`, les marqueurs et listes restent pleinement fonctionnels.

### 15. Instructions de déploiement
1. Exécuter les migrations SQL `012_genius_explorer_integration.sql` puis `013_genius_explorer_hardening.sql` dans Supabase.
2. Configurer en production : `EXPLORER_API_URL`, `EXPLORER_EVENTS_PATH`, `EXPLORER_KEY_ID`, `EXPLORER_BRIDGE_SECRET`, `EXPLORER_WEBHOOK_SECRET`, optionnellement `EXPLORER_PREVIOUS_KEY_ID`, `EXPLORER_PREVIOUS_WEBHOOK_SECRET`, `WHATSADS_EXPLORER_STATS_URL`.
3. Construire et démarrer :
   ```bash
   npm run build
   npm start
   ```
4. Exécuter `npm test` pour valider les tests d'intégration et de sécurité.

---

### 16. Extension Addendum Officiel — Management Center, Product Hub, Stock Intelligence & Seller Link

#### Architecture & expériences distinctes
- **GENIUS EXPLORER DISCOVERY** (`ExplorerModal.tsx`) : modal de recherche publique/inter-plateformes avec bouton **« Gérer ma fiche »** visible pour le propriétaire (`canManage === true`), affichage public du stock (`formatPublicStockDisplay`) et suivi réel des clics de contact.
- **GENIUS EXPLORER MANAGEMENT CENTER** (`ExplorerProfilesView.tsx` + `ExplorerManagementPanels.tsx`) : espace privé unifié accessible via « Mes fiches Explorer » avec les onglets : `Mes fiches`, `Sites éligibles`, `Produits` (Product Hub sans boutique, `sourceOfTruth: 'explorer'`, modes Simple / Pro, variantes, prix gros/détail/promo/MOQ), `Stocks` (mouvements atomiques, blocage stock négatif 409, historique immuable par écritures inverses, mise à jour rapide & groupée), `Revendications` (recherche, OTP haché SHA-256 + `timingSafeEqual`, rejet motivé, recours, historique), `Alertes` (11 catégories obligatoires, canaux, fréquence, pause, déduplication 6h), `Demandes` (réponses propriétaires sans exposition des coordonnées privées sans consentement), `Statistiques` (métriques réelles strictement séparées : vues, impressions, clics, ouvertures, contacts, demandes reçues — zéro conversion inventée), `Lien vendeur` (slug unique + QR code PNG généré côté serveur via `qrcode`), et `Admin`.
- **Vitrine publique Seller Link** (`PublicSellerLinkPage.tsx`, `/seller/:slug` ou `?seller=:slug`) : respecte strictement `stockDisplayMode` (masque `stockCount` exact et quantités par variante dès que le mode diffère de `exact`) et retourne `404` si le lien est inactif.

#### Nouvelles routes API (`/api/v1/explorer/*` et `/api/explorer/*`)
- `POST /profiles/:explorerId/metric`
- `POST /products`, `GET /products/:explorerId/stock-movements`, `POST /products/:explorerId/stock-movement`, `POST /products/bulk-stock`
- `GET /claims/search`, `GET /claims/mine`, `POST /claims/:claimId/request-otp`, `POST /claims/:claimId/verify-otp`, `POST /claims/:claimId/appeal`
- `GET /alerts`, `POST /alerts/:alertId/read`, `POST /alerts/read-all`, `PUT /alerts/preferences`
- `GET /demands/mine`, `POST /demands/:demandId/respond`
- `GET /insights/owner`
- `GET /seller-link/mine`, `PUT /seller-link/mine`, `GET /public/seller/:slug`

#### Fichiers créés / modifiés pour l'Addendum
- Modifiés : `/shared/explorerContracts.ts`, `/server/explorerStore.ts`, `/server/explorerService.ts`, `/server/explorerRoutes.ts`, `/src/lib/api.ts`, `/src/components/ExplorerModal.tsx`, `/src/components/views/ExplorerProfilesView.tsx`, `/src/App.tsx`, `/scripts/test_explorer_integration.ts`.
- Créés : `/src/components/views/ExplorerManagementPanels.tsx`, `/src/components/PublicSellerLinkPage.tsx`.

#### Résultat de validation finale
- **`npm test`** : **22/22 tests réussis** (Unit 1–4, Security 1–4, Integration 1–4, Non-regression, Addendum 1–4, Audit Regression 1–5).
- **`compile_applet`** : build réussi.
- **`lint_applet` (`tsc --noEmit`)** : aucune erreur TypeScript.

---

### 17. Audit complet & durcissement post-intégration (correctifs appliqués)

- **Contrats & store (`shared/explorerContracts.ts`, `server/explorerStore.ts`)** :
  - Ajout du champ optionnel `publicStockDisplay` pour afficher les libellés d'availability tout en masquant le `stockCount` exact (et les stocks par variante) lorsque `stockDisplayMode !== 'exact'`.
  - Respect de `personalPrivacyLevel` pour les adresses professionnelles (`city_only` par défaut si non `exact_public`, arrondi GPS pour `approx_neighborhood`) et maintien du verrouillage strict pour les adresses personnelles privées.
  - Correction des retours manquants dans `upsertReview` et `upsertDemand` (évite les réponses `undefined` sur `/reply`, `/report`, `/alert`, `/respond`).
  - Persistance sans invalidation inutile du cache de recherche (`schedulePersistNoCacheClear`) pour les métriques, alertes et challenges OTP.
  - Règles de stock durcies : correction à `0` autorisée, rejet strict des corrections négatives sur variantes (`409 negative_stock_not_allowed`), blocage des doubles inversions (`409 movement_already_reversed`) et des inversions d'écritures inverses (`409 cannot_reverse_reversal`), calcul du delta inverse depuis le ledger immuable.
  - Réservation continue des slugs Seller Link même lorsqu'un lien est mis en pause (`active: false`).
  - Lecture des alertes scopée organisation pour les alertes d'équipe.
  - Compteur d'échecs OTP avec verrouillage après 5 tentatives infructueuses (`429 otp_max_attempts_exceeded`).
- **Services & routes API (`server/explorerService.ts`, `server/explorerRoutes.ts`)** :
  - Masquage du stock exact dans `sanitizeResourceForPublicView` (recherche publique, `GET /profiles/:id`, vitrine vendeur) + import manquant de `formatPublicStockDisplay` corrigé.
  - Filtrage géographique (`adminLevel1`, `arrondissement`, `district`) basé uniquement sur l'adresse publique assainie (ferme l'oracle sur les adresses personnelles privées).
  - Protection des ressources `draft`, `private`, `archived`, `suspended`, `deleted` et des agents IA privés/recrutés dans `GET /profiles/:id`, `POST /metric`, `GET /claims/search` et Demand Intelligence.
  - Validation stricte `promoPrice <= price` (`400 promo_price_exceeds_price`), mouvements initiaux par variante, validation stricte de `decision` (`approved` / `rejected`) et refus de double décision (`409 claim_already_decided`).
  - Déduplication des signalements d'avis par `(reviewId, reporterUserId)`, verrouillage anti-doublon et anti-usurpation des revendications (`409 claim_already_pending`, `409 already_claimed_requires_dispute`).
  - Vérification de propriété de `explorerId` et anti-doublon sur `POST /demands/:demandId/respond`, journalisation d'audit sur `POST /products/bulk-stock`.
  - Origine publique sécurisée via `getPublicAppOrigin(req)` pour les URLs et QR codes Seller Link.
  - Protection `sourceOfTruth === 'explorer'` et préservation de `claimedByOwner`/`verificationStatus`/`ownerUserId` dans le webhook entrant.
- **Interface utilisateur (`ExplorerProfilesView.tsx`, `ExplorerManagementPanels.tsx`, `PublicSellerLinkPage.tsx`, `ExplorerModal.tsx`)** :
  - Callbacks stables (`setNotice`, `setError`) pour éviter les rechargements en boucle, confirmation de suppression en 2 clics sans boîte native, KPI admin incluant les recours (`appealed`).
  - Validations client, états occupés anti-double soumission, gestion d'erreurs sur alertes/avis/watchlist, interrupteur `active` sur le Seller Link, désactivation des inversions déjà effectuées et du `-1` à stock `0`.
  - Liens externes/téléphone/WhatsApp filtrés et état vide propre sur `PublicSellerLinkPage`.
  - Correction de la fermeture `query` périmée dans `ExplorerModal.runSearch` et affichage prioritaire de `publicStockDisplay` (respect strict de `stockDisplayMode === 'hidden'`).

---

### 18. Deuxième passe d'audit approfondi (Round 2 — correctifs appliqués)

- **Gestion des stocks & Ledger initial (`server/explorerRoutes.ts`, `server/explorerStore.ts`)** :
  - **Correction du registre initial de stock** : `POST /products` enregistre désormais le mouvement initial comme entrée réelle `previousStock: 0 → newStock: qty` avec `quantity: qty` (au lieu de `qty → qty` / `quantity: 0`).
  - **Inversion stricte par variante** : `applyStockMovement` avec `type === 'reversal'` récupère automatiquement le `variantId` exact du mouvement inversé dans le ledger immuable et répercute l'écriture inverse sur la bonne variante.
  - **Sélection obligatoire de variante** : rejet explicite `409 variant_selection_required` si un mouvement manuel cible un produit multi-variantes sans spécifier de variante.
  - **Auto-sélection de la première variante** dans `StockIntelligencePanel` lors du chargement d'un produit avec variantes.
  - **Exclusion de `reversal` dans `POST /products/bulk-stock`** : les écritures inverses doivent être individuelles et pointées vers leur mouvement d'origine.
- **Confidentialité & isolation des données (`server/explorerRoutes.ts`, `server/explorerService.ts`)** :
  - **Statut cohérent à la publication** : la publication d'un site avec `visibility === 'private'` lui attribue désormais `status: 'private'` (et non `'public'`).
  - **Vitrine vendeur (`GET /public/seller/:slug`)** : exclusion stricte des ressources en `draft`, `private`, `suspended`, `deleted`, `archived` ou `indexAuthorized: false`.
  - **Avis (`GET /profiles/:id/reviews` et `POST /reviews`)** : blocage complet sur les ressources privées ou en brouillon (`404`).
  - **Watchlist & Price Watch** : masquage de `lastObservedPrice` et désactivation de `priceWatchEnabled` si la ressource suivie est privée et que l'utilisateur n'en est pas le propriétaire.
  - **Auto-clics propriétaire** : `POST /profiles/:id/metric` ignore les clics/vues du propriétaire connecté pour garantir des métriques visiteur réelles sans pollution interne.
- **Sécurité des formulaires & anti-usurpation (`server/explorerRoutes.ts`, `src/components/ExplorerModal.tsx`)** :
  - **Validation géographique stricte à la création de produit** : appel systématique à `validateExplorerAddressCoherence` sur `POST /products`.
  - **Intégrité des slugs Seller Link** : interdiction absolue de réassigner le slug d'un autre utilisateur sur `PUT /seller-link/mine`.
  - **Enregistrement OTP sur revendications actives uniquement** : rejet `409 claim_not_pending` si la revendication est déjà approuvée ou rejetée.
  - **Actions de modération admin validées** : rejet `400 invalid_moderation_action` pour toute action en dehors de `suspend`, `restore`, `approve`.
  - **Tiroir de filtres déroulant vertical** dans `ExplorerModal.tsx` restauré à côté du sélecteur Carte/Liste, synchronisation propre de la recherche initiale, protection contre l'annulation prématurée lors de la saisie IME, et validation stricte des protocoles d'images (`safeImageSrc`) et de messagerie (`safeMailtoHref`).

**Note de déploiement (optionnelle)** : sur les schémas Supabase existants, les champs complémentaires des revendications (`rejectionReason`, `appealNote`, `appealedAt`, `otpVerified`, `history`) sont conservés dans le store local JSON tant que les colonnes correspondantes ne sont pas ajoutées en base.
