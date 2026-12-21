/**
 * Pure helpers for the ShipGuard Telegram bot: command parsing, access checks and
 * message formatting (Telegram HTML parse mode). No Forge imports, so they are unit-tested.
 */

const ISSUE_KEY = /\b([A-Z][A-Z0-9_]{0,30}-\d+)\b/;
const PROJECT_KEY = /^[A-Z][A-Z0-9_]{0,30}$/;
const VERDICT_ICON = { READY: '🟢', CAUTION: '🟡', BLOCKED: '🔴' };

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Parse a Telegram message into a ShipGuard command.
 * Supports /check KEY, /plan KEY, /radar PROJECT [version…], /fix KEY, /help, /start,
 * "/cmd@BotName" forms, and a bare message containing an issue key (treated as /check).
 */
export function parseTelegramCommand(text) {
  const raw = String(text || '').trim();
  if (!raw) return { command: 'help' };
  const [head, ...rest] = raw.split(/\s+/);
  const args = rest.join(' ').trim();

  if (head.startsWith('/')) {
    const command = head.slice(1).split('@')[0].toLowerCase();
    if (['start', 'help'].includes(command)) return { command: 'help' };
    if (['check', 'plan', 'fix'].includes(command)) {
      const m = args.toUpperCase().match(ISSUE_KEY);
      return m ? { command, issueKey: m[1] } : { command: 'error', error: `Usage: /${command} KAN-1` };
    }
    if (command === 'radar') {
      const [project, ...versionParts] = args.split(/\s+/).filter(Boolean);
      const projectKey = String(project || '').toUpperCase();
      if (!PROJECT_KEY.test(projectKey)) return { command: 'error', error: 'Usage: /radar KAN [fix version]' };
      return { command: 'radar', projectKey, versionName: versionParts.join(' ') };
    }
    return { command: 'error', error: `Unknown command /${command}. Send /help.` };
  }

  const m = raw.toUpperCase().match(ISSUE_KEY);
  if (m) return { command: 'check', issueKey: m[1] };
  return { command: 'help' };
}

/**
 * A chat may use the bot only if it is on the allow-list (comma-separated chat ids).
 * An empty allow-list means nobody, so a leaked webhook URL can't read Jira data.
 */
export function isChatAllowed(chatId, allowList) {
  const allowed = String(allowList || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return allowed.includes(String(chatId));
}

export function formatHelp() {
  return [
    '<b>ShipGuard bot</b> — know if it is safe to ship, from chat.',
    '',
    '/check KAN-1 — verdict, failing gates, path to READY',
    '/plan KAN-1 — every fix ranked by points recovered',
    '/radar KAN [version] — go/no-go for a fix version or all open work',
    '/fix KAN-1 — create one Jira task per failing gate',
    '',
    'Tip: just paste an issue key to check it.',
  ].join('\n');
}

function link(text, url) {
  return url ? `<a href="${escapeHtml(url)}">${escapeHtml(text)}</a>` : escapeHtml(text);
}

export function formatReadiness(r, { showPlanOnly = false } = {}) {
  const icon = VERDICT_ICON[r.verdict] || '⚪';
  const lines = [
    `${icon} <b>${escapeHtml(r.verdict)} ${r.score}/100</b> — ${link(r.issueKey, r.issueUrl)}`,
    escapeHtml(r.summary || ''),
  ];
  if (r.trend?.previousScore != null && r.trend.delta) {
    lines.push(`<i>${escapeHtml(r.trend.text)}</i>`);
  }
  if (!showPlanOnly) {
    const failing = (r.gates || []).filter((g) => !g.passed);
    if (failing.length) {
      lines.push('', '<b>Failing gates</b>');
      failing.forEach((g) => lines.push(`✗ ${escapeHtml(g.label)}: ${escapeHtml(g.detail)}`));
    } else {
      lines.push('', '✓ All gates pass.');
    }
  }
  const path = r.pathToReady;
  if (path && r.verdict !== 'READY') {
    if (showPlanOnly) {
      lines.push('', '<b>Every fix, ranked</b>');
      (path.actions || []).forEach((a) => lines.push(`+${a.points} · ${escapeHtml(a.title)}`));
    }
    if (path.plan?.length) {
      lines.push('', `<b>Path to READY</b>${path.reachable ? '' : ' (best achievable)'}`);
      path.plan.forEach((s, i) =>
        lines.push(`${i + 1}. ${escapeHtml(s.title)} → ${escapeHtml(s.verdictAfter)} ${s.scoreAfter}`)
      );
    }
  }
  return lines.join('\n');
}

export function formatRadar(rel) {
  const icon = VERDICT_ICON[rel.verdict] || '⚪';
  const lines = [
    `${icon} <b>${escapeHtml(rel.verdict)}</b> — ${escapeHtml(rel.versionName)}`,
    escapeHtml(rel.headline),
    `🔴 ${rel.counts.BLOCKED} · 🟡 ${rel.counts.CAUTION} · 🟢 ${rel.counts.READY}` +
      (rel.securityRiskCount ? ` · 🛡 ${rel.securityRiskCount} security` : ''),
  ];
  if (rel.uniqueBlockers?.length) {
    lines.push('', '<b>Fix these first</b>');
    rel.uniqueBlockers.slice(0, 3).forEach((b) =>
      lines.push(
        `• ${link(b.key, b.absoluteUrl)}${b.isSecurity ? ' 🛡' : ''} — blocks ${escapeHtml(b.blocks.join(', '))}`
      )
    );
  }
  const worst = (rel.issues || []).filter((i) => i.verdict !== 'READY').slice(0, 5);
  if (worst.length) {
    lines.push('', '<b>Weakest items</b>');
    worst.forEach((i) =>
      lines.push(
        `${VERDICT_ICON[i.verdict] || '⚪'} ${escapeHtml(i.issueKey)} ${i.score} — ${escapeHtml(i.nextStep || i.summary || '')}`
      )
    );
  }
  if (rel.regressions?.length) lines.push('', `📉 Regressed: ${escapeHtml(rel.regressions.join(', '))}`);
  if (rel.truncated) lines.push('<i>Only the first items were scanned.</i>');
  return lines.join('\n');
}

export function formatFixResult(res) {
  const created = (res.created || []).map((c) => c.key).join(', ');
  const lines = [`🛠 <b>${escapeHtml(res.message)}</b>`];
  if (created) lines.push(`Created: ${escapeHtml(created)}`);
  if (res.failed?.length) lines.push(`Failed: ${escapeHtml(res.failed.join('; '))}`);
  return lines.join('\n');
}

export function formatAlert(r, toStatus) {
  return [
    `🚨 <b>ShipGuard alert</b>: ${link(r.issueKey, r.issueUrl)} moved to "${escapeHtml(toStatus)}" while <b>${escapeHtml(r.verdict)} ${r.score}/100</b>`,
    '',
    formatReadiness(r),
  ].join('\n');
}
