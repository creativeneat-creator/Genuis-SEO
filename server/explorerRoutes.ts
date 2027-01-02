import crypto from 'crypto';
import type { Express, Response } from 'express';
import { z } from 'zod';
import {
  assertNoConfidentialSeoFields,
  EXPLORER_AVAILABILITIES,
  EXPLORER_CONTRACT_VERSION,
  EXPLORER_RESOURCE_TYPES,
  EXPLORER_VISIBILITIES,
  ExplorerAddressSchema,
  ExplorerDeliveryZoneSchema,
  ExplorerReviewCreateSchema,
  ExplorerSearchRequestSchema,
  ExplorerSyncEventSchema,
  SafePublicUrlSchema,
  SponsoredCampaignEventSchema,
  type ExplorerModerationCase,
  type ExplorerResource,
  type ExplorerReview,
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
  getAnonymizedDemandInsights,
  getExplorerConnectorHealth,
  listPublicReviewsForResource,
  reconcilePendingExplorerOutbox,
  sanitizeResourceForPublicView,
  searchExplorer,
  validateExplorerAddressCoherence,
  verifyClaimEligibilityForSite,
} from './explorerService.js';

const searchLimiter = rateLimitMiddleware({ windowMs: 60_000, max: 120, prefix: 'exp_search' });
const mutationLimiter = rateLimitMiddleware({ windowMs: 60_000, max: 60, prefix: 'exp_mut' });
const webhookLimiter = rateLimitMiddleware({ windowMs: 60_000, max: 240, prefix: 'exp_wh' });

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

