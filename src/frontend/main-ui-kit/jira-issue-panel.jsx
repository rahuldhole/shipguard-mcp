import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Badge,
  Box,
  Button,
  EmptyState,
  Heading,
  Inline,
  LineChart,
  Link,
  Lozenge,
  ProgressBar,
  SectionMessage,
  Spinner,
  Stack,
  Strong,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const VERDICT_APPEARANCE = {
  READY: 'success',
  CAUTION: 'moved',
  BLOCKED: 'removed',
};

function formatTimestamp(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return `${d.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

function shortTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return `${d.toISOString().slice(5, 10)} ${d.toISOString().slice(11, 16)}`;
}

function TrendLozenge({ trend }) {
  if (!trend || trend.previousScore == null || trend.delta === 0) return null;
  const up = trend.delta > 0;
  return (
    <Lozenge appearance={up ? 'success' : 'removed'}>
      {`${up ? '▲' : '▼'} ${Math.abs(trend.delta)} since ${trend.previousVerdict} ${trend.previousScore}`}
    </Lozenge>
  );
}

function GatesTab({ readiness }) {
  return (
    <Stack space="space.150">
      <Stack space="space.075">
        {readiness.gates.map((gate) => (
          <Inline key={gate.id} space="space.100" alignBlock="start">
            <Lozenge appearance={gate.passed ? 'success' : 'removed'}>
              {gate.passed ? 'PASS' : 'FAIL'}
            </Lozenge>
            <Text>
              <Strong>{gate.label}:</Strong> {gate.detail}
            </Text>
          </Inline>
        ))}
      </Stack>

      {readiness.blockers.length > 0 && (
        <SectionMessage appearance="warning" title="Unresolved blockers">
          <Stack space="space.075">
            {readiness.blockers.map((b) => (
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

      {readiness.runbooks.length > 0 && (
        <Stack space="space.050">
          <Heading as="h5">Confluence runbooks</Heading>
          {readiness.runbooks.map((rb) => (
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
  );
}

function PathTab({ path }) {
  if (!path) return <Text>No plan available.</Text>;
  if (path.currentVerdict === 'READY') {
    return (
      <EmptyState
        header="Nothing stands between this and production"
        description="Every gate passes under your current policy. Record a pre-deploy check to leave an audit trail."
      />
    );
  }
  return (
    <Stack space="space.200">
      <Stack space="space.100">
        <Heading as="h5">
          {path.reachable ? `Shortest path to READY (${path.plan.length} step${path.plan.length === 1 ? '' : 's'})` : 'Best achievable outcome'}
        </Heading>
        {path.plan.map((step, idx) => (
          <Inline key={step.id} space="space.100" alignBlock="center">
            <Badge appearance="primary">{idx + 1}</Badge>
            <Text>{step.title}</Text>
            <Text>→</Text>
            <Lozenge appearance={VERDICT_APPEARANCE[step.verdictAfter] || 'default'}>
              {`${step.verdictAfter} ${step.scoreAfter}`}
            </Lozenge>
          </Inline>
        ))}
      </Stack>
      <Stack space="space.075">
        <Heading as="h5">Every fix, ranked by impact</Heading>
        {path.actions.map((a) => (
          <Inline key={a.id} space="space.100" alignBlock="start">
            <Badge appearance={a.points > 0 ? 'added' : 'default'}>{`+${a.points}`}</Badge>
            <Stack space="space.0">
              <Text>
                <Strong>{a.title}</Strong>
              </Text>
              {a.detail ? <Text>{a.detail}</Text> : null}
            </Stack>
          </Inline>
        ))}
      </Stack>
    </Stack>
  );
}

function CodeTab({ dev }) {
  if (!dev || dev.status !== 'connected') {
    return (
      <EmptyState
        header="No pull requests or deployments linked"
        description={
          dev?.note ||
          'Connect GitHub, Bitbucket or GitLab in the project’s Development tab and put the issue key in a branch or PR title. ShipGuard reads them from Teamwork Graph.'
        }
      />
    );
  }
  return (
    <Stack space="space.100">
      {dev.findings.length > 0 && (
        <SectionMessage appearance="warning" title="Code & deployment risk">
          <Text>{dev.findings.join(' ')}</Text>
        </SectionMessage>
      )}
      {dev.pullRequests.map((pr) => (
        <Inline key={`pr-${pr.id}`} space="space.100" alignBlock="center">
          <Lozenge
            appearance={
              pr.selfApprovedOnly ||
              (pr.approvals === 0 && ['OPEN', 'DRAFT', 'MERGED'].includes(pr.status))
                ? 'removed'
                : 'success'
            }
          >
            {`PR ${pr.status}`}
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
      {dev.deployments.map((d) => (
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
                {d.environment}
              </Link>
            ) : (
              <Strong>{d.environment}</Strong>
            )}
            {d.lastUpdatedAt ? ` · ${formatTimestamp(d.lastUpdatedAt)}` : ''}
          </Text>
        </Inline>
      ))}
    </Stack>
  );
}

function HistoryTab({ readiness }) {
  const history = Array.isArray(readiness.history) ? readiness.history : [];
  const chartData = history.map((h) => ({ time: shortTime(h.t), score: h.score, series: 'Score' }));
  return (
    <Stack space="space.200">
      {chartData.length >= 2 ? (
        <LineChart
          data={chartData}
          xAccessor="time"
          yAccessor="score"
          colorAccessor="series"
          height={220}
          title="Readiness score over time"
          subtitle={readiness.trend?.text || ''}
          hideMenu
        />
      ) : (
        <Text>
          The score chart appears after the score changes. ShipGuard stores a point whenever the
          verdict or score moves (from the panel, agents, release checks or the automatic check).
        </Text>
      )}
      <Stack space="space.050">
        <Heading as="h5">Pre-deploy audit trail ({readiness.auditTrail.length})</Heading>
        {readiness.auditTrail.length === 0 ? (
          <Text>No checks recorded yet. Click "Record check" or let an agent record one.</Text>
        ) : (
          readiness.auditTrail.slice(0, 8).map((entry, idx) => (
            <Text key={`${entry.timestamp}-${idx}`}>
              [{formatTimestamp(entry.timestamp)}] <Strong>{entry.actor}</Strong> —{' '}
              {entry.decision || entry.verdict} ({entry.score}/100): {entry.notes}
            </Text>
          ))
        )}
      </Stack>
    </Stack>
  );
}

const App = () => {
  const [readiness, setReadiness] = useState(null);
  const [error, setError] = useState(null);
  const [busyAction, setBusyAction] = useState('load');
  const [banner, setBanner] = useState(null);

  const run = async (action, fn) => {
    try {
      setBusyAction(action);
      setError(null);
      setBanner(null);
      await fn();
    } catch (err) {
      setError(err?.message || 'Something went wrong');
    } finally {
      setBusyAction(null);
    }
  };

  const loadReadiness = () =>
    run('load', async () => {
      setReadiness(await invoke('getReadiness'));
    });

  useEffect(() => {
    loadReadiness();
  }, []);

  const handleRecordCheck = () =>
    run('record', async () => {
      const res = await invoke('recordCheck', {
        decision: readiness.verdict,
        notes: `Score ${readiness.score}/100 recorded from Jira issue panel`,
      });
      setReadiness((prev) => ({ ...prev, auditTrail: res.auditTrail }));
      setBanner({
        appearance: 'confirmation',
        title: 'Pre-deploy check recorded',
        text: `Saved ${res.recorded.decision} (${res.recorded.score}/100) to the audit trail.`,
      });
    });

  const handlePostComment = () =>
    run('comment', async () => {
      const res = await invoke('postComment');
      setReadiness((prev) => ({ ...prev, auditTrail: res.auditTrail }));
      setBanner({
        appearance: 'confirmation',
        title: 'Report posted',
        text: `Posted the ShipGuard report with the path to READY as comment #${res.commentId}.`,
      });
    });

  const handleRemediation = () =>
    run('fix', async () => {
      const res = await invoke('createRemediation');
      const created = Array.isArray(res.created) ? res.created : [];
      const failed = Array.isArray(res.failed) ? res.failed : [];
      setBanner({
        appearance: created.length > 0 ? 'confirmation' : failed.length > 0 ? 'warning' : 'information',
        title:
          created.length > 0 ? 'Fix tasks created' : failed.length > 0 ? 'Could not create tasks' : 'No new tasks',
        text: `${res.message}${created.length ? ` ${created.map((c) => c.key).join(', ')}` : ''}${
          failed.length ? ` Failed: ${failed.join('; ')}` : ''
        }`,
      });
      setReadiness(await invoke('getReadiness'));
    });

  if (!readiness && error) {
    return (
      <SectionMessage appearance="error" title="ShipGuard could not evaluate this issue">
        <Stack space="space.100">
          <Text>{error}</Text>
          <Box>
            <Button appearance="primary" isDisabled={busyAction != null} onClick={loadReadiness}>
              Retry
            </Button>
          </Box>
        </Stack>
      </SectionMessage>
    );
  }

  if (!readiness) {
    return (
      <Inline space="space.100" alignBlock="center">
        <Spinner size="small" />
        <Text>Checking Jira, Confluence and Teamwork Graph…</Text>
      </Inline>
    );
  }

  const busy = busyAction != null;
  const path = readiness.pathToReady;
  const nextMove = path && path.currentVerdict !== 'READY' ? path.actions[0] : null;
  const hasFailingGates = readiness.gates.some((g) => !g.passed && g.id !== 'subtasks');
  const failingCount = readiness.gates.filter((g) => !g.passed).length;
  const devCount =
    readiness.devActivity?.status === 'connected'
      ? readiness.devActivity.pullRequests.length + readiness.devActivity.deployments.length
      : 0;

  return (
    <Stack space="space.200">
      <Stack space="space.100">
        <Inline space="space.150" alignBlock="center" spread="space-between">
          <Inline space="space.100" alignBlock="center">
            <Lozenge appearance={VERDICT_APPEARANCE[readiness.verdict] || 'default'} isBold>
              {readiness.verdict}
            </Lozenge>
            <Heading as="h3">{`${readiness.score}/100 ship confidence`}</Heading>
          </Inline>
          <TrendLozenge trend={readiness.trend} />
        </Inline>
        <ProgressBar
          value={Math.max(0, Math.min(1, readiness.score / 100))}
          appearance={readiness.verdict === 'READY' ? 'success' : 'default'}
          ariaLabel={`Ship confidence ${readiness.score} out of 100`}
        />
        {nextMove && (
          <Text>
            <Strong>Next best move:</Strong> {nextMove.title} (+{nextMove.points} pts){' '}
            {path.reachable ? `· ${path.plan.length} step(s) to READY` : ''}
          </Text>
        )}
      </Stack>

      <Inline space="space.100" shouldWrap>
        <Button appearance="subtle" isDisabled={busy} onClick={loadReadiness}>
          {busyAction === 'load' ? 'Refreshing…' : 'Refresh'}
        </Button>
        <Button appearance="primary" isDisabled={busy} onClick={handleRecordCheck}>
          {busyAction === 'record' ? 'Recording…' : 'Record check'}
        </Button>
        <Button appearance="default" isDisabled={busy} onClick={handlePostComment}>
          {busyAction === 'comment' ? 'Posting…' : 'Post report'}
        </Button>
        {hasFailingGates && (
          <Button appearance="warning" isDisabled={busy} onClick={handleRemediation}>
            {busyAction === 'fix' ? 'Creating…' : 'Create fix tasks'}
          </Button>
        )}
      </Inline>

      {error && (
        <SectionMessage appearance="error" title="ShipGuard error">
          <Text>{error}</Text>
        </SectionMessage>
      )}
      {banner && (
        <SectionMessage appearance={banner.appearance} title={banner.title}>
          <Text>{banner.text}</Text>
        </SectionMessage>
      )}

      <Tabs id="shipguard-panel-tabs">
        <TabList>
          <Tab>{failingCount > 0 ? `Gates (${failingCount} failing)` : 'Gates'}</Tab>
          <Tab>Path to READY</Tab>
          <Tab>{devCount > 0 ? `Code & deploys (${devCount})` : 'Code & deploys'}</Tab>
          <Tab>History</Tab>
        </TabList>
        <TabPanel>
          <Box paddingBlock="space.150">
            <GatesTab readiness={readiness} />
          </Box>
        </TabPanel>
        <TabPanel>
          <Box paddingBlock="space.150">
            <PathTab path={path} />
          </Box>
        </TabPanel>
        <TabPanel>
          <Box paddingBlock="space.150">
            <CodeTab dev={readiness.devActivity} />
          </Box>
        </TabPanel>
        <TabPanel>
          <Box paddingBlock="space.150">
            <HistoryTab readiness={readiness} />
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
