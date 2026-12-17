<p align="center">
  <img src="./static/icons/shipguard-icon.png" alt="ShipGuard MCP" width="84" height="84" />
</p>

# ShipGuard MCP

<p align="center">
  <img src="https://img.shields.io/badge/Codegeist-2026-0052CC?style=flat-square&logo=atlassian&logoColor=white" alt="Codegeist 2026" />
  <img src="https://img.shields.io/badge/Atlassian-Forge-2684FF?style=flat-square&logo=atlassian&logoColor=white" alt="Atlassian Forge" />
  <img src="https://img.shields.io/badge/Atlassian_MCP-rovo%3Amcp-36B37E?style=flat-square" alt="Atlassian MCP" />
  <img src="https://img.shields.io/badge/License-MIT-blue?style=flat-square" alt="MIT License" />
</p>

> **Codegeist 2026** — *Apps for Software Teams* + *Best app with Atlassian MCP (`rovo:mcp`)*  
> **Theme:** Build with context. Ship with confidence.  
> **1-Click Install (Production):** [Install ShipGuard MCP on Jira & Confluence](https://developer.atlassian.com/console/install/76536071-5559-4792-8d8b-16f01a509486?signature=AYABeMkj0WaAxaQs9xrRf5LanYwAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB6GE9VyL1NnUKMUTmGEdFMwAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDE82%2FZRrb9mE2a1PuAIBEIA7p5vx7J5Fknf6TpXkyKIOq%2FGMie91DP4zaLwy3s%2FnXVzCYBI2R85Q9Dj7q3PG5vw1Gm1SGh%2BD8AZ4hzQAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFhm3GvV1NaMK1l9rBAeYfnAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMd%2BBo7lLbQ1h2jSmvAgEQgDtgQvOA94Ayx%2B4OTx8ihGVadJ19MtrL500v5BY%2FjPc4iUkYuUo7vZ1r%2BGZVMxjkv8kK0S5a9nDB81%2BGXgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAail73ujBx36HJG%2F0jJnJ%2FoAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAyR8rVv8tufROeEr1cCARCAO0hFWuI4Czqd48NPF8oAJvbYVRIbb8xl7dRP6kTUiwCG0HeX2O%2BRnFI851yEOF5qdPOgC%2Bon8pp40gubAgAAAAAMAAAQAAAAAAAAAAAAAAAAAB3opYzJHnWRl8u%2B3hKSAeP%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADImULlPvlRbE8D%2Fz0xswcXPvXTKc6VUgBP%2BCVtIIqB8fj1Jfr3TZGzSOoO1wj7go451CcM0Os%2Bfmm3xO93q6rxQ8bM%3D&product=jira&product=confluence)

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