export function registerExplorerRoutes(app: Express): void {
  // 1. Recherche publique authentifiée dans l'écosystème (p95 < 500ms, cache 15s, zéro appel synchrone externe)
  app.post('/api/explorer/search', searchLimiter, requireApiActor('viewer'), (req: AuthenticatedRequest, res: Response) => {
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

  // 2. Lecture d'une fiche universelle GUPE + avis vérifiés + liens inter-plateformes
  app.get('/api/explorer/profiles/:explorerId', searchLimiter, requireApiActor('viewer'), (req: AuthenticatedRequest, res: Response) => {
    const explorerId = String(req.params.explorerId || '').trim();
    const snap = explorerStore.getSnapshot();
    const found = snap.resources.find((r) => r.explorerId === explorerId || r.namespacedId === explorerId);
    if (!found) {
      return res.status(404).json({ ok: false, error: 'explorer_profile_not_found' });
    }

    const ownerCanViewPrivate = canManageExplorerResource(req, found);
    if (
      !ownerCanViewPrivate &&
      (found.visibility === 'private' || found.status === 'suspended' || found.status === 'deleted' || found.status === 'archived')
    ) {
      return res.status(404).json({ ok: false, error: 'explorer_profile_unavailable' });
    }

    const sanitized = sanitizeResourceForPublicView(found);
    const reviews = listPublicReviewsForResource(found.explorerId);
    const entityLinks = detectCrossPlatformEntityLinks(found);

    return res.json({
      ok: true,
      resource: sanitized,
      reviews,
      confidentLinks: entityLinks.confidentLinks,
      canManage: ownerCanViewPrivate,
    });
  });

  // 3. Espace « Mes fiches GENIUS EXPLORER »
  app.get('/api/explorer/my-profiles', requireApiActor('viewer'), (req: AuthenticatedRequest, res: Response) => {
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
    '/api/explorer/profiles/publish',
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
        const syncResult = await dispatchExplorerSyncEvent(
          stored.visibility === 'public' ? 'resource.published' : 'resource.created',
          stored
        );

        return res.status(201).json({
          ok: true,
          resource: stored,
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
    '/api/explorer/profiles/:explorerId',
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
      if (nextEmail) nextContactModes.add('email');
      if (nextPhone) nextContactModes.add('phone');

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
        publishableLocation: nextAddress
          ? {
              countryCode: nextAddress.countryCode,
              adminLevel1: nextAddress.adminLevel1,
              city: nextAddress.adminLevel2,
              district: nextAddress.adminLevel3,
              neighborhood: nextAddress.locality,
              lat:
                nextAddress.addressKind === 'personal' && nextAddress.personalPrivacyLevel !== 'exact_public'
                  ? null
                  : nextAddress.lat ?? null,
              lng:
                nextAddress.addressKind === 'personal' && nextAddress.personalPrivacyLevel !== 'exact_public'
                  ? null
                  : nextAddress.lng ?? null,
              precision:
                nextAddress.addressKind === 'personal'
                  ? nextAddress.personalPrivacyLevel === 'exact_public'
                    ? 'exact'
                    : nextAddress.personalPrivacyLevel === 'approx_neighborhood'
                      ? 'neighborhood'
                      : nextAddress.personalPrivacyLevel === 'city_only'
                        ? 'city'
                        : 'hidden'
                  : nextAddress.lat
                    ? 'exact'
                    : 'city',
              displayLabel:
                nextAddress.addressKind === 'personal' &&
                (nextAddress.personalPrivacyLevel === 'private' || nextAddress.personalPrivacyLevel === 'on_agreement')
                  ? nextAddress.countryCode
                  : [nextAddress.locality, nextAddress.adminLevel2, nextAddress.countryCode].filter(Boolean).join(', '),
            }
          : current.publishableLocation,
        deliveryZones: patch.deliveryZones ?? current.deliveryZones,
        websiteDetails: current.websiteDetails
          ? {
              ...current.websiteDetails,
              services: patch.services ?? current.websiteDetails.services,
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

      merged.completenessScore = computeResourceCompleteness(merged);
      const saved = explorerStore.upsertResource(merged);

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
    '/api/explorer/profiles/:explorerId/visibility',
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
      const syncResult = await dispatchExplorerSyncEvent(
        nextVis === 'public' ? 'resource.published' : 'resource.unpublished',
        saved
      );
      return res.json({ ok: true, resource: saved, sync: syncResult });
    }
  );

  // 7. Dépublication / archivage / suppression réversible
  app.delete(
    '/api/explorer/profiles/:explorerId',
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

  // 8. Masquage d'une sollicitation d'activation progressive (§26)
  app.post(
    '/api/explorer/profiles/:explorerId/activation-dismiss',
    requireApiActor('editor'),
    (req: AuthenticatedRequest, res: Response) => {
      const explorerId = String(req.params.explorerId || '').trim();
      const promptId = String(req.body?.promptId || '').trim();
      if (!promptId) return res.status(400).json({ ok: false, error: 'missing_prompt_id' });
      const current = explorerStore.getSnapshot().resources.find((r) => r.explorerId === explorerId);
      if (!current || !canManageExplorerResource(req, current)) {
        return res.status(403).json({ ok: false, error: 'forbidden' });
      }
      explorerStore.dismissActivationPrompt(explorerId, promptId);
      return res.json({ ok: true });
    }
  );

  // 9. Revendication de fiche (Claim) avec contrôle anti-usurpation (§15)
  app.post(
    '/api/explorer/profiles/:explorerId/claim',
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

  // 10. GENIUS TRUST & REPUTATION : Avis multi-critères, réponses, signalement d'abus
  app.post('/api/explorer/reviews', mutationLimiter, requireApiActor('viewer'), (req: AuthenticatedRequest, res: Response) => {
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

    // Anti-spam / anti-manipulation : un seul avis par compte et par fiche (mise à jour autorisée)
    const existing = snap.reviews.find((r) => r.explorerId === resource.explorerId && r.authorUserId === actor.userId);
    const now = new Date().toISOString();
    const review: ExplorerReview = {
      id: existing?.id || `rev_${crypto.randomBytes(6).toString('hex')}`,
      explorerId: resource.explorerId,
      authorUserId: actor.userId,
      authorDisplayName: actor.email ? actor.email.split('@')[0] : 'Membre GENIUS',
      resourceType: resource.resourceType,
      rating: Number(parsed.data.rating.toFixed(1)),
      criteriaScores: parsed.data.criteriaScores,
      comment: parsed.data.comment,
      photos: parsed.data.photos,
      // Un clic/visite ne donne jamais un statut d'expérience vérifiée automatiquement (§27)
      verificationTier: parsed.data.verificationTier === 'verified_experience' ? 'interaction' : parsed.data.verificationTier,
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
    '/api/explorer/reviews/:reviewId/reply',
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
    '/api/explorer/reviews/:reviewId/report',
    mutationLimiter,
    requireApiActor('viewer'),
    (req: AuthenticatedRequest, res: Response) => {
      const reviewId = String(req.params.reviewId || '').trim();
      const notes = String(req.body?.notes || 'Signalement utilisateur').trim().slice(0, 400);
      const snap = explorerStore.getSnapshot();
      const review = snap.reviews.find((r) => r.id === reviewId);
      if (!review) return res.status(404).json({ ok: false, error: 'review_not_found' });
      const resource = snap.resources.find((r) => r.explorerId === review.explorerId);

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

  // 11. GENIUS WATCHLIST & PRICE WATCH (§37-38)
  app.get('/api/explorer/watchlist', requireApiActor('viewer'), (req: AuthenticatedRequest, res: Response) => {
    const items = explorerStore.getSnapshot().watchlist.filter((w) => w.userId === req.actor!.userId);
    return res.json({ ok: true, items });
  });

  app.post('/api/explorer/watchlist', mutationLimiter, requireApiActor('viewer'), (req: AuthenticatedRequest, res: Response) => {
    const parsed = WatchlistCreateSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: 'invalid_watchlist_payload', issues: parsed.error.issues });
    }
    const snap = explorerStore.getSnapshot();
    const targetRes = parsed.data.targetExplorerId
      ? snap.resources.find((r) => r.explorerId === parsed.data.targetExplorerId)
      : undefined;

    const item: ExplorerWatchlistItem = {
      id: `wt_${crypto.randomBytes(6).toString('hex')}`,
      userId: req.actor!.userId,
      organizationId: req.actor!.organizationId,
      kind: parsed.data.kind,
      targetExplorerId: parsed.data.targetExplorerId,
      targetTitle: parsed.data.targetTitle,
      priceWatchEnabled: Boolean(parsed.data.priceWatchEnabled && targetRes?.price !== null && targetRes?.price !== undefined),
      targetMaxPrice: parsed.data.targetMaxPrice ?? null,
      currency: parsed.data.currency || targetRes?.currency || 'XOF',
      lastObservedPrice: targetRes?.price ?? null,
      createdAt: new Date().toISOString(),
    };
    explorerStore.addWatchlistItem(item);
    return res.status(201).json({ ok: true, item });
  });

  app.delete('/api/explorer/watchlist/:id', requireApiActor('viewer'), (req: AuthenticatedRequest, res: Response) => {
    const removed = explorerStore.removeWatchlistItem(String(req.params.id || ''), req.actor!.userId);
    if (!removed) return res.status(404).json({ ok: false, error: 'watchlist_item_not_found' });
    return res.json({ ok: true });
  });

  // 12. Alerte Demand Intelligence (§22 - sans exposition de données personnelles)
  app.post(
    '/api/explorer/demands/:demandId/alert',
    mutationLimiter,
    requireApiActor('viewer'),
    (req: AuthenticatedRequest, res: Response) => {
      const demandId = String(req.params.demandId || '').trim();
      const demand = explorerStore.getSnapshot().demands.find((d) => d.id === demandId);
      if (!demand) return res.status(404).json({ ok: false, error: 'demand_not_found' });
      const updated = explorerStore.upsertDemand({
        ...demand,
        requesterAlertOptIn: true,
        updatedAt: new Date().toISOString(),
      });
      return res.json({ ok: true, demand: updated });
    }
  );

  // 13. Événements sponsorisés WhatsAds avec déduplication stricte (§33)
  app.post(
    '/api/explorer/sponsored/event',
    mutationLimiter,
    requireApiActor('viewer'),
    (req: AuthenticatedRequest, res: Response) => {
      const parsed = SponsoredCampaignEventSchema.safeParse({
        contractVersion: EXPLORER_CONTRACT_VERSION,
        ...(req.body || {}),
        occurredAt: req.body?.occurredAt || new Date().toISOString(),
      });
      if (!parsed.success) {
        return res.status(400).json({ ok: false, error: 'invalid_sponsored_event', issues: parsed.error.issues });
      }
      const recorded = explorerStore.recordSponsoredEvent(parsed.data);
      return res.json({ ok: true, recorded });
    }
  );

  // 14. Demand Intelligence agrégée & anonymisée pour les modules SEO (§9 Mission GENIUS SEO)
  app.get('/api/explorer/demand-insights', requireApiActor('viewer'), (_req: AuthenticatedRequest, res: Response) => {
    return res.json({ ok: true, insights: getAnonymizedDemandInsights() });
  });

  // 15. État & réconciliation du connecteur GENIUS SEO <-> Explorer
  app.get('/api/explorer/connector/status', requireApiActor('viewer'), (_req: AuthenticatedRequest, res: Response) => {
    return res.json({ ok: true, health: getExplorerConnectorHealth() });
  });

  app.post('/api/explorer/connector/reconcile', requireApiActor('editor'), async (_req: AuthenticatedRequest, res: Response) => {
    const result = await reconcilePendingExplorerOutbox();
    return res.json({ ok: true, ...result, health: getExplorerConnectorHealth() });
  });

  // 16. Gouvernance & Administration Explorer (§42-44)
  app.get('/api/explorer/admin/overview', requireApiActor('admin'), (_req: AuthenticatedRequest, res: Response) => {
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
      duplicateCandidates,
      insights: getAnonymizedDemandInsights(),
      sponsoredEventsCount: snap.sponsoredEvents.length,
    });
  });

  app.post(
    '/api/explorer/admin/claims/:claimId/decide',
    mutationLimiter,
    requireApiActor('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const claimId = String(req.params.claimId || '').trim();
      const decision = req.body?.decision === 'approved' ? 'approved' : 'rejected';
      const snap = explorerStore.getSnapshot();
      const claim = snap.claims.find((c) => c.claimId === claimId);
      if (!claim) return res.status(404).json({ ok: false, error: 'claim_not_found' });

      const now = new Date().toISOString();
      const updatedClaim = explorerStore.updateClaim({
        ...claim,
        status: decision,
        reviewedBy: req.actor!.userId,
        reviewedAt: now,
      });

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
        await dispatchExplorerSyncEvent('owner.changed', updatedRes);
      }

      return res.json({ ok: true, claim: updatedClaim });
    }
  );

  app.post(
    '/api/explorer/admin/moderation/:explorerId',
    mutationLimiter,
    requireApiActor('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const explorerId = String(req.params.explorerId || '').trim();
      const action = String(req.body?.action || 'suspend');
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

  // 17. Webhook interservices HMAC + Timestamp + Nonce anti-replay (WhatsAds / GENIIS / Explorer Core -> GENIUS SEO)
  app.post('/api/explorer/v1/webhook', webhookLimiter, (req: AuthenticatedRequest, res: Response) => {
    const cfg = getExplorerBridgeConfig();
    const rawBody = typeof req.rawBody === 'string' ? req.rawBody : JSON.stringify(req.body || {});
    const sigCheck = verifyBridgeV1Signature({
      secret: cfg.webhookSecret,
      expectedKeyId: cfg.keyId,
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
    const payload = evt.authorizedPayload || {};

    // Barrière stricte GENIIS agents privés/recrutés (§4.4 / §13.4)
    if (
      payload.resourceType === 'ai_agent' &&
      ((payload.agentDetails as { isPrivateOrRecruited?: boolean } | undefined)?.isPrivateOrRecruited ||
        payload.status === 'recruited' ||
        payload.status === 'private' ||
        payload.availability === 'unavailable')
    ) {
      if (evt.eventType === 'resource.published' || evt.eventType === 'resource.created') {
        return res.status(422).json({
          ok: false,
          error: 'private_or_recruited_agent_cannot_be_published',
        });
      }
    }

    const snap = explorerStore.getSnapshot();
    const existing = snap.resources.find((r) => r.namespacedId === evt.namespacedId || r.explorerId === evt.explorerId);

    if (evt.eventType === 'resource.deleted') {
      if (existing) explorerStore.removeResource(existing.explorerId);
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
      }
      return res.json({ ok: true, idempotent: true, action: 'unpublished', namespacedId: evt.namespacedId });
    }

    const now = new Date().toISOString();
    const explorerId =
      existing?.explorerId ||
      evt.explorerId ||
      `exp_${crypto.createHash('sha1').update(evt.namespacedId).digest('hex').slice(0, 12)}`;

    const candidate: ExplorerResource = {
      ...(existing || {
        explorerId,
        namespacedId: evt.namespacedId,
        sourcePlatform: evt.sourcePlatform,
        sourceId: evt.sourceId,
        organizationId: evt.organizationId,
        ownerName: String(payload.ownerName || payload.title || evt.sourceId),
        ownerType: (payload.ownerType as ExplorerResource['ownerType']) || 'business',
        resourceType: (payload.resourceType as ExplorerResource['resourceType']) || 'product',
        category: String(payload.category || 'other'),
        tags: Array.isArray(payload.tags) ? (payload.tags as string[]) : [],
        title: String(payload.title || evt.namespacedId),
        shortDescription: String(payload.shortDescription || `Ressource ${evt.sourcePlatform}`),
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
      ...(payload as Partial<ExplorerResource>),
      explorerId,
      namespacedId: evt.namespacedId,
      sourcePlatform: evt.sourcePlatform,
      sourceId: evt.sourceId,
      organizationId: evt.organizationId,
      updatedAt: evt.occurredAt || now,
      lastSyncedAt: now,
    };

    const sanitized = sanitizeResourceForPublicView(candidate);
    sanitized.completenessScore = computeResourceCompleteness(sanitized);
    const saved = explorerStore.upsertResource(sanitized);

    return res.json({
      ok: true,
      eventId: evt.eventId,
      action: evt.eventType,
      explorerId: saved.explorerId,
      namespacedId: saved.namespacedId,
    });
  });
}
