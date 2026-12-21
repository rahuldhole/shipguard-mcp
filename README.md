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

<p align="center">
  <a href="https://www.youtube.com/watch?v=ymoIhUjW-5w">
    <img src="https://img.youtube.com/vi/ymoIhUjW-5w/maxresdefault.jpg" alt="ShipGuard Demo" width="560" />
  </a>
  <br />
  <sub>▶ <a href="https://www.youtube.com/watch?v=ymoIhUjW-5w">Watch the ShipGuard MCP Demo on YouTube</a></sub>
</p>

---

## Test it in 60 seconds (judges start here)

> [!NOTE]
> Jira keeps issue panels collapsed by default: open an issue and click **Apps** under the title → **ShipGuard MCP**.

1. **Install** with the **1-Click Install** button above (Jira, plus Confluence if your site has it).
2. Open **Apps → ShipGuard MCP** (the global page). In **Try it in 30 seconds**, type any project key and click **Load demo data**. ShipGuard creates:
   * a **BLOCKED** release (CVE blocker + database blocker, no owner)
   * a **CAUTION** release (shares the database blocker, has an open subtask)
   * a **READY** release
   * a fix version `v2.0-demo` (when the project supports versions)

   It then runs the **Release radar** straight away: verdict donut, score per item, shared blockers ranked, and the next step for each item.
3. Open the BLOCKED demo issue → **ShipGuard MCP** panel. You'll see the score with a progress bar and trend, the **Next best move**, and four tabs: **Gates**, **Path to READY** (what-if plan), **Code & deploys** (Teamwork Graph), and **History** (score chart + audit trail).
4. Click **Create fix tasks**, then **Post report**. The comment includes the path to READY.
5. Move the BLOCKED issue to **In Review / Ready / Done**. The **automatic check** posts a warning comment by itself.
6. With Rovo enabled: ask **ShipGuard Release Captain** *"Is KAN-1 safe to deploy?"* or **ShipGuard Security Sentinel** *"Which security issues are blocking our releases?"*
7. Optional:
   * **Workflow gate (company-managed projects):** Jira settings → Work items → Workflows → edit the release transition → add **ShipGuard Release Gate**.
   * **PR/deploy signals:** connect GitHub/Bitbucket in the project's **Development** tab and put the issue key in a PR title.

---

## Features

* **Deterministic readiness engine (`0–100`)**
  * Jira blockers, with heavier penalties and optional hard-blocking for security/CVE.
  * Open subtasks, release owner, and Confluence rollback/runbook pages matched to the release.
  * **Teamwork Graph** pull requests and deployments: unapproved or self-approved PRs, failed or rolled-back latest deploys, and no successful staging deploy (up to `-30`).
  * `READY` / `CAUTION` / `BLOCKED` against your saved policy.
* **Path to READY (what-if engine)**
  * Re-scores the issue as if each fix were done, and ranks every fix by the points it recovers.
  * Builds the shortest plan to READY, e.g. *"Resolve KAN-2 (security/CVE) → 55 · Resolve KAN-3 → 90 READY"*.
  * Shown in the panel, in comments, and to agents.
* **Score history and regressions:** every time the score or verdict changes, ShipGuard stores a point. The panel charts it, and release checks flag items that got worse since the last check.
* **Release radar**
  * Scores a whole fix version, or **all open work in a project** when you don't use versions (e.g. Kanban).
  * The release takes its weakest item's verdict.
  * Shows a verdict donut, score per item, shared blockers ranked security-first, and the next step per item.
* **Automatic check (Forge trigger):** when an issue moves to Ready/Review/Deploy/Release/Done while not READY, ShipGuard comments with the failing gates and the path to READY. It skips duplicate events and can be turned off in Policy.
* **Workflow release gate (`jira:workflowValidator`):** blocks the transition while BLOCKED (optionally CAUTION) and lists exactly what to fix. If ShipGuard itself errors, it lets the transition through.
* **Create fix tasks:** one subtask per failing gate (or child tasks under an Epic). Running it again creates no duplicates.
* **Load demo data:** one click builds the full scenario above. Running it again reuses the existing demo issues.
* **Two Rovo agents, one reusable skill, one MCP server**
  * *Release Captain* handles go/no-go, the path to READY, and fixes.
  * *Security Sentinel* runs project-wide CVE triage.
  * Both share the `pre-deploy-check` skill and the same 8 tools.
  * Agents take write actions only after the user confirms.
