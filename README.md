<p align="center">
  <img src="./static/icons/shipguard-icon.png" alt="ShipGuard MCP" width="84" height="84" />
</p>

# ShipGuard MCP

> **Codegeist 2026** — *Apps for Software Teams* + *Best app with Atlassian MCP (`rovo:mcp`)*  
> **Theme:** Build with context. Ship with confidence.

**ShipGuard MCP** is an Atlassian Forge app and Model Context Protocol (`rovo:mcp`) server that evaluates whether a Jira issue is safe to deploy by combining **Jira** blocker/security signals, **Confluence** rollback runbook verification, configurable **Forge KVS** policy gates, and a persistent pre-deploy audit trail.

---

## What It Does

1. **Deterministic Cross-Product Readiness Engine (`0–100` Score)**
   - **Blocking Issues & Security/CVE Detection:** Inspects linked Jira blockers and applies heavier penalties + an optional hard-block when unresolved blockers match security/CVE keywords.
   - **Subtasks & Release Owner:** Checks incomplete subtasks and whether a release owner is assigned.
   - **Confluence Runbook Discovery:** Searches Confluence via CQL for matching `runbook` or `rollback` pages.
   - **Verdict:** Outputs `READY`, `CAUTION`, or `BLOCKED` based on your saved policy.
2. **Jira UI Kit Experience (`jira:issuePanel` & `jira:globalPage`)**
   - **Issue Panel (`ShipGuard MCP`):** Shows the Ship Confidence score, Policy Gates breakdown, Unresolved Blockers, discovered Confluence Runbooks, 1-click **Record Pre-Deploy Check**, and 1-click **Post Jira Comment**.
   - **Global Page (`ShipGuard MCP`):** Displays all exposed MCP tools, configurable **Release Policy Settings** (persisted in Forge KVS), and a live issue evaluator.
3. **Atlassian MCP (`rovo:mcp`) + Open-Source [`skill.md`](./skill.md)**
   - Exposes 4 Forge `action` tools to **Rovo Studio** and MCP-compatible IDE agents (Cursor, Claude, etc.).

---

## Exposed `rovo:mcp` Tools

| Tool Key | Name | Purpose |
|---|---|---|
| `get-release-readiness` | Get release readiness | Full `0–100` readiness evaluation across Jira blockers & Confluence runbooks |
| `check-security-blockers` | Check security blockers | Lists unresolved dependency and security/CVE blockers for an issue |
| `record-deploy-check` | Record deploy check | Writes a timestamped pre-deploy audit entry to Forge Storage (`@forge/kvs`) |
| `post-readiness-comment` | Post readiness comment | Posts a formatted ADF readiness report comment onto the Jira issue |

See [`skill.md`](./skill.md) for the recommended agent pre-deploy workflow.

---

## Quick Setup & Judge Testing

### Prerequisites
- Node.js LTS (`^22.23.4 || ^24.22.1 || >=26.12.1`)
- `@forge/cli` (`npm install -g @forge/cli`)

### Deploy & Install
```bash
npm install
forge deploy -e development
forge install -s <your-site>.atlassian.net -p jira -e development
forge install -s <your-site>.atlassian.net -p confluence -e development
```

### Testing Walkthrough
1. Create a Jira issue (e.g., `SHIP-1`) and link an open blocker (e.g., `SHIP-2: Fix container CVE`).
2. Publish a Confluence page with `runbook` or `rollback` in the title (e.g., `Payment Service Rollback Runbook`).
3. Open `SHIP-1` → **Apps → ShipGuard MCP** to view the `BLOCKED` readiness report, click **Record Pre-Deploy Check**, and click **Post Jira Comment**.
4. Open **Apps → ShipGuard MCP** (Global Page) to customize **Release Policy Settings** and evaluate any issue key.
5. Open **Rovo Studio → Tools → Connected apps → `shipguard-mcp`** to inspect and invoke all 4 MCP tools.

---

## Support & Privacy
- **Privacy Policy:** [PRIVACY.md](./.github/PRIVACY.md)
- **Customer Support:** [GitHub Issues](https://github.com/rahuldhole/shipguard-mcp/issues)
