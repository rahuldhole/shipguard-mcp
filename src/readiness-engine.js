import api, { getAppContext, route } from '@forge/api';
import { kvs } from '@forge/kvs';
import {
  DEFAULT_POLICY,
  aggregateReleaseReadiness,
  appendScoreHistory,
  computePathToReady,
  computeReadinessScore,
  extractBlockers,
  rankRunbookPages,
  sanitizeShortText,
  summarizeTrend,
} from './scoring-core.js';
import { fetchDevSignals } from './teamwork-graph.js';

export { DEFAULT_POLICY };

const ISSUE_KEY_PATTERN = /^[A-Z][A-Z0-9_]{0,30}-\d+$/;
const PROJECT_KEY_PATTERN = /^[A-Z][A-Z0-9_]{0,30}$/;
const RUNBOOK_CQL = 'type = "page" AND (title ~ "runbook" OR title ~ "rollback")';

/**
 * Resolve the Atlassian cloudId for Teamwork Graph ARIs: prefer the invocation
 * context, then fall back to the installation context exposed by the Forge runtime.
 */
export function resolveCloudId(explicit) {
  if (explicit) return explicit;
  try {
    const contexts = getAppContext()?.installation?.contexts || [];
    const found = contexts.find((c) => c?.cloudId);
    return found?.cloudId || null;
  } catch {
    return null;
  }
}

