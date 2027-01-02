import crypto from 'crypto';
import type { Express, Response } from 'express';
import QRCode from 'qrcode';
import { z } from 'zod';
import {
  assertNoConfidentialSeoFields,
  EXPLORER_ALERT_CATEGORIES,
  EXPLORER_ALERT_CHANNELS,
  EXPLORER_ALERT_FREQUENCIES,
  EXPLORER_AVAILABILITIES,
  EXPLORER_CONTRACT_VERSION,
  EXPLORER_RESOURCE_TYPES,
  EXPLORER_STOCK_DISPLAY_MODES,
  EXPLORER_STOCK_MOVEMENT_TYPES,
  EXPLORER_VISIBILITIES,
  ExplorerAddressSchema,
  ExplorerDeliveryZoneSchema,
  ExplorerProductVariantSchema,
  ExplorerResourceSchema,
  ExplorerReviewCreateSchema,
  ExplorerSearchRequestSchema,
  ExplorerSyncEventSchema,
  formatExplorerNamespacedId,
  formatPublicStockDisplay,
  SafePublicUrlSchema,
  SponsoredCampaignEventSchema,
  type ExplorerAlertCategory,
  type ExplorerAlertChannel,
  type ExplorerModerationCase,
  type ExplorerResource,
  type ExplorerResourceType,
  type ExplorerReview,
  type ExplorerSellerLink,
  type ExplorerWatchlistItem,
  type ProfileClaim,
} from '../shared/explorerContracts.js';
import {
  getExplorerBridgeConfig,
  rateLimitMiddleware,
  verifyBridgeV1Signature,
} from './security.js';
import {
  canActorAccessSite,
  requireApiActor,
  resolveApiActor,
  ROLE_RANK,
  type AuthenticatedRequest,
} from './supabaseAuth.js';
import { store } from './store.js';
import { explorerStore } from './explorerStore.js';
import {
  buildAuthorizedExplorerResourceFromSite,
  computeProfileActivationPrompts,
  computeResourceCompleteness,
  detectCrossPlatformEntityLinks,
  dispatchExplorerSyncEvent,
  forwardSponsoredEventToWhatsAds,
  getAnonymizedDemandInsights,
  getExplorerConnectorHealth,
  getOwnerInsightsForResources,
  isPopularUnpromotedResource,
  listPublicReviewsForResource,
  matchDemandsForNewResource,
  reconcilePendingExplorerOutbox,
  sanitizeResourceForPublicView,
  searchExplorer,
  validateExplorerAddressCoherence,
  verifyClaimEligibilityForSite,
} from './explorerService.js';

const searchLimiter = rateLimitMiddleware({ windowMs: 60_000, max: 120, prefix: 'exp_search' });
const mutationLimiter = rateLimitMiddleware({ windowMs: 60_000, max: 60, prefix: 'exp_mut' });
const webhookLimiter = rateLimitMiddleware({ windowMs: 60_000, max: 240, prefix: 'exp_wh' });
const sponsoredLimiter = rateLimitMiddleware({ windowMs: 60_000, max: 180, prefix: 'exp_spons' });

const ALLOWED_REVIEW_CRITERIA: Record<string, Set<string>> = {
  product: new Set(['quality', 'conformity', 'value', 'delivery']),
  business: new Set(['welcome', 'reliability', 'service_quality', 'commitment']),
  service: new Set(['skill', 'punctuality', 'result', 'communication']),
  professional: new Set(['skill', 'punctuality', 'result', 'communication']),
  ai_agent: new Set(['efficiency', 'accuracy', 'speed', 'mission_fit']),
  website: new Set(['usefulness', 'reliability', 'ux', 'info_quality']),
  storefront: new Set(['usefulness', 'reliability', 'ux', 'info_quality']),
  local_page: new Set(['welcome', 'reliability', 'service_quality', 'commitment']),
  smart_link: new Set(['usefulness', 'reliability', 'ux', 'info_quality']),
  media: new Set(['usefulness', 'reliability', 'ux', 'info_quality']),
  opportunity: new Set(['reliability', 'value', 'communication', 'commitment']),
};

function isAdminActor(req: AuthenticatedRequest): boolean {
  return Boolean(req.actor && ROLE_RANK[req.actor.role] >= ROLE_RANK.admin);
}

function canManageExplorerResource(req: AuthenticatedRequest, resItem: ExplorerResource): boolean {
  if (!req.actor) return false;
  if (isAdminActor(req)) return true;
  if (resItem.sourcePlatform === 'genius-seo' && resItem.sourceId) {
    return canActorAccessSite(req.actor, resItem.sourceId) || resItem.ownerUserId === req.actor.userId;
  }
  return resItem.organizationId === req.actor.organizationId || resItem.ownerUserId === req.actor.userId;
}

function getPublicAppOrigin(req: AuthenticatedRequest): string {
  const envOrigin = String(process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\/[^/\s]+$/i.test(envOrigin)) {
    return envOrigin;
  }
  const proto = req.protocol === 'https' ? 'https' : 'http';
  const rawHost = String(req.get('host') || 'localhost:3000').trim();
  const safeHost = /^[a-z0-9.-]+(?::\d{1,5})?$/i.test(rawHost) ? rawHost : 'localhost:3000';
  return `${proto}://${safeHost}`;
}

const ALLOWED_METRIC_CHANNELS = new Set(['whatsapp', 'phone', 'email', 'website', 'in_app', 'contact']);

const PublishSiteBodySchema = z.object({
  siteId: z.string().trim().min(1).max(120),
  explicitConsent: z.literal(true),
  resourceType: z.enum(EXPLORER_RESOURCE_TYPES).optional(),
  category: z.string().trim().min(2).max(80).optional(),
  title: z.string().trim().min(2).max(160).optional(),
  shortDescription: z.string().trim().min(8).max(400).optional(),
  fullDescription: z.string().trim().max(4000).optional(),
  visibility: z.enum(EXPLORER_VISIBILITIES).optional(),
  availability: z.enum(EXPLORER_AVAILABILITIES).optional(),
  price: z.number().min(0).nullable().optional(),
  currency: z.string().trim().max(8).optional(),
  address: ExplorerAddressSchema.optional(),
  deliveryZones: z.array(ExplorerDeliveryZoneSchema).max(30).optional(),
  images: z.array(SafePublicUrlSchema).max(10).optional(),
  services: z.array(z.string().trim().max(80)).max(25).optional(),
  publicEmail: z.string().trim().email().max(140).optional().or(z.literal('')),
  publicPhone: z.string().trim().max(40).optional(),
  publicWhatsapp: z.string().trim().max(40).optional(),
});

const PatchProfileBodySchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  shortDescription: z.string().trim().min(8).max(400).optional(),
  fullDescription: z.string().trim().max(4000).optional(),
  category: z.string().trim().min(2).max(80).optional(),
  subcategory: z.string().trim().max(80).optional(),
  tags: z.array(z.string().trim().min(2).max(48)).max(15).optional(),
  availability: z.enum(EXPLORER_AVAILABILITIES).optional(),
  price: z.number().min(0).nullable().optional(),
  currency: z.string().trim().max(8).optional(),
  publicContactEmail: z.string().trim().email().max(140).optional().or(z.literal('')),
  publicContactPhone: z.string().trim().max(40).optional(),
  publicWhatsapp: z.string().trim().max(40).optional(),
  logoUrl: SafePublicUrlSchema.optional().or(z.literal('')),
  images: z.array(SafePublicUrlSchema).max(10).optional(),
  address: ExplorerAddressSchema.optional(),
  deliveryZones: z.array(ExplorerDeliveryZoneSchema).max(30).optional(),
  services: z.array(z.string().trim().max(80)).max(25).optional(),
  externalLinks: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(80),
        url: SafePublicUrlSchema,
        kind: z.enum(['website', 'whatsapp', 'social', 'smart_link', 'storefront', 'video', 'booking']).default('website'),
      })
    )
    .max(12)
    .optional(),
});

const VisibilityBodySchema = z.object({
  visibility: z.enum(EXPLORER_VISIBILITIES),
  indexAuthorized: z.boolean().optional(),
});

const ClaimBodySchema = z.object({
  verificationMethod: z.enum(['domain_dns_meta', 'tracking_key_verified', 'business_email_otp', 'admin_review']),
  evidenceNote: z.string().trim().min(4).max(500),
});

const WatchlistCreateSchema = z.object({
  kind: z.enum(['resource', 'category', 'region', 'query']).default('resource'),
  targetExplorerId: z.string().trim().max(120).optional(),
  targetTitle: z.string().trim().min(2).max(160),
  priceWatchEnabled: z.boolean().default(false),
  targetMaxPrice: z.number().min(0).nullable().optional(),
  currency: z.string().trim().max(8).optional(),
});

const WebhookAuthorizedPayloadSchema = ExplorerResourceSchema.partial().strict().or(ExplorerResourceSchema.partial());

