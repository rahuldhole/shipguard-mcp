import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Badge,
  Button,
  Heading,
  Inline,
  Label,
  Lozenge,
  SectionMessage,
  Stack,
  Strong,
  Text,
  Textfield,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const VERDICT_APPEARANCE = {
  READY: 'success',
  CAUTION: 'moved',
  BLOCKED: 'removed',
};

const App = () => {
  const [statusData, setStatusData] = useState(null);
  const [issueKey, setIssueKey] = useState('SHIP-1');
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    invoke('getStatus').then(setStatusData).catch((e) => setError(e?.message));
  }, []);

  const handleEvaluate = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await invoke('evaluateIssue', { issueKey });
      setResult(res);
    } catch (err) {
      setError(err?.message || 'Evaluation failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Stack space="space.250">
      <Stack space="space.100">
        <Heading as="h2">ShipGuard MCP — Release & Security Readiness</Heading>
        <Text>
          Deterministic pre-deploy gates across Jira blockers and Confluence runbooks, exposed to
          Rovo Studio and external IDE agents via <Strong>rovo:mcp</Strong>.
        </Text>
      </Stack>

      {statusData && (
        <Stack space="space.100">
          <Heading as="h3">Exposed MCP Tools</Heading>
          {statusData.mcpTools.map((tool) => (
            <Inline key={tool.key} space="space.100" alignBlock="center">
              <Badge appearance="primary">MCP</Badge>
              <Text>
                <Strong>{tool.name}</Strong> ({tool.key}) — {tool.description}
              </Text>
            </Inline>
          ))}
        </Stack>
      )}

      <Stack space="space.100">
        <Heading as="h3">Live Readiness Check</Heading>
        <Label labelFor="issue-key-input">Jira Issue Key</Label>
        <Inline space="space.100" alignBlock="center">
          <Textfield
            id="issue-key-input"
            value={issueKey}
            onChange={(e) => setIssueKey(e.target.value)}
            placeholder="e.g. SHIP-1"
          />
          <Button appearance="primary" isDisabled={loading} onClick={handleEvaluate}>
            {loading ? 'Checking...' : 'Evaluate Issue'}
          </Button>
        </Inline>
      </Stack>

      {error && (
        <SectionMessage appearance="error" title="Error">
          <Text>{error}</Text>
        </SectionMessage>
      )}

      {result && (
        <Stack space="space.100">
          <Inline space="space.100" alignBlock="center">
            <Heading as="h4">
              {result.issueKey}: {result.summary}
            </Heading>
            <Lozenge appearance={VERDICT_APPEARANCE[result.verdict] || 'default'} isBold>
              {result.verdict} ({result.score}/100)
            </Lozenge>
          </Inline>
          {result.gates.map((g) => (
            <Text key={g.id}>
              [{g.passed ? 'PASS' : 'FAIL'}] <Strong>{g.label}:</Strong> {g.detail}
            </Text>
          ))}
        </Stack>
      )}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
