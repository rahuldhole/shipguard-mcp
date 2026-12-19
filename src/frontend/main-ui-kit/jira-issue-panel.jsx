import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Badge,
  Box,
  Button,
  Heading,
  Inline,
  Link,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Strong,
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

const App = () => {
  const [readiness, setReadiness] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [commenting, setCommenting] = useState(false);
  const [remediating, setRemediating] = useState(false);
  const [banner, setBanner] = useState(null);

  const loadReadiness = async () => {
    try {
      setRefreshing(true);
      setError(null);
      setBanner(null);
      const data = await invoke('getReadiness');
      setReadiness(data);
    } catch (err) {
      setError(err?.message || 'Failed to evaluate readiness');
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadReadiness();
  }, []);

  const handleRecordCheck = async () => {
    if (!readiness) return;
    try {
      setSaving(true);
      setError(null);
      setBanner(null);
      const res = await invoke('recordCheck', {
        decision: readiness.verdict,
        notes: `Score ${readiness.score}/100 recorded from Jira Issue Panel`,
      });
      setReadiness((prev) => ({
        ...prev,
        auditTrail: res.auditTrail,
      }));
      setBanner({
        appearance: 'confirmation',
        title: 'Pre-Deploy Check Recorded',
        text: `Saved ${res.recorded.decision} (${res.recorded.score}/100) to Forge Storage audit trail.`,
      });
    } catch (err) {
      setError(err?.message || 'Failed to record audit check');
    } finally {
      setSaving(false);
    }
  };

  const handlePostComment = async () => {
    if (!readiness) return;
    try {
      setCommenting(true);
      setError(null);
      setBanner(null);
      const res = await invoke('postComment');
      setReadiness((prev) => ({
        ...prev,
        auditTrail: res.auditTrail,
      }));
      setBanner({
        appearance: 'confirmation',
        title: 'Comment Posted',
        text: `Posted ShipGuard report comment (#${res.commentId}) to ${res.issueKey}.`,
      });
    } catch (err) {
      setError(err?.message || 'Failed to post Jira comment');
    } finally {
      setCommenting(false);
    }
  };

  const handleRemediation = async () => {
    if (!readiness) return;
    try {
      setRemediating(true);
      setError(null);
      setBanner(null);
      const res = await invoke('createRemediation');
      const createdKeys = res.created.map((c) => c.key).join(', ');
      setBanner({
        appearance: res.created.length > 0 ? 'confirmation' : 'information',
        title: res.created.length > 0 ? 'Remediation Tasks Created' : 'No New Tasks',
        text: res.created.length > 0 ? `${res.message} ${createdKeys}` : res.message,
      });
      const refreshed = await invoke('getReadiness');
      setReadiness(refreshed);
    } catch (err) {
      setError(err?.message || 'Failed to create remediation tasks');
    } finally {
      setRemediating(false);
    }
  };

  if (!readiness && error) {
    return (
      <SectionMessage appearance="error" title="ShipGuard Evaluation Error">
        <Stack space="space.100">
          <Text>{error}</Text>
          <Box>
            <Button appearance="primary" isDisabled={refreshing} onClick={loadReadiness}>
              {refreshing ? 'Retrying...' : 'Retry'}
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
        <Text>Evaluating cross-product release readiness...</Text>
      </Inline>
    );
  }

  const verdictAppearance = VERDICT_APPEARANCE[readiness.verdict] || 'default';
  const busy = refreshing || saving || commenting || remediating;
  const hasFailingGates = readiness.gates.some((g) => !g.passed && g.id !== 'subtasks');
  const dev = readiness.devActivity;

  return (
    <Stack space="space.200">
      <Stack space="space.100">
        <Inline space="space.150" alignBlock="center">
          <Heading as="h3">ShipGuard MCP — Ship Confidence</Heading>
          <Lozenge appearance={verdictAppearance} isBold>
            {readiness.verdict} ({readiness.score}/100)
          </Lozenge>
        </Inline>
        <Inline space="space.100">
          <Button appearance="subtle" isDisabled={busy} onClick={loadReadiness}>
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </Button>
          <Button appearance="primary" isDisabled={busy} onClick={handleRecordCheck}>
            {saving ? 'Recording...' : 'Record Pre-Deploy Check'}
          </Button>
          <Button appearance="default" isDisabled={busy} onClick={handlePostComment}>
            {commenting ? 'Posting...' : 'Post Jira Comment'}
          </Button>
          {hasFailingGates && (
            <Button appearance="warning" isDisabled={busy} onClick={handleRemediation}>
              {remediating ? 'Creating...' : 'Create Fix Tasks'}
            </Button>
          )}
        </Inline>
      </Stack>

      {error && (
        <SectionMessage appearance="error" title="ShipGuard Error">
          <Text>{error}</Text>
        </SectionMessage>
      )}

      {banner && (
        <SectionMessage appearance={banner.appearance} title={banner.title}>
          <Text>{banner.text}</Text>
        </SectionMessage>
      )}

      <Stack space="space.075">
        <Heading as="h4">Policy Gates</Heading>
        {readiness.gates.map((gate) => (
          <Inline key={gate.id} space="space.100" alignBlock="center">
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
        <SectionMessage appearance="warning" title="Unresolved Blockers">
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

      {dev && dev.status === 'connected' && (
        <Stack space="space.050">
          <Heading as="h4">Code & Deployments (Teamwork Graph)</Heading>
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
                    <Strong>{d.environment}</Strong>
                  </Link>
                ) : (
                  <Strong>{d.environment}</Strong>
                )}
                {d.lastUpdatedAt ? ` · ${formatTimestamp(d.lastUpdatedAt)}` : ''}
              </Text>
            </Inline>
          ))}
        </Stack>
      )}

      {readiness.runbooks.length > 0 && (
        <Stack space="space.050">
          <Heading as="h4">Confluence Runbooks</Heading>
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

      <Box>
        <Stack space="space.050">
          <Heading as="h4">Pre-Deploy Audit Trail ({readiness.auditTrail.length})</Heading>
          {readiness.auditTrail.length === 0 ? (
            <Text>No checks recorded yet. Click "Record Pre-Deploy Check" or invoke via MCP.</Text>
          ) : (
            readiness.auditTrail.slice(0, 5).map((entry, idx) => {
              const displayDecision = entry.decision || entry.verdict;
              const verdictSuffix =
                entry.decision && entry.verdict && entry.decision !== entry.verdict
                  ? ` [eval: ${entry.verdict}]`
                  : '';
              return (
                <Text key={`${entry.timestamp}-${idx}`}>
                  [{formatTimestamp(entry.timestamp)}] <Strong>{entry.actor}</Strong> —{' '}
                  {displayDecision}
                  {verdictSuffix} ({entry.score}/100): {entry.notes}
                </Text>
              );
            })
          )}
        </Stack>
      </Box>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
