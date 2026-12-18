# ShipGuard MCP — Contributor & Agent Guide

## Architecture Overview

ShipGuard MCP is an Atlassian Forge (`Runs on Atlassian`) app that computes deterministic pre-deploy readiness scores (`0–100`) and exposes them to Jira UI Kit surfaces and `rovo:mcp` clients.

- `manifest.yml`: Declares `jira:globalPage`, `jira:issuePanel`, `rovo:mcp` (`shipguard-mcp-server`), four `action` modules, six Node `nodejs26.x` handlers, UI Kit resources, and `app.rovo` discovery metadata.
- `src/readiness-engine.js`: Core deterministic policy engine (`evaluateIssueReadiness`, `getPolicyConfig`, `savePolicyConfig`, `checkIsJiraAdmin`, `getRecentSampleIssues`, `recordDeployCheck`, `postReadinessComment`).
- `src/mcp-actions.js`: Four `rovo:mcp` action handlers (`getReleaseReadiness`, `checkSecurityBlockers`, `recordDeployCheckAction`, `postReadinessCommentAction`).
- `src/jira-issue-panel.js`: UI Kit backend resolver for `jira:issuePanel`.
- `src/jira-global-page.js`: UI Kit backend resolver for `jira:globalPage`.
- `src/frontend/main-ui-kit/`: Atlassian UI Kit (`@forge/react`) views.

## Guardrails & Conventions

1. **Permissions & Context:** Always call Jira/Confluence APIs via `api.asUser()` so Atlassian product permissions are enforced per invoking user. Keep `manifest.yml` scopes minimal (`read:jira-work`, `write:jira-work`, `read:confluence-content.summary`, `search:confluence`, `storage:app`). Policy updates (`savePolicyConfig`) require global Jira `ADMINISTER` permission.
2. **Storage (`@forge/kvs`):** Tenant-isolated storage keys:
   - `config:policy` — global release policy thresholds and gates.
   - `audit:<ISSUE-KEY>` — capped (20 entries) pre-deploy audit trail keyed by canonical Jira issue key.
3. **UI Kit Only (`@forge/react`):** Use only components exported by `@forge/react` (`Badge`, `Box`, `Button`, `Heading`, `Inline`, `Label`, `Link`, `Lozenge`, `SectionMessage`, `Spinner`, `Stack`, `Strong`, `Text`, `Textfield`, `Toggle`). Never use raw HTML tags (`<div>`, `<span>`, `<a>`) or `@forge/ui`.
4. **Validation & Deploy Workflow:**
   - Run `npm test` and `npm run lint` in `shipguard-mcp/` before deploying.
   - Use `npm run deploy:dev`, `npm run deploy:prod`, or `npm run menu` (interactive TUI).
   - Always pass `--non-interactive` to `forge deploy`, `forge install`, `forge environments`, and `forge uninstall`.
