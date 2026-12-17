import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Heading, Lozenge, Stack, Text } from '@forge/react';
import { invoke } from '@forge/bridge';

const App = () => {
  const [readiness, setReadiness] = useState(null);

  useEffect(() => {
    invoke('getReadiness').then(setReadiness);
  }, []);

  return (
    <Stack space="space.150">
      <Heading as="h3">ShipGuard MCP — Ship Confidence</Heading>
      {readiness ? (
        <Stack space="space.100">
          <Stack space="space.100" direction="row" alignBlock="center">
            <Lozenge appearance="success">{readiness.score}/100</Lozenge>
            <Text>{readiness.issueKey}</Text>
          </Stack>
          <Text>{readiness.message}</Text>
        </Stack>
      ) : (
        <Text>Evaluating issue readiness...</Text>
      )}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
