import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import {
  DEFAULT_POLICY,
  computeReadinessScore,
  extractBlockers,
  rankRunbookPages,
  sanitizeShortText,
} from './scoring-core.js';

export { DEFAULT_POLICY };

const ISSUE_KEY_PATTERN = /^[A-Z0-9][A-Z0-9_-]{0,30}$/;

/**
 * Extract https://<site>.atlassian.net origin from Jira REST `self` URLs.
 */
function extractSiteBaseUrl(selfUrl) {
  if (!selfUrl) return null;
  try {
    return new URL(selfUrl).origin;
  } catch {
    return null;
  }
}

/**
 * Format Jira REST errors into concise, user-friendly messages.
 */
function formatJiraError(issueKey, status, errText) {
  let detail = '';
  try {
    const parsed = JSON.parse(errText);
    if (Array.isArray(parsed?.errorMessages) && parsed.errorMessages.length > 0) {
      detail = parsed.errorMessages.join(' ');
    }
  } catch {
    detail = sanitizeShortText(errText, '', 160);
  }

  if (status === 404) {
    return `Jira issue "${issueKey}" was not found or you do not have permission to view it.`;
  }
  if (status === 403 || status === 401) {
    return `You do not have permission to access Jira issue "${issueKey}".`;
  }
  return `Failed to fetch Jira issue "${issueKey}" (${status})${detail ? `: ${detail}` : '.'}`;
}

/**
 * Query Jira for whether the invoking user holds global ADMINISTER permission,
 * distinguishing a verified response from a transient network/API failure.
 */
export async function getAdminPermissionStatus() {
  try {
    const res = await api
      .asUser()
      .requestJira(route`/rest/api/3/mypermissions?permissions=ADMINISTER`, {
        headers: { Accept: 'application/json' },
      });
    if (!res.ok) {
      return { isAdmin: false, verified: false };
    }
    const data = await res.json();
    return {
      isAdmin: Boolean(data?.permissions?.ADMINISTER?.havePermission),
      verified: true,
    };
  } catch {
    return { isAdmin: false, verified: false };
  }
}

/**
 * Check whether the invoking user holds global Jira ADMINISTER permission for UI gating.
 * Falls back to `true` on transient verification failures so the UI is not falsely locked out;
 * server-side `savePolicyConfig` still enforces strict verification.
 */
export async function checkIsJiraAdmin() {
  const status = await getAdminPermissionStatus();
  return status.verified ? status.isAdmin : true;
}

/**
 * Load configurable release policy settings from Forge KVS.
 */
export async function getPolicyConfig() {
  const saved = await kvs.get('config:policy');
  return {
    ...DEFAULT_POLICY,
    ...(saved || {}),
    minReadyScore: Number(saved?.minReadyScore ?? DEFAULT_POLICY.minReadyScore),
  };
}

/**
 * Persist updated release policy settings to Forge KVS (Jira Administrators only).
 * Stores zero PII (only boolean toggles, score threshold, and timestamp).
 */
export async function savePolicyConfig(updates) {
  const adminStatus = await getAdminPermissionStatus();
  if (!adminStatus.verified) {
    throw new Error('Unable to verify Jira Administrator permission right now. Please try again.');
  }
  if (!adminStatus.isAdmin) {
    throw new Error('Only Jira Administrators can modify global release policy settings.');
  }

  const current = await getPolicyConfig();
  const rawScore = updates?.minReadyScore;
  const hasScore =
    rawScore !== undefined && rawScore !== null && String(rawScore).trim() !== '';
  const parsedScore = hasScore ? Number(rawScore) : NaN;
  const minReadyScore = Number.isFinite(parsedScore)
    ? Math.max(0, Math.min(100, Math.round(parsedScore)))
    : current.minReadyScore;

  const next = {
    requireRunbook:
      typeof updates?.requireRunbook === 'boolean'
        ? updates.requireRunbook
        : current.requireRunbook,
    hardBlockSecurity:
      typeof updates?.hardBlockSecurity === 'boolean'
        ? updates.hardBlockSecurity
        : current.hardBlockSecurity,
    requireAssignee:
      typeof updates?.requireAssignee === 'boolean'
        ? updates.requireAssignee
        : current.requireAssignee,
    minReadyScore,
    updatedAt: new Date().toISOString(),
  };

  await kvs.set('config:policy', next);
  return next;
}

/**
 * Fetch up to `limit` recent Jira issues visible to the current user for quick selection.
 */
