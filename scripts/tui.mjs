#!/usr/bin/env node
import { spawn } from 'node:child_process';
import readline from 'node:readline';

const APP_ID = '76536071-5559-4792-8d8b-16f01a509486';
const NPM_BIN = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  blue: '\x1b[38;5;39m',
  cyan: '\x1b[38;5;51m',
  green: '\x1b[38;5;42m',
  yellow: '\x1b[38;5;220m',
  magenta: '\x1b[38;5;213m',
  red: '\x1b[38;5;196m',
  gray: '\x1b[38;5;245m',
  bgActive: '\x1b[48;5;24m',
  whiteBold: '\x1b[1;97m',
};

const TAG_COLOR = {
  SETUP: C.green,
  LOCAL: C.cyan,
  DEV: C.yellow,
  PROD: C.magenta,
  QUIT: C.gray,
};

const ITEMS = [
  { key: 's', tag: 'SETUP', name: 'Setup', desc: 'Install @forge/cli & npm deps', args: ['run', 'setup'], interactive: false, title: 'Installing Forge CLI & dependencies...' },
  { key: 'l', tag: 'SETUP', name: 'Login', desc: 'Authenticate Forge CLI session', args: ['run', 'login'], interactive: true, title: 'Logging in to Forge CLI' },
  { key: 'p', tag: 'SETUP', name: 'Provision', desc: 'Create 90-day dev site (Rovo)', args: ['run', 'provision'], interactive: true, title: 'Provisioning Forge dev site' },
  { key: '1', tag: 'LOCAL', name: 'Lint', desc: 'Validate manifest & code', args: ['run', 'lint'], interactive: false, title: 'Running forge lint...' },
  { key: '2', tag: 'LOCAL', name: 'Test', desc: 'Run deterministic scoring tests', args: ['test'], interactive: false, title: 'Running unit tests...' },
  { key: '3', tag: 'DEV', name: 'Deploy Dev', desc: 'Publish to development cloud', args: ['run', 'deploy:dev'], interactive: false, title: 'Deploying to development...' },
  { key: '4', tag: 'DEV', name: 'Install Dev', desc: 'Install/upgrade Jira + Confluence', args: ['run', 'install:dev'], interactive: false, title: 'Installing development...' },
  { key: '5', tag: 'DEV', name: 'Logs', desc: 'Tail development logs (15m)', args: ['run', 'logs'], interactive: true, title: 'Tailing development logs (15m)' },
  { key: '6', tag: 'DEV', name: 'Uninstall Dev', desc: 'Remove development installs', args: ['run', 'uninstall:dev'], interactive: false, title: 'Uninstalling development...' },
  { key: '7', tag: 'PROD', name: 'Deploy Prod', desc: 'Publish to production cloud', args: ['run', 'deploy:prod'], interactive: false, title: 'Deploying to production...' },
  { key: '8', tag: 'PROD', name: 'Install Prod', desc: 'Install/upgrade production on site', args: ['run', 'install:prod'], interactive: false, title: 'Installing production...' },
  { key: '9', tag: 'LOCAL', name: 'Tunnel', desc: 'Hot-reload local code against dev', args: ['run', 'tunnel'], interactive: true, title: 'Starting Forge tunnel' },
  { key: '0', tag: 'QUIT', name: 'Exit', desc: 'Close control center', exit: true },
];

const BOX_W = 62;

function boxLine(content, visibleLen) {
  const pad = Math.max(0, BOX_W - visibleLen);
  return `${C.blue}│${C.reset}  ${content}${' '.repeat(pad)}${C.blue}│${C.reset}`;
}

