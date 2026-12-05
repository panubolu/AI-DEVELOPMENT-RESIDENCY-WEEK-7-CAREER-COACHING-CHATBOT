import "server-only";
import { careerProfile, careerProfiles, compareSkills } from "../data/retrieval";
import { guardedAnswer } from "./answer";
import type { ChatEvent, Option } from "./events";
import type { FitAnswers } from "./fit";
import { CLAIMS_USER_SKILL, factsFrom } from "./grounding";
import { PLAN_SYSTEM, planCareers, planRecord, planUserMessage } from "./prompts/plan";
import { withTryAgain } from "./next-steps";
import { planSafeSummary } from "./safe-summary";
import { careerSources } from "./sources";

// Transaction Script for "Build my plan" (UC-4, ADR-0007, ADR-0011).
// Up to three queries, run in parallel and never one per career; then one model call,
// checked by the grounding guard, with a plan written by code as the fallback.

// Up to 3 careers plus sources: about 900 tokens for 2 careers and 1,300 for 3 in live
// testing. Room to spare, because a plan that is cut off is replaced by the code-written plan.
const PLAN_MAX_TOKENS = 1800;

export async function* buildPlan(
  req: { codes: string[]; answers: FitAnswers | null; past_code: string | null },
  signal: AbortSignal
): AsyncGenerator<ChatEvent> {
  yield { type: "status", message: "Gathering the records for your plan…" };
  const [profiles, comparisons, past] = await Promise.all([
    careerProfiles(req.codes),
    req.past_code ? compareSkills(req.past_code, req.codes) : Promise.resolve([]),
    req.past_code ? careerProfile(req.past_code) : Promise.resolve(null),
  ]);
  if (profiles.length === 0) {
    // Refuse in code: no model call without records.
    yield { type: "text", delta: "I couldn't find those careers in my data, so I can't build a plan for them." };
    yield { type: "next_steps", options: [{ label: "Find careers that fit me", start: "fit" }, { label: "Explore a career", start: "explore" }] };
    yield { type: "done" };
    return;
  }

  const careers = planCareers(profiles, comparisons, req.answers, past);
  yield { type: "status", message: `Writing your plan for ${profiles.length === 1 ? "1 career" : `${profiles.length} careers`}…` };
  const outcome = yield* guardedAnswer({
    system: PLAN_SYSTEM,
    user: planUserMessage(careers, past),
    // Never claim the user has a skill (UC-3, UC-4).
    facts: factsFrom(planRecord(careers, past), profiles[0].onet_soc_code, CLAIMS_USER_SKILL),
    safeSummary: (reason) => planSafeSummary(careers, past, reason),
    signal,
    purpose: "plan",
    maxTokens: PLAN_MAX_TOKENS,
  });
  if (outcome === "stopped") return;

  yield { type: "sources", sources: profiles.flatMap(careerSources) };
  const next: Option[] = [
    ...profiles.map((p) => ({ label: `Tell me more: ${p.title}`, request: { journey: "explore" as const, code: p.onet_soc_code, question: null } })),
    { label: "Find more careers", start: "fit" },
  ];
  const retry = { journey: "plan" as const, codes: req.codes, answers: req.answers, past_code: req.past_code };
  yield { type: "next_steps", options: withTryAgain(retry, next, outcome === "unavailable") };
  yield { type: "done" };
}
