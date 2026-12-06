import "server-only";
import { searchOccupations } from "../data/retrieval";
import type { ChatEvent, Option } from "./events";
import { exploreCareer } from "./explore-career";
import { NO_ANSWERS } from "./fit";
import { fitCareers } from "./fit-careers";
import { completeJson, GatewayError } from "./gateway";
import { parseRoute, ROUTE_SCHEMA, ROUTE_SYSTEM, routeUserMessage, typedQuestion } from "./prompts/route";
import { relatedCareersJourney } from "./related-careers";
import { closeMatches } from "./resolve";

// Transaction Script for a typed question (UC-5, ADR-0004, ADR-0007).
// Model call 1 picks the journey and search terms (structured output, validated in code).
// Code then runs that journey, which makes at most one more model call: two in total.

const START_OPTIONS: Option[] = [
  { label: "Find careers that fit me", start: "fit" },
  { label: "Explore a career", start: "explore" },
  { label: "Use my experience", start: "experience" },
];

export async function* routeMessage(message: string, signal: AbortSignal): AsyncGenerator<ChatEvent> {
  yield { type: "status", message: "Reading your question…" };

  let route;
  try {
    route = parseRoute(
      await completeJson({
        system: ROUTE_SYSTEM,
        user: routeUserMessage(message),
        schemaName: "route",
        schema: ROUTE_SCHEMA,
        maxTokens: 120,
        signal,
        purpose: "route",
      })
    );
  } catch (err) {
    if (signal.aborted) return;
    if (err instanceof GatewayError) {
      yield { type: "error", message: "I couldn't read your question just now. Please try again in a minute.", retry: true };
      return;
    }
    throw err;
  }
  console.info(`route: journey=${route.journey} terms=${route.searchTerms ? "yes" : "no"}`); // no user text

  const { journey, searchTerms } = route;

  if (journey === "explore_career" && searchTerms) {
    yield* exploreCareer({ job: searchTerms, question: typedQuestion(message, searchTerms) }, signal);
    return;
  }
  if (journey === "use_my_experience" && searchTerms) {
    yield* relatedCareersJourney({ job: searchTerms, similar: false, question: message }, signal);
    return;
  }
  if (journey === "find_careers_that_fit") {
    // The work they describe is the most specific clue (ADR-0010), so search for it first.
    // The interest types the message shows (UC-1, ADR-0011) are one tap away, or used
    // straight away when the search finds nothing. Live testing: interests alone turned
    // "painting signs and fixing up old furniture" into Models and Dancers.
    yield { type: "status", message: "Finding careers that match what you described…" };
    const hits = searchTerms ? closeMatches(await searchOccupations(searchTerms, 5)) : [];
    const byInterests = { ...NO_ANSWERS, interests: route.interestTypes };
    if (hits.length === 0 && route.interestTypes.length > 0) {
      yield* fitCareers(byInterests);
      return;
    }
    if (hits.length > 0) {
      yield {
        type: "choices",
        question: "These careers in my data match what you described. Which one would you like to explore?",
        options: hits.map((h) => ({
          label: `${h.title} (${h.onet_soc_code})`,
          request: { journey: "explore", code: h.onet_soc_code, question: null },
        })),
      };
      const next: Option[] = [{ label: "Answer a few questions instead", start: "fit" }];
      if (route.interestTypes.length > 0) next.unshift({ label: "Careers that match my interests", request: { journey: "fit", ...byInterests } });
      yield { type: "next_steps", options: next };
      yield { type: "done" };
      return;
    }
  }
  if (journey === "out_of_scope") {
    yield {
      type: "text",
      delta: "That isn't in my data. I can tell you what a career involves, its pay and outlook, or which careers use your experience.",
    };
    yield { type: "next_steps", options: START_OPTIONS };
    yield { type: "done" };
    return;
  }
  if (journey === "build_plan") {
    yield { type: "text", delta: "I can build a plan once we've picked 1 to 3 careers. Let's find them first." };
    yield { type: "next_steps", options: START_OPTIONS };
    yield { type: "done" };
    return;
  }
  // unclear, or a journey without a job to search for: one clarifying question (UC-5).
  yield { type: "choices", question: "What would you like to do?", options: START_OPTIONS };
  yield { type: "done" };
}
