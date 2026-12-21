---
name: pre-deploy-check
description: Decide whether a Jira issue or fix version is safe to deploy using ShipGuard readiness gates (Jira blockers, security/CVE risk, subtasks, owner, Confluence runbooks, Teamwork Graph PRs and deployments), then drive fixes and record the decision with user approval.
allowed-tools: get-release-readiness check-security-blockers get-version-readiness create-remediation-tasks record-deploy-check post-readiness-comment get-path-to-ready get-project-risk-radar
---

# Pre-deploy check

Use this skill whenever someone asks whether work is ready to merge, release or deploy, what blocks a release, or wants a go/no-go for a fix version.

## Steps

1. **Identify the scope**
   - Single change: a Jira issue key such as `SHIP-1` (from the current issue, branch name, PR title or the user's message).
   - Whole release: a project key and fix version name such as `SHIP` and `v1.2`.

2. **Evaluate**
   - Issue: call `get-release-readiness` with `issueKey` (it already returns blockers and `securityRiskCount`).
   - Release: call `get-version-readiness` with `projectKey` and `versionName` (it already returns `uniqueBlockers`).
   - No fix versions in the project: call `get-project-risk-radar` with `projectKey` to score all open work.
   - Plan only: call `get-path-to-ready` with `issueKey` to get every fix ranked by points recovered and the shortest plan to READY.
   - Use `check-security-blockers` only when you need a quick blocker-only check without full readiness scoring.

3. **Explain**
   - First line: verdict and score, for example `BLOCKED - 45/100`.
   - List each failing gate with its concrete evidence (issue keys, PR ids, environment names).
   - For releases, name the shared blocker that unblocks the most issues (`uniqueBlockers[0]`).
   - Link the matched Confluence runbook when one exists.

4. **Act (only after the user explicitly confirms)**
   - `create-remediation-tasks` creates one Jira subtask per failing gate. It is idempotent.
   - `post-readiness-comment` posts the report on the issue.
   - `record-deploy-check` writes the decision to the audit trail. Use `decision` READY, CAUTION, BLOCKED or APPROVED (a human override) and put the reason in `notes`.

## Guardrails

- Never report a score, blocker, PR or deployment that a tool did not return.
- `BLOCKED` means do not deploy. A human override must be recorded with `record-deploy-check` and `decision: APPROVED` and a justification.
- Security/CVE blockers are always listed first.
