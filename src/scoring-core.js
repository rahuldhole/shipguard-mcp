export const DEFAULT_POLICY = {
  requireRunbook: true,
  hardBlockSecurity: true,
  requireAssignee: true,
  checkDevActivity: true,
  gateBlockOnCaution: false,
  autoCheckOnTransition: true,
  minReadyScore: 80,
};

export const SECURITY_PATTERN = /\b(cve|security|vuln|vulnerability|exploit|secrets?|xss|sqli|rce|ssrf|breach)\b/i;
export const BLOCKER_RELATION_PATTERN = /\b(is blocked by|depends on|requires)\b/i;
export const NEGATIVE_LINK_PATTERN = /\b(not|unblocks?|is depended on by|is required by)\b/i;
export const VERSION_TOKEN_PATTERN = /^v?\d+([._-]\d+)*([a-z]+\d*)?$/i;

const STOP_WORDS = new Set([
  // Release / Jira jargon
  'release',
  'deploy',
  'deployment',
  'service',
  'services',
  'update',
  'updates',
  'ship',
  'prod',
  'production',
  'staging',
  'version',
  'issue',
  'task',
  'epic',
  'story',
  'bug',
  'fix',
  'fixes',
  'hotfix',
  'patch',
  'build',
  'feature',
  'chore',
  'refactor',
  'add',
  'remove',
  'change',
  'support',
  'enable',
  'upgrade',
  'migrate',
  'migration',
  'runbook',
  'rollback',
  'app',
  'system',
  // Common English stop-words
  'the',
  'and',
  'for',
  'with',
  'from',
  'that',
  'this',
  'into',
  'onto',
  'over',
  'under',
  'after',
  'before',
  'when',
  'where',
  'what',
  'which',
  'while',
  'about',
  'across',
  'need',
  'needs',
  'must',
  'should',
  'via',
  'use',
  'using',
  'new',
  'old',
  'all',
  'any',
  'not',
  'are',
  'was',
  'were',
  'has',
  'have',
  'had',
  'can',
  'will',
  'our',
  'your',
  'their',
  'out',
  'off',
  'per',
  'end',
]);

/**
 * Trim, strip control characters, collapse whitespace, and bound short text values.
 */
export function sanitizeShortText(value, fallback = '', maxLen = 80) {
  const cleaned = String(value ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLen);
}

/**
 * Extract unresolved upstream blocking issues from Jira issuelinks.
 * Downstream links (e.g. "blocks", "is depended on by", "is required by") are excluded.
 */
export function extractBlockers(links = [], siteOrigin = null) {
  const list = Array.isArray(links) ? links : [];
  const blockers = [];
  const seenKeys = new Set();

  for (const link of list) {
    const inwardLabel = link?.type?.inward || '';
    const outwardLabel = link?.type?.outward || '';

    const isInwardBlocker =
      Boolean(link?.inwardIssue) &&
      BLOCKER_RELATION_PATTERN.test(inwardLabel) &&
      !NEGATIVE_LINK_PATTERN.test(inwardLabel);
    const isOutwardBlocker =
      Boolean(link?.outwardIssue) &&
      BLOCKER_RELATION_PATTERN.test(outwardLabel) &&
      !NEGATIVE_LINK_PATTERN.test(outwardLabel);

    const target = isInwardBlocker
      ? link.inwardIssue
      : isOutwardBlocker
      ? link.outwardIssue
      : null;

    if (!target || !target.key || seenKeys.has(target.key)) continue;

    const targetCat = target.fields?.status?.statusCategory?.key || 'new';
    if (targetCat === 'done') continue;

    seenKeys.add(target.key);
    const targetStatus = target.fields?.status?.name || 'Open';
    const targetSummary = target.fields?.summary || target.key;
    const isSecurity = SECURITY_PATTERN.test(targetSummary);

    blockers.push({
      key: target.key,
      summary: targetSummary,
      status: targetStatus,
      isSecurity,
      relation: isInwardBlocker
        ? inwardLabel || 'is blocked by'
        : outwardLabel || 'is blocked by',
      browseUrl: `/browse/${target.key}`,
      absoluteUrl: siteOrigin ? `${siteOrigin}/browse/${target.key}` : null,
    });
  }

  return blockers;
}

/**
 * Extract meaningful domain keywords from an issue summary and labels.
 */
