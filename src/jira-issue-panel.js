import Resolver from '@forge/resolver';
import { evaluateIssueReadiness, recordDeployCheck } from './readiness-engine';

const resolver = new Resolver();

resolver.define('getReadiness', async (req) => {
  const issueKey = req?.context?.extension?.issue?.key;
  return evaluateIssueReadiness(issueKey);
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

export const handler = resolver.getDefinitions();
