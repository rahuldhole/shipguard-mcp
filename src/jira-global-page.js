import Resolver from '@forge/resolver';
import {
  evaluateIssueReadiness,
  getPolicyConfig,
  savePolicyConfig,
} from './readiness-engine';

const resolver = new Resolver();

resolver.define('getStatus', async () => {
  const policy = await getPolicyConfig();
  return {
    app: 'ShipGuard MCP',
    status: 'ready',
    policy,
    mcpTools: [
      {
        key: 'get-release-readiness',
        name: 'Get Release Readiness',
        description: 'Evaluates Jira blockers, subtasks, assignee, and Confluence runbooks into a 0-100 score.',
      },
      {
        key: 'check-security-blockers',
        name: 'Check Security Blockers',
        description: 'Lists unresolved dependency and CVE/security blockers for a release issue.',
      },
      {
        key: 'record-deploy-check',
        name: 'Record Deploy Check',
        description: 'Persists a timestamped pre-deploy audit entry in Forge Storage.',
      },
      {
        key: 'post-readiness-comment',
        name: 'Post Readiness Comment',
        description: 'Posts a formatted readiness report comment onto the Jira issue.',
      },
    ],
  };
});

resolver.define('evaluateIssue', async (req) => {
  const issueKey = req?.payload?.issueKey;
  return evaluateIssueReadiness(issueKey);
});

resolver.define('getPolicy', async () => {
  return getPolicyConfig();
});

resolver.define('savePolicy', async (req) => {
  return savePolicyConfig(req?.payload || {});
});

export const handler = resolver.getDefinitions();
