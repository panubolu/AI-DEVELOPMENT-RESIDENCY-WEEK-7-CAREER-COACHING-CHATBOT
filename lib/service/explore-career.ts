import "server-only";
import { careerProfile, RetrievalError } from "../data/retrieval";
import type { ChatEvent } from "./events";
import { GatewayError, streamAnswer } from "./gateway";
import type { ChatRequest } from "./chat-request";
import { createLineGuard, factsFrom } from "./grounding";
import { EXPLORE_SYSTEM, exploreRecord, exploreUserMessage } from "./prompts/explore";
import { safeSummary } from "./safe-summary";
import { careerNotices, careerSources } from "./sources";

// Transaction Script for the "Explore a career" journey (UC-2, ADR-0007).
// Code does the retrieval and refuses in code when the career is not in the data,
// so the model is only called with a real record (ADR-0004).

export const NOT_IN_DATA_MESSAGE =
  "That career isn't in my data. Try searching for it by another job title, and I'll show you careers that are.";

export async function* exploreCareer(req: ChatRequest, signal: AbortSignal): AsyncGenerator<ChatEvent> {
  yield { type: "status", message: "Looking up this career in O*NET…" };

  let profile;
  try {
    profile = await careerProfile(req.code);
  } catch (err) {
    if (err instanceof RetrievalError) {
      yield { type: "error", message: "Career data isn't available right now. Please try again in a minute." };
      return;
    }
    throw err;
  }

  if (!profile) {
    // Refuse in code: no model call without a record.
    yield { type: "text", delta: NOT_IN_DATA_MESSAGE };
    yield { type: "sources", sources: [] };
    yield { type: "done" };
    return;
  }

  yield { type: "status", message: `Found ${profile.title}. Writing your answer…` };

  // B2: each line is checked against the record the model was given before it is sent.
  const guard = createLineGuard(factsFrom(exploreRecord(profile), profile.onet_soc_code));
  try {
    for await (const delta of streamAnswer({
      system: EXPLORE_SYSTEM,
      user: exploreUserMessage(profile, req.question),
      signal,
      purpose: "explore",
    })) {
      for (const line of guard.push(delta)) yield { type: "text", delta: line };
      if (guard.failure) break; // stops the model call too, so no more cost
    }
    for (const line of guard.end()) yield { type: "text", delta: line };
  } catch (err) {
    if (signal.aborted) return; // the user left; nobody to tell
    if (err instanceof GatewayError) {
      const message =
        err.reason === "timeout"
          ? "The answer is taking too long. Please try again."
          : "I couldn't write an answer just now. Please try again in a minute.";
      yield { type: "error", message };
      return;
    }
    throw err;
  }

  if (guard.failure) {
    // The reason code only: never the answer text (it may echo what the user typed).
    console.warn(`grounding explore: answer replaced by safe summary, reason=${guard.failure}`);
    yield { type: "replace", text: safeSummary(profile) };
  }

  yield* careerNotices(profile);
  yield { type: "sources", sources: careerSources(profile) };
  yield { type: "done" };
}
