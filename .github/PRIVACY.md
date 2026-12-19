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

## 3. Data Stored
ShipGuard MCP stores only the following inside tenant-isolated **Forge Key-Value Storage (`storage:app`)**:
- **Pre-Deploy Audit Trail (`audit:<ISSUE-KEY>`):** Timestamp, actor label, decision, verdict, score, and short notes (up to 20 most recent entries per issue).
- **Release Policy Settings (`config:policy`):** Boolean toggles and minimum readiness score threshold.

## 4. Data Retention & Deletion
All stored data is automatically scoped to your Atlassian Cloud site and is removed if the app is uninstalled.

## 5. Support & Contact
For questions, data requests, or bug reports, open an issue at [github.com/rahuldhole/shipguard-mcp/issues](https://github.com/rahuldhole/shipguard-mcp/issues) or email [hello@rahuldhole.com](mailto:hello@rahuldhole.com).