function mountExplorerPrefix(app: Express, prefix: string): void {
  // 1. Recherche publique (accessible aussi aux visiteurs non connectés sur la page d'accueil ; strictement assainie)
  app.post(`${prefix}/search`, searchLimiter, (req: AuthenticatedRequest, res: Response) => {
    const parsed = ExplorerSearchRequestSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: 'invalid_search_params', issues: parsed.error.issues });
    }
    try {
      const result = searchExplorer(parsed.data);
      return res.json(result);
    } catch (err) {
      return res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'explorer_search_failed',
      });
    }
  });

  // 2. Lecture d'une fiche universelle GUPE (publique assainie ; privée réservée au propriétaire/admin)
  app.get(`${prefix}/profiles/:explorerId`, searchLimiter, async (req: AuthenticatedRequest, res: Response) => {
    const actorResult = await resolveApiActor(req).catch(() => null);
    if (actorResult?.ok) req.actor = actorResult.actor;
    const explorerId = String(req.params.explorerId || '').trim();
    const snap = explorerStore.getSnapshot();
    const found = snap.resources.find((r) => r.explorerId === explorerId || r.namespacedId === explorerId);
    if (!found) {
      return res.status(404).json({ ok: false, error: 'explorer_profile_not_found' });
    }

    const ownerCanViewPrivate = canManageExplorerResource(req, found);
    if (
      !ownerCanViewPrivate &&
      (found.visibility === 'private' ||
        found.status === 'draft' ||
        found.status === 'private' ||
        found.status === 'suspended' ||
        found.status === 'deleted' ||
        found.status === 'archived')
    ) {
      return res.status(404).json({ ok: false, error: 'explorer_profile_unavailable' });
    }

    const sanitized = ownerCanViewPrivate ? found : sanitizeResourceForPublicView(found);
    const reviews = listPublicReviewsForResource(found.explorerId);
    const entityLinks = detectCrossPlatformEntityLinks(found);

    // Enregistrer les vues réelles (sans jamais inventer de conversion ou compter les vues admin/propriétaire)
    if (!ownerCanViewPrivate) {
      explorerStore.recordOwnerMetricEvent({
        explorerId: found.explorerId,
        eventType: 'profile_open',
        city: sanitized.publishableLocation?.city,
      });
      explorerStore.recordOwnerMetricEvent({
        explorerId: found.explorerId,
        eventType: 'view',
        city: sanitized.publishableLocation?.city,
      });
    }

    return res.json({
      ok: true,
      resource: sanitized,
      reviews,
      confidentLinks: entityLinks.confidentLinks,
      canManage: ownerCanViewPrivate,
    });
  });

  // 2b. Liste dédiée des avis publics d'une fiche
  app.get(`${prefix}/profiles/:explorerId/reviews`, searchLimiter, (req: AuthenticatedRequest, res: Response) => {
    const explorerId = String(req.params.explorerId || '').trim();
    const found = explorerStore.getSnapshot().resources.find((r) => r.explorerId === explorerId || r.namespacedId === explorerId);
    if (
      !found ||
      found.visibility === 'private' ||
      found.status === 'draft' ||
      found.status === 'private' ||
      found.status === 'archived' ||
      found.status === 'suspended' ||
      found.status === 'deleted'
    ) {
      return res.status(404).json({ ok: false, error: 'explorer_profile_not_found' });
    }
    return res.json({ ok: true, reviews: listPublicReviewsForResource(found.explorerId) });
  });

  // 3. Espace « Mes fiches GENIUS EXPLORER »
  app.get(`${prefix}/my-profiles`, requireApiActor('viewer'), (req: AuthenticatedRequest, res: Response) => {
    const actor = req.actor!;
    const snap = explorerStore.getSnapshot();
    const isAdmin = isAdminActor(req);

    const myProfiles = snap.resources
      .filter(
        (r) =>
          r.status !== 'deleted' &&
          (isAdmin ||
            (r.sourcePlatform === 'genius-seo' && r.sourceId
              ? canActorAccessSite(actor, r.sourceId) || r.ownerUserId === actor.userId
              : r.organizationId === actor.organizationId || r.ownerUserId === actor.userId))
      )
      .map((r) => {
        const entityLinks = detectCrossPlatformEntityLinks(r);
        return {
          resource: r,
          activationPrompts: computeProfileActivationPrompts(r),
          popularUnpromoted: isPopularUnpromotedResource(r),
          confidentLinks: entityLinks.confidentLinks,
          uncertainDuplicates: entityLinks.uncertainDuplicates,
        };
      });

    const sites = store
      .getSites(false)
      .filter((s) => isAdmin || canActorAccessSite(actor, s.id));

    const publishedSiteIds = new Set(
      myProfiles.filter((p) => p.resource.sourcePlatform === 'genius-seo').map((p) => p.resource.sourceId)
    );

    const eligibleSites = sites
      .filter((s) => !publishedSiteIds.has(s.id))
      .map((s) => {
        const tk = store.getSiteToolkit(s.id);
        return {
          id: s.id,
          siteName: s.siteName,
          siteUrl: s.siteUrl,
          normalizedDomain: s.normalizedDomain,
          assetKind: s.assetKind,
          countryCode: s.countryCode,
          city: tk?.address || '',
          ownershipVerified: Boolean(s.ownershipVerified),
          tagline: tk?.bioTagline || '',
        };
      });

    const myWatchlistCount = snap.watchlist.filter((w) => w.userId === actor.userId).length;

    return res.json({
      ok: true,
      contractVersion: EXPLORER_CONTRACT_VERSION,
      profiles: myProfiles,
      eligibleSites,
      watchlistCount: myWatchlistCount,
      connectorHealth: getExplorerConnectorHealth(),
    });
  });

  // 4. Publication autorisée d'un site / vitrine GENIUS SEO vers Explorer
  app.post(
    `${prefix}/profiles/publish`,
    mutationLimiter,
    requireApiActor('editor'),
    async (req: AuthenticatedRequest, res: Response) => {
      const privacyCheck = assertNoConfidentialSeoFields(req.body);
      if (!privacyCheck.safe) {
        return res.status(422).json({
          ok: false,
          error: 'confidential_seo_data_blocked',
          violations: privacyCheck.violations,
        });
      }

      const parsed = PublishSiteBodySchema.safeParse(req.body || {});
      if (!parsed.success) {
        return res.status(400).json({ ok: false, error: 'invalid_publish_payload', issues: parsed.error.issues });
      }

      const actor = req.actor!;
      const body = parsed.data;
      const site = store.getSites(false).find((s) => s.id === body.siteId);
      if (!site) {
        return res.status(404).json({ ok: false, error: 'site_not_found' });
      }
      if (!isAdminActor(req) && !canActorAccessSite(actor, site.id)) {
        return res.status(403).json({ ok: false, error: 'site_access_forbidden' });
      }

      if (body.address) {
        const coherence = validateExplorerAddressCoherence(body.address);
        if (!coherence.valid) {
          return res.status(400).json({ ok: false, error: 'invalid_address_coherence', warnings: coherence.warnings });
        }
      }

      try {
        const toolkit = store.getSiteToolkit(site.id);
        const localSuite = store.getLocalSuiteData(site.id);
        const smartLinks = store.getSmartLinks({ organizationId: site.organizationId, siteId: site.id, isAdmin: true });

        const resource = buildAuthorizedExplorerResourceFromSite({
          site,
          organizationId: site.organizationId || actor.organizationId,
          ownerUserId: actor.userId,
          toolkit,
          branches: localSuite?.branches || [],
          localPages: localSuite?.pages || [],
          smartLinks,
          overrides: {
            resourceType: body.resourceType,
            category: body.category,
            title: body.title,
            shortDescription: body.shortDescription,
            fullDescription: body.fullDescription,
            visibility: body.visibility,
            availability: body.availability,
            price: body.price,
            currency: body.currency,
            address: body.address,
            deliveryZones: body.deliveryZones,
            images: body.images,
            services: body.services,
            publicEmail: body.publicEmail,
            publicPhone: body.publicPhone,
            publicWhatsapp: body.publicWhatsapp,
          },
        });

        const { confidentLinks, uncertainDuplicates } = detectCrossPlatformEntityLinks(resource);
        if (confidentLinks.length > 0) {
          resource.linkedSources = confidentLinks;
        }

        const stored = explorerStore.upsertResource(resource);
        if (typeof stored.price === 'number') {
          explorerStore.recordPricePoint(stored.explorerId, stored.price, stored.currency);
        }
        explorerStore.recordAuditLog({
          explorerId: stored.explorerId,
          namespacedId: stored.namespacedId,
          action: 'published',
          actorId: actor.userId,
          toStatus: stored.status,
        });
        const matchedDemands = matchDemandsForNewResource(stored);
        const syncResult = await dispatchExplorerSyncEvent(
          stored.visibility === 'public' ? 'resource.published' : 'resource.created',
          stored
        );

        return res.status(201).json({
          ok: true,
          resource: stored,
          matchedDemands,
          sync: syncResult,
          uncertainDuplicates,
        });
      } catch (err) {
        return res.status(422).json({
          ok: false,
          error: err instanceof Error ? err.message : 'publish_failed',
        });
      }
    }
  );

  // 5. Mise à jour des informations publiques autorisées, adresse structurée 11 champs & zones de livraison
  app.patch(
    `${prefix}/profiles/:explorerId`,
    mutationLimiter,
    requireApiActor('editor'),
    async (req: AuthenticatedRequest, res: Response) => {
      const privacyCheck = assertNoConfidentialSeoFields(req.body);
      if (!privacyCheck.safe) {
        return res.status(422).json({
          ok: false,
          error: 'confidential_seo_data_blocked',
          violations: privacyCheck.violations,
        });
      }

      const parsed = PatchProfileBodySchema.safeParse(req.body || {});
      if (!parsed.success) {
        return res.status(400).json({ ok: false, error: 'invalid_profile_patch', issues: parsed.error.issues });
      }

      const explorerId = String(req.params.explorerId || '').trim();
      const current = explorerStore.getSnapshot().resources.find((r) => r.explorerId === explorerId);
      if (!current) {
        return res.status(404).json({ ok: false, error: 'explorer_profile_not_found' });
      }
      if (!canManageExplorerResource(req, current)) {
        return res.status(403).json({ ok: false, error: 'forbidden_profile_edit' });
      }

      const patch = parsed.data;
      let addressWarnings: string[] = [];
      if (patch.address) {
        const coherence = validateExplorerAddressCoherence(patch.address);
        if (!coherence.valid) {
          return res.status(400).json({ ok: false, error: 'invalid_address_coherence', warnings: coherence.warnings });
        }
        addressWarnings = coherence.warnings;
      }

      const now = new Date().toISOString();
      const nextAddress = patch.address ?? current.address;
      const nextContactModes = new Set(current.contactModes || ['website_form']);
      const nextWhatsapp = patch.publicWhatsapp !== undefined ? patch.publicWhatsapp : current.publicWhatsapp;
      const nextEmail = patch.publicContactEmail !== undefined ? patch.publicContactEmail : current.publicContactEmail;
      const nextPhone = patch.publicContactPhone !== undefined ? patch.publicContactPhone : current.publicContactPhone;
      if (nextWhatsapp) nextContactModes.add('whatsapp');
      else if (patch.publicWhatsapp === '') nextContactModes.delete('whatsapp');
      if (nextEmail) nextContactModes.add('email');
      else if (patch.publicContactEmail === '') nextContactModes.delete('email');
      if (nextPhone) nextContactModes.add('phone');
      else if (patch.publicContactPhone === '') nextContactModes.delete('phone');

      const merged: ExplorerResource = {
        ...current,
        title: patch.title ?? current.title,
        shortDescription: patch.shortDescription ?? current.shortDescription,
        fullDescription: patch.fullDescription !== undefined ? patch.fullDescription : current.fullDescription,
        category: patch.category ?? current.category,
        subcategory: patch.subcategory !== undefined ? patch.subcategory : current.subcategory,
        tags: patch.tags ?? current.tags,
        availability: patch.availability ?? current.availability,
        price: patch.price !== undefined ? patch.price : current.price,
        currency: patch.currency ?? current.currency,
        publicContactEmail: nextEmail,
        publicContactPhone: nextPhone,
        publicWhatsapp: nextWhatsapp,
        contactModes: Array.from(nextContactModes),
        logoUrl: patch.logoUrl !== undefined ? patch.logoUrl || undefined : current.logoUrl,
        images: patch.images ?? current.images,
        externalLinks: patch.externalLinks ?? current.externalLinks,
        address: nextAddress,
        deliveryZones: patch.deliveryZones ?? current.deliveryZones,
        websiteDetails: current.websiteDetails
          ? {
              ...current.websiteDetails,
              services: patch.services ?? current.websiteDetails.services,
            }
          : patch.services
            ? {
                domain: '',
                canonicalUrl: current.canonicalUrl || 'https://example.com',
                services: patch.services,
                ownershipVerified: current.verificationStatus === 'verified',
              }
            : undefined,
        fieldProvenance: {
          ...current.fieldProvenance,
          updatedFields: 'owner_declared',
          ...(patch.address ? { address: 'owner_declared' } : {}),
        },
        updatedAt: now,
        lastSyncedAt: now,
      };

      if (nextAddress) {
        merged.publishableLocation = sanitizeResourceForPublicView(merged).publishableLocation;
      }
      merged.completenessScore = computeResourceCompleteness(merged);
      const saved = explorerStore.upsertResource(merged);

      if (typeof patch.price === 'number' && patch.price !== current.price) {
        explorerStore.recordPricePoint(saved.explorerId, patch.price, saved.currency);
      }
      explorerStore.recordAuditLog({
        explorerId: saved.explorerId,
        namespacedId: saved.namespacedId,
        action: 'updated',
        actorId: req.actor!.userId,
        fromStatus: current.status,
        toStatus: saved.status,
      });

      const eventType = patch.address
        ? 'resource.location.changed'
        : patch.availability
          ? 'resource.availability.changed'
          : 'resource.updated';
      const syncResult = await dispatchExplorerSyncEvent(eventType, saved);

      return res.json({
        ok: true,
        resource: saved,
        addressWarnings,
        activationPrompts: computeProfileActivationPrompts(saved),
        sync: syncResult,
      });
    }
  );

  // 6. Contrôle de visibilité (public / unlisted / private)
  app.post(
    `${prefix}/profiles/:explorerId/visibility`,
    mutationLimiter,
    requireApiActor('editor'),
    async (req: AuthenticatedRequest, res: Response) => {
      const parsed = VisibilityBodySchema.safeParse(req.body || {});
      if (!parsed.success) {
        return res.status(400).json({ ok: false, error: 'invalid_visibility_payload' });
      }
      const explorerId = String(req.params.explorerId || '').trim();
      const current = explorerStore.getSnapshot().resources.find((r) => r.explorerId === explorerId);
      if (!current) {
        return res.status(404).json({ ok: false, error: 'explorer_profile_not_found' });
      }
      if (!canManageExplorerResource(req, current)) {
        return res.status(403).json({ ok: false, error: 'forbidden_profile_edit' });
      }

      const nextVis = parsed.data.visibility;
      const next: ExplorerResource = {
        ...current,
        visibility: nextVis,
        indexAuthorized: parsed.data.indexAuthorized ?? nextVis === 'public',
        status: nextVis === 'private' ? 'private' : nextVis === 'public' ? 'public' : current.status,
        updatedAt: new Date().toISOString(),
        lastSyncedAt: new Date().toISOString(),
      };
      const saved = explorerStore.upsertResource(next);
      explorerStore.recordAuditLog({
        explorerId: saved.explorerId,
        namespacedId: saved.namespacedId,
        action: 'visibility_changed',
        actorId: req.actor!.userId,
        fromStatus: current.status,
        toStatus: saved.status,
        note: `visibility -> ${nextVis}`,
      });
      if (nextVis === 'public') matchDemandsForNewResource(saved);
      const syncResult = await dispatchExplorerSyncEvent(
        nextVis === 'public' ? 'resource.published' : 'resource.unpublished',
        saved
      );
      return res.json({ ok: true, resource: saved, sync: syncResult });
    }
  );

  // 7. Dépublication / archivage / suppression réversible
  app.delete(
    `${prefix}/profiles/:explorerId`,
    mutationLimiter,
    requireApiActor('editor'),
    async (req: AuthenticatedRequest, res: Response) => {
      const explorerId = String(req.params.explorerId || '').trim();
      const modeRaw = String(req.query.mode || req.body?.mode || 'unpublish');
      const mode: 'unpublish' | 'archive' | 'delete' =
        modeRaw === 'delete' ? 'delete' : modeRaw === 'archive' ? 'archive' : 'unpublish';

      const current = explorerStore.getSnapshot().resources.find((r) => r.explorerId === explorerId);
      if (!current) {
        return res.status(404).json({ ok: false, error: 'explorer_profile_not_found' });
      }
      if (!canManageExplorerResource(req, current)) {
        return res.status(403).json({ ok: false, error: 'forbidden_profile_delete' });
      }

      explorerStore.recordAuditLog({
        explorerId: current.explorerId,
        namespacedId: current.namespacedId,
        action: mode,
        actorId: req.actor!.userId,
        fromStatus: current.status,
        toStatus: mode === 'delete' ? 'deleted' : mode === 'archive' ? 'archived' : 'private',
      });

      if (mode === 'delete') {
        const snapshotBefore = { ...current, visibility: 'private' as const, indexAuthorized: false, status: 'deleted' as const };
        explorerStore.removeResource(explorerId);
        const syncResult = await dispatchExplorerSyncEvent('resource.deleted', snapshotBefore);
        return res.json({ ok: true, mode, sync: syncResult });
      }

      const updated = explorerStore.upsertResource({
        ...current,
        visibility: 'private',
        indexAuthorized: false,
        status: mode === 'archive' ? 'archived' : 'private',
        updatedAt: new Date().toISOString(),
        lastSyncedAt: new Date().toISOString(),
      });
      const syncResult = await dispatchExplorerSyncEvent('resource.unpublished', updated);
      return res.json({ ok: true, mode, resource: updated, sync: syncResult });
    }
  );

  // 8. Masquage d'une sollicitation ou désactivation globale (§26)
  app.post(
    `${prefix}/profiles/:explorerId/activation-dismiss`,
    mutationLimiter,
    requireApiActor('editor'),
    (req: AuthenticatedRequest, res: Response) => {
      const explorerId = String(req.params.explorerId || '').trim();
      const promptId = String(req.body?.promptId || '').trim();
      const disableAll = Boolean(req.body?.disableAll);
      if (!promptId && !disableAll) return res.status(400).json({ ok: false, error: 'missing_prompt_id' });
      const current = explorerStore.getSnapshot().resources.find((r) => r.explorerId === explorerId);
      if (!current || !canManageExplorerResource(req, current)) {
        return res.status(403).json({ ok: false, error: 'forbidden' });
      }
      if (disableAll) {
        explorerStore.setActivationPromptsDisabled(explorerId, true);
      } else {
        explorerStore.dismissActivationPrompt(explorerId, promptId);
      }
      return res.json({ ok: true });
    }
  );

  // 9. Revendication de fiche (Claim) avec contrôle anti-usurpation (§15)
  app.post(
    `${prefix}/profiles/:explorerId/claim`,
    mutationLimiter,
    requireApiActor('editor'),
    async (req: AuthenticatedRequest, res: Response) => {
      const parsed = ClaimBodySchema.safeParse(req.body || {});
      if (!parsed.success) {
        return res.status(400).json({ ok: false, error: 'invalid_claim_payload', issues: parsed.error.issues });
      }
      const actor = req.actor!;
      const explorerId = String(req.params.explorerId || '').trim();
      const resource = explorerStore.getSnapshot().resources.find((r) => r.explorerId === explorerId);
      if (!resource) {
        return res.status(404).json({ ok: false, error: 'explorer_profile_not_found' });
      }

      const snapClaims = explorerStore.getSnapshot().claims;
      const existingPending = snapClaims.find(
        (c) =>
          c.explorerId === resource.explorerId &&
          c.claimantUserId === actor.userId &&
          (c.status === 'pending' || c.status === 'appealed')
      );
      if (existingPending) {
        return res.status(409).json({
          ok: false,
          error: 'claim_already_pending',
          message: 'Une demande de revendication est déjà en cours pour cette fiche.',
          claimId: existingPending.claimId,
        });
      }

      const eligibility = verifyClaimEligibilityForSite({
        resource,
        actorUserId: actor.userId,
        actorOrgId: actor.organizationId,
        actorEmail: actor.email,
        verificationMethod: parsed.data.verificationMethod,
      });

      if (!eligibility.eligible) {
        return res.status(403).json({
          ok: false,
          error: 'claim_ineligible_unauthorized_third_party',
          message: eligibility.reason || 'Revendication refusée : preuve de propriété absente.',
        });
      }

      if (
        resource.claimedByOwner &&
        resource.ownerUserId !== actor.userId &&
        !eligibility.autoApprove &&
        parsed.data.verificationMethod !== 'admin_review'
      ) {
        return res.status(409).json({
          ok: false,
          error: 'already_claimed_requires_dispute',
          message: 'Cette fiche est déjà revendiquée. Utilisez la procédure de validation administrative avec justificatifs.',
        });
      }

      const now = new Date().toISOString();
      const claim: ProfileClaim = {
        contractVersion: EXPLORER_CONTRACT_VERSION,
        claimId: `clm_${crypto.randomBytes(6).toString('hex')}`,
        explorerId: resource.explorerId,
        namespacedId: resource.namespacedId,
        claimantUserId: actor.userId,
        claimantEmail: actor.email,
        organizationId: actor.organizationId,
        verificationMethod: parsed.data.verificationMethod,
        evidenceNote: parsed.data.evidenceNote,
        status: eligibility.autoApprove ? 'approved' : 'pending',
        reviewedBy: eligibility.autoApprove ? 'auto_domain_verification' : undefined,
        reviewedAt: eligibility.autoApprove ? now : undefined,
        createdAt: now,
      };
      explorerStore.addClaim(claim);

      let updatedResource = resource;
      if (eligibility.autoApprove) {
        updatedResource = explorerStore.upsertResource({
          ...resource,
          organizationId: actor.organizationId,
          ownerUserId: actor.userId,
          claimedByOwner: true,
          verificationStatus: 'verified',
          status: 'verified',
          updatedAt: now,
        });
        explorerStore.recordAuditLog({
          explorerId: resource.explorerId,
          namespacedId: resource.namespacedId,
          action: 'claim_auto_approved',
          actorId: actor.userId,
          fromStatus: resource.status,
          toStatus: 'verified',
        });
        await dispatchExplorerSyncEvent('resource.claimed', updatedResource);
      }

      return res.status(201).json({
        ok: true,
        claim,
        resource: updatedResource,
        note: eligibility.reason,
      });
    }
  );

  // 10. GENIUS TRUST & REPUTATION : Avis multi-critères durcis (§27)
  app.post(`${prefix}/reviews`, mutationLimiter, requireApiActor('viewer'), (req: AuthenticatedRequest, res: Response) => {
    const parsed = ExplorerReviewCreateSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: 'invalid_review_payload', issues: parsed.error.issues });
    }
    const actor = req.actor!;
    const snap = explorerStore.getSnapshot();
    const resource = snap.resources.find((r) => r.explorerId === parsed.data.explorerId);
    if (!resource) {
      return res.status(404).json({ ok: false, error: 'explorer_profile_not_found' });
    }
    if (
      resource.visibility === 'private' ||
      resource.status === 'draft' ||
      resource.status === 'private' ||
      resource.status === 'suspended' ||
      resource.status === 'archived' ||
      resource.status === 'deleted'
    ) {
      return res.status(404).json({ ok: false, error: 'explorer_profile_unavailable_for_review' });
    }
    // Interdire l'auto-avis par le propriétaire de la fiche (anti-manipulation §27)
    if (canManageExplorerResource(req, resource) && !isAdminActor(req)) {
      return res.status(403).json({ ok: false, error: 'owner_cannot_review_own_profile' });
    }

    // Filtrer / valider les clés de critères selon le type de ressource
    const allowedCriteria = ALLOWED_REVIEW_CRITERIA[resource.resourceType] || ALLOWED_REVIEW_CRITERIA.business;
    const validatedCriteria: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed.data.criteriaScores || {})) {
      if (allowedCriteria.has(k)) {
        validatedCriteria[k] = Number(Number(v).toFixed(1));
      }
    }

    // Anti-spam : un seul avis par compte et par fiche (mise à jour autorisée)
    const existing = snap.reviews.find((r) => r.explorerId === resource.explorerId && r.authorUserId === actor.userId);
    const now = new Date().toISOString();
    const review: ExplorerReview = {
      id: existing?.id || `rev_${crypto.randomBytes(6).toString('hex')}`,
      explorerId: resource.explorerId,
      authorUserId: actor.userId,
      authorDisplayName: actor.email ? actor.email.split('@')[0] : 'Membre GENIUS',
      resourceType: resource.resourceType,
      rating: Number(parsed.data.rating.toFixed(1)),
      criteriaScores: validatedCriteria,
      comment: parsed.data.comment,
      photos: parsed.data.photos,
      // Aucune auto-déclaration d'expérience vérifiée ou d'interaction sans preuve serveur (§27)
      verificationTier: existing?.verificationTier === 'verified_experience' ? 'verified_experience' : 'classic',
      ownerReply: existing?.ownerReply,
      abuseReportsCount: existing?.abuseReportsCount || 0,
      moderationStatus: existing?.moderationStatus || 'visible',
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    explorerStore.upsertReview(review);
    const updatedResource = explorerStore.getSnapshot().resources.find((r) => r.explorerId === resource.explorerId);
    return res.status(existing ? 200 : 201).json({ ok: true, review, resource: updatedResource });
  });

  app.post(
    `${prefix}/reviews/:reviewId/reply`,
    mutationLimiter,
    requireApiActor('editor'),
    (req: AuthenticatedRequest, res: Response) => {
      const reviewId = String(req.params.reviewId || '').trim();
      const text = String(req.body?.text || '').trim();
      if (text.length < 3 || text.length > 800) {
        return res.status(400).json({ ok: false, error: 'invalid_reply_length' });
      }
      const snap = explorerStore.getSnapshot();
      const review = snap.reviews.find((r) => r.id === reviewId);
      if (!review) return res.status(404).json({ ok: false, error: 'review_not_found' });
      const resource = snap.resources.find((r) => r.explorerId === review.explorerId);
      if (!resource || !canManageExplorerResource(req, resource)) {
        return res.status(403).json({ ok: false, error: 'forbidden_review_reply' });
      }
      const updated = explorerStore.upsertReview({
        ...review,
        ownerReply: { text, repliedAt: new Date().toISOString() },
        updatedAt: new Date().toISOString(),
      });
      return res.json({ ok: true, review: updated });
    }
  );

  app.post(
    `${prefix}/reviews/:reviewId/report`,
    mutationLimiter,
    requireApiActor('viewer'),
    (req: AuthenticatedRequest, res: Response) => {
      const reviewId = String(req.params.reviewId || '').trim();
      const notes = String(req.body?.notes || 'Signalement utilisateur').trim().slice(0, 400);
      const snap = explorerStore.getSnapshot();
      const review = snap.reviews.find((r) => r.id === reviewId);
      if (!review) return res.status(404).json({ ok: false, error: 'review_not_found' });
      const resource = snap.resources.find((r) => r.explorerId === review.explorerId);

      // Déduplication par couple (reviewId, reporterUserId) pour empêcher un compte de flagger seul un avis
      const existingReport = snap.moderationCases.find(
        (m) =>
          m.explorerId === review.explorerId &&
          m.reporterUserId === req.actor!.userId &&
          m.notes.includes(`[Avis ${review.id}]`)
      );
      if (existingReport) {
        return res.json({
          ok: true,
          duplicate: true,
          review,
          moderationCaseId: existingReport.id,
        });
      }

      const updatedReview = explorerStore.upsertReview({
        ...review,
        abuseReportsCount: review.abuseReportsCount + 1,
        moderationStatus: review.abuseReportsCount + 1 >= 3 ? 'flagged' : review.moderationStatus,
        updatedAt: new Date().toISOString(),
      });

      const now = new Date().toISOString();
      const modCase: ExplorerModerationCase = {
        id: `mod_${crypto.randomBytes(6).toString('hex')}`,
        explorerId: review.explorerId,
        namespacedId: resource?.namespacedId || `explorer:review:${review.id}`,
        reason: 'fake_review',
        reporterUserId: req.actor!.userId,
        notes: `[Avis ${review.id}] ${notes}`,
        status: 'open',
        decisionHistory: [
          {
            action: 'reported',
            actorId: req.actor!.userId,
            note: notes,
            at: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };
      explorerStore.upsertModerationCase(modCase);
      return res.json({ ok: true, review: updatedReview, moderationCaseId: modCase.id });
    }
  );

  // 10b. Appel / contestation d'une décision de modération (§44)
  app.post(
    `${prefix}/moderation/:caseId/appeal`,
    mutationLimiter,
    requireApiActor('editor'),
    (req: AuthenticatedRequest, res: Response) => {
      const caseId = String(req.params.caseId || '').trim();
      const note = String(req.body?.note || '').trim().slice(0, 600);
      if (note.length < 6) {
        return res.status(400).json({ ok: false, error: 'appeal_note_too_short' });
      }
      const snap = explorerStore.getSnapshot();
      const modCase = snap.moderationCases.find((m) => m.id === caseId);
      if (!modCase) return res.status(404).json({ ok: false, error: 'moderation_case_not_found' });
      const resItem = snap.resources.find((r) => r.explorerId === modCase.explorerId);
      if (resItem && !canManageExplorerResource(req, resItem)) {
        return res.status(403).json({ ok: false, error: 'forbidden_appeal' });
      }
      const now = new Date().toISOString();
      const updated: ExplorerModerationCase = {
        ...modCase,
        status: 'appealed',
        decisionHistory: [
          ...modCase.decisionHistory,
          { action: 'appealed', actorId: req.actor!.userId, note, at: now },
        ],
        updatedAt: now,
      };
      explorerStore.upsertModerationCase(updated);
      explorerStore.recordAuditLog({
        explorerId: modCase.explorerId,
        namespacedId: modCase.namespacedId,
        action: 'moderation_appealed',
        actorId: req.actor!.userId,
        note,
      });
      return res.json({ ok: true, moderationCase: updated });
    }
  );

  // 11. GENIUS WATCHLIST & PRICE WATCH (§37-38)
  app.get(`${prefix}/watchlist`, requireApiActor('viewer'), (req: AuthenticatedRequest, res: Response) => {
    const items = explorerStore.getSnapshot().watchlist.filter((w) => w.userId === req.actor!.userId);
    return res.json({ ok: true, items });
  });

  app.post(`${prefix}/watchlist`, mutationLimiter, requireApiActor('viewer'), (req: AuthenticatedRequest, res: Response) => {
    const parsed = WatchlistCreateSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: 'invalid_watchlist_payload', issues: parsed.error.issues });
    }
    const snap = explorerStore.getSnapshot();
    const targetRes = parsed.data.targetExplorerId
      ? snap.resources.find((r) => r.explorerId === parsed.data.targetExplorerId)
      : undefined;
    const isTargetVisible = Boolean(
      targetRes &&
        ((targetRes.visibility === 'public' &&
          targetRes.indexAuthorized !== false &&
          targetRes.status !== 'draft' &&
          targetRes.status !== 'private' &&
          targetRes.status !== 'archived' &&
          targetRes.status !== 'suspended' &&
          targetRes.status !== 'deleted') ||
          canManageExplorerResource(req, targetRes))
    );
    const visibleTarget = isTargetVisible ? targetRes : undefined;

    const item: ExplorerWatchlistItem = {
      id: `wt_${crypto.randomBytes(6).toString('hex')}`,
      userId: req.actor!.userId,
      organizationId: req.actor!.organizationId,
      kind: parsed.data.kind,
      targetExplorerId: parsed.data.targetExplorerId,
      targetTitle: parsed.data.targetTitle,
      priceWatchEnabled: Boolean(
        parsed.data.priceWatchEnabled && visibleTarget?.price !== null && visibleTarget?.price !== undefined
      ),
      targetMaxPrice: visibleTarget ? (parsed.data.targetMaxPrice ?? null) : null,
      currency: parsed.data.currency || visibleTarget?.currency || 'XOF',
      lastObservedPrice: visibleTarget?.price ?? null,
      createdAt: new Date().toISOString(),
    };
    explorerStore.addWatchlistItem(item);
    return res.status(201).json({ ok: true, item });
  });

  app.delete(`${prefix}/watchlist/:id`, requireApiActor('viewer'), (req: AuthenticatedRequest, res: Response) => {
    const removed = explorerStore.removeWatchlistItem(String(req.params.id || ''), req.actor!.userId);
    if (!removed) return res.status(404).json({ ok: false, error: 'watchlist_item_not_found' });
    return res.json({ ok: true });
  });

  // 12. Alerte Demand Intelligence par utilisateur avec consentement explicite (§22 & §24)
  app.post(
    `${prefix}/demands/:demandId/alert`,
    mutationLimiter,
    requireApiActor('viewer'),
    (req: AuthenticatedRequest, res: Response) => {
      const demandId = String(req.params.demandId || '').trim();
      const demand = explorerStore.getSnapshot().demands.find((d) => d.id === demandId);
      if (!demand) return res.status(404).json({ ok: false, error: 'demand_not_found' });
      const sub = explorerStore.addDemandAlert({
        demandId,
        userId: req.actor!.userId,
        organizationId: req.actor!.organizationId,
        consentGranted: true,
      });
      const updated = explorerStore.upsertDemand({
        ...demand,
        requesterAlertOptIn: true,
        updatedAt: new Date().toISOString(),
      });
      return res.json({ ok: true, demand: updated, subscription: sub });
    }
  );

  // 13. Événements sponsorisés WhatsAds avec déduplication stricte & remontée asynchrone (§33)
  app.post(`${prefix}/sponsored/event`, sponsoredLimiter, (req: AuthenticatedRequest, res: Response) => {
    const parsed = SponsoredCampaignEventSchema.safeParse({
      contractVersion: EXPLORER_CONTRACT_VERSION,
      ...(req.body || {}),
      occurredAt: req.body?.occurredAt || new Date().toISOString(),
    });
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: 'invalid_sponsored_event', issues: parsed.error.issues });
    }
    const recorded = explorerStore.recordSponsoredEvent(parsed.data);
    if (!recorded.duplicate) {
      void forwardSponsoredEventToWhatsAds(parsed.data as unknown as Record<string, unknown>);
    }
    return res.json({ ok: true, recorded });
  });

  // 14. Demand Intelligence agrégée & anonymisée pour les modules SEO (§9 Mission GENIUS SEO)
  app.get(`${prefix}/demand-insights`, requireApiActor('viewer'), (_req: AuthenticatedRequest, res: Response) => {
    return res.json({ ok: true, insights: getAnonymizedDemandInsights() });
  });

  // 15. État & réconciliation du connecteur GENIUS SEO <-> Explorer
  app.get(`${prefix}/connector/status`, requireApiActor('viewer'), (_req: AuthenticatedRequest, res: Response) => {
    return res.json({ ok: true, health: getExplorerConnectorHealth() });
  });

  app.post(`${prefix}/connector/reconcile`, requireApiActor('editor'), async (_req: AuthenticatedRequest, res: Response) => {
    const result = await reconcilePendingExplorerOutbox();
    return res.json({ ok: true, ...result, health: getExplorerConnectorHealth() });
  });

  // 16. Gouvernance & Administration Explorer (§42-44)
  app.get(`${prefix}/admin/overview`, requireApiActor('admin'), (_req: AuthenticatedRequest, res: Response) => {
    const snap = explorerStore.getSnapshot();
    const duplicateCandidates: Array<{
      primaryExplorerId: string;
      primaryTitle: string;
      uncertainMatches: Array<{ explorerId: string; namespacedId: string; title: string; reason: string }>;
    }> = [];
    for (const r of snap.resources.slice(0, 60)) {
      const links = detectCrossPlatformEntityLinks(r);
      if (links.uncertainDuplicates.length > 0) {
        duplicateCandidates.push({
          primaryExplorerId: r.explorerId,
          primaryTitle: r.title,
          uncertainMatches: links.uncertainDuplicates,
        });
      }
    }

    return res.json({
      ok: true,
      health: getExplorerConnectorHealth(),
      claims: snap.claims,
      moderationCases: snap.moderationCases,
      demands: snap.demands,
      outbox: snap.outbox.slice(0, 60),
      dlq: snap.dlq.slice(0, 40),
      auditLogs: snap.auditLogs.slice(0, 60),
      duplicateCandidates,
      insights: getAnonymizedDemandInsights(),
      sponsoredEventsCount: snap.sponsoredEvents.length,
    });
  });

  app.post(
    `${prefix}/admin/claims/:claimId/decide`,
    mutationLimiter,
    requireApiActor('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const claimId = String(req.params.claimId || '').trim();
      const rawDecision = req.body?.decision;
      if (rawDecision !== 'approved' && rawDecision !== 'rejected') {
        return res.status(400).json({ ok: false, error: 'invalid_claim_decision' });
      }
      const decision: 'approved' | 'rejected' = rawDecision;
      const rejectionReason = String(req.body?.reason || '').trim().slice(0, 400);
      const snap = explorerStore.getSnapshot();
      const claim = snap.claims.find((c) => c.claimId === claimId);
      if (!claim) return res.status(404).json({ ok: false, error: 'claim_not_found' });
      if (claim.status !== 'pending' && claim.status !== 'appealed') {
        return res.status(409).json({
          ok: false,
          error: 'claim_already_decided',
          message: 'Cette revendication a déjà fait l’objet d’une décision.',
        });
      }

      const now = new Date().toISOString();
      const updatedClaim: ProfileClaim = {
        ...claim,
        status: decision,
        rejectionReason: decision === 'rejected' ? rejectionReason || 'Justificatif insuffisant ou incohérent.' : undefined,
        history: [
          ...(claim.history || []),
          {
            action: decision === 'approved' ? 'admin_approved' : 'admin_rejected',
            actorId: req.actor!.userId,
            note: rejectionReason || (decision === 'approved' ? 'Revendication validée.' : 'Revendication refusée.'),
            at: now,
          },
        ],
        reviewedBy: req.actor!.userId,
        reviewedAt: now,
      };
      explorerStore.updateClaim(updatedClaim);

      const resItem = snap.resources.find((r) => r.explorerId === claim.explorerId);
      if (decision === 'approved' && resItem) {
        const updatedRes = explorerStore.upsertResource({
          ...resItem,
          organizationId: claim.organizationId,
          ownerUserId: claim.claimantUserId,
          claimedByOwner: true,
          verificationStatus: 'verified',
          status: 'verified',
          updatedAt: now,
        });
        explorerStore.recordAuditLog({
          explorerId: resItem.explorerId,
          namespacedId: resItem.namespacedId,
          action: 'claim_approved',
          actorId: req.actor!.userId,
          fromStatus: resItem.status,
          toStatus: 'verified',
        });
        await dispatchExplorerSyncEvent('owner.changed', updatedRes);
      }

      explorerStore.addAlert({
        userId: claim.claimantUserId,
        organizationId: claim.organizationId,
        category: 'claims',
        severity: decision === 'approved' ? 'success' : 'warning',
        title:
          decision === 'approved'
            ? 'Revendication approuvée'
            : 'Revendication rejetée',
        message:
          decision === 'approved'
            ? `Votre revendication sur ${resItem?.title || claim.namespacedId} a été validée.`
            : `Motif : ${updatedClaim.rejectionReason}. Vous pouvez soumettre un recours depuis le Claim Center.`,
        targetExplorerId: claim.explorerId,
        dedupeKey: `claim_decision:${claim.claimId}:${decision}`,
        channel: 'in_app',
      });

      return res.json({ ok: true, claim: updatedClaim });
    }
  );

  app.post(
    `${prefix}/admin/moderation/:explorerId`,
    mutationLimiter,
    requireApiActor('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const explorerId = String(req.params.explorerId || '').trim();
      const action = String(req.body?.action || 'suspend');
      if (action !== 'suspend' && action !== 'restore' && action !== 'approve') {
        return res.status(400).json({ ok: false, error: 'invalid_moderation_action' });
      }
      const note = String(req.body?.note || '').trim().slice(0, 400);
      const caseId = String(req.body?.caseId || '').trim();
      const snap = explorerStore.getSnapshot();
      const resItem = snap.resources.find((r) => r.explorerId === explorerId);
      if (!resItem) return res.status(404).json({ ok: false, error: 'explorer_profile_not_found' });

      const now = new Date().toISOString();
      let updated = resItem;
      if (action === 'suspend') {
        updated = explorerStore.upsertResource({
          ...resItem,
          status: 'suspended',
          visibility: 'private',
          indexAuthorized: false,
          updatedAt: now,
        });
        await dispatchExplorerSyncEvent('resource.unpublished', updated);
      } else if (action === 'restore' || action === 'approve') {
        updated = explorerStore.upsertResource({
          ...resItem,
          status: 'verified',
          visibility: 'public',
          indexAuthorized: true,
          verificationStatus: 'verified',
          updatedAt: now,
        });
        await dispatchExplorerSyncEvent('resource.published', updated);
      }

      explorerStore.recordAuditLog({
        explorerId: resItem.explorerId,
        namespacedId: resItem.namespacedId,
        action: `moderation_${action}`,
        actorId: req.actor!.userId,
        fromStatus: resItem.status,
        toStatus: updated.status,
        note: note || action,
      });

      if (caseId) {
        const modCase = snap.moderationCases.find((m) => m.id === caseId);
        if (modCase) {
          explorerStore.upsertModerationCase({
            ...modCase,
            status: action === 'suspend' ? 'suspended' : 'resolved_corrected',
            decisionHistory: [
              ...modCase.decisionHistory,
              { action, actorId: req.actor!.userId, note: note || action, at: now },
            ],
            updatedAt: now,
          });
        }
      }

      return res.json({ ok: true, resource: updated });
    }
  );

  // =====================================================================
  // ADDENDUM OFFICIEL — MANAGEMENT CENTER, PRODUCT HUB, STOCK, CLAIMS, ALERTS, INSIGHTS, SELLER LINK
  // =====================================================================

  // 17. Métriques publiques réelles (click / contact_click — jamais de fausse vente)
  app.post(`${prefix}/profiles/:explorerId/metric`, sponsoredLimiter, async (req: AuthenticatedRequest, res: Response) => {
    const explorerId = String(req.params.explorerId || '').trim();
    const eventType = String(req.body?.eventType || '');
    if (eventType !== 'click' && eventType !== 'contact_click' && eventType !== 'view') {
      return res.status(400).json({ ok: false, error: 'invalid_metric_event_type' });
    }
    const found = explorerStore.getSnapshot().resources.find((r) => r.explorerId === explorerId);
    if (
      !found ||
      found.visibility === 'private' ||
      found.status === 'draft' ||
      found.status === 'private' ||
      found.status === 'archived' ||
      found.status === 'suspended' ||
      found.status === 'deleted'
    ) {
      return res.status(404).json({ ok: false, error: 'explorer_profile_not_found' });
    }
    // Ignore self-clicks/views from authenticated owner/admin so insights reflect real visitor activity
    const actorRes = await resolveApiActor(req).catch(() => null);
    if (actorRes && actorRes.ok) req.actor = actorRes.actor;
    if (req.actor && canManageExplorerResource(req, found)) {
      return res.json({ ok: true, ignored: 'owner_self_activity' });
    }
    const rawChannel = String(req.body?.channel || 'contact').trim().toLowerCase();
    const safeChannel = ALLOWED_METRIC_CHANNELS.has(rawChannel) ? rawChannel : 'contact';
    explorerStore.recordOwnerMetricEvent({
      explorerId: found.explorerId,
      eventType,
      city: found.publishableLocation?.city,
      term: typeof req.body?.term === 'string' ? req.body.term.slice(0, 100) : undefined,
    });
    if (eventType === 'contact_click' && found.ownerUserId) {
      explorerStore.addAlert({
        userId: found.ownerUserId,
        organizationId: found.organizationId,
        category: 'contacts',
        severity: 'info',
        title: `Nouveau clic de contact : ${found.title}`,
        message: `Un visiteur a cliqué sur un moyen de contact (${safeChannel}).`,
        targetExplorerId: found.explorerId,
        dedupeKey: `contact:${found.explorerId}:${new Date().toISOString().slice(0, 13)}`,
        channel: 'in_app',
      });
    }
    return res.json({ ok: true });
  });

  // 18. PRODUCT HUB — Création de produit sans boutique (sourceOfTruth = 'explorer')
  const CreateProductSchema = z.object({
    title: z.string().trim().min(2).max(160),
    shortDescription: z.string().trim().min(8).max(400),
    fullDescription: z.string().trim().max(2400).optional(),
    category: z.string().trim().min(2).max(80).default('other'),
    subcategory: z.string().trim().max(80).optional(),
    brand: z.string().trim().max(120).optional(),
    skuRef: z.string().trim().max(100).optional(),
    barcodeOrQr: z.string().trim().max(120).optional(),
    price: z.number().min(0).nullable().optional(),
    promoPrice: z.number().min(0).nullable().optional(),
    wholesalePrice: z.number().min(0).nullable().optional(),
    minOrderQty: z.number().int().min(1).optional(),
    currency: z.string().trim().max(8).default('XOF'),
    initialStock: z.number().int().min(0).default(0),
    minStockThreshold: z.number().int().min(0).default(5),
    stockDisplayMode: z.enum(EXPLORER_STOCK_DISPLAY_MODES).default('status_only'),
    condition: z.enum(['new', 'used', 'refurbished', 'digital']).default('new'),
    deliveryAvailable: z.boolean().default(false),
    deliveryConditions: z.string().trim().max(240).optional(),
    warranty: z.string().trim().max(160).optional(),
    variantItems: z.array(ExplorerProductVariantSchema.extend({ id: z.string().trim().max(80).optional() })).max(40).optional(),
    images: z.array(SafePublicUrlSchema).max(10).default([]),
    publicPhone: z.string().trim().max(40).optional(),
    publicWhatsapp: z.string().trim().max(40).optional(),
    publicEmail: z.string().trim().email().max(140).optional().or(z.literal('')),
    visibility: z.enum(EXPLORER_VISIBILITIES).default('public'),
    address: ExplorerAddressSchema.optional(),
    deliveryZones: z.array(ExplorerDeliveryZoneSchema).max(30).default([]),
  });

  app.post(
    `${prefix}/products`,
    mutationLimiter,
    requireApiActor('editor'),
    async (req: AuthenticatedRequest, res: Response) => {
      const privacyCheck = assertNoConfidentialSeoFields(req.body);
      if (!privacyCheck.safe) {
        return res.status(422).json({
          ok: false,
          error: 'confidential_seo_data_blocked',
          violations: privacyCheck.violations,
        });
      }
      const parsed = CreateProductSchema.safeParse(req.body || {});
      if (!parsed.success) {
        return res.status(400).json({ ok: false, error: 'invalid_product_payload', issues: parsed.error.issues });
      }
      const actor = req.actor!;
      const d = parsed.data;
      if (typeof d.promoPrice === 'number' && typeof d.price === 'number' && d.promoPrice > d.price) {
        return res.status(400).json({
          ok: false,
          error: 'promo_price_exceeds_price',
          message: 'Le prix promotionnel ne peut pas être supérieur au prix standard.',
        });
      }
      if (d.address) {
        const coherence = validateExplorerAddressCoherence(d.address);
        if (!coherence.valid) {
          return res.status(400).json({
            ok: false,
            error: 'invalid_address_coherence',
            warnings: coherence.warnings,
          });
        }
      }
      const now = new Date().toISOString();
      const sourceId = `prod_${crypto.randomBytes(6).toString('hex')}`;
      const explorerId = `exp_${sourceId}`;
      const namespacedId = formatExplorerNamespacedId('genius-seo', 'product', sourceId);

      const variantItems = (d.variantItems || []).map((v) => ({
        ...v,
        id: v.id || `var_${crypto.randomBytes(4).toString('hex')}`,
      }));
      const totalStock =
        variantItems.length > 0
          ? variantItems.reduce((sum, v) => sum + v.stockCount, 0)
          : d.initialStock;

      const candidate: ExplorerResource = {
        explorerId,
        namespacedId,
        sourcePlatform: 'genius-seo',
        sourceId,
        sourceOfTruth: 'explorer', // Produit créé nativement dans Explorer sans boutique
        organizationId: actor.organizationId,
        ownerUserId: actor.userId,
        ownerName: actor.email.split('@')[0],
        ownerType: 'individual',
        resourceType: 'product',
        category: d.category,
        subcategory: d.subcategory,
        tags: [d.category, d.brand || '', d.title.split(' ').slice(0, 3).join(' ')]
          .map((s) => s.trim().toLowerCase())
          .filter((s) => s.length >= 2)
          .slice(0, 12),
        title: d.title,
        shortDescription: d.shortDescription,
        fullDescription: d.fullDescription,
        externalLinks: [],
        contactModes: [
          ...(d.publicWhatsapp ? (['whatsapp'] as const) : []),
          ...(d.publicPhone ? (['phone'] as const) : []),
          ...(d.publicEmail ? (['email'] as const) : []),
          'in_app_request' as const,
        ],
        publicContactPhone: d.publicPhone,
        publicWhatsapp: d.publicWhatsapp,
        publicContactEmail: d.publicEmail,
        images: d.images,
        visibility: d.visibility,
        status: d.visibility === 'public' ? 'public' : 'draft',
        availability: totalStock <= 0 ? 'out_of_stock' : totalStock <= d.minStockThreshold ? 'limited' : 'available',
        verificationStatus: 'unverified',
        claimedByOwner: true,
        indexAuthorized: d.visibility === 'public',
        price: d.promoPrice ?? d.price ?? null,
        currency: d.currency,
        address: d.address,
        deliveryZones: d.deliveryZones,
        productDetails: {
          brand: d.brand,
          skuRef: d.skuRef,
          barcodeOrQr: d.barcodeOrQr,
          price: d.price ?? null,
          promoPrice: d.promoPrice ?? null,
          wholesalePrice: d.wholesalePrice ?? null,
          minOrderQty: d.minOrderQty,
          currency: d.currency,
          variants: variantItems.map((v) => v.label),
          variantItems,
          stockCount: totalStock,
          minStockThreshold: d.minStockThreshold,
          stockDisplayMode: d.stockDisplayMode,
          stockLastUpdatedAt: now,
          stockDeclaredManually: true,
          condition: d.condition,
          deliveryAvailable: d.deliveryAvailable,
          deliveryConditions: d.deliveryConditions,
          warranty: d.warranty,
        },
        fieldProvenance: {
          title: 'owner_declared',
          price: 'owner_declared',
          stockCount: 'owner_declared',
          address: 'owner_declared',
        },
        completenessScore: 0,
        ratingAvg: 0,
        reviewsCount: 0,
        linkedSources: [{ platform: 'genius-seo', namespacedId, verifiedLink: true }],
        createdAt: now,
        updatedAt: now,
        lastSyncedAt: now,
      };

      const links = detectCrossPlatformEntityLinks(candidate);
      if (candidate.address) {
        candidate.publishableLocation = sanitizeResourceForPublicView(candidate).publishableLocation;
      }
      candidate.completenessScore = computeResourceCompleteness(candidate);
      const saved = explorerStore.upsertResource(candidate);

      if (variantItems.length > 0) {
        for (const variant of variantItems) {
          if (variant.stockCount > 0) {
            explorerStore.recordInitialStockMovement({
              explorerId: saved.explorerId,
              variantId: variant.id,
              variantLabel: variant.label,
              quantity: variant.stockCount,
              authorId: actor.userId,
              note: `Stock initial variante ${variant.label}`,
            });
          }
        }
      } else if (totalStock > 0) {
        explorerStore.recordInitialStockMovement({
          explorerId: saved.explorerId,
          quantity: totalStock,
          authorId: actor.userId,
          note: 'Stock initial à la création du produit',
        });
      }
      if (typeof saved.price === 'number') {
        explorerStore.recordPricePoint(saved.explorerId, saved.price, saved.currency);
      }
      explorerStore.recordAuditLog({
        explorerId: saved.explorerId,
        namespacedId: saved.namespacedId,
        action: 'product_created_no_store',
        actorId: actor.userId,
        toStatus: saved.status,
      });
      explorerStore.addAlert({
        userId: actor.userId,
        organizationId: actor.organizationId,
        category: 'products',
        severity: 'success',
        title: `Produit créé : ${saved.title}`,
        message: `Fiche universelle générée automatiquement (${saved.namespacedId}).`,
        targetExplorerId: saved.explorerId,
        dedupeKey: `product_created:${saved.explorerId}`,
        channel: 'in_app',
      });
      if (saved.visibility === 'public') {
        matchDemandsForNewResource(saved);
      }
      const sync = await dispatchExplorerSyncEvent('resource.created', saved);

      return res.status(201).json({
        ok: true,
        resource: saved,
        uncertainDuplicates: links.uncertainDuplicates,
        sync,
      });
    }
  );

  // 19. STOCK INTELLIGENCE — Historique & mouvements atomiques (pas de stock négatif, écriture inverse)
  app.get(
    `${prefix}/products/:explorerId/stock-movements`,
    requireApiActor('viewer'),
    (req: AuthenticatedRequest, res: Response) => {
      const explorerId = String(req.params.explorerId || '').trim();
      const resource = explorerStore.getSnapshot().resources.find((r) => r.explorerId === explorerId);
      if (!resource) return res.status(404).json({ ok: false, error: 'explorer_profile_not_found' });
      if (!canManageExplorerResource(req, resource)) {
        return res.status(403).json({ ok: false, error: 'forbidden' });
      }
      return res.json({
        ok: true,
        movements: explorerStore.listStockMovements(explorerId),
        stockCount: resource.productDetails?.stockCount ?? 0,
        variantItems: resource.productDetails?.variantItems || [],
      });
    }
  );

  const StockMovementBodySchema = z
    .object({
      variantId: z.string().trim().max(80).optional(),
      type: z.enum(EXPLORER_STOCK_MOVEMENT_TYPES),
      quantity: z.number().int(),
      reference: z.string().trim().max(120).optional(),
      note: z.string().trim().max(320).optional(),
      reversesMovementId: z.string().trim().max(120).optional(),
    })
    .superRefine((data, ctx) => {
      if (data.quantity === 0 && data.type !== 'correction' && data.type !== 'reversal') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'quantity_must_be_non_zero',
          path: ['quantity'],
        });
      }
    });

  app.post(
    `${prefix}/products/:explorerId/stock-movement`,
    mutationLimiter,
    requireApiActor('editor'),
    async (req: AuthenticatedRequest, res: Response) => {
      const parsed = StockMovementBodySchema.safeParse(req.body || {});
      if (!parsed.success) {
        return res.status(400).json({ ok: false, error: 'invalid_stock_movement', issues: parsed.error.issues });
      }
      const explorerId = String(req.params.explorerId || '').trim();
      const current = explorerStore.getSnapshot().resources.find((r) => r.explorerId === explorerId);
      if (!current) return res.status(404).json({ ok: false, error: 'explorer_profile_not_found' });
      if (!canManageExplorerResource(req, current)) {
        return res.status(403).json({ ok: false, error: 'forbidden_stock_edit' });
      }

      const result = explorerStore.applyStockMovement({
        explorerId,
        variantId: parsed.data.variantId,
        type: parsed.data.type,
        quantity: parsed.data.quantity,
        authorId: req.actor!.userId,
        origin: parsed.data.type === 'reversal' ? 'reversal' : 'manual_ui',
        reference: parsed.data.reference,
        note: parsed.data.note,
        reversesMovementId: parsed.data.reversesMovementId,
      });

      if (!result.ok) {
        const isConflict =
          result.error === 'negative_stock_not_allowed' ||
          result.error === 'movement_already_reversed' ||
          result.error === 'cannot_reverse_reversal';
        const status = isConflict ? 409 : 400;
        const message =
          result.error === 'negative_stock_not_allowed'
            ? 'Opération refusée : un stock négatif n’est pas autorisé.'
            : result.error === 'movement_already_reversed'
              ? 'Ce mouvement a déjà été annulé par une écriture inverse.'
              : result.error === 'cannot_reverse_reversal'
                ? 'Une écriture inverse ne peut pas être inversée.'
                : 'Impossible d’enregistrer ce mouvement de stock.';
        return res.status(status).json({
          ok: false,
          error: result.error,
          message,
        });
      }

      explorerStore.recordAuditLog({
        explorerId: result.resource.explorerId,
        namespacedId: result.resource.namespacedId,
        action: `stock_${parsed.data.type}`,
        actorId: req.actor!.userId,
        note: `${result.movement.previousStock} -> ${result.movement.newStock}${parsed.data.note ? ` (${parsed.data.note})` : ''}`,
      });
      const sync = await dispatchExplorerSyncEvent('resource.availability.changed', result.resource);
      return res.status(201).json({
        ok: true,
        movement: result.movement,
        resource: result.resource,
        alertCreated: result.alertCreated,
        sync,
      });
    }
  );

  // Mise à jour groupée de stock (mobile-first)
  app.post(
    `${prefix}/products/bulk-stock`,
    mutationLimiter,
    requireApiActor('editor'),
    async (req: AuthenticatedRequest, res: Response) => {
      const schema = z.object({
        items: z
          .array(
            z
              .object({
                explorerId: z.string().trim().min(1).max(120),
                variantId: z.string().trim().max(80).optional(),
                type: z
                  .enum(['in', 'sale', 'out', 'loss', 'return', 'correction', 'restock', 'adjustment'])
                  .default('correction'),
                quantity: z.number().int(),
                note: z.string().trim().max(240).optional(),
              })
              .superRefine((d, ctx) => {
                if (d.quantity === 0 && d.type !== 'correction') {
                  ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'quantity_must_be_non_zero', path: ['quantity'] });
                }
              })
          )
          .min(1)
          .max(50),
      });
      const parsed = schema.safeParse(req.body || {});
      if (!parsed.success) {
        return res.status(400).json({ ok: false, error: 'invalid_bulk_stock_payload' });
      }
      const snap = explorerStore.getSnapshot();
      const results: Array<{ explorerId: string; ok: boolean; error?: string; newStock?: number }> = [];
      for (const item of parsed.data.items) {
        const resItem = snap.resources.find((r) => r.explorerId === item.explorerId);
        if (!resItem || !canManageExplorerResource(req, resItem)) {
          results.push({ explorerId: item.explorerId, ok: false, error: 'forbidden_or_not_found' });
          continue;
        }
        const applied = explorerStore.applyStockMovement({
          explorerId: item.explorerId,
          variantId: item.variantId,
          type: item.type,
          quantity: item.quantity,
          authorId: req.actor!.userId,
          origin: 'bulk_update',
          note: item.note,
        });
        if (!applied.ok) {
          results.push({ explorerId: item.explorerId, ok: false, error: applied.error });
        } else {
          explorerStore.recordAuditLog({
            explorerId: applied.resource.explorerId,
            namespacedId: applied.resource.namespacedId,
            action: `stock_bulk_${item.type}`,
            actorId: req.actor!.userId,
            note: `${applied.movement.previousStock} -> ${applied.movement.newStock}${item.note ? ` (${item.note})` : ''}`,
          });
          results.push({ explorerId: item.explorerId, ok: true, newStock: applied.movement.newStock });
          void dispatchExplorerSyncEvent('resource.availability.changed', applied.resource);
        }
      }
      return res.json({ ok: true, results });
    }
  );

  // 20. CLAIM CENTER — Recherche, liste personnelle, OTP & recours
  app.get(`${prefix}/claims/search`, requireApiActor('viewer'), (req: AuthenticatedRequest, res: Response) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const resources = explorerStore
      .getSnapshot()
      .resources.filter(
        (r) =>
          r.visibility === 'public' &&
          r.status !== 'deleted' &&
          r.status !== 'suspended' &&
          r.status !== 'archived' &&
          r.status !== 'draft' &&
          r.status !== 'private' &&
          (!q ||
            r.title.toLowerCase().includes(q) ||
            r.namespacedId.toLowerCase().includes(q) ||
            (r.canonicalUrl || '').toLowerCase().includes(q))
      )
      .slice(0, 20)
      .map((r) => sanitizeResourceForPublicView(r));
    return res.json({ ok: true, resources });
  });

  app.get(`${prefix}/claims/mine`, requireApiActor('viewer'), (req: AuthenticatedRequest, res: Response) => {
    const actor = req.actor!;
    const isAdmin = isAdminActor(req);
    const snap = explorerStore.getSnapshot();
    const claims = snap.claims
      .filter((c) => isAdmin || c.claimantUserId === actor.userId || c.organizationId === actor.organizationId)
      .map((c) => {
        const resItem = snap.resources.find((r) => r.explorerId === c.explorerId);
        return {
          ...c,
          resourceTitle: resItem?.title || c.namespacedId,
          resourceType: resItem?.resourceType || 'business',
        };
      });
    return res.json({ ok: true, claims });
  });

  app.post(
    `${prefix}/claims/:claimId/request-otp`,
    mutationLimiter,
    requireApiActor('editor'),
    (req: AuthenticatedRequest, res: Response) => {
      const claimId = String(req.params.claimId || '').trim();
      const claim = explorerStore.getSnapshot().claims.find((c) => c.claimId === claimId);
      if (!claim || (claim.claimantUserId !== req.actor!.userId && !isAdminActor(req))) {
        return res.status(404).json({ ok: false, error: 'claim_not_found' });
      }
      if (claim.status !== 'pending' && claim.status !== 'appealed') {
        return res.status(409).json({ ok: false, error: 'claim_not_pending' });
      }
      const code = String(crypto.randomInt(100000, 999999));
      const codeHash = crypto.createHash('sha256').update(`${claimId}:${code}`).digest('hex');
      const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
      explorerStore.saveClaimOtpChallenge(claimId, codeHash, expiresAt);
      // Ne jamais exposer le code OTP en production : l'administrateur/mail le transmet hors-bande.
      return res.json({
        ok: true,
        expiresAt,
        deliveryNote: 'Code de vérification généré (valable 10 min). Vérifiez votre e-mail professionnel.',
      });
    }
  );

  app.post(
    `${prefix}/claims/:claimId/verify-otp`,
    mutationLimiter,
    requireApiActor('editor'),
    (req: AuthenticatedRequest, res: Response) => {
      const claimId = String(req.params.claimId || '').trim();
      const code = String(req.body?.code || '').trim();
      const claim = explorerStore.getSnapshot().claims.find((c) => c.claimId === claimId);
      if (!claim || (claim.claimantUserId !== req.actor!.userId && !isAdminActor(req))) {
        return res.status(404).json({ ok: false, error: 'claim_not_found' });
      }
      if (claim.status !== 'pending' && claim.status !== 'appealed') {
        return res.status(409).json({ ok: false, error: 'claim_not_pending' });
      }
      const challenge = explorerStore.getClaimOtpChallenge(claimId);
      if (!challenge || Date.parse(challenge.expiresAt) < Date.now()) {
        return res.status(400).json({ ok: false, error: 'otp_expired_or_missing' });
      }
      const expectedBuf = Buffer.from(crypto.createHash('sha256').update(`${claimId}:${code}`).digest('hex'));
      const storedBuf = Buffer.from(challenge.codeHash);
      if (expectedBuf.byteLength !== storedBuf.byteLength || !crypto.timingSafeEqual(expectedBuf, storedBuf)) {
        const failure = explorerStore.recordClaimOtpFailure(claimId, 5);
        if (failure.locked) {
          return res.status(429).json({
            ok: false,
            error: 'otp_max_attempts_exceeded',
            message: 'Nombre maximal de tentatives atteint. Veuillez générer un nouveau code OTP.',
          });
        }
        return res.status(403).json({
          ok: false,
          error: 'invalid_otp_code',
          attemptsRemaining: Math.max(0, 5 - failure.attempts),
        });
      }
      explorerStore.consumeClaimOtpChallenge(claimId);
      const now = new Date().toISOString();
      const updated: ProfileClaim = {
        ...claim,
        otpVerified: true,
        history: [
          ...(claim.history || []),
          { action: 'otp_verified', actorId: req.actor!.userId, note: 'OTP vérifié.', at: now },
        ],
      };
      explorerStore.updateClaim(updated);
      return res.json({ ok: true, claim: updated });
    }
  );

  app.post(
    `${prefix}/claims/:claimId/appeal`,
    mutationLimiter,
    requireApiActor('editor'),
    (req: AuthenticatedRequest, res: Response) => {
      const claimId = String(req.params.claimId || '').trim();
      const appealNote = String(req.body?.appealNote || '').trim();
      if (appealNote.length < 8) {
        return res.status(400).json({ ok: false, error: 'appeal_note_too_short' });
      }
      const claim = explorerStore.getSnapshot().claims.find((c) => c.claimId === claimId);
      if (!claim || (claim.claimantUserId !== req.actor!.userId && !isAdminActor(req))) {
        return res.status(404).json({ ok: false, error: 'claim_not_found' });
      }
      if (claim.status !== 'rejected') {
        return res.status(400).json({ ok: false, error: 'only_rejected_claims_can_appeal' });
      }
      const now = new Date().toISOString();
      const updated: ProfileClaim = {
        ...claim,
        status: 'appealed',
        appealNote: appealNote.slice(0, 500),
        appealedAt: now,
        history: [
          ...(claim.history || []),
          { action: 'appeal_submitted', actorId: req.actor!.userId, note: appealNote.slice(0, 300), at: now },
        ],
      };
      explorerStore.updateClaim(updated);
      return res.json({ ok: true, claim: updated });
    }
  );

  // 21. ALERT CENTER (11 catégories, préférences, pause, fréquence)
  app.get(`${prefix}/alerts`, requireApiActor('viewer'), (req: AuthenticatedRequest, res: Response) => {
    const actor = req.actor!;
    const alerts = explorerStore.listAlertsForUser(actor.userId, actor.organizationId);
    const preferences = explorerStore.getAlertPreferences(actor.userId);
    return res.json({
      ok: true,
      alerts,
      unreadCount: alerts.filter((a) => !a.read).length,
      preferences,
    });
  });

  app.post(`${prefix}/alerts/:alertId/read`, requireApiActor('viewer'), (req: AuthenticatedRequest, res: Response) => {
    const ok = explorerStore.markAlertRead(
      String(req.params.alertId || ''),
      req.actor!.userId,
      req.actor!.organizationId
    );
    return res.json({ ok });
  });

  app.post(`${prefix}/alerts/read-all`, requireApiActor('viewer'), (req: AuthenticatedRequest, res: Response) => {
    const updated = explorerStore.markAllAlertsRead(req.actor!.userId, req.actor!.organizationId);
    return res.json({ ok: true, updated });
  });

  app.put(`${prefix}/alerts/preferences`, mutationLimiter, requireApiActor('viewer'), (req: AuthenticatedRequest, res: Response) => {
    const schema = z.object({
      categories: z.record(z.enum(EXPLORER_ALERT_CATEGORIES), z.boolean()).optional(),
      channels: z.record(z.enum(EXPLORER_ALERT_CHANNELS), z.boolean()).optional(),
      frequency: z.enum(EXPLORER_ALERT_FREQUENCIES).optional(),
      paused: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: 'invalid_alert_preferences' });
    }
    const current = explorerStore.getAlertPreferences(req.actor!.userId);
    const nextCategories = { ...current.categories } as Record<ExplorerAlertCategory, boolean>;
    if (parsed.data.categories) {
      for (const c of EXPLORER_ALERT_CATEGORIES) {
        if (typeof parsed.data.categories[c] === 'boolean') nextCategories[c] = parsed.data.categories[c]!;
      }
    }
    const nextChannels = { ...current.channels } as Record<ExplorerAlertChannel, boolean>;
    if (parsed.data.channels) {
      for (const ch of EXPLORER_ALERT_CHANNELS) {
        if (typeof parsed.data.channels[ch] === 'boolean') nextChannels[ch] = parsed.data.channels[ch]!;
      }
    }
    const saved = explorerStore.saveAlertPreferences({
      userId: req.actor!.userId,
      categories: nextCategories,
      channels: nextChannels,
      frequency: parsed.data.frequency || current.frequency,
      paused: parsed.data.paused ?? current.paused,
      updatedAt: new Date().toISOString(),
    });
    return res.json({ ok: true, preferences: saved });
  });

  // 22. DEMAND & LEAD CENTER (strict respect du consentement demandeur)
  app.get(`${prefix}/demands/mine`, requireApiActor('viewer'), (req: AuthenticatedRequest, res: Response) => {
    const actor = req.actor!;
    const isAdmin = isAdminActor(req);
    const snap = explorerStore.getSnapshot();
    const myResources = snap.resources.filter((r) => isAdmin || canManageExplorerResource(req, r));
    const myNsIds = new Set(myResources.map((r) => r.namespacedId));

    const demands = snap.demands
      .filter((d) => isAdmin || d.matchedNamespacedIds.some((ns) => myNsIds.has(ns)))
      .map((d) => ({
        ...d,
        // Garantir explicitement qu'aucune coordonnée privée du demandeur ne transite sans consentement
        requesterContactSharedWithConsent: false as const,
      }));
    return res.json({ ok: true, demands });
  });

  app.post(
    `${prefix}/demands/:demandId/respond`,
    mutationLimiter,
    requireApiActor('editor'),
    (req: AuthenticatedRequest, res: Response) => {
      const demandId = String(req.params.demandId || '').trim();
      const message = String(req.body?.message || '').trim();
      const explorerId = typeof req.body?.explorerId === 'string' ? req.body.explorerId.trim() : undefined;
      if (message.length < 4 || message.length > 800) {
        return res.status(400).json({ ok: false, error: 'invalid_demand_reply_message' });
      }
      const snap = explorerStore.getSnapshot();
      const demand = snap.demands.find((d) => d.id === demandId);
      if (!demand) return res.status(404).json({ ok: false, error: 'demand_not_found' });

      const myResources = snap.resources.filter((r) => canManageExplorerResource(req, r));
      const myNsIds = new Set(myResources.map((r) => r.namespacedId));
      if (!isAdminActor(req) && !demand.matchedNamespacedIds.some((ns) => myNsIds.has(ns))) {
        return res.status(403).json({ ok: false, error: 'forbidden_demand_reply' });
      }

      if (explorerId) {
        const targetRes = snap.resources.find((r) => r.explorerId === explorerId);
        if (!targetRes || !canManageExplorerResource(req, targetRes)) {
          return res.status(403).json({ ok: false, error: 'forbidden_demand_reply_resource' });
        }
      }

      const duplicateReply = (demand.ownerReplies || []).find(
        (r) => r.responderUserId === req.actor!.userId && r.message.trim().toLowerCase() === message.toLowerCase()
      );
      if (duplicateReply) {
        return res.status(409).json({
          ok: false,
          error: 'duplicate_demand_reply',
          message: 'Cette réponse identique a déjà été enregistrée.',
        });
      }

      const now = new Date().toISOString();
      const updated = explorerStore.upsertDemand({
        ...demand,
        status: 'responded',
        ownerReplies: [
          ...(demand.ownerReplies || []),
          { explorerId, responderUserId: req.actor!.userId, message, at: now },
        ],
        updatedAt: now,
      });
      return res.json({ ok: true, demand: updated });
    }
  );

  // 23. OWNER INSIGHTS (métriques réelles séparées, zéro conversion inventée)
  app.get(`${prefix}/insights/owner`, requireApiActor('viewer'), (req: AuthenticatedRequest, res: Response) => {
    const actor = req.actor!;
    const isAdmin = isAdminActor(req);
    const snap = explorerStore.getSnapshot();
    const myResources = snap.resources.filter((r) => r.status !== 'deleted' && (isAdmin || canManageExplorerResource(req, r)));
    const myNsIds = new Set(myResources.map((r) => r.namespacedId));
    const alertsCount = explorerStore.listAlertsForUser(actor.userId, actor.organizationId).filter((a) => !a.read).length;
    const opportunitiesCount = snap.demands.filter((d) =>
      isAdmin || d.matchedNamespacedIds.some((ns) => myNsIds.has(ns))
    ).length;

    const insights = getOwnerInsightsForResources(myResources, alertsCount, opportunitiesCount);
    return res.json({ ok: true, insights });
  });

  // 24. GENIUS SELLER LINK & QR CODE (Addendum §6)
  const SellerLinkUpsertSchema = z.object({
    slug: z
      .string()
      .trim()
      .min(3)
      .max(80)
      .transform((s) => s.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '')),
    displayName: z.string().trim().min(2).max(140),
    tagline: z.string().trim().max(260).optional(),
    publicPhone: z.string().trim().max(40).optional(),
    publicWhatsapp: z.string().trim().max(40).optional(),
    publicEmail: z.string().trim().email().max(140).optional().or(z.literal('')),
    publicLocationLabel: z.string().trim().max(180).optional(),
    websiteUrl: SafePublicUrlSchema.optional(),
    active: z.boolean().default(true),
  });

  app.get(`${prefix}/seller-link/mine`, requireApiActor('viewer'), async (req: AuthenticatedRequest, res: Response) => {
    const actor = req.actor!;
    const link = explorerStore.getSellerLinkByOwner(actor.userId);
    if (!link) return res.json({ ok: true, sellerLink: null, qrDataUrl: null, shareUrl: null });
    const baseUrl = getPublicAppOrigin(req);
    const shareUrl = `${baseUrl}/?seller=${encodeURIComponent(link.slug)}`;
    let qrDataUrl: string | null = null;
    try {
      qrDataUrl = await QRCode.toDataURL(shareUrl, { width: 280, margin: 1, color: { dark: '#0f172a', light: '#ffffff' } });
    } catch {
      qrDataUrl = null;
    }
    return res.json({ ok: true, sellerLink: link, shareUrl, qrDataUrl });
  });

  app.put(`${prefix}/seller-link/mine`, mutationLimiter, requireApiActor('editor'), async (req: AuthenticatedRequest, res: Response) => {
    const parsed = SellerLinkUpsertSchema.safeParse(req.body || {});
    if (!parsed.success || parsed.data.slug.length < 3) {
      return res.status(400).json({ ok: false, error: 'invalid_seller_link_payload', issues: parsed.success ? [] : parsed.error.issues });
    }
    const actor = req.actor!;
    const existingBySlug = explorerStore.getSellerLinkBySlug(parsed.data.slug);
    if (existingBySlug && existingBySlug.ownerUserId !== actor.userId) {
      return res.status(409).json({ ok: false, error: 'seller_slug_already_taken' });
    }
    const saved: ExplorerSellerLink = explorerStore.upsertSellerLink({
      ...parsed.data,
      ownerUserId: actor.userId,
      organizationId: actor.organizationId,
      updatedAt: new Date().toISOString(),
    });
    const baseUrl = getPublicAppOrigin(req);
    const shareUrl = `${baseUrl}/?seller=${encodeURIComponent(saved.slug)}`;
    let qrDataUrl: string | null = null;
    try {
      qrDataUrl = await QRCode.toDataURL(shareUrl, { width: 280, margin: 1, color: { dark: '#0f172a', light: '#ffffff' } });
    } catch {
      qrDataUrl = null;
    }
    return res.json({ ok: true, sellerLink: saved, shareUrl, qrDataUrl });
  });

  app.get(`${prefix}/public/seller/:slug`, searchLimiter, async (req: AuthenticatedRequest, res: Response) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const link = explorerStore.getSellerLinkBySlug(slug);
    if (!link || link.active === false) return res.status(404).json({ ok: false, error: 'seller_link_not_found' });

    const snap = explorerStore.getSnapshot();
    const resources = snap.resources
      .filter(
        (r) =>
          r.visibility === 'public' &&
          r.indexAuthorized !== false &&
          r.status !== 'draft' &&
          r.status !== 'private' &&
          r.status !== 'suspended' &&
          r.status !== 'deleted' &&
          r.status !== 'archived' &&
          (r.ownerUserId === link.ownerUserId || r.organizationId === link.organizationId)
      )
      .map((r) => {
        const sanitized = sanitizeResourceForPublicView(r);
        const stockDisplay = r.resourceType === 'product' ? formatPublicStockDisplay(sanitized.productDetails, 'fr') : null;
        const isExact = sanitized.productDetails?.stockDisplayMode === 'exact';
        return {
          ...sanitized,
          publicStockDisplay: stockDisplay,
          // Ne jamais exposer le nombre exact (ni par variante) si le mode n'est pas 'exact'
          productDetails: sanitized.productDetails
            ? {
                ...sanitized.productDetails,
                stockCount: isExact ? sanitized.productDetails.stockCount : null,
                variantItems: (sanitized.productDetails.variantItems || []).map((v) =>
                  isExact ? v : { ...v, stockCount: 0 }
                ),
              }
            : undefined,
        };
      });

    const reviewIds = new Set(resources.map((r) => r.explorerId));
    const reviews = snap.reviews
      .filter((rv) => reviewIds.has(rv.explorerId) && rv.moderationStatus === 'visible')
      .slice(0, 20);

    const baseUrl = getPublicAppOrigin(req);
    const shareUrl = `${baseUrl}/?seller=${encodeURIComponent(link.slug)}`;
    let qrDataUrl: string | null = null;
    try {
      qrDataUrl = await QRCode.toDataURL(shareUrl, { width: 240, margin: 1, color: { dark: '#0f172a', light: '#ffffff' } });
    } catch {
      qrDataUrl = null;
    }

    return res.json({
      ok: true,
      seller: {
        slug: link.slug,
        displayName: link.displayName,
        tagline: link.tagline,
        publicPhone: link.publicPhone,
        publicWhatsapp: link.publicWhatsapp,
        publicEmail: link.publicEmail,
        publicLocationLabel: link.publicLocationLabel,
        websiteUrl: link.websiteUrl,
      },
      resources,
      reviews,
      shareUrl,
      qrDataUrl,
    });
  });
}

