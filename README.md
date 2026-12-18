<p align="center">
  <img src="./static/icons/shipguard-icon.png" alt="ShipGuard MCP" width="84" height="84" />
</p>

<h1 align="center">ShipGuard MCP</h1>

<p align="center">
  <img src="https://img.shields.io/badge/Runs_on-Atlassian-0052CC?style=flat-square&logo=atlassian&logoColor=white" alt="Runs on Atlassian" />
  <img src="https://img.shields.io/badge/Atlassian-Forge-2684FF?style=flat-square&logo=atlassian&logoColor=white" alt="Atlassian Forge" />
  <img src="https://img.shields.io/badge/Atlassian_MCP-rovo%3Amcp-36B37E?style=flat-square" alt="Atlassian MCP" />
  <img src="https://img.shields.io/badge/License-MIT-blue?style=flat-square" alt="MIT License" />
</p>

<p align="center">
  <strong>Build with context. Ship with confidence.</strong><br />
  Pre-deploy release &amp; security readiness across <strong>Jira</strong> and <strong>Confluence</strong>, exposed to <strong>Rovo Studio</strong> and IDE agents via <strong>Atlassian MCP (<code>rovo:mcp</code>)</strong>.
</p>

<p align="center">
  <a href="https://developer.atlassian.com/console/install/76536071-5559-4792-8d8b-16f01a509486?signature=AYABeMkj0WaAxaQs9xrRf5LanYwAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB6GE9VyL1NnUKMUTmGEdFMwAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDE82%2FZRrb9mE2a1PuAIBEIA7p5vx7J5Fknf6TpXkyKIOq%2FGMie91DP4zaLwy3s%2FnXVzCYBI2R85Q9Dj7q3PG5vw1Gm1SGh%2BD8AZ4hzQAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFhm3GvV1NaMK1l9rBAeYfnAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMd%2BBo7lLbQ1h2jSmvAgEQgDtgQvOA94Ayx%2B4OTx8ihGVadJ19MtrL500v5BY%2FjPc4iUkYuUo7vZ1r%2BGZVMxjkv8kK0S5a9nDB81%2BGXgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAail73ujBx36HJG%2F0jJnJ%2FoAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAyR8rVv8tufROeEr1cCARCAO0hFWuI4Czqd48NPF8oAJvbYVRIbb8xl7dRP6kTUiwCG0HeX2O%2BRnFI851yEOF5qdPOgC%2Bon8pp40gubAgAAAAAMAAAQAAAAAAAAAAAAAAAAAB3opYzJHnWRl8u%2B3hKSAeP%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADImULlPvlRbE8D%2Fz0xswcXPvXTKc6VUgBP%2BCVtIIqB8fj1Jfr3TZGzSOoO1wj7go451CcM0Os%2Bfmm3xO93q6rxQ8bM%3D&product=jira&product=confluence">
    <img src="https://img.shields.io/badge/1--Click_Install-Jira_%2B_Confluence-0052CC?style=for-the-badge&logo=atlassian&logoColor=white" alt="Install ShipGuard MCP on Jira & Confluence" />
  </a>
</p>

---

## Quick Start

> [!NOTE]
> **First time using Jira apps?** Jira keeps issue panels collapsed by default—open any issue and click **Apps** directly below the issue title → **ShipGuard MCP** to expand it.

1. **Install** — Use the **1-Click Install** button above and authorize your Jira + Confluence site.
2. **Issue Panel** — Open any Jira issue → **Apps → ShipGuard MCP** to inspect the `0–100` Ship Confidence score, policy gates, unresolved blockers, Confluence runbooks, **Record Pre-Deploy Check**, and **Post Jira Comment**.
3. **Global Page** — Navigate to **Apps → ShipGuard MCP** to configure **Release Policy Settings** (persisted in Forge Storage) and evaluate arbitrary issue keys.
4. **Rovo Studio / MCP** — Go to **Rovo Studio → Tools → Connected apps → `shipguard-mcp`** (or wire up an MCP client via [`skill.md`](./skill.md)) to call the 4 exposed tools.

---

## Features

* **Deterministic Readiness Engine (`0–100` Score)**
  * Audits linked Jira blockers and applies heavier penalties—plus optional hard-blocking—when unresolved issues match security or CVE patterns.
  * Verifies subtask completion and release owner assignment.
  * Queries Confluence via CQL for matching `runbook` or `rollback` documentation.
  * Emits a clear `READY`, `CAUTION`, or `BLOCKED` verdict against your saved policy.
* **Zero-Config UI Kit Surfaces** — Ships with `jira:issuePanel` and `jira:globalPage` out of the box across every project and issue key.
* **Tenant-Isolated Audit Trail** — Persists pre-deploy checks and policy thresholds inside Forge Key-Value Storage (`@forge/kvs`).

---

## MCP Tools (`rovo:mcp`)

| Tool Key | Name | Purpose |
| :--- | :--- | :--- |
| `get-release-readiness` | Get release readiness | Full `0–100` readiness evaluation across Jira blockers and Confluence runbooks |
| `check-security-blockers` | Check security blockers | Lists unresolved dependency and security/CVE blockers for an issue |
| `record-deploy-check` | Record deploy check | Writes a timestamped pre-deploy audit entry to Forge Storage (`@forge/kvs`) |
| `post-readiness-comment` | Post readiness comment | Publishes a formatted ADF readiness report directly to the Jira issue |

> See [`skill.md`](./skill.md) for the recommended agent pre-deploy workflow.

---

## Resources & Support

| Resource | Link |
| :--- | :--- |
| Local Dev & Contributing | [CONTRIBUTING.md](./.github/CONTRIBUTING.md) |
| Privacy Policy | [PRIVACY.md](./.github/PRIVACY.md) |
| License | [MIT](./LICENSE) |
| Issue Tracker & Support | [GitHub Issues](https://github.com/rahuldhole/shipguard-mcp/issues) |
