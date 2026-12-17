import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Badge,
  Box,
  Button,
  Heading,
  Inline,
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

const App = () => {
  const [readiness, setReadiness] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [commenting, setCommenting] = useState(false);
  const [commentBanner, setCommentBanner] = useState(null);

  const loadReadiness = async () => {
    try {
      setError(null);
      const data = await invoke('getReadiness');
      setReadiness(data);
    } catch (err) {
      setError(err?.message || 'Failed to evaluate readiness');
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
      const res = await invoke('recordCheck', {
        decision: readiness.verdict,
        notes: `Score ${readiness.score}/100 recorded from Jira Issue Panel`,
      });
      setReadiness((prev) => ({
        ...prev,
        auditTrail: res.auditTrail,
      }));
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
      setCommentBanner(null);
      const res = await invoke('postComment');
      setReadiness((prev) => ({
        ...prev,
        auditTrail: res.auditTrail,
      }));
      setCommentBanner(
        `Posted ShipGuard report comment (#${res.commentId}) to ${res.issueKey}.`
      );
    } catch (err) {
      setError(err?.message || 'Failed to post Jira comment');
    } finally {
      setCommenting(false);
    }
  };

  if (error) {
    return (
      <SectionMessage appearance="error" title="ShipGuard Evaluation Error">
        <Text>{error}</Text>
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
          <Button appearance="subtle" onClick={loadReadiness}>
            Refresh
          </Button>
          <Button appearance="primary" isDisabled={saving} onClick={handleRecordCheck}>
            {saving ? 'Recording...' : 'Record Pre-Deploy Check'}
          </Button>
          <Button appearance="default" isDisabled={commenting} onClick={handlePostComment}>
            {commenting ? 'Posting...' : 'Post Jira Comment'}
          </Button>
        </Inline>
      </Stack>

      {commentBanner && (
        <SectionMessage appearance="confirmation" title="Comment Posted">
          <Text>{commentBanner}</Text>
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
          <Stack space="space.050">
            {readiness.blockers.map((b) => (
              <Text key={b.key}>
                <Strong>{b.key}</Strong> ({b.status}) — {b.summary}
                {b.isSecurity ? ' [SECURITY/CVE]' : ''}
              </Text>
            ))}
          </Stack>
        </SectionMessage>
      )}

      {readiness.runbooks.length > 0 && (
        <Stack space="space.050">
          <Heading as="h4">Confluence Runbooks</Heading>
          {readiness.runbooks.map((rb) => (
            <Inline key={rb.id} space="space.100" alignBlock="center">
              <Badge appearance="added">DOC</Badge>
              <Text>{rb.title}</Text>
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
            readiness.auditTrail.slice(0, 5).map((entry, idx) => (
              <Text key={`${entry.timestamp}-${idx}`}>
                [{entry.timestamp}] <Strong>{entry.actor}</Strong> — {entry.verdict} ({entry.score}/100): {entry.notes}
              </Text>
            ))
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