function registerExplorerWebhookRoute(app: Express, path: string): void {
  app.post(path, webhookLimiter, (req: AuthenticatedRequest, res: Response) => {
    const cfg = getExplorerBridgeConfig();
    const rawBody = typeof req.rawBody === 'string' ? req.rawBody : JSON.stringify(req.body || {});
    const fallbackKeys =
      cfg.previousWebhookSecret
        ? [{ keyId: cfg.previousKeyId || undefined, secret: cfg.previousWebhookSecret }]
        : [];
    const sigCheck = verifyBridgeV1Signature({
      secret: cfg.webhookSecret,
      expectedKeyId: cfg.keyId,
      fallbackKeys,
      rawBody,
      versionHeader: req.header('X-Genuis-Bridge-Version'),
      keyIdHeader: req.header('X-Genuis-Key-Id'),
      timestampHeader: req.header('X-Genuis-Timestamp'),
      nonceHeader: req.header('X-Genuis-Nonce'),
      signatureHeader: req.header('X-Genuis-Signature'),
    });

    if (!sigCheck.ok) {
      return res.status(401).json({
        ok: false,
        error: 'invalid_webhook_signature',
        reason: sigCheck.reason,
      });
    }

    const privacyCheck = assertNoConfidentialSeoFields(req.body);
    if (!privacyCheck.safe) {
      return res.status(422).json({
        ok: false,
        error: 'confidential_seo_data_blocked',
        violations: privacyCheck.violations,
      });
    }

    const parsedEvent = ExplorerSyncEventSchema.safeParse(req.body);
    if (!parsedEvent.success) {
      return res.status(400).json({ ok: false, error: 'invalid_sync_event', issues: parsedEvent.error.issues });
    }

    const evt = parsedEvent.data;

    // 1. Idempotence stricte sur eventId (persistant)
    if (explorerStore.hasProcessedEvent(evt.eventId)) {
      return res.json({ ok: true, idempotent: true, duplicate: true, eventId: evt.eventId });
    }

    // 2. Monotonie temporelle : ignorer un événement plus ancien que le dernier traité pour la ressource
    const lastTs = explorerStore.getLastEventOccurredAt(evt.namespacedId);
    if (lastTs && Date.parse(evt.occurredAt) < Date.parse(lastTs)) {
      explorerStore.markProcessedEvent(evt.eventId, evt.namespacedId, evt.eventType, evt.occurredAt);
      return res.json({ ok: true, idempotent: true, staleIgnored: true, eventId: evt.eventId });
    }

    // 3. Validation Zod stricte de authorizedPayload (anti-SSRF, anti-javascript:, enums valides)
    // 3b. Barrière pré-Zod pour les agents IA privés/recrutés (même si un partenaire envoie status: 'recruited')
    const rawPayloadObj = (evt.authorizedPayload || {}) as Record<string, unknown>;
    const rawAgentDetails = (rawPayloadObj.agentDetails || {}) as Record<string, unknown>;
    const rawTypeHint = String(rawPayloadObj.resourceType || '');
    const rawStatusHint = String(rawPayloadObj.status || '');
    const rawAvailHint = String(rawPayloadObj.availability || '');
    if (
      rawTypeHint === 'ai_agent' &&
      (rawAgentDetails.isPrivateOrRecruited === true ||
        rawStatusHint === 'recruited' ||
        rawStatusHint === 'private' ||
        rawAvailHint === 'recruited' ||
        rawAvailHint === 'private') &&
      (evt.eventType === 'resource.published' || evt.eventType === 'resource.created')
    ) {
      return res.status(422).json({
        ok: false,
        error: 'private_or_recruited_agent_cannot_be_published',
      });
    }

    const parsedPayload = WebhookAuthorizedPayloadSchema.safeParse(evt.authorizedPayload || {});
    if (!parsedPayload.success) {
      return res.status(400).json({
        ok: false,
        error: 'invalid_authorized_payload',
        issues: parsedPayload.error.issues,
      });
    }
    const payload = parsedPayload.data;

    const snap = explorerStore.getSnapshot();
    const existing = snap.resources.find((r) => r.namespacedId === evt.namespacedId || r.explorerId === evt.explorerId);

    // 4. Barrière stricte GENIIS agents privés/recrutés sur TOUS les types d'événements (§4.4 / §13.4)
    const effectiveResourceType: ExplorerResourceType =
      payload.resourceType || existing?.resourceType || 'product';
    const isAgentPrivateOrRecruited =
      effectiveResourceType === 'ai_agent' &&
      Boolean(
        payload.agentDetails?.isPrivateOrRecruited ||
          (payload.agentDetails === undefined && existing?.agentDetails?.isPrivateOrRecruited) ||
          payload.status === 'private' ||
          rawStatusHint === 'recruited' ||
          payload.availability === 'recruited' ||
          payload.availability === 'private'
      );

    if (
      isAgentPrivateOrRecruited &&
      (evt.eventType === 'resource.published' ||
        evt.eventType === 'resource.created' ||
        evt.eventType === 'resource.updated' ||
        evt.eventType === 'resource.availability.changed')
    ) {
      if (evt.eventType === 'resource.published' || evt.eventType === 'resource.created') {
        return res.status(422).json({
          ok: false,
          error: 'private_or_recruited_agent_cannot_be_published',
        });
      }
      // Sur mise à jour / changement de dispo : retirer immédiatement de l'index public
      if (existing) {
        const hidden = explorerStore.upsertResource({
          ...existing,
          ...payload,
          explorerId: existing.explorerId,
          namespacedId: existing.namespacedId,
          visibility: 'private',
          indexAuthorized: false,
          status: 'private',
          updatedAt: evt.occurredAt,
          lastSyncedAt: new Date().toISOString(),
        });
        explorerStore.markProcessedEvent(evt.eventId, evt.namespacedId, evt.eventType, evt.occurredAt);
        explorerStore.recordAuditLog({
          explorerId: hidden.explorerId,
          namespacedId: hidden.namespacedId,
          action: 'webhook_agent_auto_hidden',
          actorId: `webhook:${evt.sourcePlatform}`,
          fromStatus: existing.status,
          toStatus: 'private',
        });
      }
      return res.json({ ok: true, idempotent: true, action: 'auto_hidden_private_agent', namespacedId: evt.namespacedId });
    }

    if (evt.eventType === 'resource.deleted') {
      if (existing) {
        explorerStore.removeResource(existing.explorerId);
        explorerStore.recordAuditLog({
          explorerId: existing.explorerId,
          namespacedId: existing.namespacedId,
          action: 'webhook_deleted',
          actorId: `webhook:${evt.sourcePlatform}`,
          fromStatus: existing.status,
          toStatus: 'deleted',
        });
      }
      explorerStore.markProcessedEvent(evt.eventId, evt.namespacedId, evt.eventType, evt.occurredAt);
      return res.json({ ok: true, idempotent: true, action: 'deleted', namespacedId: evt.namespacedId });
    }

    if (evt.eventType === 'resource.unpublished') {
      if (existing) {
        explorerStore.upsertResource({
          ...existing,
          visibility: 'private',
          indexAuthorized: false,
          status: 'private',
          updatedAt: evt.occurredAt,
          lastSyncedAt: new Date().toISOString(),
        });
        explorerStore.recordAuditLog({
          explorerId: existing.explorerId,
          namespacedId: existing.namespacedId,
          action: 'webhook_unpublished',
          actorId: `webhook:${evt.sourcePlatform}`,
          fromStatus: existing.status,
          toStatus: 'private',
        });
      }
      explorerStore.markProcessedEvent(evt.eventId, evt.namespacedId, evt.eventType, evt.occurredAt);
      return res.json({ ok: true, idempotent: true, action: 'unpublished', namespacedId: evt.namespacedId });
    }

    const now = new Date().toISOString();
    const explorerId =
      existing?.explorerId ||
      evt.explorerId ||
      `exp_${crypto.createHash('sha1').update(evt.namespacedId).digest('hex').slice(0, 12)}`;

    // Respect de la règle de source de vérité (§12 Addendum) : un webhook externe ne peut jamais écraser un produit natif Explorer
    if (existing?.sourceOfTruth === 'explorer') {
      return res.status(409).json({
        ok: false,
        error: 'explorer_is_source_of_truth',
        message: 'Cette ressource est gérée nativement dans GENIUS EXPLORER et ne peut pas être écrasée par un webhook externe.',
      });
    }

    const safePayload: Partial<ExplorerResource> = { ...payload };
    // Un webhook externe ne doit jamais réécrire la revendication ni le statut de vérification d'une fiche déjà revendiquée
    if (existing?.claimedByOwner) {
      delete safePayload.claimedByOwner;
      delete safePayload.verificationStatus;
      delete safePayload.ownerUserId;
    }

    const candidate: ExplorerResource = {
      ...(existing || {
        explorerId,
        namespacedId: evt.namespacedId,
        sourcePlatform: evt.sourcePlatform,
        sourceId: evt.sourceId,
        organizationId: evt.organizationId,
        ownerName: String(safePayload.ownerName || safePayload.title || evt.sourceId),
        ownerType: safePayload.ownerType || 'business',
        resourceType: safePayload.resourceType || 'product',
        category: String(safePayload.category || 'other'),
        tags: Array.isArray(safePayload.tags) ? safePayload.tags : [],
        title: String(safePayload.title || evt.namespacedId),
        shortDescription: String(safePayload.shortDescription || `Ressource ${evt.sourcePlatform}`),
        externalLinks: [],
        contactModes: ['website_form'],
        images: [],
        visibility: 'public',
        status: 'public',
        availability: 'available',
        verificationStatus: 'unverified',
        claimedByOwner: false,
        indexAuthorized: true,
        currency: 'XOF',
        deliveryZones: [],
        fieldProvenance: { source: 'authorized_source' },
        completenessScore: 60,
        ratingAvg: 0,
        reviewsCount: 0,
        linkedSources: [],
        createdAt: evt.occurredAt || now,
        updatedAt: now,
      }),
      ...safePayload,
      // Préserver l'adresse privée du propriétaire existant si le webhook ne l'envoie pas
      address: safePayload.address ?? existing?.address,
      explorerId,
      namespacedId: evt.namespacedId,
      sourcePlatform: evt.sourcePlatform,
      sourceId: evt.sourceId,
      organizationId: evt.organizationId,
      updatedAt: evt.occurredAt || now,
      lastSyncedAt: now,
    };

    // Ne jamais écraser une adresse personnelle privée du propriétaire avec une copie masquée ;
    // la sanitisation est effectuée au moment de la lecture publique ET avant stockage JSONB Supabase.
    const nextToStore = safePayload.address ? sanitizeResourceForPublicView(candidate) : candidate;
    if (existing?.address?.addressKind === 'personal' && !safePayload.address) {
      nextToStore.address = existing.address;
    }
    nextToStore.completenessScore = computeResourceCompleteness(nextToStore);
    const saved = explorerStore.upsertResource(nextToStore);
    if (typeof saved.price === 'number' && saved.price !== existing?.price) {
      explorerStore.recordPricePoint(saved.explorerId, saved.price, saved.currency);
    }
    explorerStore.markProcessedEvent(evt.eventId, evt.namespacedId, evt.eventType, evt.occurredAt);
    matchDemandsForNewResource(saved);

    return res.json({
      ok: true,
      eventId: evt.eventId,
      action: evt.eventType,
      explorerId: saved.explorerId,
      namespacedId: saved.namespacedId,
    });
  });
}

export function registerExplorerRoutes(app: Express): void {
  // Conserver 100% des routes historiques /api/explorer/* ET exposer le contrat unifié /api/v1/explorer/*
  mountExplorerPrefix(app, '/api/explorer');
  mountExplorerPrefix(app, '/api/v1/explorer');

  registerExplorerWebhookRoute(app, '/api/explorer/v1/webhook');
  registerExplorerWebhookRoute(app, '/api/v1/explorer/webhook');
}
