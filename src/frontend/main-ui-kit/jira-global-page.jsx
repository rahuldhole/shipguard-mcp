import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Badge,
  BarChart,
  Box,
  Button,
  DonutChart,
  DynamicTable,
  EmptyState,
  Heading,
  Inline,
  Label,
  Link,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Strong,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
  Textfield,
  Toggle,
  xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const VERDICT_APPEARANCE = {
  READY: 'success',
  CAUTION: 'moved',
  BLOCKED: 'removed',
};

const cardStyle = xcss({
  borderRadius: 'border.radius.200',
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderColor: 'color.border',
});

const heroStyle = xcss({
  borderRadius: 'border.radius.200',
});

const AGENTS = [
  {
    name: 'ShipGuard Release Captain',
    text: 'Go/no-go for an issue or release: explains failing gates, the path to READY and the score trend, then creates fix tasks or posts the report after you confirm.',
    ask: '"Is KAN-1 safe to deploy?" · "What is the fastest path to READY?"',
  },
  {
    name: 'ShipGuard Security Sentinel',
    text: 'Scans a whole project for CVE and security blockers, ranks them by how many releases each holds up, and turns the top one into owned work.',
    ask: '"Which security issues are blocking our releases?"',
  },
];

function Card({ children, tone }) {
  return (
    <Box
      padding="space.200"
      backgroundColor={tone || 'elevation.surface'}
      xcss={cardStyle}
    >
      {children}
    </Box>
  );
}

function PolicyToggle({ id, label, checked, disabled, onToggle }) {
  return (
    <Inline space="space.100" alignBlock="center">
      <Toggle id={id} isChecked={checked} isDisabled={disabled} onChange={onToggle} />
      <Label labelFor={id}>{label}</Label>
    </Inline>
  );
}

function ReleaseResult({ release }) {
  const donutData = ['BLOCKED', 'CAUTION', 'READY']
    .map((v) => ({ verdict: v, count: release.counts[v] || 0 }))
    .filter((d) => d.count > 0);
  const barData = release.issues.map((i) => ({ issue: i.issueKey, score: i.score, verdict: i.verdict }));

  const rows = release.issues.map((it) => ({
    key: it.issueKey,
    cells: [
      {
        key: 'key',
        content: (
          <Link href={`/browse/${it.issueKey}`} openNewTab>
            {it.issueKey}
          </Link>
        ),
      },
      { key: 'summary', content: it.summary },
      {
        key: 'verdict',
        content: (
          <Lozenge appearance={VERDICT_APPEARANCE[it.verdict] || 'default'}>
            {`${it.verdict} ${it.score}`}
          </Lozenge>
        ),
      },
      {
        key: 'trend',
        content: it.trendDelta ? `${it.trendDelta > 0 ? '▲' : '▼'} ${Math.abs(it.trendDelta)}` : '—',
      },
      { key: 'next', content: it.nextStep || 'Ready to ship' },
    ],
  }));

  if (release.issueCount === 0) {
    return (
      <EmptyState
        header={`No work found for ${release.versionName}`}
        description="Pick another version, leave the version empty to scan all open work, or load the demo data above."
      />
    );
  }

  return (
    <Stack space="space.200">
      <Card tone={release.verdict === 'READY' ? 'color.background.success' : release.verdict === 'CAUTION' ? 'color.background.warning' : 'color.background.danger'}>
        <Stack space="space.100">
          <Inline space="space.100" alignBlock="center" shouldWrap>
            <Lozenge appearance={VERDICT_APPEARANCE[release.verdict] || 'default'} isBold>
              {release.verdict}
            </Lozenge>
            <Heading as="h3">{release.versionName}</Heading>
            <Badge appearance="default">{`min ${release.score} · avg ${release.averageScore}`}</Badge>
          </Inline>
          <Text>
            <Strong>{release.headline}</Strong>
          </Text>
          {release.regressions?.length > 0 && (
            <Text>{`Regressed since last check: ${release.regressions.join(', ')}`}</Text>
          )}
          {release.truncated && <Text>Only the first {release.issueCount} items were scanned.</Text>}
        </Stack>
      </Card>

      <Inline space="space.200" shouldWrap>
        {donutData.length > 0 && (
          <Box xcss={xcss({ minWidth: '260px', flexGrow: 1 })}>
            <DonutChart
              data={donutData}
              colorAccessor="verdict"
              valueAccessor="count"
              labelAccessor="verdict"
              title="Verdicts"
              subtitle={`${release.issueCount} item(s)`}
              height={260}
              showMarkLabels
              hideMenu
            />
          </Box>
        )}
        {barData.length > 0 && (
          <Box xcss={xcss({ minWidth: '320px', flexGrow: 2 })}>
            <BarChart
              data={barData}
              xAccessor="issue"
              yAccessor="score"
              colorAccessor="verdict"
              title="Score per item"
              subtitle="Release is only as ready as its weakest item"
              height={260}
              hideMenu
            />
          </Box>
        )}
      </Inline>

      {release.uniqueBlockers.length > 0 && (
        <SectionMessage appearance="warning" title="Fix these first: shared blockers">
          <Stack space="space.075">
            {release.uniqueBlockers.slice(0, 5).map((b) => (
              <Inline key={b.key} space="space.100" alignBlock="center" shouldWrap>
                <Text>
                  <Link href={b.browseUrl || `/browse/${b.key}`} openNewTab>
                    {b.key}
                  </Link>{' '}
                  — {b.summary} · blocks {b.blocks.join(', ')}
                </Text>
                {b.isSecurity && <Lozenge appearance="removed">SECURITY / CVE</Lozenge>}
              </Inline>
            ))}
          </Stack>
        </SectionMessage>
      )}

      <DynamicTable
        caption="Every item, worst first"
        head={{
          cells: [
            { key: 'key', content: 'Key' },
            { key: 'summary', content: 'Summary' },
            { key: 'verdict', content: 'Verdict' },
            { key: 'trend', content: 'Trend' },
            { key: 'next', content: 'Next step' },
          ],
        }}
        rows={rows}
      />

      {release.failedIssues.length > 0 && (
        <SectionMessage appearance="information" title="Could not evaluate">
          {release.failedIssues.map((f) => (
            <Text key={f.issueKey}>{`${f.issueKey}: ${f.error}`}</Text>
          ))}
        </SectionMessage>
      )}
    </Stack>
  );
}

