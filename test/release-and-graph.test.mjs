import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_POLICY,
  aggregateReleaseReadiness,
  assessDevSignals,
  computeReadinessScore,
  decideTransitionGate,
} from '../src/scoring-core.js';

const FOUND_RUNBOOK = { status: 'found', pages: [{ title: 'Payment Rollback Runbook' }], note: 'OK' };

test('assessDevSignals returns empty status when nothing is linked', () => {
  const res = assessDevSignals({ pullRequests: [], deployments: [] });
  assert.equal(res.status, 'empty');
  assert.equal(res.penalty, 0);
});

test('assessDevSignals penalises unapproved open PRs, self-approval and failed deploys', () => {
  const res = assessDevSignals({
    pullRequests: [
      { displayId: '#12', title: 'Add payment retries', status: 'OPEN', author: { id: 'a1' }, reviewers: [] },
      {
        displayId: '#13',
        title: 'Hotfix',
        status: 'MERGED',
        author: { id: 'a2' },
        reviewers: [{ approvalStatus: 'APPROVED', user: { id: 'a2' } }],
      },
      {
        displayId: '#14',
        title: 'Reviewed change',
        status: 'OPEN',
        author: { id: 'a3' },
        reviewers: [{ approvalStatus: 'APPROVED', user: { id: 'r9' } }],
      },
    ],
    deployments: [
      { state: 'SUCCESSFUL', lastUpdatedAt: '2026-12-01T10:00:00Z', environment: { displayName: 'prod', type: 'PRODUCTION' } },
      { state: 'FAILED', lastUpdatedAt: '2026-12-02T10:00:00Z', environment: { displayName: 'prod', type: 'PRODUCTION' } },
      { state: 'FAILED', lastUpdatedAt: '2026-12-02T09:00:00Z', environment: { displayName: 'staging', type: 'STAGING' } },
    ],
  });
  assert.equal(res.status, 'connected');
  // -10 unapproved #12, -10 self-approved #13, -15 failed latest deploy, -5 no successful staging = 40 → capped 30
  assert.equal(res.penalty, 30);
  assert.equal(res.pullRequests.find((p) => p.id === '#13').selfApprovedOnly, true);
  assert.equal(res.pullRequests.find((p) => p.id === '#14').approvals, 1);
  assert.equal(res.deployments.length, 2);
  assert.equal(res.deployments.find((d) => d.environment === 'prod').state, 'FAILED');
});

test('assessDevSignals uses latest deployment per environment (recovered deploy passes)', () => {
  const res = assessDevSignals({
    pullRequests: [],
    deployments: [
      { state: 'FAILED', lastUpdatedAt: '2026-12-01T10:00:00Z', environment: { displayName: 'staging', type: 'STAGING' } },
      { state: 'SUCCESSFUL', lastUpdatedAt: '2026-12-03T10:00:00Z', environment: { displayName: 'staging', type: 'STAGING' } },
    ],
  });
  assert.equal(res.penalty, 0);
  assert.equal(res.findings.length, 0);
});

test('computeReadinessScore applies Teamwork Graph penalty and respects the policy toggle', () => {
  const devSignals = { status: 'connected', penalty: 25, detail: 'Latest deployment to prod is failed.' };
  const withDev = computeReadinessScore({
    blockers: [],
    subtasks: [],
    assigneeName: 'Rahul',
    runbooks: FOUND_RUNBOOK,
    policy: DEFAULT_POLICY,
    devSignals,
  });
  assert.equal(withDev.score, 75);
  assert.equal(withDev.verdict, 'CAUTION');
  assert.equal(withDev.gates.find((g) => g.id === 'devActivity').passed, false);

  const disabled = computeReadinessScore({
    blockers: [],
    subtasks: [],
    assigneeName: 'Rahul',
    runbooks: FOUND_RUNBOOK,
    policy: { ...DEFAULT_POLICY, checkDevActivity: false },
    devSignals,
  });
  assert.equal(disabled.score, 100);
  assert.equal(disabled.gates.some((g) => g.id === 'devActivity'), false);

  const notLinked = computeReadinessScore({
    blockers: [],
    subtasks: [],
    assigneeName: 'Rahul',
    runbooks: FOUND_RUNBOOK,
    policy: DEFAULT_POLICY,
    devSignals: { status: 'empty', penalty: 0, note: 'nothing linked' },
  });
  assert.equal(notLinked.score, 100);
  assert.equal(notLinked.gates.find((g) => g.id === 'devActivity').passed, true);
});

