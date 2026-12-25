import { authorizationAdapter, GENIIS_EXPOSED_TOOLS } from './adapters.js';
import { runRealSeoAudit } from './crawlerService.js';
import { generateStructuredContentBrief } from './geminiService.js';
import { store } from './store.js';

export type GeniisToolName = (typeof GENIIS_EXPOSED_TOOLS)[number];

const TOOL_SCOPE_MAP: Record<GeniisToolName, string> = {
  run_seo_audit: 'seo:audit:run',
  get_seo_summary: 'seo:site:read',
  get_search_performance: 'seo:analytics:read',
  get_keyword_opportunities: 'seo:keyword:read',
  get_technical_issues: 'seo:recommendations:read',
  generate_content_brief: 'seo:content:draft',
  create_content_draft: 'seo:content:draft',
  propose_seo_fix: 'seo:technical:propose',
  apply_approved_seo_fix: 'seo:technical:apply',
  export_seo_report: 'seo:report:export',
};

export async function executeGeniisTool(params: {
  toolName: string;
  agentId?: string;
  siteId?: string;
  externalSiteId?: string;
  humanApproved?: boolean;
  payload?: Record<string, unknown>;
}) {
  if (!GENIIS_EXPOSED_TOOLS.includes(params.toolName as GeniisToolName)) {
    return { status: 404, body: { ok: false, error: 'unknown_tool', availableTools: [...GENIIS_EXPOSED_TOOLS] } };
  }

  const tool = params.toolName as GeniisToolName;
  const requiredScope = TOOL_SCOPE_MAP[tool];
  const auth = authorizationAdapter.canExecute('agent', requiredScope, Boolean(params.humanApproved));
  if (!auth.allowed) {
    return { status: 403, body: { ok: false, error: auth.reason, requiredScope } };
  }

  const site =
    (params.siteId && store.getSiteById(params.siteId)) ||
    (params.externalSiteId && store.getSiteByExternalId(params.externalSiteId)) ||
    store.getSites()[0];
  if (!site) {
    return { status: 404, body: { ok: false, error: 'site_not_found' } };
  }

  switch (tool) {
    case 'get_seo_summary':
      return {
        status: 200,
        body: {
          ok: true,
          tool,
          siteId: site.id,
          seoScore: site.seoScore,
          monthlyVisitors: site.monthlyVisitors,
          rankedKeywords: site.rankedKeywords,
          criticalIssuesCount: site.criticalIssuesCount,
          trackingStatus: site.trackingStatus,
        },
      };
    case 'get_search_performance':
      return { status: 200, body: { ok: true, tool, rollups: store.getRollups(site.id, 14) } };
    case 'get_keyword_opportunities':
      return { status: 200, body: { ok: true, tool, keywords: store.getKeywords(site.id) } };
    case 'get_technical_issues':
      return { status: 200, body: { ok: true, tool, issues: store.getAudits(site.id)[0]?.issues || [] } };
    case 'run_seo_audit': {
      const report = await runRealSeoAudit(site, 'bridge');
      store.saveAudit(report);
      return { status: 200, body: { ok: true, tool, auditId: report.id, seoScore: report.seoScore, criticalCount: report.criticalCount } };
    }
    case 'generate_content_brief':
    case 'create_content_draft': {
      const kw = String(params.payload?.targetKeyword || site.siteName);
      if (store.getActorCreditsBalance() < 8) {
        return { status: 402, body: { ok: false, error: 'insufficient_credits', requiredCredits: 8 } };
      }
      const tx = store.chargeCredits(`Geniis Tool: ${tool}`, 8, 'gemini-helium');
      try {
        const res = await generateStructuredContentBrief({
          targetKeyword: kw,
          siteName: site.siteName,
          domain: site.normalizedDomain,
          kind: 'article',
          lang: 'fr',
        });
        const draft = store.addContentDraft({
          siteId: site.id,
          title: res.title,
          kind: 'article',
          targetKeyword: kw,
          status: 'pending_validation',
          wordCount: res.draftBody.split(/\s+/).filter(Boolean).length,
          body: res.draftBody,
          metaDescription: res.metaDescription,
        });
        return { status: 200, body: { ok: true, tool, draftId: draft.id, title: draft.title, status: draft.status } };
      } catch (err) {
        store.refundCredits(tx.id);
        return { status: 503, body: { ok: false, error: err instanceof Error ? err.message : 'gemini_error', refunded: true } };
      }
    }
    case 'propose_seo_fix': {
      const issue = store.getAudits(site.id)[0]?.issues[0];
      return {
        status: 200,
        body: { ok: true, tool, proposal: issue ? { issueId: issue.id, title: issue.title, proposedPatch: issue.proposedPatch, requiresHumanApproval: true } : null },
      };
    }
    case 'apply_approved_seo_fix': {
      const issueId = String(params.payload?.issueId || '');
      const updated = store.updateIssueFixStatus(issueId, 'applied', params.agentId || 'geniis_agent_approved');
      return { status: updated ? 200 : 404, body: { ok: Boolean(updated), tool, issue: updated } };
    }
    case 'export_seo_report':
      return {
        status: 200,
        body: {
          ok: true,
          tool,
          reportB2Key: store.getAudits(site.id)[0]?.reportB2Key || null,
          note: 'Export hébergé sur Backblaze B2 (0 octet binaire Supabase).',
        },
      };
  }
}
