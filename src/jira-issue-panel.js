import Resolver from '@forge/resolver';

const resolver = new Resolver();

resolver.define('getReadiness', (req) => {
  const issueKey = req?.context?.extension?.issue?.key || 'UNKNOWN';
  return {
    issueKey,
    score: 100,
    status: 'ready',
    message: 'ShipGuard MCP initialized',
  };
});

export const handler = resolver.getDefinitions();