test('assessDevSignals penalises unapproved merged PRs and ignores abandoned PRs', () => {
  const res = assessDevSignals({
    pullRequests: [
      { displayId: '#20', title: 'Force-merged change', status: 'MERGED', author: { id: 'a1' }, reviewers: [] },
      { displayId: '#21', title: 'Abandoned spike', status: 'DECLINED', author: { id: 'a1' }, reviewers: [] },
      { displayId: '#22', title: 'Closed PR', status: 'CLOSED', author: { id: 'a1' }, reviewers: [] },
      {
        displayId: '#23',
        title: 'Self-approved by name',
        status: 'MERGED',
        author: { name: 'Alice' },
        reviewers: [{ approvalStatus: 'APPROVED', user: { name: 'alice' } }],
      },
    ],
    deployments: [],
  });
  assert.equal(res.status, 'connected');
  assert.equal(res.pullRequests.length, 2);
  assert.equal(res.penalty, 20);
  assert.ok(res.findings.some((f) => /#20.*merged without independent approval/i.test(f)));
  assert.ok(res.findings.some((f) => /#23.*approved only by its author/i.test(f)));
});

test('assessDevSignals does not let IN_PROGRESS deploy mask a prior FAILED deploy', () => {
  const res = assessDevSignals({
    pullRequests: [],
    deployments: [
      { state: 'FAILED', lastUpdatedAt: '2026-12-01T10:00:00Z', environment: { displayName: 'prod', type: 'PRODUCTION' } },
      { state: 'IN_PROGRESS', lastUpdatedAt: '2026-12-03T10:00:00Z', environment: { displayName: 'prod', type: 'PRODUCTION' } },
    ],
  });
  assert.equal(res.penalty, 15);
  assert.equal(res.deployments.find((d) => d.environment === 'prod').state, 'FAILED');
});

test('computeReadinessScore excludes [ShipGuard] remediation subtasks from penalty', () => {
  const res = computeReadinessScore({
    blockers: [],
    subtasks: [
      { fields: { summary: '[ShipGuard] Missing Confluence rollback/runbook', status: { statusCategory: { key: 'new' } } } },
    ],
    assigneeName: 'Rahul',
    runbooks: FOUND_RUNBOOK,
    policy: DEFAULT_POLICY,
  });
  assert.equal(res.score, 100);
  assert.equal(res.gates.find((g) => g.id === 'subtasks').passed, true);
  assert.equal(res.openSubtaskCount, 0);
});

test('aggregateReleaseReadiness takes the worst verdict and ranks shared blockers', () => {
  const blockerSec = { key: 'SEC-1', summary: 'Patch CVE-2026-1', status: 'Open', isSecurity: true };
  const blockerDb = { key: 'DB-2', summary: 'DB migration', status: 'Open', isSecurity: false };
  const roll = aggregateReleaseReadiness(
    [
      { issueKey: 'SHIP-1', summary: 'A', verdict: 'READY', score: 100, blockers: [], gates: [] },
      {
        issueKey: 'SHIP-2',
        summary: 'B',
        verdict: 'BLOCKED',
        score: 20,
        securityRiskCount: 1,
        blockers: [blockerSec, blockerDb],
        gates: [{ label: 'Open blocking issues', passed: false }],
      },
      {
        issueKey: 'SHIP-3',
        summary: 'C',
        verdict: 'CAUTION',
        score: 65,
        blockers: [blockerDb],
        gates: [{ label: 'Open blocking issues', passed: false }],
      },
      { issueKey: 'SHIP-4', error: 'forbidden' },
    ],
    { versionName: 'v1.2', projectKey: 'SHIP' }
  );
  assert.equal(roll.verdict, 'BLOCKED');
  assert.equal(roll.score, 20);
  assert.equal(roll.averageScore, 62);
  assert.deepEqual(roll.counts, { READY: 1, CAUTION: 1, BLOCKED: 1 });
  assert.equal(roll.issueCount, 3);
  assert.equal(roll.securityRiskCount, 1);
  assert.equal(roll.blockingIssues[0].issueKey, 'SHIP-2');
  // Security blocker ranks first even though DB-2 blocks more issues
  assert.equal(roll.uniqueBlockers[0].key, 'SEC-1');
  assert.deepEqual(roll.uniqueBlockers[1].blocks, ['SHIP-2', 'SHIP-3']);
  assert.equal(roll.failedIssues.length, 1);
  assert.match(roll.headline, /v1\.2 is BLOCKED/);
});

test('aggregateReleaseReadiness downgrades an all-READY release with unevaluable issues', () => {
  const roll = aggregateReleaseReadiness([
    { issueKey: 'SHIP-1', verdict: 'READY', score: 95, blockers: [], gates: [] },
    { issueKey: 'SHIP-9', error: 'not found' },
  ]);
  assert.equal(roll.verdict, 'CAUTION');
});

test('aggregateReleaseReadiness deduplicates shared security blockers', () => {
  const sharedSec = { key: 'SEC-9', summary: 'Fix CVE-2026-9', status: 'Open', isSecurity: true };
  const roll = aggregateReleaseReadiness([
    { issueKey: 'SHIP-1', verdict: 'BLOCKED', score: 20, securityRiskCount: 1, blockers: [sharedSec], gates: [] },
    { issueKey: 'SHIP-2', verdict: 'BLOCKED', score: 25, securityRiskCount: 1, blockers: [sharedSec], gates: [] },
  ]);
  assert.equal(roll.securityRiskCount, 1);
  assert.deepEqual(roll.uniqueBlockers[0].blocks, ['SHIP-1', 'SHIP-2']);
});

test('aggregateReleaseReadiness downgrades truncated all-READY release to CAUTION', () => {
  const roll = aggregateReleaseReadiness(
    [{ issueKey: 'SHIP-1', verdict: 'READY', score: 95, blockers: [], gates: [] }],
    { versionName: 'v1.2', truncated: true }
  );
  assert.equal(roll.verdict, 'CAUTION');
  assert.match(roll.headline, /truncated/i);
});

test('aggregateReleaseReadiness handles an empty version', () => {
  const roll = aggregateReleaseReadiness([], { versionName: 'v9' });
  assert.equal(roll.issueCount, 0);
  assert.equal(roll.verdict, 'CAUTION');
  assert.equal(roll.score, 0);
  assert.match(roll.headline, /No issues found/);
});

test('decideTransitionGate blocks BLOCKED, allows READY, and is configurable for CAUTION', () => {
  const blocked = decideTransitionGate({
    issueKey: 'SHIP-1',
    verdict: 'BLOCKED',
    score: 30,
    blockers: [{ key: 'SEC-1' }],
    gates: [{ label: 'Open blocking issues', passed: false }, { label: 'Subtasks complete', passed: true }],
  });
  assert.equal(blocked.result, false);
  assert.match(blocked.errorMessage, /SEC-1/);
  assert.match(blocked.errorMessage, /Open blocking issues/);
  assert.doesNotMatch(blocked.errorMessage, /Subtasks complete/);

  const caution = { issueKey: 'SHIP-2', verdict: 'CAUTION', score: 70, blockers: [], gates: [] };
  assert.equal(decideTransitionGate(caution).result, true);
  assert.equal(decideTransitionGate(caution, { blockOnCaution: true }).result, false);
  assert.equal(decideTransitionGate({ issueKey: 'SHIP-3', verdict: 'READY', score: 100 }).result, true);
  assert.equal(decideTransitionGate(null).result, true);
});
