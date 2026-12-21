import test from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeHtml,
  formatAlert,
  formatRadar,
  formatReadiness,
  isChatAllowed,
  parseTelegramCommand,
} from '../src/telegram-format.js';

test('parseTelegramCommand understands commands, bot mentions and bare issue keys', () => {
  assert.deepEqual(parseTelegramCommand('/check kan-12'), { command: 'check', issueKey: 'KAN-12' });
  assert.deepEqual(parseTelegramCommand('/plan@ShipGuardBot SHIP-1'), { command: 'plan', issueKey: 'SHIP-1' });
  assert.deepEqual(parseTelegramCommand('/radar kan v2.0 demo'), { command: 'radar', projectKey: 'KAN', versionName: 'v2.0 demo' });
  assert.deepEqual(parseTelegramCommand('/radar KAN'), { command: 'radar', projectKey: 'KAN', versionName: '' });
  assert.deepEqual(parseTelegramCommand('is KAN-3 ok to ship?'), { command: 'check', issueKey: 'KAN-3' });
  assert.equal(parseTelegramCommand('/start').command, 'help');
  assert.equal(parseTelegramCommand('hello').command, 'help');
  assert.equal(parseTelegramCommand('/check').command, 'error');
  assert.equal(parseTelegramCommand('/deploy KAN-1').command, 'error');
});

test('isChatAllowed requires an explicit allow-list entry', () => {
  assert.equal(isChatAllowed(123, '123, 456'), true);
  assert.equal(isChatAllowed('-100987', '-100987'), true);
  assert.equal(isChatAllowed(789, '123,456'), false);
  assert.equal(isChatAllowed(123, ''), false);
});

test('formatters escape Jira text and include verdict, gates and plan', () => {
  assert.equal(escapeHtml('<b>&'), '&lt;b&gt;&amp;');
  const r = {
    issueKey: 'KAN-1',
    issueUrl: 'https://x.atlassian.net/browse/KAN-1',
    summary: 'Release <checkout>',
    verdict: 'BLOCKED',
    score: 10,
    trend: { previousScore: 90, delta: -80, text: 'Down 80 pts since READY (90).' },
    gates: [
      { label: 'Open blocking issues', detail: 'KAN-2', passed: false },
      { label: 'Owner', detail: 'ok', passed: true },
    ],
    pathToReady: {
      reachable: true,
      plan: [{ title: 'Resolve KAN-2', verdictAfter: 'CAUTION', scoreAfter: 55 }],
      actions: [{ title: 'Resolve KAN-2', points: 45 }],
    },
  };
  const text = formatReadiness(r);
  assert.match(text, /🔴 <b>BLOCKED 10\/100<\/b>/);
  assert.match(text, /Release &lt;checkout&gt;/);
  assert.match(text, /Path to READY/);
  assert.doesNotMatch(text, /Owner/);
  assert.match(formatReadiness(r, { showPlanOnly: true }), /\+45 · Resolve KAN-2/);
  assert.match(formatAlert(r, 'Ready for Deploy'), /ShipGuard alert/);

  const radar = formatRadar({
    verdict: 'CAUTION',
    versionName: 'All open work in KAN',
    headline: 'x',
    counts: { BLOCKED: 0, CAUTION: 1, READY: 2 },
    securityRiskCount: 1,
    uniqueBlockers: [{ key: 'KAN-2', isSecurity: true, blocks: ['KAN-1'] }],
    issues: [{ issueKey: 'KAN-1', verdict: 'CAUTION', score: 60, nextStep: 'Resolve KAN-2' }],
    regressions: ['KAN-1'],
  });
  assert.match(radar, /🟡 <b>CAUTION<\/b>/);
  assert.match(radar, /KAN-2 🛡 — blocks KAN-1/);
  assert.match(radar, /Regressed: KAN-1/);
});
