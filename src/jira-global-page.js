import Resolver from '@forge/resolver';
import {
  checkIsJiraAdmin,
  evaluateIssueReadiness,
  evaluateReleaseReadiness,
  getPolicyConfig,
  getRecentSampleIssues,
  listProjectVersions,
  savePolicyConfig,
} from './readiness-engine';
import { createDemoData } from './demo-data';

const resolver = new Resolver();

export const MCP_TOOLS = [
  {
    key: 'get-path-to-ready',
    name: 'Get Path to READY',
    description: 'What-if simulation: every fix ranked by points recovered, plus the shortest plan to READY and the score trend.',
  },
  {
    key: 'get-project-risk-radar',
    name: 'Get Project Risk Radar',
    description: 'Scores all open work in a project (no fix version needed) and ranks shared blockers.',
  },
  {
    key: 'get-release-readiness',
    name: 'Get Release Readiness',
    description:
      'Scores Jira blockers, subtasks, owner, Confluence runbooks, and Teamwork Graph PRs/deployments (0-100).',
  },
  {
    key: 'check-security-blockers',
    name: 'Check Security Blockers',
    description: 'Lists unresolved dependency and CVE/security blockers for a release issue.',
  },
  {
    key: 'get-version-readiness',
    name: 'Get Version Readiness',
    description: 'Rolls up every issue in a Jira fix version into one go/no-go release verdict.',
  },
  {
    key: 'create-remediation-tasks',
    name: 'Create Remediation Tasks',
    description: 'Creates one Jira subtask per failing gate so the team can reach READY.',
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
];

resolver.define('getStatus', async () => {
  const [policy, sampleIssues, isAdmin] = await Promise.all([
    getPolicyConfig(),
    getRecentSampleIssues(5),
    checkIsJiraAdmin(),
  ]);

  return {
    app: 'ShipGuard MCP',
    status: 'ready',
    policy,
    sampleIssues,
    isAdmin,
    mcpTools: MCP_TOOLS,
  };
});

resolver.define('evaluateIssue', async (req) => {
  const issueKey = req?.payload?.issueKey;
  return evaluateIssueReadiness(issueKey, { cloudId: req?.context?.cloudId });
});

resolver.define('listVersions', async (req) => {
  return listProjectVersions(req?.payload?.projectKey);
});

resolver.define('evaluateRelease', async (req) => {
  return evaluateReleaseReadiness({
    projectKey: req?.payload?.projectKey,
    versionName: req?.payload?.versionName,
    cloudId: req?.context?.cloudId,
  });
});

resolver.define('seedDemo', async (req) => {
  return createDemoData({ projectKey: req?.payload?.projectKey });
});

resolver.define('savePolicy', async (req) => {
  return savePolicyConfig(req?.payload || {});
});

export const handler = resolver.getDefinitions();