function renderMenu(selectedIdx) {
  process.stdout.write('\x1b[2J\x1b[H');
  const top = `${C.blue}╭${'─'.repeat(BOX_W + 2)}╮${C.reset}`;
  const mid = `${C.blue}├${'─'.repeat(BOX_W + 2)}┤${C.reset}`;
  const bot = `${C.blue}╰${'─'.repeat(BOX_W + 2)}╯${C.reset}`;

  const title = 'ShipGuard MCP — Forge Control Center';
  const sub = `App ID: ${APP_ID}`;
  const footer = '↑/↓ Move   Enter Run   s/l/p/0-9 Quick   q/Esc Quit';

  console.log(top);
  console.log(boxLine(`${C.whiteBold}${title}${C.reset}`, title.length));
  console.log(boxLine(`${C.gray}${sub}${C.reset}`, sub.length));
  console.log(mid);

  ITEMS.forEach((item, idx) => {
    const active = idx === selectedIdx;
    const tagStr = `[${item.tag}]`.padEnd(7);
    const nameStr = item.name.padEnd(14);
    const rowPlain = `${item.key}) ${tagStr} ${nameStr} ${item.desc}`;
    const pad = Math.max(0, BOX_W - 2 - rowPlain.length);

    if (active) {
      const styled = `${C.bgActive}${C.whiteBold}❯ ${item.key}) ${tagStr} ${nameStr} ${C.reset}${C.bgActive}${C.cyan}${item.desc}${' '.repeat(pad)}${C.reset}`;
      console.log(`${C.blue}│${C.reset} ${styled} ${C.blue}│${C.reset}`);
    } else {
      const tagCol = TAG_COLOR[item.tag] || C.gray;
      const styled = `  ${C.gray}${item.key})${C.reset} ${tagCol}${tagStr}${C.reset} ${C.bold}${nameStr}${C.reset} ${C.gray}${item.desc}${C.reset}${' '.repeat(pad)}`;
      console.log(`${C.blue}│${C.reset} ${styled} ${C.blue}│${C.reset}`);
    }
  });

  console.log(mid);
  console.log(boxLine(`${C.gray}${footer}${C.reset}`, footer.length));
  console.log(bot);
}

function selectMenuItem(initialIdx = 0) {
  return new Promise((resolve) => {
    let selected = initialIdx;
    renderMenu(selected);

    readline.emitKeypressEvents(process.stdin);
    if (process.stdin.isTTY) process.stdin.setRawMode(true);
    process.stdin.resume();

    const cleanup = () => {
      process.stdin.removeListener('keypress', onKeypress);
      if (process.stdin.isTTY) process.stdin.setRawMode(false);
      process.stdin.pause();
    };

    const onKeypress = (str, key) => {
      if (key?.ctrl && key.name === 'c') {
        cleanup();
        process.exit(0);
      }
      if (key?.name === 'escape' || str === 'q' || str === 'Q') {
        cleanup();
        resolve({ item: null, idx: selected });
        return;
      }
      if (key?.name === 'up' || key?.name === 'k') {
        selected = (selected - 1 + ITEMS.length) % ITEMS.length;
        renderMenu(selected);
        return;
      }
      if (key?.name === 'down' || key?.name === 'j') {
        selected = (selected + 1) % ITEMS.length;
        renderMenu(selected);
        return;
      }
      if (key?.name === 'return' || key?.name === 'enter') {
        cleanup();
        resolve({ item: ITEMS[selected], idx: selected });
        return;
      }
      const matchIdx = ITEMS.findIndex((it) => it.key === str?.toLowerCase());
      if (matchIdx !== -1) {
        cleanup();
        resolve({ item: ITEMS[matchIdx], idx: matchIdx });
      }
    };

    process.stdin.on('keypress', onKeypress);
  });
}

function runWithSpinner(title, args) {
  return new Promise((resolve) => {
    const frames = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
    let i = 0;
    let output = '';

    const child = spawn(NPM_BIN, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (d) => { output += d.toString(); });
    child.stderr.on('data', (d) => { output += d.toString(); });

    const timer = setInterval(() => {
      process.stdout.write(`\r${C.cyan}${frames[i++ % frames.length]}${C.reset} ${C.bold}${title}${C.reset}`);
    }, 80);

    child.on('close', (code) => {
      clearInterval(timer);
      if (code === 0) {
        console.log(`\r${C.green}✔ ${title} — Done${C.reset}   `);
      } else {
        console.log(`\r${C.red}✖ ${title} — Failed (exit ${code})${C.reset}   `);
      }
      if (output.trim()) console.log(`\n${output.trimEnd()}`);
      resolve();
    });
  });
}

function runInteractive(title, args) {
  return new Promise((resolve) => {
    console.log(`\n${C.blue}▶ ${title}${C.reset}\n`);
    const child = spawn(NPM_BIN, args, { stdio: 'inherit' });
    child.on('close', (code) => {
      if (code !== 0) {
        console.log(`\n${C.red}✖ ${title} — Exited (${code})${C.reset}`);
      }
      resolve();
    });
  });
}

function waitForContinue() {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(`\n${C.gray}Press Enter to return to menu (or 'q' to quit): ${C.reset}`, (ans) => {
      rl.close();
      resolve(ans.trim().toLowerCase() !== 'q');
    });
  });
}

async function main() {
  let idx = 0;
  while (true) {
    const { item, idx: nextIdx } = await selectMenuItem(idx);
    idx = nextIdx;
    if (!item || item.exit) break;

    console.log('');
    if (item.interactive) {
      await runInteractive(item.title, item.args);
    } else {
      await runWithSpinner(item.title, item.args);
    }

    const keepGoing = await waitForContinue();
    if (!keepGoing) break;
  }
}

main();
