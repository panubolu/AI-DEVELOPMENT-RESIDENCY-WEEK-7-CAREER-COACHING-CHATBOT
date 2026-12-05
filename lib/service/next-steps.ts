// The tappable follow-ups and choices that end each turn (UC rule 1: the app leads).
// Built by code, never by the model. Pure, so it can be unit-tested with `node --test`.
// "Build my plan" (UC-4) is added in the second B3 pull request.

import type { RelatedCareer, SearchHit } from "../data/retrieval.ts";
import type { ChatEvent, Option } from "./events.ts";

const explore = (code: string, question: string | null = null): Option["request"] => ({ journey: "explore", code, question });

/** UC-2: after an answer about one career. `alternatives` are close search matches ("Did you mean...?"). */
export function exploreNextSteps(code: string, alternatives: SearchHit[] = []): Option[] {
  const steps: Option[] = [
    { label: "Skills I'd need", request: explore(code, "What skills and knowledge do I need for this career?") },
    { label: "Pay and outlook", request: explore(code, "What are the pay and job outlook?") },
    { label: "Careers like this", request: { journey: "experience", code, similar: true, question: null } },
  ];
  for (const alt of alternatives.slice(0, 1)) steps.push({ label: `Did you mean ${alt.title}?`, request: explore(alt.onet_soc_code) });
  return steps;
}

/** UC-3: tell me more about the top related careers, then start over with another job. */
export function experienceNextSteps(related: RelatedCareer[]): Option[] {
  return [
    ...related.slice(0, 3).map((r) => ({ label: `Tell me more: ${r.title}`, request: explore(r.onet_soc_code) })),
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
