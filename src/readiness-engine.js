import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';

const SECURITY_PATTERN = /\b(cve|security|vuln|vulnerability|exploit|auth|secret|token)\b/i;

/**
 * Evaluate pre-deploy release & security readiness for a Jira issue.
 * Combines Jira issue/blocker signals, Confluence runbook discovery, and Forge KVS audit history.
 */
export async function evaluateIssueReadiness(rawIssueKey) {
  const issueKey = String(rawIssueKey || '').trim().toUpperCase();
  if (!issueKey) {
    throw new Error('issueKey is required');
  }

  // 1. Fetch Jira issue details as the invoking user
  const jiraRes = await api
    .asUser()
    .requestJira(
      route`/rest/api/3/issue/${issueKey}?fields=summary,status,priority,issuetype,issuelinks,subtasks,assignee,labels`,
      { headers: { Accept: 'application/json' } }
    );

  if (!jiraRes.ok) {
    const errText = await jiraRes.text();
    throw new Error(`Failed to fetch Jira issue ${issueKey} (${jiraRes.status}): ${errText}`);
  }

  const issue = await jiraRes.json();
  const fields = issue.fields || {};
  const summary = fields.summary || issueKey;
  const statusName = fields.status?.name || 'Unknown';
  const statusCategory = fields.status?.statusCategory?.key || 'new';
  const labels = Array.isArray(fields.labels) ? fields.labels : [];
  const assigneeName = fields.assignee?.displayName || null;

  // 2. Inspect inward & outward issue links for open blockers
  const links = Array.isArray(fields.issuelinks) ? fields.issuelinks : [];
  const blockers = [];
  for (const link of links) {
    const isInwardBlocker =
      link.inwardIssue &&
      /block/i.test(link.type?.inward || '');
    const isOutwardDependency =
      link.outwardIssue &&
      /is blocked by/i.test(link.type?.outward || '');

    const target = isInwardBlocker
      ? link.inwardIssue
      : isOutwardDependency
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
        relation: link.type?.inward || 'is blocked by',
      });
    }
  }

  // 3. Check incomplete subtasks
  const subtasks = Array.isArray(fields.subtasks) ? fields.subtasks : [];
  const openSubtasks = subtasks.filter(
    (st) => st.fields?.status?.statusCategory?.key !== 'done'
  );

  // 4. Search Confluence for runbooks / rollback docs matching the issue context
  const runbooks = await searchConfluenceRunbooks(summary);

  // 5. Deterministic scoring (starts at 100)
  let score = 100;
  const gates = [];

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
    const secCount = blockers.filter((b) => b.isSecurity).length;
    gates.push({
      id: 'blockers',
      label: 'Open blocking issues',
      passed: false,
      detail: `${blockers.length} unresolved blocker(s)${secCount > 0 ? ` (${secCount} security/CVE)` : ''}: ${blockers.map((b) => b.key).join(', ')}.`,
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
  } else {
    score -= 10;
    gates.push({
      id: 'assignee',
      label: 'No release owner assigned',
      passed: false,
      detail: 'Assign an owner before deploying.',
    });
  }

  if (runbooks.status === 'found') {
    gates.push({
      id: 'runbook',
      label: 'Confluence rollback/runbook verified',
      passed: true,
      detail: `Found ${runbooks.pages.length} runbook(s): ${runbooks.pages.map((p) => p.title).join(', ')}.`,
    });
  } else if (runbooks.status === 'unavailable') {
    gates.push({
      id: 'runbook',
      label: 'Confluence runbook check skipped',
      passed: true,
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
  const verdict = score >= 80 ? 'READY' : score >= 50 ? 'CAUTION' : 'BLOCKED';

  // 6. Load recent pre-deploy audit checks from Forge KVS
  const auditTrail = (await kvs.get(`audit:${issueKey}`)) || [];

  return {
    issueKey,
    summary,
    status: statusName,
    statusCategory,
    labels,
    assignee: assigneeName || 'Unassigned',
    score,
    verdict,
    gates,
    blockers,
    securityRiskCount: blockers.filter((b) => b.isSecurity).length,
    runbooks: runbooks.pages,
    auditTrail,
    evaluatedAt: new Date().toISOString(),
  };
}

/**
 * Search Confluence for pages matching runbook or rollback procedures.
 * Fails gracefully if Confluence is not enabled or user lacks access.
 */
async function searchConfluenceRunbooks(issueSummary) {
  try {
    const cql = 'type = "page" AND (title ~ "runbook" OR title ~ "rollback")';
    const res = await api
      .asUser()
      .requestConfluence(route`/wiki/rest/api/content/search?cql=${cql}&limit=5`, {
        headers: { Accept: 'application/json' },
      });

    if (!res.ok) {
      return {
        status: 'unavailable',
        pages: [],
        note: `Confluence search returned HTTP ${res.status}.`,
      };
    }

    const data = await res.json();
    const results = Array.isArray(data.results) ? data.results : [];
    if (results.length === 0) {
      return { status: 'missing', pages: [], note: 'No runbook pages found.' };
    }

    // Prioritize pages sharing keywords with the Jira issue summary
    const summaryWords = String(issueSummary || '')
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length >= 4);

    const pages = results.map((page) => {
      const titleLower = (page.title || '').toLowerCase();
      const matchedTerms = summaryWords.filter((w) => titleLower.includes(w));
      return {
        id: page.id,
        title: page.title,
        webUrl: page._links?.webui ? `/wiki${page._links.webui}` : null,
        relevance: matchedTerms.length,
      };
    });

    pages.sort((a, b) => b.relevance - a.relevance);

    return { status: 'found', pages, note: 'OK' };
  } catch (err) {
    return {
      status: 'unavailable',
      pages: [],
      note: `Confluence check skipped: ${err.message}`,
    };
  }
}

/**
 * Record a timestamped pre-deploy audit entry in Forge KVS for an issue.
 */
export async function recordDeployCheck({ issueKey, actor = 'Agent', decision, notes = '' }) {
  const normalizedKey = String(issueKey || '').trim().toUpperCase();
  if (!normalizedKey) {
    throw new Error('issueKey is required');
  }

  const readiness = await evaluateIssueReadiness(normalizedKey);
  const resolvedDecision = decision || readiness.verdict;

  const entry = {
    timestamp: new Date().toISOString(),
    actor,
    decision: resolvedDecision,
    score: readiness.score,
    verdict: readiness.verdict,
    notes: String(notes || '').slice(0, 240),
  };

  const storageKey = `audit:${normalizedKey}`;
  const existing = (await kvs.get(storageKey)) || [];
  const updated = [entry, ...existing].slice(0, 20);
  await kvs.set(storageKey, updated);

  return {
    issueKey: normalizedKey,
    recorded: entry,
    totalEntries: updated.length,
    auditTrail: updated,
  };
}
