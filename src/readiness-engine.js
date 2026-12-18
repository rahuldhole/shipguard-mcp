import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';

const SECURITY_PATTERN = /\b(cve|security|vuln|vulnerability|exploit|auth|secret|token)\b/i;
const INWARD_BLOCKER_PATTERN = /\b(is blocked by|depends on|is depended on by|requires)\b/i;
const OUTWARD_BLOCKER_PATTERN = /\b(is blocked by|depends on|requires)\b/i;
const NEGATIVE_LINK_PATTERN = /\b(not|unblocks?)\b/i;
const ISSUE_KEY_PATTERN = /^[A-Z0-9][A-Z0-9_-]{0,30}$/;
const VERSION_TOKEN_PATTERN = /^v?\d+(\.\d+)*$/i;

const RUNBOOK_STOP_WORDS = new Set([
  'release',
  'deploy',
  'deployment',
  'service',
  'update',
  'ship',
  'prod',
  'production',
  'version',
  'issue',
  'task',
  'epic',
  'story',
  'hotfix',
  'patch',
  'build',
  'feature',
]);

export const DEFAULT_POLICY = {
  requireRunbook: true,
  hardBlockSecurity: true,
  requireAssignee: true,
  minReadyScore: 80,
};

/**
 * Trim, strip control characters, and bound short text values stored in KVS.
 */
function sanitizeShortText(value, fallback = '', maxLen = 80) {
  const cleaned = String(value ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLen);
}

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
 * Check whether the invoking user holds global Jira ADMINISTER permission.
 */
export async function checkIsJiraAdmin() {
  try {
    const res = await api
      .asUser()
      .requestJira(route`/rest/api/3/mypermissions?permissions=ADMINISTER`, {
        headers: { Accept: 'application/json' },
      });
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data?.permissions?.ADMINISTER?.havePermission);
  } catch {
    return false;
  }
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
 */
