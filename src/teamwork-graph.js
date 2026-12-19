import api from '@forge/api';
import { assessDevSignals } from './scoring-core.js';

/**
 * Teamwork Graph (TWG) integration.
 *
 * Reads the pull requests and deployments that the Teamwork Graph links to a Jira
 * work item (from Bitbucket, GitHub, GitLab, CI/CD tools, etc.) and converts them into
 * a deterministic dev-activity risk assessment for the readiness score.
 *
 * Calls run as the invoking user so TWG enforces the user's own access to each object.
 * Any failure degrades to `status: 'unavailable'` and the gate is skipped, never failed.
 */

const DEV_ACTIVITY_QUERY = `query shipguard_devActivity($id: ID!) {
  prs: jiraWorkItemLinkedExternalPullRequests(id: $id, first: 25) {
    edges {
      node {
        ... on ExternalPullRequest {
          displayId
          title
          status
          url
          author { id name }
          reviewers { approvalStatus user { id name } }
        }
      }
    }
  }
  deps: jiraWorkItemLinkedExternalDeployments(id: $id, first: 25) {
    edges {
      node {
        ... on ExternalDeployment {
          state
          url
          lastUpdatedAt
          environment { displayName type }
        }
      }
    }
  }
}`;

function nodesOf(connection) {
  const edges = Array.isArray(connection?.edges) ? connection.edges : [];
  return edges.map((e) => e?.node).filter((n) => n && Object.keys(n).length > 0);
}

/**
 * Fetch and assess Teamwork Graph dev activity for a Jira work item.
 * @param {{ cloudId?: string, issueId?: string }} ids
 */
export async function fetchDevSignals({ cloudId, issueId } = {}) {
  if (!cloudId || !issueId) {
    return {
      status: 'unavailable',
      penalty: 0,
      pullRequests: [],
      deployments: [],
      findings: [],
      note: 'Teamwork Graph check skipped: site context unavailable for this invocation.',
    };
  }

  try {
    const res = await api
      .asUser()
      .requestTeamworkGraph(
        DEV_ACTIVITY_QUERY,
        { id: `ari:cloud:jira:${cloudId}:issue/${issueId}` },
        'shipguard_devActivity'
      );

    if (!res.ok) {
      return {
        status: 'unavailable',
        penalty: 0,
        pullRequests: [],
        deployments: [],
        findings: [],
        note: `Teamwork Graph returned HTTP ${res.status}; gate skipped.`,
      };
    }

    const body = await res.json();
    const data = body?.data || {};
    const prs = nodesOf(data.prs);
    const deps = nodesOf(data.deps);
    if (Array.isArray(body?.errors) && body.errors.length > 0 && prs.length === 0 && deps.length === 0) {
      return {
        status: 'unavailable',
        penalty: 0,
        pullRequests: [],
        deployments: [],
        findings: [],
        note: `Teamwork Graph query error: ${String(body.errors[0]?.message || 'unknown').slice(0, 160)}`,
      };
    }

    return assessDevSignals({
      pullRequests: prs,
      deployments: deps,
    });
  } catch (err) {
    return {
      status: 'unavailable',
      penalty: 0,
      pullRequests: [],
      deployments: [],
      findings: [],
      note: `Teamwork Graph check skipped: ${String(err?.message || err).slice(0, 160)}`,
    };
  }
}
