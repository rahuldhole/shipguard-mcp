import api, { route } from '@forge/api';
import { extractBlockers, sanitizeShortText } from './scoring-core.js';

/**
 * One-click demo scenario so judges (and new teams) see every ShipGuard capability within
 * seconds of installing: a BLOCKED release with a CVE blocker, a CAUTION release that shares a
 * blocker and has an open subtask, a READY release, and a fix version tying them together.
 *
 * Runs as the invoking user, so it only works where that user can create issues.
 * Idempotent: if open demo issues already exist in the project they are returned instead.
 */

const PROJECT_KEY_PATTERN = /^[A-Z][A-Z0-9_]{0,30}$/;
const DEMO_LABEL = 'shipguard-demo';
const DEMO_VERSION = 'v2.0-demo';

const JSON_HEADERS = { Accept: 'application/json', 'Content-Type': 'application/json' };

async function jira(path, options = {}) {
  const res = await api.asUser().requestJira(path, {
    headers: options.body ? JSON_HEADERS : { Accept: 'application/json' },
    ...options,
  });
  let body = null;
  if (res.status !== 204) {
    try {
      body = await res.json();
    } catch {
      body = null;
    }
  }
  return { ok: res.ok, status: res.status, body };
}

function errorText(body) {
  if (!body) return '';
  return [
    ...(Array.isArray(body.errorMessages) ? body.errorMessages : []),
    ...Object.values(body.errors || {}),
  ].join(' ');
}

function adf(text) {
  return { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] };
}

/**
 * Create a "blocked by" link and verify its direction against ShipGuard's own parser,
 * flipping it if Jira stored it the other way round.
 */
async function linkBlockedBy(blockedKey, blockerKey, linkTypeId, startSwapped = false) {
  const create = (swapped) =>
    jira(route`/rest/api/3/issueLink`, {
      method: 'POST',
      body: JSON.stringify({
        type: { id: linkTypeId },
        inwardIssue: { key: swapped ? blockedKey : blockerKey },
        outwardIssue: { key: swapped ? blockerKey : blockedKey },
      }),
    });
  const verify = async () => {
    const check = await jira(route`/rest/api/3/issue/${blockedKey}?fields=issuelinks`);
    const links = check.body?.fields?.issuelinks || [];
    return { links, ok: extractBlockers(links).some((b) => b.key === blockerKey) };
  };

  const first = await create(startSwapped);
  if (!first.ok) return { ok: false, reason: errorText(first.body) || `HTTP ${first.status}` };
  const v1 = await verify();
  if (v1.ok) return { ok: true, swapped: startSwapped };

  // Stored the other way round: delete it and recreate with the opposite orientation.
  const wrong = v1.links.find(
    (l) => l?.inwardIssue?.key === blockerKey || l?.outwardIssue?.key === blockerKey
  );
  if (wrong?.id) await jira(route`/rest/api/3/issueLink/${wrong.id}`, { method: 'DELETE' });
  const second = await create(!startSwapped);
  if (!second.ok) return { ok: false, reason: errorText(second.body) };
  const v2 = await verify();
  return v2.ok
    ? { ok: true, swapped: !startSwapped }
    : { ok: false, reason: 'Link was created but Jira does not report it as a blocker.' };
}

