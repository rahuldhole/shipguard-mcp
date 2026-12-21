import {
  createRemediationTasks,
  evaluateIssueReadiness,
  evaluateReleaseReadiness,
} from './readiness-engine';
import {
  formatFixResult,
  escapeHtml,
  formatHelp,
  formatRadar,
  formatReadiness,
  isChatAllowed,
  parseTelegramCommand,
} from './telegram-format.js';
import { sendTelegramMessage, telegramConfig } from './telegram.js';

/**
 * Forge web trigger that Telegram calls for every message to the ShipGuard bot.
 *
 * Security:
 *  - Rejects calls without Telegram's secret-token header (set when registering the webhook).
 *  - Answers only allow-listed chats; others get their chat id back so an admin can add them.
 * Web triggers have no Jira user, so the bot reads (and, for /fix, writes) as the app.
 * Always returns 200 to Telegram so it doesn't retry a failed command forever.
 */
function header(request, name) {
  const value = request?.headers?.[name] ?? request?.headers?.[name.toLowerCase()];
  return Array.isArray(value) ? value[0] : value;
}

const OK = { statusCode: 200, headers: { 'Content-Type': ['application/json'] }, body: '{}' };

export async function handler(request) {
  const { secret, allowList, token } = telegramConfig();
  if (!token || !secret || header(request, 'x-telegram-bot-api-secret-token') !== secret) {
    return { statusCode: 401, headers: { 'Content-Type': ['application/json'] }, body: '{"ok":false}' };
  }

  let update;
  try {
    update = JSON.parse(request?.body || '{}');
  } catch {
    return OK;
  }
  const message = update.message || update.edited_message || update.channel_post;
  const chatId = message?.chat?.id;
  if (!chatId || !message?.text) return OK;

  if (!isChatAllowed(chatId, allowList)) {
    await sendTelegramMessage(
      chatId,
      `This chat isn't allowed to use ShipGuard yet. Ask your Jira admin to add chat id <code>${chatId}</code> to TELEGRAM_ALLOWED_CHAT_IDS.`
    );
    return OK;
  }

  const cmd = parseTelegramCommand(message.text);
  let reply;
  try {
    if (cmd.command === 'help') {
      reply = formatHelp();
    } else if (cmd.command === 'error') {
      reply = escapeHtml(cmd.error);
    } else if (cmd.command === 'check' || cmd.command === 'plan') {
      const r = await evaluateIssueReadiness(cmd.issueKey, { asApp: true, historySource: 'telegram' });
      reply = formatReadiness(r, { showPlanOnly: cmd.command === 'plan' });
    } else if (cmd.command === 'radar') {
      const rel = await evaluateReleaseReadiness({
        projectKey: cmd.projectKey,
        versionName: cmd.versionName,
        asApp: true,
      });
      reply = formatRadar(rel);
    } else if (cmd.command === 'fix') {
      const res = await createRemediationTasks({
        issueKey: cmd.issueKey,
        asApp: true,
        actor: `Telegram (${message.from?.username || message.from?.first_name || chatId})`,
      });
      reply = formatFixResult(res);
    }
  } catch (err) {
    reply = `⚠️ ${escapeHtml(String(err?.message || err).slice(0, 300))}`;
  }

  await sendTelegramMessage(chatId, reply || formatHelp());
  return OK;
}
