import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Badge,
  Box,
  Button,
  Heading,
  Inline,
  Label,
  Link,
  Lozenge,
  SectionMessage,
  Spinner,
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
  const [issueKey, setIssueKey] = useState('');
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
        const samples = Array.isArray(data?.sampleIssues) ? data.sampleIssues : [];
        if (samples.length > 0) {
          const preferred = samples.find((s) => s.key === 'SHIP-1') || samples[0];
          setIssueKey((prev) => prev || preferred.key);
        }
      })
      .catch((e) => setError(e?.message || 'Failed to load ShipGuard status'));
  }, []);

  const runEvaluation = async (keyToEvaluate) => {
    const trimmed = String(keyToEvaluate || '').trim();
    if (!trimmed) return;
    try {
      setLoading(true);
      setError(null);
      const res = await invoke('evaluateIssue', { issueKey: trimmed });
      setResult(res);
    } catch (err) {
      setError(err?.message || 'Evaluation failed');
    } finally {
      setLoading(false);
    }
  };

  const handleEvaluate = () => runEvaluation(issueKey);

  const handleQuickSelect = (selectedKey) => {
    setIssueKey(selectedKey);
    runEvaluation(selectedKey);
  };

  const updatePolicyField = (updater) => {
    setPolicySaved(false);
    setError(null);
    setPolicy(updater);
  };

  const handleSavePolicy = async () => {
    const rawScore = String(policy.minReadyScore ?? '').trim();
    const numericScore = Number(rawScore);
    if (
      rawScore === '' ||
      !Number.isFinite(numericScore) ||
      numericScore < 0 ||
      numericScore > 100
    ) {
      setPolicySaved(false);
      setError('Minimum READY Score must be a number between 0 and 100.');
      return;
    }

    try {
      setSavingPolicy(true);
      setPolicySaved(false);
      setError(null);
      const saved = await invoke('savePolicy', {
        requireRunbook: policy.requireRunbook,
        hardBlockSecurity: policy.hardBlockSecurity,
        requireAssignee: policy.requireAssignee,
        minReadyScore: Math.round(numericScore),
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

  const policyControlsDisabled = !statusData || statusData.isAdmin === false;
  const showNonAdminNotice = Boolean(statusData && statusData.isAdmin === false);
  const sampleIssues = Array.isArray(statusData?.sampleIssues) ? statusData.sampleIssues : [];

  return (
    <Stack space="space.300">
      <Stack space="space.100">
        <Heading as="h2">ShipGuard MCP — Release & Security Readiness</Heading>
        <Text>
          Deterministic pre-deploy gates across Jira blockers and Confluence runbooks, exposed to
          Rovo Studio and external IDE agents via <Strong>rovo:mcp</Strong>.
        </Text>
      </Stack>

      {!statusData ? (
        <Inline space="space.100" alignBlock="center">
          <Spinner size="small" />
          <Text>Loading ShipGuard configuration and recent issues...</Text>
        </Inline>
      ) : (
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
              isDisabled={policyControlsDisabled}
              onChange={() =>
                updatePolicyField((p) => ({ ...p, requireRunbook: !p.requireRunbook }))
              }
            />
            <Label labelFor="toggle-runbook">
              Require Confluence Rollback Runbook (-15 pts if missing, -10 pts if unmatched)
            </Label>
          </Inline>
          <Inline space="space.100" alignBlock="center">
            <Toggle
              id="toggle-security"
              isChecked={policy.hardBlockSecurity}
              isDisabled={policyControlsDisabled}
              onChange={() =>
                updatePolicyField((p) => ({ ...p, hardBlockSecurity: !p.hardBlockSecurity }))
              }
            />
            <Label labelFor="toggle-security">
              Hard-Block Release on Unresolved Security/CVE Blockers
            </Label>
          </Inline>
          <Inline space="space.100" alignBlock="center">
            <Toggle
              id="toggle-assignee"
              isChecked={policy.requireAssignee}
              isDisabled={policyControlsDisabled}
              onChange={() =>
                updatePolicyField((p) => ({ ...p, requireAssignee: !p.requireAssignee }))
              }
            />
            <Label labelFor="toggle-assignee">
              Require Release Owner Assignee (-10 pts if unassigned)
            </Label>
          </Inline>
          <Stack space="space.050">
            <Label labelFor="min-score-input">Minimum READY Score (0–100)</Label>
            <Inline space="space.100" alignBlock="center">
              <Textfield
                id="min-score-input"
                isDisabled={policyControlsDisabled}
                value={policy.minReadyScore}
                onChange={(e) =>
                  updatePolicyField((p) => ({ ...p, minReadyScore: e.target.value }))
                }
              />
              <Button
                appearance="primary"
                isDisabled={policyControlsDisabled || savingPolicy}
                onClick={handleSavePolicy}
              >
                {savingPolicy ? 'Saving...' : 'Save Policy'}
              </Button>
            </Inline>
            {showNonAdminNotice && (
              <Text>Jira Administrator permission is required to modify global policy settings.</Text>
            )}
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
            placeholder="e.g. PROJ-1"
          />
          <Button
            appearance="primary"
            isDisabled={loading || !issueKey.trim()}
            onClick={handleEvaluate}
          >
            {loading ? 'Checking...' : 'Evaluate Issue'}
          </Button>
        </Inline>
        {sampleIssues.length > 0 && (
          <Inline space="space.075" alignBlock="center">
            <Text>Quick pick:</Text>
            {sampleIssues.map((item) => (
              <Button
                key={item.key}
                appearance="subtle"
                isDisabled={loading}
                onClick={() => handleQuickSelect(item.key)}
              >
                {item.key}
              </Button>
            ))}
          </Inline>
        )}
      </Stack>

      {error && (
        <SectionMessage appearance="error" title="Error">
          <Text>{error}</Text>
        </SectionMessage>
      )}

      {result && (
        <Stack space="space.150">
          <Inline space="space.100" alignBlock="center">
            <Text>
              <Link href={`/browse/${result.issueKey}`} openNewTab>
                {result.issueKey}
              </Link>
            </Text>
            <Heading as="h4">{result.summary}</Heading>
            <Lozenge appearance={VERDICT_APPEARANCE[result.verdict] || 'default'} isBold>
              {result.verdict} ({result.score}/100)
            </Lozenge>
          </Inline>

          <Stack space="space.075">
            {result.gates.map((g) => (
              <Inline key={g.id} space="space.100" alignBlock="center">
                <Lozenge appearance={g.passed ? 'success' : 'removed'}>
                  {g.passed ? 'PASS' : 'FAIL'}
                </Lozenge>
                <Text>
                  <Strong>{g.label}:</Strong> {g.detail}
                </Text>
              </Inline>
            ))}
          </Stack>

          {result.blockers.length > 0 && (
            <SectionMessage appearance="warning" title="Unresolved Blockers">
              <Stack space="space.075">
                {result.blockers.map((b) => (
                  <Inline key={b.key} space="space.100" alignBlock="center">
                    <Text>
                      <Link href={b.browseUrl || `/browse/${b.key}`} openNewTab>
                        {b.key}
                      </Link>{' '}
                      ({b.status}) — {b.summary}
                    </Text>
                    {b.isSecurity && <Lozenge appearance="removed">SECURITY / CVE</Lozenge>}
                  </Inline>
                ))}
              </Stack>
            </SectionMessage>
          )}

          {result.runbooks.length > 0 && (
            <Stack space="space.050">
              <Heading as="h4">Confluence Runbooks</Heading>
              {result.runbooks.map((rb) => (
                <Inline key={rb.id} space="space.100" alignBlock="center">
                  <Badge appearance={rb.relevance > 0 ? 'added' : 'default'}>
                    {rb.relevance > 0 ? 'MATCH' : 'SITE DOC'}
                  </Badge>
                  {rb.webUrl ? (
                    <Text>
                      <Link href={rb.webUrl} openNewTab>
                        {rb.title}
                      </Link>
                    </Text>
                  ) : (
                    <Text>{rb.title}</Text>
                  )}
                </Inline>
              ))}
            </Stack>
          )}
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
