import Resolver from '@forge/resolver';

const resolver = new Resolver();

resolver.define('getStatus', () => {
  return {
    app: 'ShipGuard MCP',
    status: 'ready',
  };
});

export const handler = resolver.getDefinitions();
