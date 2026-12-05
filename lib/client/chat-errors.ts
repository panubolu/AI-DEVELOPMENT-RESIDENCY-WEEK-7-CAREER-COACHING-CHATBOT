// What the chat screen says when /api/chat answers with an error instead of a stream.
// Pure, so it can be unit-tested with `node --test`; the chat UI (epic C) uses it.
//
// 429 comes from the Vercel Firewall rate-limit rule (B4, ADR-0012), before our code runs,
// so its body is not ours: the friendly message must come from here (NFR-S6).
// 400 bodies are ours ({ error }) and already in plain words, so they are shown as-is.

export const RATE_LIMIT_MESSAGE =
  "You've sent a lot of messages in a short time. Please wait about 10 minutes, then try again.";

const FALLBACK = "Something went wrong. Please try again.";

/**
 * The stream ended with neither a "done" nor an "error" event (Wi-Fi dropped, tab slept,
 * the function hit its time limit). Show this with "Try again" and keep the user's message (NFR-R1).
 */
export const CONNECTION_LOST_MESSAGE = "The connection dropped before the answer finished. Please try again.";

/** Which failures can be fixed by sending the same request again (NFR-R1: "Try again"). */
export function canRetry(status: number): boolean {
  return status === 429 || status >= 500;
}

const BY_STATUS: Record<number, string> = {
  403: "This chat only works on its own website.",
  413: "That message is too long. Please shorten it and try again.",
  415: FALLBACK,
  429: RATE_LIMIT_MESSAGE,
};

/** Our own `{ error }` text, only if it is a short plain string (never HTML or a stack trace). */
function ownMessage(body: unknown): string | null {
  if (typeof body !== "object" || body === null || !("error" in body)) return null;
  const text = (body as { error: unknown }).error;
  return typeof text === "string" && text.length > 0 && text.length <= 200 && !/[<>]/.test(text) ? text : null;
}

/** The message to show for a failed request. `body` is the parsed JSON body, if there was one. */
export function chatErrorMessage(status: number, body?: unknown): string {
  if (status === 400) return ownMessage(body) ?? FALLBACK;
  if (BY_STATUS[status]) return BY_STATUS[status];
  if (status >= 500) return "The chat isn't available right now. Please try again in a minute.";
  return FALLBACK;
}