export function extractReleaseKeywords(issueSummary = '', labels = []) {
  const labelText = Array.isArray(labels) ? labels.join(' ') : '';
  const tokens = `${issueSummary || ''} ${labelText}`
    .toLowerCase()
    .split(/\W+/)
    .filter(
      (w) =>
        w.length >= 3 &&
        !STOP_WORDS.has(w) &&
        !VERSION_TOKEN_PATTERN.test(w)
    );
  return Array.from(new Set(tokens));
}

/**
 * Match a keyword against tokenized Confluence page titles using whole-word
 * matching for short tokens and prefix/stem matching for longer tokens.
 */
export function tokenMatchesTitle(keyword, titleTokens) {
  if (keyword.length <= 3) {
    return titleTokens.some((t) => t === keyword);
  }
  return titleTokens.some(
    (t) => t === keyword || (t.length >= 4 && (t.startsWith(keyword) || keyword.startsWith(t)))
  );
}

/**
 * Rank Confluence runbook/rollback pages against issue keywords and distinguish
 * genuine matches from unrelated site-wide runbooks.
 */
export function rankRunbookPages(
  results = [],
  { issueSummary = '', issueKey = '', labels = [], siteOrigin = null } = {}
) {
  if (!Array.isArray(results) || results.length === 0) {
    return {
      status: 'missing',
      pages: [],
      totalSiteRunbooks: 0,
      note: 'No runbook pages found.',
    };
  }

  const summaryWords = extractReleaseKeywords(issueSummary, labels);
  const projectPrefix = String(issueKey || '').split('-')[0].toLowerCase();
  const hasProjectFallback =
    projectPrefix.length >= 3 && !STOP_WORDS.has(projectPrefix);
  const keywords =
    summaryWords.length > 0
      ? summaryWords
      : hasProjectFallback
      ? [projectPrefix]
      : [];

  const pages = results.map((page) => {
    const titleLower = String(page?.title || '').toLowerCase();
    const titleTokens = titleLower.split(/\W+/).filter(Boolean);
    const webui = page?._links?.webui || '';
    const matchedTerms = keywords.filter((kw) => tokenMatchesTitle(kw, titleTokens));

    return {
      id: page.id,
      title: page.title,
      webUrl: webui ? `/wiki${webui}` : null,
      absoluteUrl: siteOrigin && webui ? `${siteOrigin}/wiki${webui}` : null,
      relevance: matchedTerms.length,
    };
  });

  pages.sort((a, b) => b.relevance - a.relevance);

  if (keywords.length > 0) {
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
      note: `No runbook matching "${keywords.join(', ')}" (${pages.length} unrelated runbook(s) exist in Confluence).`,
    };
  }

  return {
    status: 'found',
    pages: pages.slice(0, 5),
    totalSiteRunbooks: pages.length,
    note: 'OK',
  };
}

/**
 * Compute deterministic 0-100 readiness score, policy gates, and verdict.
 */
