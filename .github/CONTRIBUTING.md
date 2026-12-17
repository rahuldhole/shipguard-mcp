# Contributing & Local Development — ShipGuard MCP

## Prerequisites
- **Node.js LTS:** `^22.23.4 || ^24.22.1 || >=26.12.1` (e.g., `nvm install 24 && nvm use 24`)
- **Forge CLI:** `npm install -g @forge/cli` and `forge login`
- **Optional TUI:** `brew install gum` + `mise` (`mise run menu`)

## Local Setup & Deploy
```bash
npm install
forge deploy -e development
forge install -s <your-site>.atlassian.net -p jira -e development
forge install -s <your-site>.atlassian.net -p confluence -e development
```

Or use the interactive control center:
```bash
mise run menu
```

## Project Structure
- `manifest.yml` — Forge modules (`jira:globalPage`, `jira:issuePanel`, `rovo:mcp`, `action`), scopes, and `app.rovo` metadata
- `src/readiness-engine.js` — Deterministic scoring engine, Confluence CQL search, Forge KVS policy & audit storage
- `src/mcp-actions.js` — `rovo:mcp` action handlers
- `src/frontend/main-ui-kit/` — Atlassian UI Kit views (`@forge/react`)
- `skill.md` — Open-source agent workflow guide for MCP clients
