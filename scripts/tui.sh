#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$APP_DIR"

HAS_GUM=false
if command -v gum >/dev/null 2>&1; then
  HAS_GUM=true
fi

BLUE='\033[1;34m'
CYAN='\033[0;36m'
GREEN='\033[1;32m'
RED='\033[1;31m'
DIM='\033[2m'
BOLD='\033[1m'
RESET='\033[0m'

run_with_spinner() {
  local title="$1"
  shift
  echo ""

  if $HAS_GUM; then
    if gum spin --spinner dot --title "$title" -- "$@"; then
      gum style --foreground 42 --bold "✔ $title — Done"
    else
      local code=$?
      gum style --foreground 196 --bold "✖ $title — Failed (exit $code)"
    fi
    return
  fi

  local log_file
  log_file="$(mktemp)"
  local frames=('⠋' '⠙' '⠹' '⠸' '⠼' '⠴' '⠦' '⠧' '⠇' '⠏')
  local i=0

  "$@" >"$log_file" 2>&1 &
  local pid=$!

  while kill -0 "$pid" 2>/dev/null; do
    printf "\r${CYAN}%s${RESET} %s" "${frames[$((i % 10))]}" "$title"
    i=$((i + 1))
    sleep 0.1
  done

  if wait "$pid"; then
    printf "\r${GREEN}✔ %s — Done${RESET}\n" "$title"
    cat "$log_file"
  else
    local code=$?
    printf "\r${RED}✖ %s — Failed (exit %d)${RESET}\n" "$title" "$code"
    cat "$log_file"
  fi
  rm -f "$log_file"
}

run_interactive() {
  local title="$1"
  shift
  if $HAS_GUM; then
    gum style --foreground 39 --bold "▶ $title"
    echo ""
    if ! "$@"; then
      local code=$?
      echo ""
      gum style --foreground 196 --bold "✖ $title — Exited ($code)"
    fi
    return
  fi

  printf "\n${BLUE}▶ %s${RESET}\n\n" "$title"
  if ! "$@"; then
    local code=$?
    printf "\n${RED}✖ %s — Exited (%d)${RESET}\n" "$title" "$code"
  fi
}

while true; do
  clear

  if $HAS_GUM; then
    gum style \
      --border rounded \
      --border-foreground 39 \
      --padding "1 3" \
      --margin "1 0" \
      --align center \
      "$(gum style --foreground 39 --bold 'ShipGuard MCP — Forge Control Center')" \
      "$(gum style --foreground 245 'App ID: 76536071-5559-4792-8d8b-16f01a509486')"

    choice=$(gum choose \
      --header "$(gum style --foreground 212 --bold 'Select a workflow step:')" \
      --cursor "❯ " \
      --cursor.foreground 39 \
      --selected.foreground 39 \
      "1. Lint         — Validate manifest & code" \
      "2. Test         — Run scoring unit tests" \
      "3. Deploy Dev   — Publish to Forge development" \
      "4. Install Dev  — Install/upgrade on Jira + Confluence" \
      "5. Logs         — Tail development logs (15m)" \
      "6. Uninstall    — Remove development installs" \
      "7. Deploy Prod  — Publish to Forge production" \
      "8. Install Prod — Install/upgrade production on site" \
      "9. Tunnel       — Hot-reload local code against dev" \
      "Exit" || true)
  else
    printf "${BLUE}╭──────────────────────────────────────────────────────╮${RESET}\n"
    printf "${BLUE}│${RESET}  ${BOLD}ShipGuard MCP — Forge Control Center${RESET}                ${BLUE}│${RESET}\n"
    printf "${BLUE}│${RESET}  ${DIM}App ID: 76536071-5559-4792-8d8b-16f01a509486${RESET}        ${BLUE}│${RESET}\n"
    printf "${BLUE}╰──────────────────────────────────────────────────────╯${RESET}\n\n"

    printf "  ${CYAN}1)${RESET} Lint         — Validate manifest & code\n"
    printf "  ${CYAN}2)${RESET} Test         — Run scoring unit tests\n"
    printf "  ${CYAN}3)${RESET} Deploy Dev   — Publish to Forge development\n"
    printf "  ${CYAN}4)${RESET} Install Dev  — Install/upgrade on Jira + Confluence\n"
    printf "  ${CYAN}5)${RESET} Logs         — Tail development logs (15m)\n"
    printf "  ${CYAN}6)${RESET} Uninstall    — Remove development installs\n"
    printf "  ${CYAN}7)${RESET} Deploy Prod  — Publish to Forge production\n"
    printf "  ${CYAN}8)${RESET} Install Prod — Install/upgrade production on site\n"
    printf "  ${CYAN}9)${RESET} Tunnel       — Hot-reload local code against dev\n"
    printf "  ${CYAN}0)${RESET} Exit\n\n"

    read -r -p "Select an option [0-9]: " choice || exit 0
    echo ""
  fi

  case "$choice" in
    1|"1."*) run_with_spinner "Running forge lint..." npm run lint ;;
    2|"2."*) run_with_spinner "Running unit tests..." npm test ;;
    3|"3."*) run_with_spinner "Deploying to development..." npm run deploy:dev ;;
    4|"4."*) run_with_spinner "Installing development..." npm run install:dev ;;
    5|"5."*) run_interactive "Tailing development logs (15m)" npm run logs ;;
    6|"6."*) run_with_spinner "Uninstalling development..." npm run uninstall:dev ;;
    7|"7."*) run_with_spinner "Deploying to production..." npm run deploy:prod ;;
    8|"8."*) run_with_spinner "Installing production..." npm run install:prod ;;
    9|"9."*) run_interactive "Starting Forge tunnel" npm run tunnel ;;
    0|q|Q|exit|"Exit"|"") exit 0 ;;
    *) printf "${RED}Invalid option: %s${RESET}\n" "$choice" ;;
  esac

  echo ""
  if $HAS_GUM; then
    gum confirm --affirmative="Back to menu" --negative="Quit" "Continue?" || exit 0
  else
    read -r -p "Press Enter to return to menu (or 'q' to quit): " next || exit 0
    if [[ "$next" == "q" || "$next" == "Q" ]]; then
      exit 0
    fi
  fi
done