export async function createDemoData({ projectKey: rawProjectKey } = {}) {
  const projectKey = String(rawProjectKey || '').trim().toUpperCase();
  if (!PROJECT_KEY_PATTERN.test(projectKey)) {
    throw new Error(`Invalid Jira project key "${rawProjectKey}". Expected a key such as KAN.`);
  }

  const project = await jira(route`/rest/api/3/project/${projectKey}`);
  if (!project.ok) {
    throw new Error(
      project.status === 404
        ? `Project "${projectKey}" was not found or you can't see it.`
        : `Could not load project ${projectKey} (HTTP ${project.status}).`
    );
  }
  const projectId = String(project.body.id);

  // Idempotency: reuse an existing open demo scenario.
  const existingJql = `project = "${projectKey}" AND labels = "${DEMO_LABEL}" AND statusCategory != Done ORDER BY key ASC`;
  const existing = await jira(
    route`/rest/api/3/search/jql?jql=${existingJql}&fields=summary&maxResults=20`
  );
  const existingIssues = existing.ok ? existing.body?.issues || [] : [];
  if (existingIssues.length >= 4) {
    return {
      projectKey,
      alreadyExisted: true,
      issues: existingIssues.map((i) => ({ key: i.key, summary: i.fields?.summary })),
      version: DEMO_VERSION,
      message: `Demo data already exists in ${projectKey}. Open ${existingIssues[0].key} or run the release check.`,
    };
  }

  const [meta, me, linkTypes] = await Promise.all([
    jira(route`/rest/api/3/issue/createmeta/${projectId}/issuetypes`),
    jira(route`/rest/api/3/myself`),
    jira(route`/rest/api/3/issueLinkType`),
  ]);
  const types = meta.body?.issueTypes || meta.body?.values || [];
  const standard = types.filter((t) => !t.subtask && Number(t.hierarchyLevel ?? 0) === 0);
  const workType =
    standard.find((t) => /^task$/i.test(t.name)) ||
    standard.find((t) => /^story$/i.test(t.name)) ||
    standard[0];
  if (!workType) throw new Error(`No Task or Story work type is available in ${projectKey}.`);
  const subtaskType = types.find((t) => t.subtask);
  const blocksType = (linkTypes.body?.issueLinkTypes || []).find((t) =>
    /blocked by/i.test(t.inward || '')
  );
  if (!blocksType) throw new Error('This site has no "Blocks" link type, which the demo needs.');
  const myAccountId = me.body?.accountId;

  const create = async (summary, { assign = false, labels = [], description = '' } = {}) => {
    const res = await jira(route`/rest/api/3/issue`, {
      method: 'POST',
      body: JSON.stringify({
        fields: {
          project: { id: projectId },
          issuetype: { id: workType.id },
          summary,
          labels: [DEMO_LABEL, ...labels],
          ...(description ? { description: adf(description) } : {}),
          ...(assign && myAccountId ? { assignee: { accountId: myAccountId } } : {}),
        },
      }),
    });
    if (!res.ok) {
      throw new Error(
        `Could not create "${summary}" in ${projectKey}: ${sanitizeShortText(errorText(res.body), `HTTP ${res.status}`, 200)}`
      );
    }
    return res.body.key;
  };

  const releaseCheckout = await create('Release checkout-service v2.0 to production', {
    labels: ['checkout'],
    description: 'Demo: BLOCKED by a CVE fix and a database migration, and nobody owns the release yet.',
  });
  const cve = await create('Patch CVE-2026-31337 SQL injection vulnerability in payments SDK', {
    labels: ['security'],
    description: 'Demo security blocker. Resolve it to watch the checkout release score jump.',
  });
  const migration = await create('Run orders database schema migration', {
    labels: ['database'],
    description: 'Demo shared blocker: blocks two releases, so ShipGuard ranks it as a top fix.',
  });
  const releaseNotify = await create('Release notifications-service v2.0 to production', {
    assign: true,
    labels: ['notifications'],
    description: 'Demo: CAUTION. Owned, but waits on the migration and has an open subtask.',
  });
  const releaseSearch = await create('Release search-service v2.0 to production', {
    assign: true,
    labels: ['search'],
    description: 'Demo: READY. Owned, no blockers.',
  });

  const links = [];
  let swapped = false; // learned from the first link, reused for the rest
  for (const [blocked, blocker] of [
    [releaseCheckout, cve],
    [releaseCheckout, migration],
    [releaseNotify, migration],
  ]) {
    const r = await linkBlockedBy(blocked, blocker, blocksType.id, swapped);
    if (r.ok) swapped = r.swapped;
    links.push({ blocked, blocker, ok: r.ok, reason: r.reason || null });
  }

  let subtask = null;
  if (subtaskType) {
    const st = await jira(route`/rest/api/3/issue`, {
      method: 'POST',
      body: JSON.stringify({
        fields: {
          project: { id: projectId },
          parent: { key: releaseNotify },
          issuetype: { id: subtaskType.id },
          summary: 'Update feature-flag defaults for notifications v2.0',
          labels: [DEMO_LABEL],
        },
      }),
    });
    subtask = st.ok ? st.body.key : null;
  }

  // Fix version: optional, because some team-managed spaces don't expose fixVersions.
  let versionAttached = false;
  let versionNote = null;
  let versionId = null;
  const createdVersion = await jira(route`/rest/api/3/version`, {
    method: 'POST',
    body: JSON.stringify({ name: DEMO_VERSION, projectId: Number(projectId) }),
  });
  if (createdVersion.ok) {
    versionId = createdVersion.body.id;
  } else {
    const list = await jira(route`/rest/api/3/project/${projectKey}/versions`);
    versionId = (Array.isArray(list.body) ? list.body : []).find((v) => v.name === DEMO_VERSION)?.id || null;
  }
  if (versionId) {
    const results = await Promise.all(
      [releaseCheckout, releaseNotify, releaseSearch].map((key) =>
        jira(route`/rest/api/3/issue/${key}`, {
          method: 'PUT',
          body: JSON.stringify({ fields: { fixVersions: [{ id: String(versionId) }] } }),
        })
      )
    );
    versionAttached = results.every((r) => r.ok);
    if (!versionAttached) {
      versionNote =
        'This space does not allow fix versions on these work items; use the release check without a version to roll up all open work.';
    }
  } else {
    versionNote = 'Could not create the demo fix version (Releases may be turned off in this space).';
  }

  return {
    projectKey,
    alreadyExisted: false,
    issues: [
      { key: releaseCheckout, role: 'BLOCKED release (CVE + migration, no owner)' },
      { key: cve, role: 'Security blocker' },
      { key: migration, role: 'Shared blocker (blocks 2 releases)' },
      { key: releaseNotify, role: 'CAUTION release (shared blocker + open subtask)' },
      { key: releaseSearch, role: 'READY release' },
      ...(subtask ? [{ key: subtask, role: 'Open subtask' }] : []),
    ],
    links,
    version: versionAttached ? DEMO_VERSION : null,
    versionNote,
    message: `Created demo releases ${releaseCheckout}, ${releaseNotify} and ${releaseSearch} with blockers ${cve} and ${migration}.`,
  };
}