function requester(asApp) {
  return asApp ? api.asApp() : api.asUser();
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
    checkDevActivity:
      typeof updates?.checkDevActivity === 'boolean'
        ? updates.checkDevActivity
        : current.checkDevActivity,
    gateBlockOnCaution:
      typeof updates?.gateBlockOnCaution === 'boolean'
        ? updates.gateBlockOnCaution
        : current.gateBlockOnCaution,
    autoCheckOnTransition:
      typeof updates?.autoCheckOnTransition === 'boolean'
        ? updates.autoCheckOnTransition
        : current.autoCheckOnTransition,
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
    // The enhanced search endpoint rejects unbounded JQL, so restrict to recently updated work.
    const sampleJql = 'updated >= -365d ORDER BY created DESC';
    const res = await api
      .asUser()
      .requestJira(
        route`/rest/api/3/search/jql?jql=${sampleJql}&fields=summary,status&maxResults=${safeLimit}`,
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
export async function evaluateIssueReadiness(rawIssueKey, options = {}) {
  const {
    asApp = false,
    cloudId: explicitCloudId,
    policy: presetPolicy,
    runbookResults,
    prefetchedIssue = null,
    historySource = 'panel',
    recordHistory = true,
  } = options || {};
  const queryKey = String(rawIssueKey || '').trim().toUpperCase();
  if (!queryKey) {
    throw new Error('issueKey is required');
  }
  if (!ISSUE_KEY_PATTERN.test(queryKey)) {
    throw new Error(`Invalid Jira issue key "${rawIssueKey}". Expected a key such as PROJ-1.`);
  }

  // 1. Load policy and fetch Jira issue details concurrently as the invoking user
  //    (asApp is only used by the workflow-transition gate, which has no user context).
  let policy;
  let issue;
  if (prefetchedIssue) {
    policy = presetPolicy || (await getPolicyConfig());
    issue = prefetchedIssue;
  } else {
    let jiraRes;
    [policy, jiraRes] = await Promise.all([
      presetPolicy ? Promise.resolve(presetPolicy) : getPolicyConfig(),
      requester(asApp).requestJira(
        route`/rest/api/3/issue/${queryKey}?fields=project,summary,status,priority,issuetype,issuelinks,subtasks,assignee,labels`,
        { headers: { Accept: 'application/json' } }
      ),
    ]);

    if (!jiraRes.ok) {
      const errText = await jiraRes.text();
      throw new Error(formatJiraError(queryKey, jiraRes.status, errText));
    }

    issue = await jiraRes.json();
  }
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

  // 3. Search Confluence for runbooks, read Teamwork Graph dev activity (PRs + deployments),
  //    and load the Forge KVS audit trail concurrently
  const cloudId = asApp ? null : resolveCloudId(explicitCloudId);
  const [runbooks, devSignals, existingAudit, existingHistory] = await Promise.all([
    runbookResults
      ? rankRunbookPages(runbookResults, { issueSummary: summary, issueKey, labels, siteOrigin })
      : searchConfluenceRunbooks(summary, issueKey, labels, siteOrigin, asApp),
    policy.checkDevActivity && !asApp
      ? fetchDevSignals({ cloudId, issueId: issue.id })
      : Promise.resolve(null),
    kvs.get(`audit:${issueKey}`),
    kvs.get(`history:${issueKey}`),
  ]);
  const auditTrail = Array.isArray(existingAudit) ? existingAudit : [];

  // 4. Deterministic scoring using pure scoring-core engine, plus the what-if "path to READY"
  const scoringInputs = { blockers, subtasks, assigneeName, runbooks, policy, devSignals };
  const { score, verdict, gates, securityRiskCount } = computeReadinessScore(scoringInputs);
  const pathToReady = computePathToReady(scoringInputs);

  // 5. Score history (trend + regression detection), stored only when something changed
  let history = Array.isArray(existingHistory) ? existingHistory : [];
  if (recordHistory) {
    const next = appendScoreHistory(history, { score, verdict, source: historySource });
    history = next.history;
    if (next.appended) {
      try {
        await kvs.set(`history:${issueKey}`, history);
      } catch {
        // History is best-effort; never fail an evaluation because of it.
      }
    }
  }
  const trend = summarizeTrend(history);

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
    devActivity: devSignals
      ? {
          status: devSignals.status,
          pullRequests: devSignals.pullRequests,
          deployments: devSignals.deployments,
          findings: devSignals.findings,
          note: devSignals.note || null,
        }
      : null,
    auditTrail,
    issueUrl: siteOrigin ? `${siteOrigin}/browse/${issueKey}` : null,
    pathToReady,
    history,
    trend,
    evaluatedAt: new Date().toISOString(),
    _issueMeta: {
      projectId: String(fields.project?.id || ''),
      isSubtask: Boolean(fields.issuetype?.subtask),
      hierarchyLevel: Number(fields.issuetype?.hierarchyLevel ?? 0),
      subtasks,
    },
  };
}

/**
 * Search Confluence for pages matching runbook or rollback procedures relevant to the release.
 * Fails gracefully if Confluence is not enabled or user lacks access.
 */
async function fetchRunbookCandidates(asApp = false) {
  const res = await requester(asApp).requestConfluence(
    route`/wiki/rest/api/content/search?cql=${RUNBOOK_CQL}&limit=25`,
    { headers: { Accept: 'application/json' } }
  );
  if (!res.ok) {
    const err = new Error(`Confluence search returned HTTP ${res.status}.`);
    err.httpStatus = res.status;
    throw err;
  }
  const data = await res.json();
  return Array.isArray(data.results) ? data.results : [];
}

async function searchConfluenceRunbooks(
  issueSummary,
  issueKey,
  labels = [],
  siteOrigin = null,
  asApp = false
) {
  try {
    const results = await fetchRunbookCandidates(asApp);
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
export async function persistAuditEntry(readiness, { actor = 'Agent', decision, notes = '' }) {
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
  cloudId,
  actor = 'Agent',
  decision,
  notes = '',
}) {
  const readiness = await evaluateIssueReadiness(issueKey, { cloudId });
  return persistAuditEntry(readiness, { actor, decision, notes });
}

/**
 * Evaluate readiness and post a structured ADF summary comment onto the Jira issue,
 * plus record the action in Forge KVS audit history.
 */
export async function postReadinessComment({
  issueKey,
  cloudId,
  actor = 'Jira User',
  asApp = false,
  readiness: preEvaluated = null,
  headline = null,
}) {
  const readiness =
    preEvaluated || (await evaluateIssueReadiness(issueKey, { cloudId, asApp }));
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

  const panelType =
    readiness.verdict === 'READY' ? 'success' : readiness.verdict === 'CAUTION' ? 'warning' : 'error';
  const adfContent = [
    {
      type: 'panel',
      attrs: { panelType },
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: `ShipGuard — ${readiness.verdict} (${readiness.score}/100)`,
              marks: [{ type: 'strong' }],
            },
            ...(headline ? [{ type: 'text', text: ` · ${headline}` }] : []),
            ...(readiness.trend?.previousScore != null
              ? [{ type: 'text', text: ` · ${readiness.trend.text}` }]
              : []),
          ],
        },
      ],
    },
    {
      type: 'bulletList',
      content: gateLines,
    },
  ];

  const plan = readiness.pathToReady?.plan || [];
  if (readiness.verdict !== 'READY' && plan.length > 0) {
    adfContent.push({
      type: 'paragraph',
      content: [{ type: 'text', text: 'Path to READY:', marks: [{ type: 'strong' }] }],
    });
    adfContent.push({
      type: 'orderedList',
      content: plan.map((step) => ({
        type: 'listItem',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: step.title },
              { type: 'text', text: ` → ${step.verdictAfter} (${step.scoreAfter}/100)` },
            ],
          },
        ],
      })),
    });
  }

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

  if (readiness.devActivity?.status === 'connected') {
    const prCount = readiness.devActivity.pullRequests.length;
    const depCount = readiness.devActivity.deployments.length;
    const summaryText =
      readiness.devActivity.findings.length > 0
        ? readiness.devActivity.findings.join(' ')
        : `${prCount} PR(s) and ${depCount} environment(s) healthy.`;
    adfContent.push({
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Code & Deployments (Teamwork Graph): ', marks: [{ type: 'strong' }] },
        { type: 'text', text: summaryText },
      ],
    });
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

  const commentRes = await requester(asApp)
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

