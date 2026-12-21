import { kvs } from '@forge/kvs';
import {
  evaluateIssueReadiness,
  getPolicyConfig,
  persistAuditEntry,
  postReadinessComment,
} from './readiness-engine';
import { shouldAutoCheck } from './scoring-core.js';
import { formatAlert } from './telegram-format.js';
import { sendTelegramMessage, telegramConfig } from './telegram.js';

/**
 * Forge trigger on `avi:jira:updated:issue` — ShipGuard's proactive guard.
 *
 * When a work item moves into a release-like status (Ready for Deploy, In Review, Done, …)
 * ShipGuard scores it automatically. If it isn't READY, it posts a comment with the failing
 * gates and the path to READY, so the team hears about risk before anyone deploys.
 * READY transitions are recorded quietly in the audit trail.
 *
 * Triggers have no user session, so Jira/Confluence are read as the app (read-only scoring;
 * the only write is the comment). Teamwork Graph signals need a user and are skipped here.
 * Duplicate events within 10 minutes for the same status/verdict are ignored.
 */
const DEDUPE_MS = 10 * 60 * 1000;

export async function run(event) {
  const issueKey = event?.issue?.key;
  if (!issueKey) return;

  try {
    const policy = await getPolicyConfig();
    if (policy.autoCheckOnTransition === false) return;

    const { match, toStatus } = shouldAutoCheck(event?.changelog?.items, policy.autoCheckStatusPattern);
    if (!match) return;

    const labels = event?.issue?.fields?.labels || [];
    if (Array.isArray(labels) && labels.includes('shipguard-remediation')) return;

    const readiness = await evaluateIssueReadiness(issueKey, {
      asApp: true,
      policy,
      historySource: 'auto',
    });

    const dedupeKey = `autocheck:${readiness.issueKey}`;
    const last = await kvs.get(dedupeKey);
    const now = Date.now();
    if (
      last &&
      last.toStatus === toStatus &&
      last.verdict === readiness.verdict &&
      last.score === readiness.score &&
      now - (Date.parse(last.t) || 0) < DEDUPE_MS
    ) {
      return;
    }
    await kvs.set(dedupeKey, {
      toStatus,
      verdict: readiness.verdict,
      score: readiness.score,
      t: new Date(now).toISOString(),
    });

    if (readiness.verdict === 'READY') {
      await persistAuditEntry(readiness, {
        actor: 'ShipGuard auto-check',
        decision: 'READY',
        notes: `Passed automatic check on move to "${toStatus}"`,
      });
      return;
    }

    await postReadinessComment({
      issueKey: readiness.issueKey,
      asApp: true,
      readiness,
      actor: 'ShipGuard auto-check',
      headline: `moved to "${toStatus}" while ${readiness.verdict}`,
    });

    // Optional: push the same alert to a Telegram chat (TELEGRAM_ALERT_CHAT_ID).
    const { alertChatId } = telegramConfig();
    if (alertChatId) {
      try {
        await sendTelegramMessage(alertChatId, formatAlert(readiness, toStatus));
      } catch (err) {
        console.warn(`ShipGuard Telegram alert failed: ${err?.message || err}`);
      }
    }
  } catch (err) {
    console.warn(`ShipGuard auto-check skipped for ${issueKey}: ${err?.message || err}`);
  }
}
