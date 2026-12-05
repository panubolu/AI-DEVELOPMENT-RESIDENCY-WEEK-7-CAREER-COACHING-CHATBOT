import "server-only";
import type { ChatEvent } from "./events";
import { GatewayError, streamAnswer } from "./gateway";
import { createLineGuard, type Facts } from "./grounding";

// Shared answer step for every journey (ADR-0007): stream the model's answer through the
// grounding guard (ADR-0009), and fall back to a safe summary written by code.
// Returns false when the turn ended with an error event.

export async function* guardedAnswer(input: {
  system: string;
  user: string;
  facts: Facts;
  safeSummary: () => string;
  signal: AbortSignal;
  purpose: string;
  /** Longer answers only (a plan for 3 careers); the default is 600. */
  maxTokens?: number;
}): AsyncGenerator<ChatEvent, boolean> {
  const guard = createLineGuard(input.facts);
  const { system, user, signal, purpose, maxTokens } = input;
  let finish = "none";
  try {
    const stream = streamAnswer({ system, user, signal, purpose, maxTokens });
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
    if (input.signal.aborted) return false; // the user left; nobody to tell
    if (err instanceof GatewayError) {
      const message =
        err.reason === "timeout"
          ? "The answer is taking too long. Please try again."
          : "I couldn't write an answer just now. Please try again in a minute.";
      yield { type: "error", message };
      return false;
    }
    throw err;
  }

  // An answer cut off by max_tokens is incomplete (no Sources line, maybe half a sentence),
  // so it is replaced like one that fails the check. Found in live testing (B3 part 2).
  const failure = guard.failure ?? (finish === "length" ? "cut_off" : null);
  if (failure) {
    // The reason code only: never the answer text (it may echo what the user typed).
    console.warn(`grounding ${input.purpose}: answer replaced by safe summary, reason=${failure}`);
    yield { type: "replace", text: input.safeSummary() };
  }
  return true;
}
