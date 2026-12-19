import Resolver from '@forge/resolver';
import {
  createRemediationTasks,
  evaluateIssueReadiness,
  postReadinessComment,
  recordDeployCheck,
} from './readiness-engine';

const resolver = new Resolver();

resolver.define('getReadiness', async (req) => {
  const issueKey = req?.context?.extension?.issue?.key;
  return evaluateIssueReadiness(issueKey, { cloudId: req?.context?.cloudId });
});

resolver.define('recordCheck', async (req) => {
  const issueKey = req?.context?.extension?.issue?.key || req?.payload?.issueKey;
  return recordDeployCheck({
    issueKey,
    actor: 'Jira User',
    decision: req?.payload?.decision,
    notes: req?.payload?.notes || 'Recorded from Jira Issue Panel',
  });
});

resolver.define('postComment', async (req) => {
  const issueKey = req?.context?.extension?.issue?.key || req?.payload?.issueKey;
  return postReadinessComment({
    issueKey,
    actor: 'Jira User',
  });
});

resolver.define('createRemediation', async (req) => {
  const issueKey = req?.context?.extension?.issue?.key || req?.payload?.issueKey;
  return createRemediationTasks({ issueKey, cloudId: req?.context?.cloudId });
});

export const handler = resolver.getDefinitions();