export async function getRecentSampleIssues(limit = 5) {
  try {
    const safeLimit = Math.max(1, Math.min(10, Number(limit) || 5));
    const res = await api
      .asUser()
      .requestJira(
        route`/rest/api/3/search/jql?jql=order%20by%20created%20DESC&fields=summary,status&maxResults=${safeLimit}`,
        { headers: { Accept: 'application/json' } }
      );

    if (!res.ok) return [];
    const data = await res.json();
    const issues = Array.isArray(data?.issues) ? data.issues : [];
    const mapped = issues
      .filter((item) => item?.key)
      .map((item) => ({
        key: item.key,
        summary: sanitizeShortText(item.fields?.summary, item.key, 80),
        status: item.fields?.status?.name || 'Unknown',
      }));

    // Keep SHIP-1 first when present on demo sites, otherwise preserve recency order
    mapped.sort((a, b) => (a.key === 'SHIP-1' ? -1 : b.key === 'SHIP-1' ? 1 : 0));
    return mapped;
  } catch {
    return [];
  }
}

/**
 * Evaluate pre-deploy release & security readiness for a Jira issue.
 * Combines Jira issue/blocker signals, Confluence runbook discovery, configurable policy, and Forge KVS audit history.
 */
export async function evaluateIssueReadiness(rawIssueKey) {
  const queryKey = String(rawIssueKey || '').trim().toUpperCase();
  if (!queryKey) {
    throw new Error('issueKey is required');
  }
  if (!ISSUE_KEY_PATTERN.test(queryKey)) {
    throw new Error(`Invalid Jira issue key "${rawIssueKey}". Expected a key such as PROJ-1.`);
  }

  // 1. Load policy and fetch Jira issue details concurrently as the invoking user
  const [policy, jiraRes] = await Promise.all([
    getPolicyConfig(),
    api
      .asUser()
      .requestJira(
        route`/rest/api/3/issue/${queryKey}?fields=summary,status,priority,issuetype,issuelinks,subtasks,assignee,labels`,
        { headers: { Accept: 'application/json' } }
      ),
  ]);

  if (!jiraRes.ok) {
    const errText = await jiraRes.text();
    throw new Error(formatJiraError(queryKey, jiraRes.status, errText));
  }

  const issue = await jiraRes.json();
  const issueKey = String(issue.key || queryKey).trim().toUpperCase();
  const siteOrigin = extractSiteBaseUrl(issue.self);
  const fields = issue.fields || {};
  const summary = fields.summary || issueKey;
  const statusName = fields.status?.name || 'Unknown';
  const statusCategory = fields.status?.statusCategory?.key || 'new';
  const labels = Array.isArray(fields.labels) ? fields.labels : [];
  const assigneeName = fields.assignee?.displayName || null;

  // 2. Inspect issue links for unresolved upstream blockers
  const blockers = extractBlockers(fields.issuelinks, siteOrigin);
  const subtasks = Array.isArray(fields.subtasks) ? fields.subtasks : [];

  // 3. Search Confluence for runbooks & load Forge KVS audit trail concurrently
  const [runbooks, existingAudit] = await Promise.all([
    searchConfluenceRunbooks(summary, issueKey, labels, siteOrigin),
    kvs.get(`audit:${issueKey}`),
  ]);
  const auditTrail = Array.isArray(existingAudit) ? existingAudit : [];

  // 4. Deterministic scoring using pure scoring-core engine
  const { score, verdict, gates, securityRiskCount } = computeReadinessScore({
    blockers,
    subtasks,
    assigneeName,
    runbooks,
    policy,
  });

  return {
    issueKey,
    summary,
    status: statusName,
    statusCategory,
    labels,
    assignee: assigneeName || 'Unassigned',
    score,
    verdict,
    policy,
    gates,
    blockers,
    securityRiskCount,
    runbooks: runbooks.pages,
    runbookStatus: runbooks.status,
    auditTrail,
    evaluatedAt: new Date().toISOString(),
  };
}

/**
 * Search Confluence for pages matching runbook or rollback procedures relevant to the release.
 * Fails gracefully if Confluence is not enabled or user lacks access.
 */
async function searchConfluenceRunbooks(issueSummary, issueKey, labels = [], siteOrigin = null) {
  try {
    const cql = 'type = "page" AND (title ~ "runbook" OR title ~ "rollback")';
    const res = await api
      .asUser()
      .requestConfluence(route`/wiki/rest/api/content/search?cql=${cql}&limit=25`, {
        headers: { Accept: 'application/json' },
      });

    if (!res.ok) {
      return {
        status: 'unavailable',
        pages: [],
        totalSiteRunbooks: 0,
        note: `Confluence search returned HTTP ${res.status}.`,
      };
    }

    const data = await res.json();
    const results = Array.isArray(data.results) ? data.results : [];
    return rankRunbookPages(results, { issueSummary, issueKey, labels, siteOrigin });
  } catch (err) {
    return {
      status: 'unavailable',
      pages: [],
      totalSiteRunbooks: 0,
      note: `Confluence check skipped: ${err.message}`,
    };
  }
}

/**
 * Persist a sanitized zero-PII pre-deploy audit entry for a previously evaluated readiness object.
 */