* **Audit trail and policy in Forge Storage:** checks, overrides, automatic checks, score history and policy are all kept per site.

---

## MCP Tools (`rovo:mcp`) and Rovo Actions

All tools are shared by the MCP server, both Rovo agents and the Rovo skill.

| Tool Key | Name | Purpose |
| :--- | :--- | :--- |
| `get-release-readiness` | Get release readiness | Full `0–100` evaluation, including the path to READY and the trend |
| `get-path-to-ready` | Get path to READY | Every fix ranked by points recovered, plus the shortest plan to READY |
| `get-version-readiness` | Get version readiness | Go/no-go for a fix version, with shared blockers ranked |
| `get-project-risk-radar` | Get project risk radar | Scores all open work in a project (no version needed) |
| `check-security-blockers` | Check security blockers | Unresolved dependency and security/CVE blockers for an issue |
| `create-remediation-tasks` | Create remediation tasks | One subtask/child task per failing gate (no duplicates) |
| `record-deploy-check` | Record deploy check | Timestamped audit entry in Forge Storage |
| `post-readiness-comment` | Post readiness comment | ADF report with the verdict, gates and path to READY |

> See [`skill.md`](./skill.md) for the recommended agent pre-deploy workflow.

---

## Codegeist 2026 Submission Map

| | |
| :--- | :--- |
| **Category** | Apps for Software Teams |
| **Best Agents (Rovo)** | 2 `rovo:agent`s (Release Captain, Security Sentinel), reusable `rovo:skill` `pre-deploy-check`, and 8 `action` modules any agent can call |
| **Best app with Atlassian MCP** | `rovo:mcp` server `shipguard-mcp-server` exposing 8 tools |
| **Best Teamwork Graph integration** | Reads the PRs and deployments linked to each work item via `requestTeamworkGraph` (`read:graph:*`) and turns them into a scored gate, a what-if fix and a panel tab |

---

## Resources & Support

