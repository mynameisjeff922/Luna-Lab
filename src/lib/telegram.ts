import "server-only";

/**
 * Sends a message to your own Telegram chat through a bot of your own
 * (TELEGRAM_BOT_TOKEN from @BotFather, TELEGRAM_CHAT_ID the chat it writes
 * to). Used by the job alerts. Unset, nothing is sent and nothing fails.
 */

const TIMEOUT_MS = 10_000;

export function telegramConfigured(): boolean {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);
}

/** For text inside a message sent with parse_mode HTML. */
export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * One message, HTML formatted. Not retried: a send that timed out may still
 * have arrived, and a second try would be a duplicate. Errors never carry the
 * request address, because the bot token is in it.
 */
export async function sendTelegram(html: string): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) throw new Error("Telegram isn't set up (TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID).");

  let res: Response;
  try {
    res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: html,
        parse_mode: "HTML",
        link_preview_options: { is_disabled: true },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (e) {
    const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    throw new Error(timedOut ? "Telegram didn't answer in time." : "Couldn't reach Telegram.");
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { description?: string } | null;
    throw new Error(`Telegram ${res.status}: ${body?.description ?? res.statusText}`);
  }
}