/**
 * Run async tasks with bounded concurrency (keeps Forge invocations under rate limits).
 */
async function mapWithConcurrency(items, limit, fn) {
  const results = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return results;
}

/**
 * List a project's fix versions, unreleased first, for the release roll-up picker.
 */
export async function listProjectVersions(rawProjectKey) {
  const projectKey = String(rawProjectKey || '').trim().toUpperCase();
  if (!PROJECT_KEY_PATTERN.test(projectKey)) {
    throw new Error(`Invalid Jira project key "${rawProjectKey}". Expected a key such as SHIP.`);
  }
  const res = await api
    .asUser()
    .requestJira(route`/rest/api/3/project/${projectKey}/versions`, {
      headers: { Accept: 'application/json' },
    });
  if (!res.ok) {
    throw new Error(
      res.status === 404
        ? `Project "${projectKey}" was not found or you do not have permission to view it.`
        : `Failed to list versions for ${projectKey} (${res.status}).`
    );
  }
  const data = await res.json();
  const versions = (Array.isArray(data) ? data : [])
    .filter((v) => v && !v.archived)
    .map((v) => ({
      id: v.id,
      name: sanitizeShortText(v.name, v.id, 80),
      released: Boolean(v.released),
      releaseDate: v.releaseDate || null,
    }));
  versions.sort((a, b) => Number(a.released) - Number(b.released));
  return { projectKey, versions };
}

/**
 * Evaluate readiness for every issue in a Jira fix version and roll it up into a
 * single go/no-go release verdict. Policy and Confluence runbook candidates are
 * fetched once and shared across issues.
 */