function IssueResult({ result }) {
  const plan = result.pathToReady?.plan || [];
  return (
    <Stack space="space.150">
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Lozenge appearance={VERDICT_APPEARANCE[result.verdict] || 'default'} isBold>
          {`${result.verdict} ${result.score}/100`}
        </Lozenge>
        <Link href={`/browse/${result.issueKey}`} openNewTab>
          {result.issueKey}
        </Link>
        <Text>
          <Strong>{result.summary}</Strong>
        </Text>
        {result.trend?.previousScore != null && result.trend.delta !== 0 && (
          <Lozenge appearance={result.trend.delta > 0 ? 'success' : 'removed'}>{result.trend.text}</Lozenge>
        )}
      </Inline>
      <Stack space="space.075">
        {result.gates.map((g) => (
          <Inline key={g.id} space="space.100" alignBlock="start">
            <Lozenge appearance={g.passed ? 'success' : 'removed'}>{g.passed ? 'PASS' : 'FAIL'}</Lozenge>
            <Text>
              <Strong>{g.label}:</Strong> {g.detail}
            </Text>
          </Inline>
        ))}
      </Stack>
      {plan.length > 0 && result.verdict !== 'READY' && (
        <SectionMessage appearance="discovery" title="Path to READY">
          <Stack space="space.075">
            {plan.map((step, idx) => (
              <Text key={step.id}>{`${idx + 1}. ${step.title} → ${step.verdictAfter} ${step.scoreAfter}`}</Text>
            ))}
          </Stack>
        </SectionMessage>
      )}
    </Stack>
  );
}

