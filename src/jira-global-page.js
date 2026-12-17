import Resolver from '@forge/resolver';
import { evaluateIssueReadiness } from './readiness-engine';

const resolver = new Resolver();

resolver.define('getStatus', () => {
  return {
    app: 'ShipGuard MCP',
    status: 'ready',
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
    ],
  };
});

resolver.define('evaluateIssue', async (req) => {
  const issueKey = req?.payload?.issueKey;
  return evaluateIssueReadiness(issueKey);
});

export const handler = resolver.getDefinitions();
