import {
  createRemediationTasks,
  evaluateIssueReadiness,
  evaluateReleaseReadiness,
  postReadinessComment,
  recordDeployCheck,
} from './readiness-engine';

/**
 * Rovo actions / MCP tools receive the invocation context either on the payload
 * (`payload.context`) or as the second handler argument depending on the caller.
 */
function cloudIdFrom(payload, context) {
  return payload?.context?.cloudId || context?.cloudId || undefined;
}

/**
 * Accept "SHIP-1" as well as the issue the agent is invoked from (Rovo in Jira context).
 */
function issueKeyFrom(payload, context) {
  return (
    payload?.issueKey ||
    payload?.context?.jira?.issueKey ||
    context?.jira?.issueKey ||
    context?.extension?.issue?.key ||
    undefined
  );
}

/**
 * MCP Tool 1: Evaluate full pre-deploy readiness across Jira blockers, Confluence
 * runbooks, and Teamwork Graph pull requests / deployments.
 */
export async function getReleaseReadiness(payload, context) {
  return evaluateIssueReadiness(issueKeyFrom(payload, context), {
    cloudId: cloudIdFrom(payload, context),
  });
}

/**
 * MCP Tool 2: Inspect unresolved security/CVE and dependency blockers for a Jira issue.
 */
export async function checkSecurityBlockers(payload, context) {
  const readiness = await evaluateIssueReadiness(issueKeyFrom(payload, context), {
    cloudId: cloudIdFrom(payload, context),
  });
  return {
    issueKey: readiness.issueKey,
    summary: readiness.summary,
    verdict: readiness.verdict,
    score: readiness.score,
    securityRiskCount: readiness.securityRiskCount,
    blockers: readiness.blockers,
  };
}

/**
 * MCP Tool 3: Persist a pre-deploy verification audit entry to Forge Storage.
 */
export async function recordDeployCheckAction(payload, context) {
  return recordDeployCheck({
    issueKey: issueKeyFrom(payload, context),
    cloudId: cloudIdFrom(payload, context),
    actor: payload?.actor || 'MCP Agent',
    decision: payload?.decision,
    notes: payload?.notes || 'Checked via ShipGuard MCP',
  });
}

/**
 * MCP Tool 4: Post a formatted ShipGuard readiness report comment onto the Jira issue.
 */
export async function postReadinessCommentAction(payload, context) {
  return postReadinessComment({
    issueKey: issueKeyFrom(payload, context),
    cloudId: cloudIdFrom(payload, context),
    actor: payload?.actor || 'MCP Agent',
  });
}

/**
 * MCP Tool 5: Roll up readiness for every issue in a Jira fix version into one
 * go/no-go release verdict with the highest-leverage blockers to fix first.
 */
export async function getVersionReadiness(payload, context) {
  return evaluateReleaseReadiness({
    projectKey: payload?.projectKey,
    versionName: payload?.versionName,
    cloudId: cloudIdFrom(payload, context),
  });
}

/**
 * MCP Tool 6: Create one Jira subtask per failing readiness gate (idempotent).
 */
export async function createRemediationTasksAction(payload, context) {
  return createRemediationTasks({
    issueKey: issueKeyFrom(payload, context),
    cloudId: cloudIdFrom(payload, context),
    actor: payload?.actor || 'MCP Agent',
  });
}

/**
 * MCP Tool 7: What-if "path to READY": every fix ranked by points recovered, plus the
 * shortest plan that turns this issue READY, and the score trend (regression detection).
 */
export async function getPathToReady(payload, context) {
  const r = await evaluateIssueReadiness(issueKeyFrom(payload, context), {
    cloudId: cloudIdFrom(payload, context),
    historySource: 'agent',
  });
  return {
    issueKey: r.issueKey,
    summary: r.summary,
    verdict: r.verdict,
    score: r.score,
    pathToReady: r.pathToReady,
    trend: r.trend,
    failingGates: r.gates.filter((g) => !g.passed),
  };
}

/**
 * MCP Tool 8: Project risk radar: score every open work item in a project (no fix version
 * needed), worst first, with shared blockers ranked by how many items they block.
 */
export async function getProjectRiskRadar(payload, context) {
  return evaluateReleaseReadiness({
    projectKey: payload?.projectKey,
    versionName: '',
    cloudId: cloudIdFrom(payload, context),
  });
}
