import { evaluateIssueReadiness, getPolicyConfig } from './readiness-engine';
import { decideTransitionGate } from './scoring-core.js';

/**
 * jira:workflowValidator — "ShipGuard Release Gate".
 *
 * Admins add this validator to a release transition (e.g. "Ready for Deploy" → "Released").
 * The transition is rejected with an actionable message when the issue is BLOCKED
 * (or CAUTION, if the "Gate blocks on CAUTION" policy is enabled).
 *
 * Validators run without an interactive user session, so this handler reads Jira and
 * Confluence as the app (read-only). Teamwork Graph dev signals require user context
 * and are skipped here; all other gates are enforced exactly as in the issue panel.
 *
 * Fail-open on infrastructure errors: an outage in ShipGuard must never freeze a team's
 * workflow. Policy violations are fail-closed.
 */
export const validate = async (args) => {
  const issueKey = args?.issue?.key;
  if (!issueKey) {
    return { result: true };
  }

  try {
    const policy = await getPolicyConfig();
    const readiness = await evaluateIssueReadiness(issueKey, { asApp: true, policy });
    return decideTransitionGate(readiness, { blockOnCaution: Boolean(policy.gateBlockOnCaution) });
  } catch (err) {
    console.warn(`ShipGuard gate skipped for ${issueKey}: ${err?.message || err}`);
    return { result: true };
  }
};