export async function savePolicyConfig(updates, options = {}) {
  const isAdmin = await checkIsJiraAdmin();
  if (!isAdmin) {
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
    updatedBy: sanitizeShortText(options?.actorId, 'admin', 80),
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

  // 2. Inspect inward & outward issue links for open blockers (ignoring reverse "blocks" links)
  const links = Array.isArray(fields.issuelinks) ? fields.issuelinks : [];
  const blockers = [];
  for (const link of links) {
    const inwardLabel = link.type?.inward || '';
    const outwardLabel = link.type?.outward || '';

    const isInwardBlocker =
      Boolean(link.inwardIssue) &&
      INWARD_BLOCKER_PATTERN.test(inwardLabel) &&
      !NEGATIVE_LINK_PATTERN.test(inwardLabel);
    const isOutwardBlocker =
      Boolean(link.outwardIssue) &&
      OUTWARD_BLOCKER_PATTERN.test(outwardLabel) &&
      !NEGATIVE_LINK_PATTERN.test(outwardLabel);

    const target = isInwardBlocker
      ? link.inwardIssue
      : isOutwardBlocker
      ? link.outwardIssue
      : null;

    if (!target) continue;

    const targetCat = target.fields?.status?.statusCategory?.key || 'new';
    const targetStatus = target.fields?.status?.name || 'Open';
    const targetSummary = target.fields?.summary || target.key;
    const isDone = targetCat === 'done';
    const isSecurity = SECURITY_PATTERN.test(targetSummary);

    if (!isDone) {
      blockers.push({
        key: target.key,
        summary: targetSummary,
        status: targetStatus,
        isSecurity,
        relation: isInwardBlocker ? inwardLabel || 'is blocked by' : outwardLabel || 'is blocked by',
        browseUrl: `/browse/${target.key}`,
        absoluteUrl: siteOrigin ? `${siteOrigin}/browse/${target.key}` : null,
      });
    }
  }

  // 3. Check incomplete subtasks
  const subtasks = Array.isArray(fields.subtasks) ? fields.subtasks : [];
  const openSubtasks = subtasks.filter(
    (st) => st.fields?.status?.statusCategory?.key !== 'done'
  );

  // 4. Search Confluence for runbooks & load Forge KVS audit trail concurrently
  const [runbooks, existingAudit] = await Promise.all([
    searchConfluenceRunbooks(summary, issueKey, labels, siteOrigin),
    kvs.get(`audit:${issueKey}`),
  ]);
  const auditTrail = Array.isArray(existingAudit) ? existingAudit : [];

  // 5. Deterministic scoring (starts at 100) using saved policy
  let score = 100;
  const gates = [];
  const securityRiskCount = blockers.filter((b) => b.isSecurity).length;

  if (blockers.length === 0) {
    gates.push({
      id: 'blockers',
      label: 'No open blocking issues',
      passed: true,
      detail: '0 unresolved blockers linked to this issue.',
    });
  } else {
    let blockerPenalty = 0;
    for (const b of blockers) {
      blockerPenalty += b.isSecurity ? 45 : 35;
    }
    score -= blockerPenalty;
    gates.push({
      id: 'blockers',
      label: 'Open blocking issues',
      passed: false,
      detail: `${blockers.length} unresolved blocker(s)${securityRiskCount > 0 ? ` (${securityRiskCount} security/CVE)` : ''}: ${blockers.map((b) => b.key).join(', ')}.`,
    });
  }

  if (openSubtasks.length === 0) {
    gates.push({
      id: 'subtasks',
      label: 'Subtasks complete',
      passed: true,
      detail: subtasks.length === 0 ? 'No subtasks required.' : `All ${subtasks.length} subtask(s) done.`,
    });
  } else {
    const penalty = Math.min(20, openSubtasks.length * 10);
    score -= penalty;
    gates.push({
      id: 'subtasks',
      label: 'Open subtasks remaining',
      passed: false,
      detail: `${openSubtasks.length} of ${subtasks.length} subtask(s) not done.`,
    });
  }

  if (assigneeName) {
    gates.push({
      id: 'assignee',
      label: 'Release owner assigned',
      passed: true,
      detail: `Assigned to ${assigneeName}.`,
    });
  } else if (policy.requireAssignee) {
    score -= 10;
    gates.push({
      id: 'assignee',
      label: 'No release owner assigned',
      passed: false,
      detail: 'Assign an owner before deploying.',
    });
  } else {
    gates.push({
      id: 'assignee',
      label: 'Release owner optional (policy)',
      passed: true,
      detail: 'Unassigned allowed by current policy.',
    });
  }

  if (runbooks.status === 'found') {
    gates.push({
      id: 'runbook',
      label: 'Confluence rollback/runbook verified',
      passed: true,
      detail: `Found ${runbooks.pages.length} matching runbook(s): ${runbooks.pages.map((p) => p.title).join(', ')}.`,
    });
  } else if (!policy.requireRunbook) {
    gates.push({
      id: 'runbook',
      label: 'Confluence runbook optional (policy)',
      passed: true,
      detail: 'Runbook check disabled by current policy.',
    });
  } else if (runbooks.status === 'unavailable') {
    gates.push({
      id: 'runbook',
      label: 'Confluence runbook check skipped',
      passed: true,
      detail: runbooks.note,
    });
  } else if (runbooks.status === 'unmatched') {
    score -= 10;
    gates.push({
      id: 'runbook',
      label: 'No matching release runbook',
      passed: false,
      detail: runbooks.note,
    });
  } else {
    score -= 15;
    gates.push({
      id: 'runbook',
      label: 'Missing Confluence rollback/runbook',
      passed: false,
      detail: 'No page matching "runbook" or "rollback" found in Confluence.',
    });
  }

  score = Math.max(0, Math.min(100, score));
  let verdict =
    score >= policy.minReadyScore ? 'READY' : score >= 50 ? 'CAUTION' : 'BLOCKED';

  if (policy.hardBlockSecurity && securityRiskCount > 0) {
    verdict = 'BLOCKED';
  }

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
    if (results.length === 0) {
      return {
        status: 'missing',
        pages: [],
        totalSiteRunbooks: 0,
        note: 'No runbook pages found.',
      };
    }

    const rawTokens = `${issueSummary || ''} ${Array.isArray(labels) ? labels.join(' ') : ''}`
      .toLowerCase()
      .split(/\W+/)
      .filter(
        (w) =>
          w.length >= 3 &&
          !RUNBOOK_STOP_WORDS.has(w) &&
          !VERSION_TOKEN_PATTERN.test(w)
      );
    const summaryWords = Array.from(new Set(rawTokens));

    const projectPrefix = String(issueKey || '').split('-')[0].toLowerCase();
    const hasProjectSignal =
      projectPrefix.length >= 3 && !RUNBOOK_STOP_WORDS.has(projectPrefix);

    const pages = results.map((page) => {
      const titleLower = (page.title || '').toLowerCase();
      const webui = page._links?.webui || '';
      const matchedTerms = summaryWords.filter((w) => titleLower.includes(w));
      const projectMatch =
        hasProjectSignal &&
        (titleLower.includes(projectPrefix) ||
          webui.toLowerCase().includes(`/spaces/${projectPrefix}/`));

      return {
        id: page.id,
        title: page.title,
        webUrl: webui ? `/wiki${webui}` : null,
        absoluteUrl: siteOrigin && webui ? `${siteOrigin}/wiki${webui}` : null,
        relevance: matchedTerms.length + (projectMatch ? 1 : 0),
      };
    });

    pages.sort((a, b) => b.relevance - a.relevance);

    if (summaryWords.length > 0) {
      const matchedPages = pages.filter((p) => p.relevance > 0);
      if (matchedPages.length > 0) {
        return {
          status: 'found',
          pages: matchedPages.slice(0, 5),
          totalSiteRunbooks: pages.length,
          note: 'OK',
        };
      }
      return {
        status: 'unmatched',
        pages: pages.slice(0, 3),
        totalSiteRunbooks: pages.length,
        note: `No runbook matching "${summaryWords.join(', ')}" (${pages.length} unrelated runbook(s) exist in Confluence).`,
      };
    }

    return {
      status: 'found',
      pages: pages.slice(0, 5),
      totalSiteRunbooks: pages.length,
      note: 'OK',
    };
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
 * Persist a sanitized pre-deploy audit entry for a previously evaluated readiness object.
 */
async function persistAuditEntry(readiness, { actor = 'Agent', accountId = null, decision, notes = '' }) {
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
    accountId: accountId ? sanitizeShortText(accountId, '', 80) : null,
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
  accountId = null,
  decision,
  notes = '',
}) {
  const readiness = await evaluateIssueReadiness(issueKey);
  return persistAuditEntry(readiness, { actor, accountId, decision, notes });
}

/**
 * Evaluate readiness and post a structured ADF summary comment onto the Jira issue,
 * plus record the action in Forge KVS audit history.
 */
export async function postReadinessComment({
  issueKey,
  actor = 'Jira User',
  accountId = null,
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
    accountId,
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