export async function evaluateReleaseReadiness({
  projectKey: rawProjectKey,
  versionName,
  cloudId,
  maxIssues = 20,
  asApp = false,
} = {}) {
  const projectKey = String(rawProjectKey || '').trim().toUpperCase();
  const cleanVersion = sanitizeShortText(versionName, '', 120);
  if (!PROJECT_KEY_PATTERN.test(projectKey)) {
    throw new Error(`Invalid Jira project key "${rawProjectKey}". Expected a key such as SHIP.`);
  }
  const limit = Math.max(1, Math.min(30, Number(maxIssues) || 20));
  // With a fix version: that release. Without one: all open work in the project, so teams
  // that don't use versions (e.g. Kanban spaces) still get a go/no-go "risk radar".
  const escapedVersion = cleanVersion.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  const jql = cleanVersion
    ? `project = "${projectKey}" AND fixVersion = "${escapedVersion}" ORDER BY priority DESC, key ASC`
    : `project = "${projectKey}" AND statusCategory != Done AND labels != "shipguard-remediation" ORDER BY priority DESC, updated DESC`;
  const scopeLabel = cleanVersion || `All open work in ${projectKey}`;

  const [policy, searchRes, runbookResults] = await Promise.all([
    getPolicyConfig(),
    requester(asApp)
      .requestJira(
        route`/rest/api/3/search/jql?jql=${jql}&fields=project,summary,status,priority,issuetype,issuelinks,subtasks,assignee,labels&maxResults=${limit}`,
        { headers: { Accept: 'application/json' } }
      ),
    fetchRunbookCandidates(asApp).catch(() => null),
  ]);

  if (!searchRes.ok) {
    const errText = await searchRes.text();
    let detail = '';
    try {
      detail = (JSON.parse(errText)?.errorMessages || []).join(' ');
    } catch {
      detail = '';
    }
    throw new Error(
      `Could not search ${projectKey} ${cleanVersion ? `fix version "${cleanVersion}"` : 'open work'} (${searchRes.status})${
        detail ? `: ${sanitizeShortText(detail, '', 200)}` : '.'
      }`
    );
  }

  const data = await searchRes.json();
  const rawIssues = (Array.isArray(data?.issues) ? data.issues : []).filter((i) => i?.key);
  const truncated = Boolean(data?.nextPageToken);
  const resolvedCloudId = resolveCloudId(cloudId);

  const results = await mapWithConcurrency(rawIssues, 4, async (rawIssue) => {
    try {
      return await evaluateIssueReadiness(rawIssue.key, {
        cloudId: resolvedCloudId,
        policy,
        runbookResults: runbookResults || undefined,
        prefetchedIssue: rawIssue,
        historySource: 'release',
        asApp,
      });
    } catch (err) {
      return { issueKey: rawIssue.key, error: sanitizeShortText(err?.message, 'Evaluation failed', 200) };
    }
  });

  const rollup = aggregateReleaseReadiness(results, {
    versionName: scopeLabel,
    projectKey,
    truncated,
  });
  const issues = results
    .filter((r) => !r.error)
    .map((r) => ({
      issueKey: r.issueKey,
      summary: r.summary,
      status: r.status,
      assignee: r.assignee,
      verdict: r.verdict,
      score: r.score,
      securityRiskCount: r.securityRiskCount,
      nextStep: r.pathToReady?.plan?.[0]?.title || null,
      trendDelta: r.trend?.delta || 0,
    }));
  return {
    ...rollup,
    scope: cleanVersion ? 'version' : 'project',
    truncated,
    issues,
    regressions: issues.filter((i) => i.trendDelta < 0).map((i) => i.issueKey),
    evaluatedAt: new Date().toISOString(),
  };
}

/**
 * Create a Jira subtask per failing gate so the team can drive the release to READY.
 * Skips gates that already have an open ShipGuard remediation subtask (idempotent).
 */
