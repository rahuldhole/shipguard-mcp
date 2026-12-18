import Resolver from '@forge/resolver';
import {
  evaluateIssueReadiness,
  postReadinessComment,
  recordDeployCheck,
} from './readiness-engine';

const resolver = new Resolver();

resolver.define('getReadiness', async (req) => {
  const issueKey = req?.context?.extension?.issue?.key;
  return evaluateIssueReadiness(issueKey);
});

resolver.define('recordCheck', async (req) => {
  const issueKey = req?.context?.extension?.issue?.key || req?.payload?.issueKey;
  const accountId = req?.context?.accountId || null;
  return recordDeployCheck({
    issueKey,
    actor: 'Jira User',
    accountId,
    decision: req?.payload?.decision,
    notes: req?.payload?.notes || 'Recorded from Jira Issue Panel',
  });
});

resolver.define('postComment', async (req) => {
  const issueKey = req?.context?.extension?.issue?.key || req?.payload?.issueKey;
  const accountId = req?.context?.accountId || null;
  return postReadinessComment({
    issueKey,
    actor: 'Jira User',
    accountId,
  });
});

export const handler = resolver.getDefinitions();