const App = () => {
  const [statusData, setStatusData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);

  const [projectKey, setProjectKey] = useState('');
  const [versions, setVersions] = useState(null);
  const [versionName, setVersionName] = useState('');
  const [release, setRelease] = useState(null);

  const [issueKey, setIssueKey] = useState('');
  const [result, setResult] = useState(null);

  const [demo, setDemo] = useState(null);

  const [policy, setPolicy] = useState({
    requireRunbook: true,
    hardBlockSecurity: true,
    requireAssignee: true,
    checkDevActivity: true,
    gateBlockOnCaution: false,
    autoCheckOnTransition: true,
    minReadyScore: '80',
  });
  const [policySaved, setPolicySaved] = useState(false);

  const run = async (name, fn) => {
    try {
      setBusy(name);
      setError(null);
      await fn();
    } catch (err) {
      setError(err?.message || 'Something went wrong');
    } finally {
      setBusy(null);
    }
  };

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
            autoCheckOnTransition: data.policy.autoCheckOnTransition !== false,
            minReadyScore: String(data.policy.minReadyScore ?? 80),
          });
        }
        const samples = Array.isArray(data?.sampleIssues) ? data.sampleIssues : [];
        if (samples.length > 0) {
          setIssueKey((prev) => prev || samples[0].key);
          setProjectKey((prev) => prev || String(samples[0].key).split('-')[0]);
        }
      })
      .catch((e) => setError(e?.message || 'Failed to load ShipGuard'));
  }, []);

  const runRelease = (name) =>
    run('release', async () => {
      const v = String(name ?? versionName).trim();
      setVersionName(v);
      setRelease(await invoke('evaluateRelease', { projectKey: projectKey.trim(), versionName: v }));
    });

  const loadVersions = () =>
    run('versions', async () => {
      const res = await invoke('listVersions', { projectKey: projectKey.trim() });
      setVersions(Array.isArray(res?.versions) ? res.versions : []);
    });

  const runIssue = (key) =>
    run('issue', async () => {
      const k = String(key ?? issueKey).trim();
      setIssueKey(k);
      setResult(await invoke('evaluateIssue', { issueKey: k }));
    });

  const seedDemo = () =>
    run('demo', async () => {
      const res = await invoke('seedDemo', { projectKey: projectKey.trim() });
      setDemo(res);
      const v = res.version || '';
      setVersionName(v);
      setRelease(await invoke('evaluateRelease', { projectKey: projectKey.trim(), versionName: v }));
    });

  const savePolicy = () =>
    run('policy', async () => {
      const n = Number(String(policy.minReadyScore).trim());
      if (!Number.isFinite(n) || n < 0 || n > 100) {
        throw new Error('Minimum READY score must be a number between 0 and 100.');
      }
      const saved = await invoke('savePolicy', { ...policy, minReadyScore: Math.round(n) });
      setPolicy({
        requireRunbook: saved.requireRunbook,
        hardBlockSecurity: saved.hardBlockSecurity,
        requireAssignee: saved.requireAssignee,
        checkDevActivity: saved.checkDevActivity !== false,
        gateBlockOnCaution: Boolean(saved.gateBlockOnCaution),
        autoCheckOnTransition: saved.autoCheckOnTransition !== false,
        minReadyScore: String(saved.minReadyScore),
      });
      setPolicySaved(true);
    });

  const togglePolicy = (field) => {
    setPolicySaved(false);
    setPolicy((p) => ({ ...p, [field]: !p[field] }));
  };

  const policyLocked = !statusData || statusData.isAdmin === false;
  const samples = Array.isArray(statusData?.sampleIssues) ? statusData.sampleIssues : [];
  const tools = Array.isArray(statusData?.mcpTools) ? statusData.mcpTools : [];

  return (
    <Stack space="space.300">
      <Box padding="space.300" backgroundColor="color.background.brand.bold" xcss={heroStyle}>
        <Stack space="space.100">
          <Heading as="h2" color="color.text.inverse">
            ShipGuard — know if it's safe to ship
          </Heading>
          <Text color="color.text.inverse">
            One verdict from Jira blockers, CVE risk, Confluence runbooks and Teamwork Graph PRs and
            deployments. It enforces the verdict in your workflow, shows the shortest path to READY, and
            works inside Rovo agents and IDEs over MCP.
          </Text>
        </Stack>
      </Box>

      {error && (
        <SectionMessage appearance="error" title="ShipGuard error">
          <Text>{error}</Text>
        </SectionMessage>
      )}

      <Card tone="color.background.discovery">
        <Stack space="space.150">
          <Heading as="h4">Try it in 30 seconds</Heading>
          <Text>
            Load a realistic demo into a project: a BLOCKED release with a CVE blocker, a CAUTION release
            sharing a database blocker, a READY release and a fix version. Then open the release radar,
            any demo issue, or ask the Rovo agents about it.
          </Text>
          <Inline space="space.100" alignBlock="end" shouldWrap>
            <Stack space="space.050">
              <Label labelFor="demo-project">Project key</Label>
              <Textfield
                id="demo-project"
                value={projectKey}
                onChange={(e) => setProjectKey(e.target.value.toUpperCase())}
                placeholder="e.g. KAN"
              />
            </Stack>
            <Button appearance="discovery" isDisabled={busy != null || !projectKey.trim()} onClick={seedDemo}>
              {busy === 'demo' ? 'Creating demo…' : 'Load demo data'}
            </Button>
          </Inline>
          {demo && (
            <Stack space="space.050">
              <Text>
                <Strong>{demo.message}</Strong>
              </Text>
              {(demo.issues || []).map((i) => (
                <Text key={i.key}>
                  <Link href={`/browse/${i.key}`} openNewTab>
                    {i.key}
                  </Link>
                  {i.role ? ` — ${i.role}` : i.summary ? ` — ${i.summary}` : ''}
                </Text>
              ))}
              {demo.versionNote && <Text>{demo.versionNote}</Text>}
            </Stack>
          )}
        </Stack>
      </Card>

      <Tabs id="shipguard-global-tabs">
        <TabList>
          <Tab>Release radar</Tab>
          <Tab>Issue check</Tab>
          <Tab>Policy</Tab>
          <Tab>Agents &amp; MCP</Tab>
        </TabList>

        <TabPanel>
          <Box paddingBlock="space.200">
            <Stack space="space.200">
              <Text>
                Score a whole fix version, or leave the version empty to scan all open work in the
                project. The release is only as ready as its weakest item.
              </Text>
              <Inline space="space.100" alignBlock="end" shouldWrap>
                <Stack space="space.050">
                  <Label labelFor="project-key">Project key</Label>
                  <Textfield
                    id="project-key"
                    value={projectKey}
                    onChange={(e) => setProjectKey(e.target.value.toUpperCase())}
                    placeholder="e.g. KAN"
                  />
                </Stack>
                <Stack space="space.050">
                  <Label labelFor="version-name">Fix version (optional)</Label>
                  <Textfield
                    id="version-name"
                    value={versionName}
                    onChange={(e) => setVersionName(e.target.value)}
                    placeholder="Empty = all open work"
                  />
                </Stack>
                <Button appearance="subtle" isDisabled={busy != null || !projectKey.trim()} onClick={loadVersions}>
                  {busy === 'versions' ? 'Loading…' : 'Load versions'}
                </Button>
                <Button appearance="primary" isDisabled={busy != null || !projectKey.trim()} onClick={() => runRelease()}>
                  {busy === 'release' ? 'Scoring…' : 'Run release check'}
                </Button>
              </Inline>
              {versions && versions.length === 0 && (
                <Text>{`No fix versions in ${projectKey}. Leave the version empty to scan all open work.`}</Text>
              )}
              {versions && versions.length > 0 && (
                <Inline space="space.075" alignBlock="center" shouldWrap>
                  <Text>Versions:</Text>
                  {versions.slice(0, 8).map((v) => (
                    <Button key={v.id} appearance="subtle" isDisabled={busy != null} onClick={() => runRelease(v.name)}>
                      {v.released ? `${v.name} (released)` : v.name}
                    </Button>
                  ))}
                </Inline>
              )}
              {busy === 'release' && (
                <Inline space="space.100" alignBlock="center">
                  <Spinner size="small" />
                  <Text>Scoring every item…</Text>
                </Inline>
              )}
              {release && busy !== 'release' && <ReleaseResult release={release} />}
            </Stack>
          </Box>
        </TabPanel>

        <TabPanel>
          <Box paddingBlock="space.200">
            <Stack space="space.200">
              <Inline space="space.100" alignBlock="end" shouldWrap>
                <Stack space="space.050">
                  <Label labelFor="issue-key">Jira issue key</Label>
                  <Textfield
                    id="issue-key"
                    value={issueKey}
                    onChange={(e) => setIssueKey(e.target.value.toUpperCase())}
                    placeholder="e.g. KAN-1"
                  />
                </Stack>
                <Button appearance="primary" isDisabled={busy != null || !issueKey.trim()} onClick={() => runIssue()}>
                  {busy === 'issue' ? 'Checking…' : 'Check issue'}
                </Button>
              </Inline>
              {samples.length > 0 && (
                <Inline space="space.075" alignBlock="center" shouldWrap>
                  <Text>Recent:</Text>
                  {samples.map((s) => (
                    <Button key={s.key} appearance="subtle" isDisabled={busy != null} onClick={() => runIssue(s.key)}>
                      {s.key}
                    </Button>
                  ))}
                </Inline>
              )}
              {result && <IssueResult result={result} />}
            </Stack>
          </Box>
        </TabPanel>

        <TabPanel>
          <Box paddingBlock="space.200">
            <Stack space="space.150">
              {statusData?.isAdmin === false && (
                <SectionMessage appearance="information" title="Read only">
                  <Text>Only Jira administrators can change the release policy.</Text>
                </SectionMessage>
              )}
              <PolicyToggle id="p-runbook" label="Require a Confluence rollback runbook (-15 if missing, -10 if unmatched)" checked={policy.requireRunbook} disabled={policyLocked} onToggle={() => togglePolicy('requireRunbook')} />
              <PolicyToggle id="p-security" label="Hard-block releases with unresolved security/CVE blockers" checked={policy.hardBlockSecurity} disabled={policyLocked} onToggle={() => togglePolicy('hardBlockSecurity')} />
              <PolicyToggle id="p-owner" label="Require a release owner (-10 if unassigned)" checked={policy.requireAssignee} disabled={policyLocked} onToggle={() => togglePolicy('requireAssignee')} />
              <PolicyToggle id="p-dev" label="Score Teamwork Graph PRs and deployments (up to -30)" checked={policy.checkDevActivity} disabled={policyLocked} onToggle={() => togglePolicy('checkDevActivity')} />
              <PolicyToggle id="p-auto" label="Automatic check: comment when an issue moves to Ready/Review/Deploy/Done while not READY" checked={policy.autoCheckOnTransition} disabled={policyLocked} onToggle={() => togglePolicy('autoCheckOnTransition')} />
              <PolicyToggle id="p-strict" label="Strict workflow gate: the ShipGuard Release Gate also blocks CAUTION" checked={policy.gateBlockOnCaution} disabled={policyLocked} onToggle={() => togglePolicy('gateBlockOnCaution')} />
              <Inline space="space.100" alignBlock="end">
                <Stack space="space.050">
                  <Label labelFor="p-min">Minimum READY score (0–100)</Label>
                  <Textfield
                    id="p-min"
                    value={policy.minReadyScore}
                    isDisabled={policyLocked}
                    onChange={(e) => {
                      setPolicySaved(false);
                      setPolicy((p) => ({ ...p, minReadyScore: e.target.value }));
                    }}
                  />
                </Stack>
                <Button appearance="primary" isDisabled={policyLocked || busy != null} onClick={savePolicy}>
                  {busy === 'policy' ? 'Saving…' : 'Save policy'}
                </Button>
              </Inline>
              {policySaved && (
                <SectionMessage appearance="confirmation" title="Policy saved">
                  <Text>The new rules apply to the issue panel, release checks, the workflow gate, the automatic check and all agents.</Text>
                </SectionMessage>
              )}
            </Stack>
          </Box>
        </TabPanel>

        <TabPanel>
          <Box paddingBlock="space.200">
            <Stack space="space.200">
              <Inline space="space.200" shouldWrap>
                {AGENTS.map((a) => (
                  <Box key={a.name} xcss={xcss({ minWidth: '280px', flexGrow: 1, flexBasis: '0' })}>
                    <Card>
                      <Stack space="space.100">
                        <Inline space="space.100" alignBlock="center">
                          <Badge appearance="primary">Rovo agent</Badge>
                          <Heading as="h4">{a.name}</Heading>
                        </Inline>
                        <Text>{a.text}</Text>
                        <Text>
                          <Strong>Try:</Strong> {a.ask}
                        </Text>
                      </Stack>
                    </Card>
                  </Box>
                ))}
              </Inline>
              <Stack space="space.100">
                <Heading as="h4">{`MCP server: ${tools.length} tools`}</Heading>
                <Text>
                  Shared by both agents, the reusable pre-deploy-check skill, and any MCP client (Rovo
                  Studio → Tools → Connected apps → shipguard-mcp, or an IDE agent).
                </Text>
                {tools.map((tool) => (
                  <Inline key={tool.key} space="space.100" alignBlock="start">
                    <Badge appearance="added">MCP</Badge>
                    <Text>
                      <Strong>{tool.name}</Strong> ({tool.key}) — {tool.description}
                    </Text>
                  </Inline>
                ))}
              </Stack>
            </Stack>
          </Box>
        </TabPanel>
      </Tabs>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
