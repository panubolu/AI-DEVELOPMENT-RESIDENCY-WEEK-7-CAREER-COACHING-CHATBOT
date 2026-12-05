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
}): AsyncGenerator<ChatEvent, boolean> {
  const guard = createLineGuard(input.facts);
  try {
    for await (const delta of streamAnswer({ system: input.system, user: input.user, signal: input.signal, purpose: input.purpose })) {
      for (const line of guard.push(delta)) yield { type: "text", delta: line };
      if (guard.failure) break; // stops the model call too, so no more cost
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

  if (guard.failure) {
    // The reason code only: never the answer text (it may echo what the user typed).
    console.warn(`grounding ${input.purpose}: answer replaced by safe summary, reason=${guard.failure}`);
    yield { type: "replace", text: input.safeSummary() };
  }
  return true;
}