| Resource | Link |
| :--- | :--- |
| Local Dev & Contributing | [CONTRIBUTING.md](./.github/CONTRIBUTING.md) |
| Privacy Policy | [PRIVACY.md](./.github/PRIVACY.md) |
| License | [MIT](./LICENSE) |
| Issue Tracker & Support | [GitHub Issues](https://github.com/rahuldhole/shipguard-mcp/issues) |

---

## Telegram bot (ChatOps)

Ask ShipGuard from your team chat, and get pushed an alert when a risky issue moves toward release. The bot runs inside the Forge app: a `webtrigger` receives Telegram's webhook and outbound replies go to `api.telegram.org`. No separate server is needed.

| Message | Reply |
| :--- | :--- |
| `/check KAN-1` (or just paste `KAN-1`) | Verdict, score, failing gates and the path to READY, with a link to the issue |
| `/plan KAN-1` | Every fix ranked by points recovered, plus the shortest plan to READY |
| `/radar KAN [version]` | Go/no-go for a fix version or all open work: counts, shared blockers, weakest items, regressions |
| `/fix KAN-1` | Creates one Jira task per failing gate (no duplicates) |
| `/help` | Command list |

**Automatic alerts:** when the automatic check fires (an issue moves to Ready/Review/Deploy/Done while not READY), the same alert is also sent to `TELEGRAM_ALERT_CHAT_ID`.

**Security**
* Every webhook call must carry Telegram's secret-token header.
* Only chats listed in `TELEGRAM_ALLOWED_CHAT_IDS` get answers. Any other chat is told its chat id so an admin can add it.
* The bot has no Jira user, so it reads as the app. `/fix` is the only command that writes.

### Set up the bot (about 5 minutes)

1. In Telegram, message **@BotFather** → `/newbot` → copy the bot token.
2. Store the configuration as encrypted Forge variables, then redeploy:
   ```bash
   forge variables set --encrypt TELEGRAM_BOT_TOKEN <token-from-botfather> -e production
   forge variables set --encrypt TELEGRAM_WEBHOOK_SECRET <any-long-random-string> -e production
   forge variables set TELEGRAM_ALLOWED_CHAT_IDS <your-chat-id>[,<group-chat-id>] -e production
   forge variables set TELEGRAM_ALERT_CHAT_ID <chat-id-for-alerts> -e production   # optional
   npm run deploy:prod
   ```
   Don't know your chat id? Send the bot any message once it's connected. It replies with the id.
3. Get the web trigger URL for your site:
   ```bash
   forge webtrigger -e production    # choose the site and the "telegram-webhook" trigger
   ```
4. Point Telegram at it, using the same secret as in step 2:
   ```bash
   curl -X POST "https://api.telegram.org/bot<token>/setWebhook" \
     -d "url=<webtrigger-url>" \
     -d "secret_token=<same-random-string>" \
     -d 'allowed_updates=["message"]'
   ```
5. Send `/help` to the bot.

> [!NOTE]
> The Telegram bot needs outbound network access to `api.telegram.org`, declared under `permissions.external.fetch` in the manifest. Apps that call external services are not eligible for the Marketplace *Runs on Atlassian* badge. If you want that badge more than chat, remove the `webtrigger` module, the `telegram-bot` function and the `external` permission before deploying.

---

## What's new in v2.4–v2.5

| Version | Added |
| :--- | :--- |
| 2.5 | Telegram bot (`/check`, `/plan`, `/radar`, `/fix`) and Telegram alerts from the automatic check. The release check and fix tasks can now run as the app (used by the bot). |
| 2.4 | Path to READY (what-if engine), score history and trend chart, one-click demo data, project-wide release radar (no fix version needed), automatic check on status change, Security Sentinel agent, 2 new MCP tools (8 total), redesigned issue panel and global page with charts, fix tasks under Epics, and recent-issue quick picks fixed |

---

## Maintainer checklist (deploy and verify)

Run from `shipguard-mcp/` with Node `^22.23.4 || ^24.22.1 || >=26.12.1` and the Forge CLI logged in as the app owner.

1. `npm install`, then `npm test` (27 unit tests).
2. `npm run lint`. One known warning: newer Forge CLI manifest checks may flag `app.rovo`. If `forge deploy` rejects it, remove the `rovo:` block under `app:`.
3. `npm run deploy:prod`, then `npm run install:prod` to upgrade existing installs. Approve the new permissions when Jira asks (trigger, web trigger, `api.telegram.org`).
4. Optional: set up the Telegram bot (section above).
5. Verify on a test site:
   * **Global page:** Load demo data → the release radar shows the donut, bars, shared blockers and table.
   * **BLOCKED demo issue → ShipGuard panel:** all 4 tabs load. **Create fix tasks** creates tasks, and **Post report** posts a comment that includes the path to READY.
   * **Automatic check:** move the BLOCKED demo issue to *In Review* or *Done*. An automatic comment appears, plus a Telegram alert if configured.
   * **Rovo** (sites with Rovo enabled): both agents answer and offer fixes.
   * **Workflow gate** (company-managed projects): add **ShipGuard Release Gate** to a transition and try to move a BLOCKED issue.

### Storage keys (Forge KVS)

| Key | Contents |
| :--- | :--- |
| `config:policy` | Release policy toggles and thresholds |
| `audit:<ISSUE-KEY>` | Last 20 pre-deploy checks and overrides |
| `history:<ISSUE-KEY>` | Last 30 score changes (trend chart and regressions) |
| `autocheck:<ISSUE-KEY>` | Last automatic-check result (de-duplication) |
