# ShipGuard MCP — Contributor & Agent Guide

## Architecture Overview

ShipGuard MCP is an Atlassian Forge (`Runs on Atlassian`) app that computes deterministic pre-deploy readiness scores (`0–100`) and exposes them to Jira UI Kit surfaces and `rovo:mcp` clients.

- `manifest.yml`: Declares `jira:globalPage`, `jira:issuePanel`, `jira:workflowValidator` (`shipguard-release-gate`), `rovo:agent` (`shipguard-release-captain`, prompt in `prompts/release-captain.txt`), `rovo:skill` (`skills/pre-deploy-check/SKILL.md`), `rovo:mcp` (`shipguard-mcp-server`), six `action` modules, Node `nodejs26.x` handlers, UI Kit resources, and `app.rovo` discovery metadata.
- `src/readiness-engine.js`: Core deterministic policy engine (`evaluateIssueReadiness`, `getPolicyConfig`, `savePolicyConfig`, `checkIsJiraAdmin`, `getRecentSampleIssues`, `recordDeployCheck`, `postReadinessComment`).
- `src/mcp-actions.js`: Six action handlers shared by `rovo:mcp`, `rovo:agent` and `rovo:skill`.
- `src/teamwork-graph.js`: Teamwork Graph query for PRs and deployments linked to a work item (`requestTeamworkGraph`, as user).
- `src/workflow-gate.js`: `jira:workflowValidator` handler; the only code path that reads Jira/Confluence `asApp()` (validators have no user session). Fails open on errors.
- `src/scoring-core.js`: Pure, unit-tested scoring (`computeReadinessScore`, `assessDevSignals`, `aggregateReleaseReadiness`, `decideTransitionGate`).
- `src/jira-issue-panel.js`: UI Kit backend resolver for `jira:issuePanel`.
- `src/jira-global-page.js`: UI Kit backend resolver for `jira:globalPage`.
- `src/frontend/main-ui-kit/`: Atlassian UI Kit (`@forge/react`) views.

## Guardrails & Conventions

1. **Permissions & Context:** Always call Jira/Confluence/Teamwork Graph APIs via `api.asUser()` (sole exception: the workflow validator) so Atlassian product permissions are enforced per invoking user. Keep `manifest.yml` scopes minimal (`read:jira-work`, `write:jira-work`, `read:confluence-content.summary`, `search:confluence`, `storage:app`, plus `read:graph:issue:jira`, `read:graph:pull-request:external`, `read:graph:deployment:external`). Policy updates (`savePolicyConfig`) require global Jira `ADMINISTER` permission.
2. **Storage (`@forge/kvs`):** Tenant-isolated storage keys:
   - `config:policy` — global release policy thresholds and gates.
   - `audit:<ISSUE-KEY>` — capped (20 entries) pre-deploy audit trail keyed by canonical Jira issue key.
3. **UI Kit Only (`@forge/react`):** Use only components exported by `@forge/react` (`Badge`, `Box`, `Button`, `Heading`, `Inline`, `Label`, `Link`, `Lozenge`, `SectionMessage`, `Spinner`, `Stack`, `Strong`, `Text`, `Textfield`, `Toggle`). Never use raw HTML tags (`<div>`, `<span>`, `<a>`) or `@forge/ui`.
4. **Validation & Deploy Workflow:**
   - Run `npm test` and `npm run lint` in `shipguard-mcp/` before deploying.
   - Use `npm run deploy:dev`, `npm run deploy:prod`, or `npm run menu` (interactive TUI).
   - Always pass `--non-interactive` to `forge deploy`, `forge install`, `forge environments`, and `forge uninstall`.
