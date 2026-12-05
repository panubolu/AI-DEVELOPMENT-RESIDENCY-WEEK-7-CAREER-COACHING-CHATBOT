import "server-only";
import type { ChatEvent } from "./events";
import { streamAnswer } from "./gateway";
import type { Facts } from "./grounding";
import { guardStream, type AnswerOutcome } from "./guarded-stream";
import type { FallbackReason } from "./safe-summary";

// Shared answer step for every journey (ADR-0007): stream the model's answer through the
// grounding guard (ADR-0009), with the code-written safe summary as the fallback (B2, B5).
// The logic and its tests live in guarded-stream.ts; this file plugs in the real gateway.

export async function* guardedAnswer(input: {
  system: string;
  user: string;
  facts: Facts;
  safeSummary: (reason: FallbackReason) => string;
  signal: AbortSignal;
  purpose: string;
  /** Longer answers only (a plan for 3 careers); the default is 600. */
  maxTokens?: number;
}): AsyncGenerator<ChatEvent, AnswerOutcome> {
  const { system, user, signal, purpose, maxTokens } = input;
  return yield* guardStream({
    stream: streamAnswer({ system, user, signal, purpose, maxTokens }),
    facts: input.facts,
    safeSummary: input.safeSummary,
    signal,
    purpose,
  });
}
