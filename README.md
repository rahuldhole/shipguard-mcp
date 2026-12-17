<p align="center">
  <img src="./static/icons/shipguard-icon.png" alt="ShipGuard MCP" width="84" height="84" />
</p>

# ShipGuard MCP

<p align="center">
  <img src="https://img.shields.io/badge/Runs_on-Atlassian-0052CC?style=flat-square&logo=atlassian&logoColor=white" alt="Runs on Atlassian" />
  <img src="https://img.shields.io/badge/Atlassian-Forge-2684FF?style=flat-square&logo=atlassian&logoColor=white" alt="Atlassian Forge" />
  <img src="https://img.shields.io/badge/Atlassian_MCP-rovo%3Amcp-36B37E?style=flat-square" alt="Atlassian MCP" />
  <img src="https://img.shields.io/badge/License-MIT-blue?style=flat-square" alt="MIT License" />
</p>

> **Build with context. Ship with confidence.**  
> Pre-deploy release & security readiness across **Jira** and **Confluence**, exposed to **Rovo Studio** and IDE agents via **Atlassian MCP (`rovo:mcp`)**.

**1-Click Install (Production):** [Install ShipGuard MCP on Jira & Confluence](https://developer.atlassian.com/console/install/76536071-5559-4792-8d8b-16f01a509486?signature=AYABeMkj0WaAxaQs9xrRf5LanYwAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB6GE9VyL1NnUKMUTmGEdFMwAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDE82%2FZRrb9mE2a1PuAIBEIA7p5vx7J5Fknf6TpXkyKIOq%2FGMie91DP4zaLwy3s%2FnXVzCYBI2R85Q9Dj7q3PG5vw1Gm1SGh%2BD8AZ4hzQAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFhm3GvV1NaMK1l9rBAeYfnAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMd%2BBo7lLbQ1h2jSmvAgEQgDtgQvOA94Ayx%2B4OTx8ihGVadJ19MtrL500v5BY%2FjPc4iUkYuUo7vZ1r%2BGZVMxjkv8kK0S5a9nDB81%2BGXgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAail73ujBx36HJG%2F0jJnJ%2FoAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAyR8rVv8tufROeEr1cCARCAO0hFWuI4Czqd48NPF8oAJvbYVRIbb8xl7dRP6kTUiwCG0HeX2O%2BRnFI851yEOF5qdPOgC%2Bon8pp40gubAgAAAAAMAAAQAAAAAAAAAAAAAAAAAB3opYzJHnWRl8u%2B3hKSAeP%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADImULlPvlRbE8D%2Fz0xswcXPvXTKc6VUgBP%2BCVtIIqB8fj1Jfr3TZGzSOoO1wj7go451CcM0Os%2Bfmm3xO93q6rxQ8bM%3D&product=jira&product=confluence)

---

## Usage

> [!NOTE]
> **First time using Jira apps?** Jira keeps issue panels collapsed by default—open any issue and click the **Apps** button directly below the issue title → **ShipGuard MCP** to expand the panel.

1. **Install:** Click the **1-Click Install** link above and select your Jira + Confluence site.
2. **Issue Panel:** Open any Jira issue → **Apps → ShipGuard MCP** to view the `0–100` Ship Confidence score, policy gates, unresolved blockers, Confluence runbooks, **Record Pre-Deploy Check**, and **Post Jira Comment**.
3. **Global Page:** Open **Apps → ShipGuard MCP** to customize **Release Policy Settings** (persisted in Forge Storage) and evaluate any issue key.
4. **Rovo Studio / MCP:** Open **Rovo Studio → Tools → Connected apps → `shipguard-mcp`** (or connect an MCP client using [`skill.md`](./skill.md)) to invoke the 4 tools.

---

## Features

- **Deterministic Cross-Product Readiness Engine (`0–100` Score):**
  - Inspects linked Jira blockers and applies heavier penalties + optional hard-block when unresolved blockers match security/CVE keywords.
  - Checks incomplete subtasks and release owner assignment.
  - Searches Confluence via CQL for matching `runbook` or `rollback` pages.
  - Outputs `READY`, `CAUTION`, or `BLOCKED` based on your saved policy.
- **Zero-Config Jira UI Kit (`jira:issuePanel` & `jira:globalPage`):** Works out of the box on any Jira project and issue key.
- **Tenant-Isolated Audit Trail:** Stores pre-deploy checks and policy settings in Forge Key-Value Storage (`@forge/kvs`).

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

## Contributing & Support

- **Local Dev & Contributing:** [CONTRIBUTING.md](./.github/CONTRIBUTING.md)
- **Privacy Policy:** [PRIVACY.md](./.github/PRIVACY.md)
- **License:** [MIT](./LICENSE)
- **Customer Support:** [GitHub Issues](https://github.com/rahuldhole/shipguard-mcp/issues)
