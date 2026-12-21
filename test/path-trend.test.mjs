import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_POLICY,
  appendScoreHistory,
  computePathToReady,
  shouldAutoCheck,
  summarizeTrend,
} from '../src/scoring-core.js';

const FOUND = { status: 'found', pages: [{ title: 'Payments Rollback Runbook' }], note: 'OK' };

test('computePathToReady ranks fixes by points and finds the shortest plan to READY', () => {
  const path = computePathToReady({
    blockers: [
      { key: 'SEC-1', summary: 'Patch CVE', isSecurity: true },
      { key: 'DB-2', summary: 'Migration', isSecurity: false },
    ],
    subtasks: [],
    assigneeName: null,
    runbooks: FOUND,
    policy: DEFAULT_POLICY,
  });
  // 100 - 45 - 35 - 10 = 10
  assert.equal(path.currentScore, 10);
  assert.equal(path.currentVerdict, 'BLOCKED');
  assert.equal(path.actions[0].target, 'SEC-1');
  assert.equal(path.actions[0].points, 45);
  assert.equal(path.reachable, true);
  assert.equal(path.projectedVerdict, 'READY');
  assert.equal(path.plan.length, 2); // 10 → 55 → 90 READY (owner not needed at 90)
  assert.equal(path.plan[path.plan.length - 1].verdictAfter, 'READY');
  assert.equal(path.actions.some((a) => '_apply' in a), false);
});

test('computePathToReady stops as soon as READY is reached', () => {
  const path = computePathToReady({
    blockers: [],
    subtasks: [],
    assigneeName: null,
    runbooks: { status: 'missing', pages: [], note: '' },
    policy: DEFAULT_POLICY,
  });
  // 100 - 10 owner - 15 runbook = 75 CAUTION; fixing the runbook alone → 90 READY
  assert.equal(path.currentVerdict, 'CAUTION');
  assert.equal(path.plan.length, 1);
  assert.equal(path.plan[0].id, 'runbook');
  assert.equal(path.projectedScore, 90);
});

test('computePathToReady reports READY issues as done', () => {
  const path = computePathToReady({ assigneeName: 'Asha', runbooks: FOUND });
  assert.equal(path.currentVerdict, 'READY');
  assert.equal(path.plan.length, 0);
  assert.match(path.summary, /Already READY/);
});

test('appendScoreHistory dedupes unchanged checks and caps length', () => {
  const t0 = Date.parse('2026-12-21T10:00:00Z');
  let h = [];
  ({ history: h } = appendScoreHistory(h, { score: 90, verdict: 'READY' }, { now: t0 }));
  const same = appendScoreHistory(h, { score: 90, verdict: 'READY' }, { now: t0 + 60_000 });
  assert.equal(same.appended, false);
  const changed = appendScoreHistory(h, { score: 45, verdict: 'BLOCKED' }, { now: t0 + 120_000 });
  assert.equal(changed.appended, true);
  assert.equal(changed.history.length, 2);
  const stale = appendScoreHistory(h, { score: 90, verdict: 'READY' }, { now: t0 + 7 * 3600 * 1000 });
  assert.equal(stale.appended, true);

  let big = [];
  for (let i = 0; i < 40; i += 1) {
    ({ history: big } = appendScoreHistory(big, { score: i, verdict: 'CAUTION' }, { now: t0 + i, cap: 30 }));
  }
  assert.equal(big.length, 30);
  assert.equal(big[29].score, 39);
});

test('summarizeTrend flags regressions against the previous distinct score', () => {
  const trend = summarizeTrend([
    { t: '1', score: 90, verdict: 'READY' },
    { t: '2', score: 90, verdict: 'READY' },
    { t: '3', score: 45, verdict: 'BLOCKED' },
  ]);
  assert.equal(trend.delta, -45);
  assert.equal(trend.regression, true);
  assert.equal(trend.direction, 'down');
  assert.match(trend.text, /Down 45 pts since READY \(90\)/);
  assert.equal(summarizeTrend([]).direction, 'none');
});

test('shouldAutoCheck matches release-like destination statuses only', () => {
  assert.equal(shouldAutoCheck([{ field: 'status', fromString: 'In Progress', toString: 'Ready for Deploy' }]).match, true);
  assert.equal(shouldAutoCheck([{ field: 'status', fromString: 'To Do', toString: 'In Progress' }]).match, false);
  assert.equal(shouldAutoCheck([{ field: 'summary', toString: 'Release' }]).match, false);
  assert.equal(shouldAutoCheck([{ field: 'status', toString: 'QA' }], '(qa)').match, true);
  assert.equal(shouldAutoCheck([{ field: 'status', toString: 'Done' }], '([bad').match, true);
});
