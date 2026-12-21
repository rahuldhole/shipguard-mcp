# Privacy Policy — ShipGuard MCP

**Effective Date:** December 17, 2026  
**Developer:** Rahul Dhole ([hello@rahuldhole.com](mailto:hello@rahuldhole.com))

## 1. Data Processing & Hosting
ShipGuard MCP runs entirely on **Atlassian Forge** (`Runs on Atlassian` serverless infrastructure). It does **not** transmit Jira, Confluence, or user data to any external third-party servers.

## 2. Data Accessed
Using Atlassian's `asUser()` permission model, ShipGuard MCP accesses only the scopes granted during installation:
- **Jira (`read:jira-work`, `write:jira-work`):** Reads issue details, linked blockers, subtasks, and assignees to compute release readiness; posts formatted readiness comments and creates `shipguard-remediation` subtasks only when explicitly triggered by a user or agent.
- **Confluence (`search:confluence`, `read:confluence-content.summary`):** Searches for `runbook` or `rollback` page titles to verify deployment documentation.
- **Teamwork Graph (`read:graph:issue:jira`, `read:graph:pull-request:external`, `read:graph:deployment:external`):** Reads, as the invoking user, the pull requests and deployments linked to the evaluated work item (status, reviewer approval state, environment, deployment state). These are used only to compute the score and are never stored.
- **Workflow Release Gate:** When an admin adds the validator to a workflow, Jira and Confluence are read as the app (read-only) during that transition, because validators run without a user session.
- **Automatic check (trigger):** When an issue moves to a release-like status, ShipGuard reads that issue as the app (read-only) and, if it is not READY, posts one readiness comment as the app. Admins can turn this off under Policy.
- **Load demo data:** Only when a user clicks it, ShipGuard creates labelled demo work items (`shipguard-demo`), blocker links and a `v2.0-demo` fix version in the project that user chooses, with that user's permissions.

## 3. Data Stored
ShipGuard MCP stores only the following inside tenant-isolated **Forge Key-Value Storage (`storage:app`)**:
- **Pre-Deploy Audit Trail (`audit:<ISSUE-KEY>`):** Timestamp, actor label, decision, verdict, score, and short notes (up to 20 most recent entries per issue).
- **Score History (`history:<ISSUE-KEY>`):** Timestamp, score, verdict and a source label (up to 30 points per issue), stored only when the score or verdict changes.
- **Automatic-check de-duplication (`autocheck:<ISSUE-KEY>`):** Last status, verdict, score and time, to avoid repeat comments.
- **Release Policy Settings (`config:policy`):** Boolean toggles and minimum readiness score threshold.

## 4. Data Retention & Deletion
All stored data is automatically scoped to your Atlassian Cloud site and is removed if the app is uninstalled.

## 5. Support & Contact
For questions, data requests, or bug reports, open an issue at [github.com/rahuldhole/shipguard-mcp/issues](https://github.com/rahuldhole/shipguard-mcp/issues) or email [hello@rahuldhole.com](mailto:hello@rahuldhole.com).

## 6. Optional Telegram Bot
The Telegram bot is off until a Jira admin configures it with Forge environment variables. When it is configured:
- **Data sent to Telegram (`api.telegram.org`):** Only replies to allow-listed chats and optional alerts. These contain issue keys, summaries, the verdict and score, failing-gate details and the path to READY. Telegram's own privacy policy applies to messages once they reach Telegram.
- **Access control:** Requests must carry the webhook secret, and only chat ids in `TELEGRAM_ALLOWED_CHAT_IDS` get answers. The bot reads Jira as the app. `/fix` creates remediation tasks as the app.
- **Nothing extra is stored:** Bot messages are not saved by ShipGuard. Checks run from the bot appear in score history with the source `telegram`.
