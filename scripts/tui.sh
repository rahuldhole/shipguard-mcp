#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$APP_DIR"

if ! command -v gum >/dev/null 2>&1; then
  echo "gum not found. Run 'mise run setup' (or 'brew install gum') first."
  exit 1
fi

while true; do
  clear
  gum style \
    --border double \
    --border-foreground 39 \
    --padding "0 2" \
    --margin "1 0" \
    "ShipGuard MCP — Forge Control Center" \
    "App ID: 76536071-5559-4792-8d8b-16f01a509486"

  choice=$(gum choose \
    --header "Select a workflow step:" \
    --cursor.foreground 39 \
    "0. Setup (install gum, Node 24, @forge/cli, npm deps)" \
    "1. Lint (validate manifest & code before deploy)" \
    "2. Deploy Dev (publish code to Forge development cloud)" \
    "3. Install Dev (attach development app to your Jira + Confluence)" \
    "4. Logs (tail runtime logs from development)" \
    "5. Uninstall Dev (remove development app from your site)" \
    "6. Deploy Prod (publish code to Forge production cloud)" \
    "7. Install Prod (attach production app to your own site)" \
    "8. Switch Site to Prod (uninstall dev + install prod)" \
    "9. Tunnel (optional: hot-reload local code against dev)" \
    "Exit")

  case "$choice" in
    "0."*) mise run setup ;;
    "1."*) mise run lint ;;
    "2."*) mise run deploy:dev ;;
    "3."*) mise run install:dev ;;
    "4."*) mise run logs ;;
    "5."*) mise run uninstall:dev ;;
    "6."*) mise run deploy:prod ;;
    "7."*) mise run install:prod ;;
    "8."*) mise run switch:prod ;;
    "9."*) mise run tunnel ;;
    "Exit"|"") exit 0 ;;
  esac

  echo ""
  gum confirm "Back to menu?" || exit 0
done
