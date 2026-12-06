// The tappable follow-ups and choices that end each turn (UC rule 1: the app leads).
// Built by code, never by the model. Pure, so it can be unit-tested with `node --test`.

import type { RelatedCareer, SearchHit } from "../data/retrieval.ts";
import type { ChatEvent, Option } from "./events.ts";
import type { FitAnswers } from "./fit.ts";

const explore = (code: string, question: string | null = null): Option["request"] => ({ journey: "explore", code, question });

/**
 * B5 (NFR-R1): when the model failed and the safe summary was shown instead, "Try again"
 * comes first and resends the same request, so nothing the user asked is lost. At most 5 steps.
 */
export function withTryAgain(retry: NonNullable<Option["request"]>, steps: Option[], failed: boolean): Option[] {
  return failed ? [{ label: "Try again", request: retry }, ...steps].slice(0, 5) : steps;
}

/** UC-4: a plan for 1-3 careers; `pastCode` when the user gave their most recent job (UC-3). */
export const planFor = (codes: string[], pastCode: string | null = null): Option => ({
  label: "Build my plan",
  request: { journey: "plan", codes: codes.slice(0, 3), answers: null, past_code: pastCode },
});

/**
 * UC-4 (ADR-0016, Preeti's choice): a list of careers gets tick boxes, so the user picks the
 * 1-3 careers for their plan instead of always getting the top 3.
 */
export function pickForPlan(
  careers: { onet_soc_code: string; title: string }[],
  answers: FitAnswers | null,
  pastCode: string | null
): ChatEvent {
  return { type: "pick", careers: careers.map((c) => ({ code: c.onet_soc_code, title: c.title })), answers, past_code: pastCode };
}

/** UC-2: after an answer about one career. `alternatives` are close search matches ("Did you mean...?"). */
export function exploreNextSteps(code: string, alternatives: SearchHit[] = []): Option[] {
  const steps: Option[] = [
    { label: "Skills I'd need", request: explore(code, "What skills and knowledge do I need for this career?") },
    { label: "Pay and outlook", request: explore(code, "What are the pay and job outlook?") },
    { label: "Careers like this", request: { journey: "experience", code, similar: true, question: null } },
    planFor([code]),
  ];
  for (const alt of alternatives.slice(0, 1)) steps.push({ label: `Did you mean ${alt.title}?`, request: explore(alt.onet_soc_code) });
  return steps;
}

/** UC-3: tell me more about the top related careers, or another job. The plan is built from the tick boxes (pickForPlan). */
export function experienceNextSteps(related: RelatedCareer[]): Option[] {
  return [
    ...related.slice(0, 2).map((r) => ({ label: `Tell me more: ${r.title}`, request: explore(r.onet_soc_code) })),
    { label: "Try a different job", start: "experience" as const },
  ];
}

/** "Which one did you mean?" when several careers match closely (Preeti's choice: ask only when close). */
export function whichOne(
  options: SearchHit[],
  toRequest: (code: string) => NonNullable<Option["request"]>
): ChatEvent {
  return {
    type: "choices",
    question: "A few careers match that. Which one did you mean?",
    options: options.map((h) => ({ label: `${h.title} (${h.onet_soc_code})`, request: toRequest(h.onet_soc_code) })),
  };
}

/** UC-6: nothing matched the words the user typed. */
export function notFound(start: "explore" | "experience"): ChatEvent[] {
  return [
    { type: "text", delta: "I couldn't find that occupation in my data. Try another job title, or a simpler one (for example \"nurse\" or \"bank teller\")." },
    { type: "next_steps", options: [{ label: "Try another job title", start }, { label: "Find careers that fit me", start: "fit" }] },
    { type: "done" },
  ];
}
