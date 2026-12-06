import "server-only";
import { careerProfile } from "../data/retrieval";
import { guardedAnswer } from "./answer";
import { exploreSections } from "./cards";
import type { CareerRef } from "./chat-request";
import type { ChatEvent } from "./events";
import { findCareer } from "./find-career";
import { factsFrom } from "./grounding";
import { exploreNextSteps, withTryAgain } from "./next-steps";
import { EXPLORE_SYSTEM, exploreRecord, exploreUserMessage } from "./prompts/explore";
import { safeSummary } from "./safe-summary";
import { careerNotices, careerSources } from "./sources";

// Transaction Script for the "Explore a career" journey (UC-2, ADR-0007).
// Code does the retrieval and refuses in code when the career is not in the data,
// so the model is only called with a real record (ADR-0004).

export const NOT_IN_DATA_MESSAGE =
  "That career isn't in my data. Try searching for it by another job title, and I'll show you careers that are.";

export async function* exploreCareer(
  req: CareerRef & { question: string | null },
  signal: AbortSignal
): AsyncGenerator<ChatEvent> {
  const found = yield* findCareer(req, "explore", (code) => ({ journey: "explore", code, question: req.question }));
  if (!found) return;

  yield { type: "status", message: "Looking up this career in O*NET…" };
  const profile = await careerProfile(found.code);
  if (!profile) {
    // Refuse in code: no model call without a record.
    yield { type: "text", delta: NOT_IN_DATA_MESSAGE };
    yield { type: "sources", sources: [] };
    yield { type: "done" };
    return;
  }

  yield { type: "status", message: `Found ${profile.title}. Writing your answer…` };
  const outcome = yield* guardedAnswer({
    system: EXPLORE_SYSTEM,
    user: exploreUserMessage(profile, req.question),
    facts: factsFrom(exploreRecord(profile), profile.onet_soc_code),
    safeSummary: (reason) => safeSummary(profile, reason),
    signal,
    purpose: "explore",
  });
  if (outcome === "stopped") return;

  // The overview gets the expandable sections, written by code from the record (C2, ADR-0017).
  // An answer to a specific question ("What are the pay and outlook?") stays on its own.
  if (req.question === null) yield { type: "sections", sections: exploreSections(profile) };
  yield* careerNotices(profile);
  yield { type: "sources", sources: careerSources(profile) };
  const retry = { journey: "explore" as const, code: profile.onet_soc_code, question: req.question };
  yield {
    type: "next_steps",
    options: withTryAgain(retry, exploreNextSteps(profile.onet_soc_code, found.alternatives, req.question === null), outcome === "unavailable"),
  };
  yield { type: "done" };
}
