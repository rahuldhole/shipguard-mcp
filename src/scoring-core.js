export const DEFAULT_POLICY = {
  requireRunbook: true,
  hardBlockSecurity: true,
  requireAssignee: true,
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
}) {
  const effectivePolicy = { ...DEFAULT_POLICY, ...(policy || {}) };
  const openSubtasks = (Array.isArray(subtasks) ? subtasks : []).filter(
    (st) => st.fields?.status?.statusCategory?.key !== 'done'
  );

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
