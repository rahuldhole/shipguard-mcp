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
    checkDevActivity: true,
    gateBlockOnCaution: false,
    minReadyScore: '80',
  });

  const [projectKey, setProjectKey] = useState('');
  const [versions, setVersions] = useState([]);
  const [versionName, setVersionName] = useState('');
  const [release, setRelease] = useState(null);
  const [releaseLoading, setReleaseLoading] = useState(false);
  const [versionsLoading, setVersionsLoading] = useState(false);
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
            checkDevActivity: data.policy.checkDevActivity !== false,
            gateBlockOnCaution: Boolean(data.policy.gateBlockOnCaution),
            minReadyScore: String(data.policy.minReadyScore ?? 80),
          });
        }
        const samples = Array.isArray(data?.sampleIssues) ? data.sampleIssues : [];
        if (samples.length > 0) {
          const preferred = samples.find((s) => s.key === 'SHIP-1') || samples[0];
          setIssueKey((prev) => prev || preferred.key);
          setProjectKey((prev) => prev || String(preferred.key).split('-')[0]);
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
        checkDevActivity: policy.checkDevActivity,
        gateBlockOnCaution: policy.gateBlockOnCaution,
        minReadyScore: Math.round(numericScore),
      });
      setPolicy({
        requireRunbook: saved.requireRunbook,
        hardBlockSecurity: saved.hardBlockSecurity,
        requireAssignee: saved.requireAssignee,
        checkDevActivity: saved.checkDevActivity !== false,
        gateBlockOnCaution: Boolean(saved.gateBlockOnCaution),
        minReadyScore: String(saved.minReadyScore),
      });
      setPolicySaved(true);
    } catch (err) {
      setError(err?.message || 'Failed to save policy');
    } finally {
      setSavingPolicy(false);
    }
  };

  const loadVersions = async () => {
    const key = projectKey.trim();
    if (!key) return;
    try {
      setVersionsLoading(true);
      setError(null);
      const res = await invoke('listVersions', { projectKey: key });
      const list = Array.isArray(res?.versions) ? res.versions : [];
      setVersions(list);
      if (list.length > 0) {
        setVersionName((prev) => prev || list[0].name);
      }
    } catch (err) {
      setError(err?.message || 'Failed to load versions');
    } finally {
      setVersionsLoading(false);
    }
  };

  const runRelease = async (name) => {
    const v = String(name ?? versionName).trim();
    if (!projectKey.trim() || !v) return;
    try {
      setVersionName(v);
      setReleaseLoading(true);
      setError(null);
      const res = await invoke('evaluateRelease', { projectKey: projectKey.trim(), versionName: v });
      setRelease(res);
    } catch (err) {
      setError(err?.message || 'Release evaluation failed');
    } finally {
      setReleaseLoading(false);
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
          Deterministic pre-deploy gates across Jira blockers, Confluence runbooks, Teamwork Graph
          PRs/deployments, workflow release gating, and Rovo — exposed via <Strong>rovo:mcp</Strong>.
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
          <Inline space="space.100" alignBlock="center">
            <Toggle
              id="toggle-devactivity"
              isChecked={policy.checkDevActivity}
              isDisabled={policyControlsDisabled}
              onChange={() =>
                updatePolicyField((p) => ({ ...p, checkDevActivity: !p.checkDevActivity }))
              }
            />
            <Label labelFor="toggle-devactivity">
              Score Teamwork Graph PRs and deployments (unapproved PRs, failed deploys; up to -30 pts)
            </Label>
          </Inline>
          <Inline space="space.100" alignBlock="center">
            <Toggle
              id="toggle-strictgate"
              isChecked={policy.gateBlockOnCaution}
              isDisabled={policyControlsDisabled}
              onChange={() =>
                updatePolicyField((p) => ({ ...p, gateBlockOnCaution: !p.gateBlockOnCaution }))
              }
            />
            <Label labelFor="toggle-strictgate">
              Strict workflow gate: ShipGuard Release Gate also blocks CAUTION transitions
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

      <Stack space="space.150">
        <Heading as="h3">Release Go/No-Go (Fix Version Roll-up)</Heading>
        <Text>
          A release is only as ready as its weakest issue. ShipGuard scores every issue in the fix
          version and surfaces the shared blockers that unblock the most work.
        </Text>
        <Inline space="space.100" alignBlock="end">
          <Stack space="space.050">
            <Label labelFor="project-key-input">Project Key</Label>
            <Textfield
              id="project-key-input"
              value={projectKey}
              onChange={(e) => setProjectKey(e.target.value)}
              placeholder="e.g. SHIP"
            />
          </Stack>
          <Button
            appearance="default"
            isDisabled={versionsLoading || !projectKey.trim()}
            onClick={loadVersions}
          >
            {versionsLoading ? 'Loading...' : 'Load Versions'}
          </Button>
          <Stack space="space.050">
            <Label labelFor="version-input">Fix Version</Label>
            <Textfield
              id="version-input"
              value={versionName}
              onChange={(e) => setVersionName(e.target.value)}
              placeholder="e.g. v1.2"
            />
          </Stack>
          <Button
            appearance="primary"
            isDisabled={releaseLoading || !projectKey.trim() || !versionName.trim()}
            onClick={() => runRelease()}
          >
            {releaseLoading ? 'Evaluating...' : 'Evaluate Release'}
          </Button>
        </Inline>
        {versions.length > 0 && (
          <Inline space="space.075" alignBlock="center">
            <Text>Versions:</Text>
            {versions.slice(0, 8).map((v) => (
              <Button
                key={v.id}
                appearance="subtle"
                isDisabled={releaseLoading}
                onClick={() => runRelease(v.name)}
              >
                {v.released ? `${v.name} (released)` : v.name}
              </Button>
            ))}
          </Inline>
        )}
        {release && (
          <Stack space="space.100">
            <Inline space="space.100" alignBlock="center">
              <Lozenge appearance={VERDICT_APPEARANCE[release.verdict] || 'default'} isBold>
                {release.verdict} (min {release.score}/100 · avg {release.averageScore})
              </Lozenge>
              <Text>
                <Strong>{release.headline}</Strong>
              </Text>
            </Inline>
            <Inline space="space.100">
              <Badge appearance="added">{`${release.counts.READY} ready`}</Badge>
              <Badge appearance="primary">{`${release.counts.CAUTION} caution`}</Badge>
              <Badge appearance="removed">{`${release.counts.BLOCKED} blocked`}</Badge>
              {release.securityRiskCount > 0 && (
                <Badge appearance="important">{`${release.securityRiskCount} security`}</Badge>
              )}
            </Inline>
            {release.truncated && (
              <Text>Showing the first {release.issueCount} issues of this version.</Text>
            )}
            {release.uniqueBlockers.length > 0 && (
              <SectionMessage appearance="warning" title="Fix these first (shared blockers)">
                <Stack space="space.075">
                  {release.uniqueBlockers.slice(0, 5).map((b) => (
                    <Inline key={b.key} space="space.100" alignBlock="center">
                      <Text>
                        <Link href={b.browseUrl || `/browse/${b.key}`} openNewTab>
                          {b.key}
                        </Link>{' '}
                        ({b.status}) — {b.summary} · blocks {b.blocks.join(', ')}
                      </Text>
                      {b.isSecurity && <Lozenge appearance="removed">SECURITY / CVE</Lozenge>}
                    </Inline>
                  ))}
                </Stack>
              </SectionMessage>
            )}
            <Stack space="space.050">
              {release.issues.map((it) => (
                <Inline key={it.issueKey} space="space.100" alignBlock="center">
                  <Lozenge appearance={VERDICT_APPEARANCE[it.verdict] || 'default'}>
                    {it.verdict} {it.score}
                  </Lozenge>
                  <Text>
                    <Link href={`/browse/${it.issueKey}`} openNewTab>
                      {it.issueKey}
                    </Link>{' '}
                    — {it.summary}
                  </Text>
                </Inline>
              ))}
              {release.failedIssues.map((f) => (
                <Text key={f.issueKey}>
                  {f.issueKey}: could not evaluate ({f.error})
                </Text>
              ))}
            </Stack>
          </Stack>
        )}
      </Stack>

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

          {result.devActivity?.status === 'connected' && (
            <Stack space="space.050">
              <Heading as="h4">Code & Deployments (Teamwork Graph)</Heading>
              {result.devActivity.pullRequests.map((pr) => (
                <Inline key={`pr-${pr.id}`} space="space.100" alignBlock="center">
                  <Lozenge
                    appearance={
                      pr.selfApprovedOnly ||
                      (pr.approvals === 0 && ['OPEN', 'DRAFT', 'MERGED'].includes(pr.status))
                        ? 'removed'
                        : 'success'
                    }
                  >
                    PR {pr.status}
                  </Lozenge>
                  <Text>
                    {pr.url ? (
                      <Link href={pr.url} openNewTab>
                        {pr.id}
                      </Link>
                    ) : (
                      pr.id
                    )}{' '}
                    — {pr.title} ({pr.approvals} independent approval{pr.approvals === 1 ? '' : 's'})
                  </Text>
                </Inline>
              ))}
              {result.devActivity.deployments.map((d) => (
                <Inline key={`dep-${d.environment}`} space="space.100" alignBlock="center">
                  <Lozenge
                    appearance={
                      d.state === 'SUCCESSFUL'
                        ? 'success'
                        : ['FAILED', 'ROLLED_BACK', 'CANCELLED'].includes(d.state)
                        ? 'removed'
                        : 'inprogress'
                    }
                  >
                    {d.state}
                  </Lozenge>
                  <Text>
                    Deploy to{' '}
                    {d.url ? (
                      <Link href={d.url} openNewTab>
                        <Strong>{d.environment}</Strong>
                      </Link>
                    ) : (
                      <Strong>{d.environment}</Strong>
                    )}
                    {d.lastUpdatedAt ? ` · ${d.lastUpdatedAt}` : ''}
                  </Text>
                </Inline>
              ))}
            </Stack>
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
