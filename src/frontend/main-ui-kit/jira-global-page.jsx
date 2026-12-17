import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Badge,
  Box,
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
  Toggle,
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

  const [policy, setPolicy] = useState({
    requireRunbook: true,
    hardBlockSecurity: true,
    requireAssignee: true,
    minReadyScore: '80',
  });
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [policySaved, setPolicySaved] = useState(false);

  useEffect(() => {
    invoke('getStatus')
      .then((data) => {
        setStatusData(data);
        if (data?.policy) {
          setPolicy({
            requireRunbook: Boolean(data.policy.requireRunbook),
            hardBlockSecurity: Boolean(data.policy.hardBlockSecurity),
            requireAssignee: Boolean(data.policy.requireAssignee),
            minReadyScore: String(data.policy.minReadyScore ?? 80),
          });
        }
      })
      .catch((e) => setError(e?.message));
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

  const handleSavePolicy = async () => {
    try {
      setSavingPolicy(true);
      setPolicySaved(false);
      setError(null);
      const saved = await invoke('savePolicy', {
        requireRunbook: policy.requireRunbook,
        hardBlockSecurity: policy.hardBlockSecurity,
        requireAssignee: policy.requireAssignee,
        minReadyScore: Number(policy.minReadyScore),
      });
      setPolicy({
        requireRunbook: saved.requireRunbook,
        hardBlockSecurity: saved.hardBlockSecurity,
        requireAssignee: saved.requireAssignee,
        minReadyScore: String(saved.minReadyScore),
      });
      setPolicySaved(true);
    } catch (err) {
      setError(err?.message || 'Failed to save policy');
    } finally {
      setSavingPolicy(false);
    }
  };

  return (
    <Stack space="space.300">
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

      <Box>
        <Stack space="space.150">
          <Heading as="h3">Release Policy Settings (Persisted in Forge KVS)</Heading>
          <Inline space="space.100" alignBlock="center">
            <Toggle
              id="toggle-runbook"
              isChecked={policy.requireRunbook}
              onChange={() =>
                setPolicy((p) => ({ ...p, requireRunbook: !p.requireRunbook }))
              }
            />
            <Label labelFor="toggle-runbook">Require Confluence Rollback Runbook (-15 pts if missing)</Label>
          </Inline>
          <Inline space="space.100" alignBlock="center">
            <Toggle
              id="toggle-security"
              isChecked={policy.hardBlockSecurity}
              onChange={() =>
                setPolicy((p) => ({ ...p, hardBlockSecurity: !p.hardBlockSecurity }))
              }
            />
            <Label labelFor="toggle-security">Hard-Block Release on Unresolved Security/CVE Blockers</Label>
          </Inline>
          <Inline space="space.100" alignBlock="center">
            <Toggle
              id="toggle-assignee"
              isChecked={policy.requireAssignee}
              onChange={() =>
                setPolicy((p) => ({ ...p, requireAssignee: !p.requireAssignee }))
              }
            />
            <Label labelFor="toggle-assignee">Require Release Owner Assignee (-10 pts if unassigned)</Label>
          </Inline>
          <Stack space="space.050">
            <Label labelFor="min-score-input">Minimum READY Score (0–100)</Label>
            <Inline space="space.100" alignBlock="center">
              <Textfield
                id="min-score-input"
                value={policy.minReadyScore}
                onChange={(e) =>
                  setPolicy((p) => ({ ...p, minReadyScore: e.target.value }))
                }
              />
              <Button appearance="primary" isDisabled={savingPolicy} onClick={handleSavePolicy}>
                {savingPolicy ? 'Saving...' : 'Save Policy'}
              </Button>
            </Inline>
          </Stack>
          {policySaved && (
            <SectionMessage appearance="confirmation" title="Policy Saved">
              <Text>New policy settings are active for both Jira UI and MCP tools.</Text>
            </SectionMessage>
          )}
        </Stack>
      </Box>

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
