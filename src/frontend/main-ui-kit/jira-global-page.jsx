import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Badge, Heading, Stack, Text } from '@forge/react';
import { invoke } from '@forge/bridge';

const App = () => {
  const [data, setData] = useState(null);

  useEffect(() => {
    invoke('getStatus').then(setData);
  }, []);

  return (
    <Stack space="space.200">
      <Heading as="h2">ShipGuard MCP — Release Readiness</Heading>
      <Text>
        Connected context for Jira + Confluence + MCP pre-deploy verification.
      </Text>
      {data ? (
        <Stack space="space.100" direction="row" alignBlock="center">
          <Badge appearance="added">{data.status}</Badge>
          <Text>{data.app} is ready.</Text>
        </Stack>
      ) : (
        <Text>Loading status...</Text>
      )}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
