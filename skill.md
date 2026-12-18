# ShipGuard MCP — Agent Skill (`skill.md`)

Use **ShipGuard MCP** before merging or deploying any service tracked in Jira. It combines Jira issue/blocker signals, Confluence rollback runbook verification, configurable release policies, and a persistent Forge Storage audit trail.

## Exposed MCP Tools (`rovo:mcp`)

1. **`get-release-readiness`**
   - **Input:** `{ "issueKey": "SHIP-1" }`
   - **When to use:** Always run this first before deploying or approving a release.
   - **Output:** `score` (`0-100`), `verdict` (`READY` | `CAUTION` | `BLOCKED`), `policy`, policy `gates`, unresolved `blockers`, discovered Confluence `runbooks`, and `auditTrail`.

2. **`check-security-blockers`**
   - **Input:** `{ "issueKey": "SHIP-1" }`
   - **When to use:** When `verdict` is `BLOCKED` or `CAUTION`, inspect which security/CVE or dependency issues are blocking the release.

3. **`record-deploy-check`**
   - **Input:** `{ "issueKey": "SHIP-1", "decision": "BLOCKED", "notes": "Halted deploy due to SHIP-2", "actor": "Cursor Agent" }`
   - **When to use:** After evaluating readiness, persist a timestamped audit entry to Forge Storage so teammates see the agent's pre-deploy check inside the Jira issue panel.

4. **`post-readiness-comment`**
   - **Input:** `{ "issueKey": "SHIP-1", "actor": "Cursor Agent" }`
   - **When to use:** When you want the full readiness report posted permanently to the Jira issue's activity feed.

## Recommended Pre-Deploy Agent Workflow

1. Identify the Jira issue key from the branch, PR title, or user prompt (e.g., `SHIP-1`).
2. Call **`get-release-readiness`** with `{ "issueKey": "SHIP-1" }`.
3. If `verdict === "BLOCKED"` or `securityRiskCount > 0`:
   - Do **not** proceed with deployment.
   - Call **`post-readiness-comment`** or **`record-deploy-check`** with `decision: "BLOCKED"` and list the blocking keys (e.g., `SHIP-2`).
4. If `verdict === "READY"`:
   - Summarize the verified Confluence rollback runbook for the user.
   - Call **`record-deploy-check`** with `decision: "READY"`.
