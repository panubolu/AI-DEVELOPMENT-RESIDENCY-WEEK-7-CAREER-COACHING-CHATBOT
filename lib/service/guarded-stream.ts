// The answer step every journey shares (ADR-0007), without the network part, so each way it
// can end is unit-tested with fake model streams (B5). answer.ts plugs in the real gateway.
//
//   answered     the model's answer passed the grounding check (ADR-0009)
//   summary      it failed the check, or the token limit cut it off: the code-written safe
//                summary replaced it (B2)
//   unavailable  the model failed or timed out: the safe summary was shown, from the records
//                we already have, and the journey offers "Try again" (B5, Preeti's choice)
//   stopped      the user left; nothing more to send
//
// Pure: only type imports and other pure files.

import type { ChatEvent } from "./events.ts";
import { GatewayError } from "./gateway-error.ts";
import { createLineGuard, type Facts } from "./grounding.ts";
import type { FallbackReason } from "./safe-summary.ts";

export type AnswerOutcome = "answered" | "summary" | "unavailable" | "stopped";

export async function* guardStream(input: {
  /** Pieces of the model's answer; returns the finish reason ("stop", "length"…). */
  stream: AsyncGenerator<string, string, undefined>;
  facts: Facts;
  safeSummary: (reason: FallbackReason) => string;
  signal: AbortSignal;
  /** Short label for the log line. Never user text. */
  purpose: string;
}): AsyncGenerator<ChatEvent, AnswerOutcome> {
  const { stream, signal, purpose } = input;
  const guard = createLineGuard(input.facts);
  let finish = "none";
  try {
    for (;;) {
      const step = await stream.next();
      if (step.done) {
        finish = step.value;
        break;
      }
      for (const line of guard.push(step.value)) yield { type: "text", delta: line };
      if (guard.failure) {
        await stream.return("guard"); // stops the model call too, so no more cost
        break;
      }
    }
    for (const line of guard.end()) yield { type: "text", delta: line };
  } catch (err) {
    if (signal.aborted) return "stopped"; // the user left; nobody to tell
    if (!(err instanceof GatewayError)) throw err;
    // The reason code only: never the prompt or the provider's reply.
    console.warn(`answer ${purpose}: model failed (${err.reason}); safe summary sent`);
    yield { type: "replace", text: input.safeSummary("unavailable") };
    return "unavailable";
  }

  // An answer cut off by max_tokens is incomplete (no Sources line, maybe half a sentence),
  // so it is replaced like one that fails the check.
  const failure = guard.failure ?? (finish === "length" ? "cut_off" : null);
  if (failure) {
    // The reason code only: never the answer text (it may echo what the user typed).
    console.warn(`grounding ${purpose}: answer replaced by safe summary, reason=${failure}`);
    yield { type: "replace", text: input.safeSummary("unchecked") };
    return "summary";
  }
  return "answered";
}