async function persistAuditEntry(readiness, { actor = 'Agent', decision, notes = '' }) {
  const cleanActor = sanitizeShortText(actor, 'Agent', 60);
  const cleanDecision = sanitizeShortText(
    decision || readiness.verdict,
    readiness.verdict,
    32
  ).toUpperCase();
  const cleanNotes = sanitizeShortText(notes, '', 240);

  const entry = {
    timestamp: new Date().toISOString(),
    actor: cleanActor,
    decision: cleanDecision,
    score: readiness.score,
    verdict: readiness.verdict,
    notes: cleanNotes,
  };

  const storageKey = `audit:${readiness.issueKey}`;
  const existing = (await kvs.get(storageKey)) || [];
  const updated = [entry, ...(Array.isArray(existing) ? existing : [])].slice(0, 20);
  await kvs.set(storageKey, updated);

  return {
    issueKey: readiness.issueKey,
    recorded: entry,
    totalEntries: updated.length,
    auditTrail: updated,
  };
}

/**
 * Record a timestamped pre-deploy audit entry in Forge KVS for an issue.
 */
export async function recordDeployCheck({
  issueKey,
  actor = 'Agent',
  decision,
  notes = '',
}) {
  const readiness = await evaluateIssueReadiness(issueKey);
  return persistAuditEntry(readiness, { actor, decision, notes });
}

/**
 * Evaluate readiness and post a structured ADF summary comment onto the Jira issue,
 * plus record the action in Forge KVS audit history.
 */
export async function postReadinessComment({
  issueKey,
  actor = 'Jira User',
}) {
  const readiness = await evaluateIssueReadiness(issueKey);
  const normalizedKey = readiness.issueKey;
  const cleanActor = sanitizeShortText(actor, 'Jira User', 60);

  const gateLines = readiness.gates.map((g) => ({
    type: 'listItem',
    content: [
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: `[${g.passed ? 'PASS' : 'FAIL'}] ${g.label}: `,
            marks: [{ type: 'strong' }],
          },
          { type: 'text', text: g.detail },
        ],
      },
    ],
  }));

  const adfContent = [
    {
      type: 'paragraph',
      content: [
        {
          type: 'text',
          text: `ShipGuard MCP Readiness Report — ${readiness.verdict} (${readiness.score}/100)`,
          marks: [{ type: 'strong' }],
        },
      ],
    },
    {
      type: 'bulletList',
      content: gateLines,
    },
  ];

  if (readiness.blockers.length > 0) {
    const blockerNodes = [{ type: 'text', text: 'Blocking Issues: ', marks: [{ type: 'strong' }] }];
    readiness.blockers.forEach((b, idx) => {
      if (idx > 0) blockerNodes.push({ type: 'text', text: ', ' });
      if (b.absoluteUrl) {
        blockerNodes.push({
          type: 'text',
          text: b.key,
          marks: [{ type: 'link', attrs: { href: b.absoluteUrl, title: b.summary } }],
        });
      } else {
        blockerNodes.push({ type: 'text', text: b.key });
      }
      blockerNodes.push({
        type: 'text',
        text: ` (${b.status}${b.isSecurity ? ', SECURITY/CVE' : ''})`,
      });
    });
    adfContent.push({ type: 'paragraph', content: blockerNodes });
  }

  if (readiness.runbooks.length > 0 && readiness.runbookStatus === 'found') {
    const runbookNodes = [{ type: 'text', text: 'Verified Runbooks: ', marks: [{ type: 'strong' }] }];
    readiness.runbooks.forEach((rb, idx) => {
      if (idx > 0) runbookNodes.push({ type: 'text', text: ', ' });
      if (rb.absoluteUrl) {
        runbookNodes.push({
          type: 'text',
          text: rb.title,
          marks: [{ type: 'link', attrs: { href: rb.absoluteUrl, title: rb.title } }],
        });
      } else {
        runbookNodes.push({ type: 'text', text: rb.title });
      }
    });
    adfContent.push({ type: 'paragraph', content: runbookNodes });
  }

  adfContent.push({
    type: 'paragraph',
    content: [
      {
        type: 'text',
        text: `Evaluated by ${cleanActor} at ${readiness.evaluatedAt}`,
      },
    ],
  });

  const body = {
    body: {
      type: 'doc',
      version: 1,
      content: adfContent,
    },
  };

  const commentRes = await api
    .asUser()
    .requestJira(route`/rest/api/3/issue/${normalizedKey}/comment`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

  if (!commentRes.ok) {
    const errText = await commentRes.text();
    throw new Error(
      `Failed to post comment on ${normalizedKey} (${commentRes.status}): ${sanitizeShortText(errText, 'Permission denied or invalid request', 160)}`
    );
  }

  const commentData = await commentRes.json();
  const auditRes = await persistAuditEntry(readiness, {
    actor: cleanActor,
    decision: readiness.verdict,
    notes: `Posted readiness comment #${commentData.id} (${readiness.score}/100)`,
  });

  return {
    issueKey: normalizedKey,
    commentId: commentData.id,
    verdict: readiness.verdict,
    score: readiness.score,
    auditTrail: auditRes.auditTrail,
  };
}
