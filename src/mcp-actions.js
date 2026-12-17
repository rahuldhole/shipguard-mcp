import { evaluateIssueReadiness, recordDeployCheck } from './readiness-engine';

/**
 * MCP Tool 1: Evaluate full pre-deploy readiness across Jira blockers & Confluence runbooks.
 */
export async function getReleaseReadiness(payload) {
  const issueKey = payload?.issueKey;
  return evaluateIssueReadiness(issueKey);
}

/**
 * MCP Tool 2: Inspect unresolved security/CVE and dependency blockers for a Jira issue.
 */
export async function checkSecurityBlockers(payload) {
  const readiness = await evaluateIssueReadiness(payload?.issueKey);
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
export async function recordDeployCheckAction(payload) {
  return recordDeployCheck({
    issueKey: payload?.issueKey,
    actor: payload?.actor || 'MCP Agent',
    decision: payload?.decision,
    notes: payload?.notes || 'Checked via ShipGuard MCP',
  });
}
