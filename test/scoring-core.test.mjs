import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_POLICY,
  computeReadinessScore,
  extractBlockers,
  rankRunbookPages,
  sanitizeShortText,
} from '../src/scoring-core.js';

test('extractBlockers flags unresolved upstream blockers and skips done or downstream links', () => {
  const links = [
    {
      type: { inward: 'is blocked by', outward: 'blocks' },
      inwardIssue: {
        key: 'SHIP-2',
        fields: {
          summary: 'Fix container CVE',
          status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
        },
      },
    },
    {
      type: { inward: 'is blocked by', outward: 'blocks' },
      outwardIssue: {
        key: 'SHIP-99',
        fields: {
          summary: 'Downstream task blocked by this release',
          status: { name: 'To Do', statusCategory: { key: 'new' } },
        },
      },
    },
    {
      type: { inward: 'is depended on by', outward: 'depends on' },
      inwardIssue: {
        key: 'SHIP-50',
        fields: {
          summary: 'Downstream consumer depending on this release',
          status: { name: 'To Do', statusCategory: { key: 'new' } },
        },
      },
    },
    {
      type: { inward: 'is depended on by', outward: 'depends on' },
      outwardIssue: {
        key: 'SHIP-3',
        fields: {
          summary: 'Database migration prerequisite',
          status: { name: 'Open', statusCategory: { key: 'new' } },
        },
      },
    },
    {
      type: { inward: 'is blocked by', outward: 'blocks' },
      inwardIssue: {
        key: 'SHIP-4',
        fields: {
          summary: 'Already resolved security patch',
          status: { name: 'Done', statusCategory: { key: 'done' } },
        },
      },
    },
    // Duplicate key should only be counted once
    {
      type: { inward: 'requires', outward: 'is required by' },
      inwardIssue: {
        key: 'SHIP-3',
        fields: {
          summary: 'Database migration prerequisite',
          status: { name: 'Open', statusCategory: { key: 'new' } },
        },
      },
    },
  ];

  const blockers = extractBlockers(links, 'https://example.atlassian.net');
  assert.equal(blockers.length, 2);
  assert.equal(blockers[0].key, 'SHIP-2');
  assert.equal(blockers[0].isSecurity, true);
  assert.equal(blockers[0].browseUrl, '/browse/SHIP-2');
  assert.equal(blockers[0].absoluteUrl, 'https://example.atlassian.net/browse/SHIP-2');

  assert.equal(blockers[1].key, 'SHIP-3');
  assert.equal(blockers[1].isSecurity, false);
});

test('extractBlockers avoids false security flags on ordinary UI auth/token copy', () => {
  const links = [
    {
      type: { inward: 'is blocked by', outward: 'blocks' },
      inwardIssue: {
        key: 'UI-10',
        fields: {
          summary: 'Update login UI styling',
          status: { name: 'To Do', statusCategory: { key: 'new' } },
        },
      },
    },
    {
      type: { inward: 'is blocked by', outward: 'blocks' },
      inwardIssue: {
        key: 'SEC-11',
        fields: {
          summary: 'Rotate leaked API secret',
          status: { name: 'To Do', statusCategory: { key: 'new' } },
        },
      },
    },
  ];

  const blockers = extractBlockers(links);
  assert.equal(blockers.length, 2);
  assert.equal(blockers[0].isSecurity, false);
  assert.equal(blockers[1].isSecurity, true);
});

test('rankRunbookPages matches genuine release runbook and rejects unrelated demo pages', () => {
  const confluencePages = [
    {
      id: '100',
      title: 'Incident Response Runbook',
      _links: { webui: '/spaces/OPS/pages/100' },
    },
    {
      id: '101',
      title: 'Payment Service Rollback Runbook',
      _links: { webui: '/spaces/SD/pages/101' },
    },
    {
      id: '102',
      title: 'Rapid Rollback Runbook for the Platform',
      _links: { webui: '/spaces/ENG/pages/102' },
    },
  ];

  const matched = rankRunbookPages(confluencePages, {
    issueSummary: 'Release v1.2 Payment Service',
    issueKey: 'SHIP-1',
    siteOrigin: 'https://example.atlassian.net',
  });
  assert.equal(matched.status, 'found');
  assert.equal(matched.pages.length, 1);
  assert.equal(matched.pages[0].title, 'Payment Service Rollback Runbook');
  assert.equal(matched.pages[0].webUrl, '/wiki/spaces/SD/pages/101');

  // Regression: common English stop-word "the" must not falsely match "for the Platform"
  const stopWordIssue = rankRunbookPages(confluencePages, {
    issueSummary: 'Fix the login bug',
    issueKey: 'SHIP-9',
  });
  assert.equal(stopWordIssue.status, 'unmatched');

  // Regression: 3-letter token "api" must not substring-match "Rapid"
  const shortWordIssue = rankRunbookPages(confluencePages, {
    issueSummary: 'Deploy API gateway',
    issueKey: 'SHIP-10',
  });
  assert.equal(shortWordIssue.status, 'unmatched');
});

test('computeReadinessScore applies penalties, policy toggles, and hardBlockSecurity', () => {
  const blocked = computeReadinessScore({
    blockers: [{ key: 'SHIP-2', isSecurity: true }],
    subtasks: [],
    assigneeName: 'Rahul',
    runbooks: { status: 'found', pages: [{ title: 'Payment Rollback Runbook' }], note: 'OK' },
    policy: DEFAULT_POLICY,
  });
  assert.equal(blocked.score, 55);
  assert.equal(blocked.verdict, 'BLOCKED');
  assert.equal(blocked.securityRiskCount, 1);

  const withoutHardBlock = computeReadinessScore({
    blockers: [{ key: 'SHIP-2', isSecurity: true }],
    subtasks: [],
    assigneeName: 'Rahul',
    runbooks: { status: 'found', pages: [{ title: 'Payment Rollback Runbook' }], note: 'OK' },
    policy: { ...DEFAULT_POLICY, hardBlockSecurity: false },
  });
  assert.equal(withoutHardBlock.score, 55);
  assert.equal(withoutHardBlock.verdict, 'CAUTION');

  const unmatchedPenalty = computeReadinessScore({
    blockers: [],
    subtasks: [],
    assigneeName: null,
    runbooks: { status: 'unmatched', pages: [], note: 'No match' },
    policy: DEFAULT_POLICY,
  });
  assert.equal(unmatchedPenalty.score, 80);
  assert.equal(unmatchedPenalty.verdict, 'READY');

  const readyRelaxed = computeReadinessScore({
    blockers: [],
    subtasks: [],
    assigneeName: null,
    runbooks: { status: 'missing', pages: [], note: 'Missing' },
    policy: { ...DEFAULT_POLICY, requireAssignee: false, requireRunbook: false },
  });
  assert.equal(readyRelaxed.score, 100);
  assert.equal(readyRelaxed.verdict, 'READY');
});

test('sanitizeShortText strips control chars and bounds length', () => {
  assert.equal(sanitizeShortText('  hello\n\tworld  ', 'fallback', 20), 'hello world');
  assert.equal(sanitizeShortText('   ', 'fallback', 20), 'fallback');
  assert.equal(sanitizeShortText('abcdefghij', 'fallback', 5), 'abcde');
});
