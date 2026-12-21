import api from '@forge/api';

/**
 * Outbound Telegram Bot API calls. Configuration comes from Forge environment variables
 * (set with `forge variables set --encrypt …`), never from code:
 *   TELEGRAM_BOT_TOKEN       — token from @BotFather
 *   TELEGRAM_WEBHOOK_SECRET  — random string Telegram echoes back on every webhook call
 *   TELEGRAM_ALLOWED_CHAT_IDS — comma-separated chat ids allowed to use the bot
 *   TELEGRAM_ALERT_CHAT_ID   — optional chat that receives automatic-check alerts
 */
export function telegramConfig() {
  return {
    token: process.env.TELEGRAM_BOT_TOKEN || '',
    secret: process.env.TELEGRAM_WEBHOOK_SECRET || '',
    allowList: process.env.TELEGRAM_ALLOWED_CHAT_IDS || '',
    alertChatId: process.env.TELEGRAM_ALERT_CHAT_ID || '',
  };
}

export async function sendTelegramMessage(chatId, html) {
  const { token } = telegramConfig();
  if (!token || !chatId) return { ok: false, reason: 'Telegram is not configured.' };
  // Telegram caps messages at 4096 characters.
  const text = html.length > 4000 ? `${html.slice(0, 3990)}…` : html;
  const res = await api.fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    }),
  });
  return { ok: res.ok, status: res.status };
}
