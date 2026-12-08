// The tappable follow-ups and choices that end each turn (UC rule 1: the app leads).
// Built by code, never by the model. Pure, so it can be unit-tested with `node --test`.

import type { SearchHit } from "../data/retrieval.ts";
import type { ChatEvent, Option } from "./events.ts";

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
 * UC-2: after an answer about one career. `alternatives` are close search matches ("Did you mean...?").
 * After an overview, the sections already cover skills, pay and similar careers, so those buttons
 * are left out (Preeti's choice, ADR-0017); after a specific question they stay.
 */
export function exploreNextSteps(code: string, alternatives: SearchHit[] = [], overview = false): Option[] {
  const steps: Option[] = overview
    ? [planFor([code])]
    : [
        { label: "Skills I'd need", request: explore(code, "What skills and knowledge do I need for this career?") },
        { label: "Pay and outlook", request: explore(code, "What are the pay and job outlook?") },
        { label: "Careers like this", request: { journey: "experience", code, similar: true, question: null } },
        planFor([code]),
      ];
  for (const alt of alternatives.slice(0, 1)) steps.push({ label: `Did you mean ${alt.title}?`, request: explore(alt.onet_soc_code) });
  return steps;
}

/** UC-3: "Tell me more" and the "Build my plan" tick box are on each career card (ADR-0017); here, another job. */
export function experienceNextSteps(): Option[] {
  return [{ label: "Try a different job", start: "experience" }];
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

/**
 * ADR-0021: nothing matched as typed, but a title is spelled closely ("electricain").
 * Preeti's choice: always ask, never answer the guess. Up to 3 careers for the corrected word.
 */
export function didYouMean(
  options: SearchHit[],
  toRequest: (code: string) => NonNullable<Option["request"]>,
  start: "explore" | "experience"
): ChatEvent[] {
  return [
    {
      type: "choices",
      question: "I couldn't find that exact job. Did you mean one of these?",
      options: options.slice(0, 3).map((h) => ({ label: `${h.title} (${h.onet_soc_code})`, request: toRequest(h.onet_soc_code) })),
    },
    { type: "next_steps", options: [{ label: "Try another job title", start }] },
    { type: "done" },
  ];
}

/** UC-6: nothing matched the words the user typed. */
export function notFound(start: "explore" | "experience"): ChatEvent[] {
  return [
    { type: "text", delta: "I couldn't find that occupation in my data. Try another job title, or a simpler one (for example \"nurse\" or \"bank teller\")." },
    { type: "next_steps", options: [{ label: "Try another job title", start }, { label: "Find careers that fit me", start: "fit" }] },
    { type: "done" },
  ];
}
