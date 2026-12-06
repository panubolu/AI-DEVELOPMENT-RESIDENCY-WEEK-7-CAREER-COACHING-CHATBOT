import "server-only";
import { careerProfile, relatedBySkills } from "../data/retrieval";
import { guardedAnswer } from "./answer";
import type { CareerRef } from "./chat-request";
import type { ChatEvent } from "./events";
import { findCareer } from "./find-career";
import { CLAIMS_USER_SKILL, factsFrom } from "./grounding";
import { cardsEvent, relatedCards } from "./cards";
import { experienceNextSteps, withTryAgain } from "./next-steps";
import { EXPERIENCE_SYSTEM, experienceRecord, experienceUserMessage } from "./prompts/experience";
import { experienceSafeSummary } from "./safe-summary";
import { experienceSources } from "./sources";

// Transaction Script for "Use my experience" (UC-3) and "Careers like this" (ADR-0007).
// O*NET related occupations, ranked by shared skills and knowledge (A3), with gaps.

const RELATED_COUNT = 5; // UC-3: show 3-5 careers

export async function* relatedCareersJourney(
  req: CareerRef & { similar: boolean; question: string | null },
  signal: AbortSignal
): AsyncGenerator<ChatEvent> {
  const found = yield* findCareer(req, "experience", (code) => ({
    journey: "experience",
    code,
    similar: req.similar,
    question: req.question,
  }));
  if (!found) return;

  yield { type: "status", message: "Finding careers that use the same skills…" };
  // Two independent lookups, run in parallel.
  const [start, related] = await Promise.all([careerProfile(found.code), relatedBySkills(found.code, RELATED_COUNT)]);
  if (!start || related.length === 0) {
    // Refuse in code: no model call without records.
    yield { type: "text", delta: "I don't have related careers for that job in my data. Try another job title." };
    yield { type: "next_steps", options: [{ label: "Try a different job", start: "experience" }] };
    yield { type: "done" };
    return;
  }

  const framing = req.similar ? "similar" : "past_job";
  yield { type: "status", message: `Found ${related.length} careers related to ${start.title}. Writing your answer…` };
  const outcome = yield* guardedAnswer({
    system: EXPERIENCE_SYSTEM,
    user: experienceUserMessage(start, related, framing, req.question),
    // UC-3 acceptance criterion, enforced in code: never claim the user has a skill.
    facts: factsFrom(experienceRecord(start, related, framing), start.onet_soc_code, CLAIMS_USER_SKILL),
    safeSummary: (reason) => experienceSafeSummary(start, related, reason),
    signal,
    purpose: "experience",
    // A short answer since ADR-0017: the cards carry each career's skills and gaps.
    // Room to spare, because a cut-off answer is replaced by the safe summary.
    maxTokens: 500,
  });
  if (outcome === "stopped") return;

  yield { type: "sources", sources: experienceSources(start, related) };
  const retry = { journey: "experience" as const, code: start.onet_soc_code, similar: req.similar, question: req.question };
  // `past_code` is the user's most recent job; null for "Careers like this" (not their job).
  yield cardsEvent(relatedCards(related, start.title), null, req.similar ? null : start.onet_soc_code);
  yield { type: "next_steps", options: withTryAgain(retry, experienceNextSteps(), outcome === "unavailable") };
  yield { type: "done" };
}