export async function createRemediationTasks({
  issueKey: rawIssueKey,
  cloudId,
  actor = 'ShipGuard',
  asApp = false,
} = {}) {
  const readiness = await evaluateIssueReadiness(rawIssueKey, { cloudId, asApp });
  const failing = readiness.gates.filter((g) => !g.passed);
  if (failing.length === 0) {
    return {
      issueKey: readiness.issueKey,
      verdict: readiness.verdict,
      score: readiness.score,
      created: [],
      skipped: [],
      failed: [],
      message: 'All gates pass; no remediation tasks needed.',
    };
  }

  const issueMeta = readiness._issueMeta || {};
  if (issueMeta.isSubtask) {
    throw new Error(
      `${readiness.issueKey} is itself a subtask; run remediation on its parent issue.`
    );
  }
  const projectId = issueMeta.projectId;
  if (!projectId) {
    throw new Error(`Could not determine project for ${readiness.issueKey}.`);
  }

  const metaRes = await requester(asApp)
    .requestJira(route`/rest/api/3/issue/createmeta/${projectId}/issuetypes`, {
      headers: { Accept: 'application/json' },
    });
  if (!metaRes.ok) {
    throw new Error(`Could not read issue types for project ${projectId} (${metaRes.status}).`);
  }
  const meta = await metaRes.json();
  const issueTypes = meta?.issueTypes || meta?.values || [];

  // Jira only allows subtasks under standard-level work (Story/Task/Bug). Under an Epic
  // (hierarchy level 1+), remediation work is created as standard child issues instead.
  const isEpicLevel = Number(issueMeta.hierarchyLevel || 0) >= 1;
  let childType;
  if (isEpicLevel) {
    const standard = issueTypes.filter(
      (t) => !t?.subtask && Number(t?.hierarchyLevel ?? 0) === 0
    );
    childType =
      standard.find((t) => /^task$/i.test(t?.name || '')) ||
      standard.find((t) => /^story$/i.test(t?.name || '')) ||
      standard[0];
    if (!childType) {
      throw new Error(
        'This project has no standard work type (Task/Story) to put under the epic, so remediation tasks cannot be created.'
      );
    }
  } else {
    childType = issueTypes.find((t) => t?.subtask);
    if (!childType) {
      throw new Error(
        'This project has no subtask issue type, so remediation tasks cannot be created.'
      );
    }
  }

  // Existing open remediation work: subtasks for standard issues, child issues for epics.
  let openChildren = (issueMeta.subtasks || []).filter(
    (st) => st.fields?.status?.statusCategory?.key !== 'done'
  );
  if (isEpicLevel) {
    const childJql = `parent = "${readiness.issueKey}" AND labels = "shipguard-remediation" AND statusCategory != Done`;
    const childRes = await requester(asApp)
      .requestJira(route`/rest/api/3/search/jql?jql=${childJql}&fields=summary,status&maxResults=50`, {
        headers: { Accept: 'application/json' },
      });
    if (childRes.ok) {
      const childData = await childRes.json();
      openChildren = Array.isArray(childData?.issues) ? childData.issues : [];
    }
  }
  const openSubtaskTitles = new Set(
    openChildren.map((st) => String(st.fields?.summary || '').toLowerCase())
  );

  const created = [];
  const skipped = [];
  const failed = [];
  for (const gate of failing) {
    // Open subtasks are themselves a failing gate; don't create a task about tasks.
    if (gate.id === 'subtasks') {
      skipped.push(`${gate.label} (complete the existing subtasks)`);
      continue;
    }
    const title = sanitizeShortText(`[ShipGuard] ${gate.label}`, '[ShipGuard] Fix failing gate', 200);
    if (openSubtaskTitles.has(title.toLowerCase())) {
      skipped.push(`${title} (already open)`);
      continue;
    }
    const res = await requester(asApp).requestJira(route`/rest/api/3/issue`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fields: {
          project: { id: projectId },
          parent: { key: readiness.issueKey },
          issuetype: { id: childType.id },
          summary: title,
          labels: ['shipguard-remediation'],
          description: {
            type: 'doc',
            version: 1,
            content: [
              {
                type: 'paragraph',
                content: [
                  {
                    type: 'text',
                    text: `ShipGuard gate "${gate.id}" failed at ${readiness.evaluatedAt}: ${gate.detail}`,
                  },
                ],
              },
            ],
          },
        },
      }),
    });
    if (res.ok) {
      const body = await res.json();
      created.push({ key: body.key, summary: title });
    } else {
      let reason = '';
      try {
        const errBody = await res.json();
        reason = [
          ...(Array.isArray(errBody?.errorMessages) ? errBody.errorMessages : []),
          ...Object.values(errBody?.errors || {}),
        ].join(' ');
      } catch {
        reason = '';
      }
      failed.push(
        `${title} (HTTP ${res.status}${reason ? `: ${sanitizeShortText(reason, '', 160)}` : ''})`
      );
    }
  }

  if (created.length > 0) {
    await persistAuditEntry(readiness, {
      actor: sanitizeShortText(actor, 'ShipGuard', 60),
      decision: readiness.verdict,
      notes: `Created ${created.length} remediation subtask(s): ${created.map((c) => c.key).join(', ')}`,
    });
  }

  const parts = [`Created ${created.length} remediation subtask(s)`];
  if (skipped.length) parts.push(`skipped ${skipped.length}`);
  if (failed.length) parts.push(`failed ${failed.length}`);

  return {
    issueKey: readiness.issueKey,
    verdict: readiness.verdict,
    score: readiness.score,
    created,
    skipped,
    failed,
    message: `${parts.join(', ')}.`,
  };
}