export function computeReadinessScore({
  blockers = [],
  subtasks = [],
  assigneeName = null,
  runbooks = { status: 'missing', pages: [], note: '' },
  policy = DEFAULT_POLICY,
  devSignals = null,
}) {
  const effectivePolicy = { ...DEFAULT_POLICY, ...(policy || {}) };
  const openSubtasks = (Array.isArray(subtasks) ? subtasks : []).filter((st) => {
    const isDone = st.fields?.status?.statusCategory?.key === 'done';
    const isRemediation = String(st.fields?.summary || '').trim().toLowerCase().startsWith('[shipguard]');
    return !isDone && !isRemediation;
  });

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
    const totalSubtasks = Array.isArray(subtasks) ? subtasks.length : 0;
    gates.push({
      id: 'subtasks',
      label: 'Subtasks complete',
      passed: true,
      detail:
        totalSubtasks === 0
          ? 'No subtasks required.'
          : `All ${totalSubtasks} subtask(s) done.`,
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
  } else if (effectivePolicy.requireAssignee) {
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
  } else if (!effectivePolicy.requireRunbook) {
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

  if (effectivePolicy.checkDevActivity && devSignals && devSignals.status === 'connected') {
    const penalty = Math.min(30, devSignals.penalty || 0);
    score -= penalty;
    gates.push({
      id: 'devActivity',
      label:
        penalty > 0
          ? 'Code & deployment risk (Teamwork Graph)'
          : 'Code & deployments healthy (Teamwork Graph)',
      passed: penalty === 0,
      detail: devSignals.detail,
    });
  } else if (effectivePolicy.checkDevActivity) {
    gates.push({
      id: 'devActivity',
      label: 'Code & deployment signals not linked',
      passed: true,
      detail:
        devSignals?.note ||
        'No pull requests or deployments linked via Teamwork Graph; gate skipped.',
    });
  }

  score = Math.max(0, Math.min(100, score));
  let verdict =
    score >= effectivePolicy.minReadyScore
      ? 'READY'
      : score >= 50
      ? 'CAUTION'
      : 'BLOCKED';

  if (effectivePolicy.hardBlockSecurity && securityRiskCount > 0) {
    verdict = 'BLOCKED';
  }

  return {
    score,
    verdict,
    gates,
    securityRiskCount,
    openSubtaskCount: openSubtasks.length,
  };
}

const VERDICT_RANK = { READY: 0, CAUTION: 1, BLOCKED: 2 };

const OPEN_PR_STATES = new Set(['OPEN', 'DRAFT']);
const ABANDONED_PR_STATES = new Set(['DECLINED', 'CLOSED', 'SUPERSEDED']);
const FAILED_DEPLOY_STATES = new Set(['FAILED', 'ROLLED_BACK', 'CANCELLED']);
const TERMINAL_DEPLOY_STATES = new Set(['SUCCESSFUL', 'FAILED', 'ROLLED_BACK', 'CANCELLED']);

/**
 * Turn Teamwork Graph pull-request and deployment nodes linked to a work item
 * into a deterministic dev-activity risk assessment.
 *  - Abandoned PRs (DECLINED / CLOSED / SUPERSEDED) are ignored
 *  - Open PR with no independent approval: -10 each (max -20)
 *  - Merged PR with no independent approval: -10 each
 *  - Merged/other PR approved only by its own author: -10 each
 *  - Latest terminal deployment to any environment FAILED / ROLLED_BACK / CANCELLED: -15
 *  - Staging/testing environments exist but none succeeded: -5
 * Total dev-activity penalty is capped at 30.
 */
export function assessDevSignals({ pullRequests = [], deployments = [] } = {}) {
  const prs = (Array.isArray(pullRequests) ? pullRequests : [])
    .filter(Boolean)
    .filter((pr) => !ABANDONED_PR_STATES.has(String(pr.status || '').toUpperCase()));
  const deps = (Array.isArray(deployments) ? deployments : []).filter(Boolean);

  if (prs.length === 0 && deps.length === 0) {
    return {
      status: 'empty',
      penalty: 0,
      pullRequests: [],
      deployments: [],
      findings: [],
      note: 'No pull requests or deployments are linked to this issue in Teamwork Graph.',
    };
  }

  const findings = [];
  let penalty = 0;
  let unapprovedPenalty = 0;

  const prSummaries = prs.map((pr) => {
    const state = String(pr.status || '').toUpperCase();
    const label = sanitizeShortText(pr.displayId || pr.title, 'PR', 60);
    const reviewers = Array.isArray(pr.reviewers) ? pr.reviewers : [];
    const approvers = reviewers.filter(
      (r) => String(r?.approvalStatus || '').toUpperCase() === 'APPROVED'
    );
    const authorId = pr.author?.id || null;
    const authorName = pr.author?.name ? String(pr.author.name).trim().toLowerCase() : null;
    const independentApprovers = approvers.filter((r) => {
      if (authorId && r?.user?.id) {
        return r.user.id !== authorId;
      }
      if (authorName && r?.user?.name) {
        return String(r.user.name).trim().toLowerCase() !== authorName;
      }
      return true;
    });
    const isOpen = OPEN_PR_STATES.has(state);
    const isMerged = state === 'MERGED';
    const selfApprovedOnly = approvers.length > 0 && independentApprovers.length === 0;

    if (isOpen && independentApprovers.length === 0) {
      unapprovedPenalty += 10;
      findings.push(`PR ${label} is ${state.toLowerCase()} without independent approval.`);
    } else if (selfApprovedOnly) {
      penalty += 10;
      findings.push(`PR ${label} was approved only by its author.`);
    } else if (isMerged && independentApprovers.length === 0) {
      penalty += 10;
      findings.push(`PR ${label} was merged without independent approval.`);
    }

    return {
      id: label,
      title: sanitizeShortText(pr.title, label, 100),
      status: state || 'UNKNOWN',
      url: pr.url || null,
      approvals: independentApprovers.length,
      selfApprovedOnly,
    };
  });
  penalty += Math.min(20, unapprovedPenalty);

  // Keep the latest terminal deployment per environment so IN_PROGRESS/PENDING retries
  // do not mask a prior FAILED deployment. Fall back to the latest overall if none is terminal.
  const latestTerminalByEnv = new Map();
  const latestAnyByEnv = new Map();
  for (const d of deps) {
    const env = d.environment?.displayName || d.environment?.type || 'unknown';
    const ts = Date.parse(d.lastUpdatedAt || '') || 0;
    const state = String(d.state || '').toUpperCase();
    const prevAny = latestAnyByEnv.get(env);
    if (!prevAny || ts >= prevAny.ts) latestAnyByEnv.set(env, { ...d, env, ts });
    if (TERMINAL_DEPLOY_STATES.has(state)) {
      const prevTerm = latestTerminalByEnv.get(env);
      if (!prevTerm || ts >= prevTerm.ts) latestTerminalByEnv.set(env, { ...d, env, ts });
    }
  }
  const latestByEnv = new Map();
  for (const [env, entry] of latestAnyByEnv.entries()) {
    latestByEnv.set(env, latestTerminalByEnv.get(env) || entry);
  }
  const depSummaries = Array.from(latestByEnv.values()).map((d) => ({
    environment: d.env,
    environmentType: String(d.environment?.type || '').toUpperCase() || 'UNMAPPED',
    state: String(d.state || '').toUpperCase() || 'UNKNOWN',
    url: d.url || null,
    lastUpdatedAt: d.lastUpdatedAt || null,
  }));

  const failedEnvs = depSummaries.filter((d) => FAILED_DEPLOY_STATES.has(d.state));
  if (failedEnvs.length > 0) {
    penalty += 15;
    findings.push(
      `Latest deployment ${failedEnvs
        .map((d) => `to ${d.environment} is ${d.state.toLowerCase().replace('_', ' ')}`)
        .join('; ')}.`
    );
  }

  const preProd = depSummaries.filter((d) => ['STAGING', 'TESTING'].includes(d.environmentType));
  if (preProd.length > 0 && !preProd.some((d) => d.state === 'SUCCESSFUL')) {
    penalty += 5;
    findings.push('No successful staging/testing deployment yet.');
  }

  const detail =
    findings.length > 0
      ? findings.join(' ')
      : `${prSummaries.length} PR(s) independently approved, ${depSummaries.length} environment(s) deployed cleanly.`;

  return {
    status: 'connected',
    penalty: Math.min(30, penalty),
    pullRequests: prSummaries,
    deployments: depSummaries,
    findings,
    detail,
  };
}

/**
 * Roll up per-issue readiness results into a single release (fixVersion) verdict.
 * The release is only as ready as its weakest issue: the worst verdict wins,
 * and the release score is the minimum issue score (with the average reported for context).
 */
export function aggregateReleaseReadiness(
  results = [],
  { versionName = '', projectKey = '', truncated = false } = {}
) {
  const evaluated = (Array.isArray(results) ? results : []).filter(
    (r) => r && typeof r.score === 'number' && r.verdict
  );
  const failed = (Array.isArray(results) ? results : []).filter((r) => r && r.error);

  if (evaluated.length === 0) {
    return {
      projectKey,
      versionName,
      verdict: failed.length > 0 ? 'BLOCKED' : 'CAUTION',
      score: 0,
      averageScore: 0,
      issueCount: 0,
      counts: { READY: 0, CAUTION: 0, BLOCKED: 0 },
      securityRiskCount: 0,
      blockingIssues: [],
      uniqueBlockers: [],
      failedIssues: failed.map((f) => ({ issueKey: f.issueKey, error: f.error })),
      headline:
        failed.length > 0
          ? `Could not evaluate ${failed.length} issue(s) in ${versionName || 'this release'}.`
          : `No issues found in ${versionName || 'this release'}.`,
    };
  }

  const counts = { READY: 0, CAUTION: 0, BLOCKED: 0 };
  let worst = 'READY';
  let minScore = 100;
  let total = 0;
  const blockerMap = new Map();

  for (const r of evaluated) {
    counts[r.verdict] = (counts[r.verdict] || 0) + 1;
    if ((VERDICT_RANK[r.verdict] ?? 0) > VERDICT_RANK[worst]) worst = r.verdict;
    minScore = Math.min(minScore, r.score);
    total += r.score;
    for (const b of Array.isArray(r.blockers) ? r.blockers : []) {
      const existing = blockerMap.get(b.key);
      if (existing) {
        existing.blocks.push(r.issueKey);
      } else {
        blockerMap.set(b.key, { ...b, blocks: [r.issueKey] });
      }
    }
  }

  // An issue we could not evaluate or a truncated result means the release is not verifiably safe.
  if (failed.length > 0 && VERDICT_RANK[worst] < VERDICT_RANK.CAUTION) worst = 'CAUTION';
  if (truncated && worst === 'READY') worst = 'CAUTION';

  const blockingIssues = evaluated
    .filter((r) => r.verdict !== 'READY')
    .sort((a, b) => a.score - b.score)
    .map((r) => ({
      issueKey: r.issueKey,
      summary: r.summary,
      verdict: r.verdict,
      score: r.score,
      failedGates: (r.gates || []).filter((g) => !g.passed).map((g) => g.label),
    }));

  // Blockers shared by multiple release issues are the highest-leverage fixes.
  const uniqueBlockers = Array.from(blockerMap.values()).sort(
    (a, b) => Number(b.isSecurity) - Number(a.isSecurity) || b.blocks.length - a.blocks.length
  );
  const securityRiskCount = uniqueBlockers.filter((b) => b.isSecurity).length;

  const averageScore = Math.round(total / evaluated.length);
  const label = versionName || 'This release';
  let headline;
  if (worst === 'READY') {
    headline = `${label} is ready to ship: all ${evaluated.length} issue(s) pass policy.`;
  } else if (truncated && counts.BLOCKED === 0 && counts.CAUTION === 0 && failed.length === 0) {
    headline = `${label} is CAUTION: first ${evaluated.length} issue(s) pass policy, but additional issues were truncated.`;
  } else {
    headline =
      `${label} is ${worst}: ${counts.BLOCKED} blocked, ${counts.CAUTION} caution, ${counts.READY} ready` +
      (uniqueBlockers.length > 0
        ? `. Fix ${uniqueBlockers[0].key} first (blocks ${uniqueBlockers[0].blocks.length} issue(s)).`
        : '.') +
      (truncated ? ' (Results truncated — additional issues exist.)' : '');
  }

  return {
    projectKey,
    versionName,
    verdict: worst,
    score: minScore,
    averageScore,
    issueCount: evaluated.length,
    counts,
    securityRiskCount,
    blockingIssues,
    uniqueBlockers,
    failedIssues: failed.map((f) => ({ issueKey: f.issueKey, error: f.error })),
    headline,
  };
}

/**
 * Decide whether a Jira workflow transition should be allowed by the ShipGuard gate.
 * Only BLOCKED releases are stopped by default; `blockOnCaution` tightens the gate.
 */
export function decideTransitionGate(readiness, { blockOnCaution = false } = {}) {
  if (!readiness || !readiness.verdict) {
    return { result: true, errorMessage: undefined };
  }
  const shouldBlock =
    readiness.verdict === 'BLOCKED' || (blockOnCaution && readiness.verdict === 'CAUTION');
  if (!shouldBlock) return { result: true, errorMessage: undefined };

  const failed = (readiness.gates || []).filter((g) => !g.passed).map((g) => g.label);
  const blockerKeys = (readiness.blockers || []).map((b) => b.key);
  const parts = [
    `ShipGuard: ${readiness.issueKey} is ${readiness.verdict} (${readiness.score}/100).`,
  ];
  if (blockerKeys.length > 0) parts.push(`Resolve blockers: ${blockerKeys.join(', ')}.`);
  if (failed.length > 0) parts.push(`Failing gates: ${failed.join('; ')}.`);
  return { result: false, errorMessage: sanitizeShortText(parts.join(' '), 'Blocked by ShipGuard policy.', 480) };
}

/**
 * "Path to READY": a deterministic what-if simulation. For every failing gate, re-score the
 * issue as if that one thing were fixed, then greedily build the shortest plan that reaches
 * READY. This turns a score into a decision: "fix KAN-2 and assign an owner → READY (100)".
 */
export function computePathToReady({
  blockers = [],
  subtasks = [],
  assigneeName = null,
  runbooks = { status: 'missing', pages: [], note: '' },
  policy = DEFAULT_POLICY,
  devSignals = null,
} = {}) {
  const base = { blockers, subtasks, assigneeName, runbooks, policy, devSignals };
  const current = computeReadinessScore(base);
  const effectivePolicy = { ...DEFAULT_POLICY, ...(policy || {}) };

  const candidates = [];
  for (const b of blockers) {
    candidates.push({
      id: `blocker:${b.key}`,
      kind: 'blocker',
      title: `Resolve ${b.key}${b.isSecurity ? ' (security/CVE)' : ''}`,
      detail: b.summary || b.key,
      target: b.key,
      apply: (s) => ({ ...s, blockers: s.blockers.filter((x) => x.key !== b.key) }),
    });
  }
  const openSubtasks = subtasks.filter((st) => st.fields?.status?.statusCategory?.key !== 'done');
  if (openSubtasks.length > 0) {
    candidates.push({
      id: 'subtasks',
      kind: 'subtasks',
      title: `Finish ${openSubtasks.length} open subtask(s)`,
      detail: openSubtasks.map((st) => st.key).filter(Boolean).join(', '),
      apply: (s) => ({
        ...s,
        subtasks: s.subtasks.map((st) => ({
          ...st,
          fields: { ...(st.fields || {}), status: { statusCategory: { key: 'done' } } },
        })),
      }),
    });
  }
  if (!assigneeName && effectivePolicy.requireAssignee) {
    candidates.push({
      id: 'assignee',
      kind: 'assignee',
      title: 'Assign a release owner',
      detail: 'Someone accountable for the deploy and the rollback.',
      apply: (s) => ({ ...s, assigneeName: 'Release owner' }),
    });
  }
  if (effectivePolicy.requireRunbook && ['missing', 'unmatched'].includes(runbooks?.status)) {
    candidates.push({
      id: 'runbook',
      kind: 'runbook',
      title: 'Link a rollback runbook in Confluence',
      detail: 'Create or rename a page with "runbook" or "rollback" plus the service name.',
      apply: (s) => ({ ...s, runbooks: { status: 'found', pages: [{ title: 'Runbook' }], note: 'OK' } }),
    });
  }
  if (effectivePolicy.checkDevActivity && devSignals?.status === 'connected' && devSignals.penalty > 0) {
    candidates.push({
      id: 'devActivity',
      kind: 'devActivity',
      title: 'Get PRs independently approved and redeploy cleanly',
      detail: (devSignals.findings || []).join(' '),
      apply: (s) => ({ ...s, devSignals: { ...s.devSignals, penalty: 0, findings: [], detail: 'Clean.' } }),
    });
  }

  const actions = candidates
    .map((c) => {
      const after = computeReadinessScore(c.apply(base));
      return {
        id: c.id,
        kind: c.kind,
        title: c.title,
        detail: c.detail,
        target: c.target || null,
        points: after.score - current.score,
        scoreAfter: after.score,
        verdictAfter: after.verdict,
        _apply: c.apply,
      };
    })
    .sort((a, b) => b.points - a.points || (a.kind === 'blocker' ? -1 : 1));

  // Greedy plan: apply the highest-value fixes until the verdict is READY.
  const plan = [];
  let state = base;
  let result = current;
  const remaining = [...actions];
  while (result.verdict !== 'READY' && remaining.length > 0) {
    let bestIdx = 0;
    let bestScore = -1;
    let bestResult = null;
    remaining.forEach((a, idx) => {
      const r = computeReadinessScore(a._apply(state));
      const rank = (r.verdict === 'READY' ? 1000 : 0) + r.score;
      if (rank > bestScore) {
        bestScore = rank;
        bestIdx = idx;
        bestResult = r;
      }
    });
    const chosen = remaining.splice(bestIdx, 1)[0];
    state = chosen._apply(state);
    result = bestResult;
    plan.push({ id: chosen.id, title: chosen.title, scoreAfter: result.score, verdictAfter: result.verdict });
  }

  const reachable = result.verdict === 'READY';
  const strip = ({ _apply, ...rest }) => rest;
  return {
    currentScore: current.score,
    currentVerdict: current.verdict,
    actions: actions.map(strip),
    plan,
    reachable,
    projectedScore: result.score,
    projectedVerdict: result.verdict,
    summary:
      current.verdict === 'READY'
        ? 'Already READY. Nothing blocks this release.'
        : reachable
        ? `${plan.length} step(s) to READY: ${plan.map((p) => p.title).join(' → ')} (projected ${result.score}/100).`
        : `Even after all fixes this stays ${result.verdict} (${result.score}/100); raise the policy threshold or add more evidence.`,
  };
}

/**
 * Append a readiness snapshot to an issue's score history. A new point is stored only when
 * the score or verdict changed, or the last point is older than `minGapMs` (default 6h),
 * so repeated panel loads don't flood storage. Capped at `cap` points (newest last).
 */
export function appendScoreHistory(history = [], entry, { now = Date.now(), minGapMs = 6 * 3600 * 1000, cap = 30 } = {}) {
  const list = Array.isArray(history) ? history.filter((h) => h && typeof h.score === 'number') : [];
  if (!entry || typeof entry.score !== 'number') return { history: list, appended: false };
  const last = list[list.length - 1];
  const lastTs = last ? Date.parse(last.t) || 0 : 0;
  const changed = !last || last.score !== entry.score || last.verdict !== entry.verdict;
  if (!changed && now - lastTs < minGapMs) return { history: list, appended: false };
  const point = {
    t: new Date(now).toISOString(),
    score: entry.score,
    verdict: entry.verdict,
    source: sanitizeShortText(entry.source, 'panel', 24),
  };
  return { history: [...list, point].slice(-cap), appended: true };
}

/**
 * Summarise score history into a trend: delta from the previous distinct score,
 * the best/worst points, and a regression flag (score fell since the last check).
 */
export function summarizeTrend(history = []) {
  const list = (Array.isArray(history) ? history : []).filter((h) => h && typeof h.score === 'number');
  if (list.length === 0) {
    return { points: 0, direction: 'none', delta: 0, regression: false, text: 'No history yet.' };
  }
  const latest = list[list.length - 1];
  let previous = null;
  for (let i = list.length - 2; i >= 0; i -= 1) {
    if (list[i].score !== latest.score || list[i].verdict !== latest.verdict) {
      previous = list[i];
      break;
    }
  }
  const delta = previous ? latest.score - previous.score : 0;
  const direction = delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';
  const scores = list.map((h) => h.score);
  return {
    points: list.length,
    direction,
    delta,
    regression: delta < 0,
    best: Math.max(...scores),
    worst: Math.min(...scores),
    previousScore: previous ? previous.score : null,
    previousVerdict: previous ? previous.verdict : null,
    text: previous
      ? `${delta > 0 ? 'Up' : delta < 0 ? 'Down' : 'No change'} ${Math.abs(delta)} pts since ${previous.verdict} (${previous.score}).`
      : `Steady at ${latest.score} across ${list.length} check(s).`,
  };
}

export const DEFAULT_AUTOCHECK_STATUS_PATTERN = '(ready|deploy|release|staging|prod|review|done)';

/**
 * Decide whether a Jira status change should trigger an automatic ShipGuard check.
 * Matches the destination status name against a case-insensitive pattern.
 */
export function shouldAutoCheck(changelogItems = [], pattern = DEFAULT_AUTOCHECK_STATUS_PATTERN) {
  const items = Array.isArray(changelogItems) ? changelogItems : [];
  const statusChange = items.find((i) => String(i?.field || '').toLowerCase() === 'status');
  if (!statusChange) return { match: false, toStatus: null };
  const toStatus = String(statusChange.toString || '');
  let re;
  try {
    re = new RegExp(pattern || DEFAULT_AUTOCHECK_STATUS_PATTERN, 'i');
  } catch {
    re = new RegExp(DEFAULT_AUTOCHECK_STATUS_PATTERN, 'i');
  }
  return { match: re.test(toStatus), toStatus, fromStatus: String(statusChange.fromString || '') };
}
