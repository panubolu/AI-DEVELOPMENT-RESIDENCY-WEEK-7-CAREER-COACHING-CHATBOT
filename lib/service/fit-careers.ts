import "server-only";
import { careerProfiles, matchInterests } from "../data/retrieval";
import { cardsEvent, fitCards } from "./cards";
import type { ChatEvent } from "./events";
import {
  answersOnly,
  askActivities,
  askFilter,
  chosenInterests,
  fitNextSteps,
  goodMatches,
  matchInput,
  noFitEvents,
  shortlistIntro,
  SHORTLIST_SIZE,
  type FitAnswers,
  type FitAsk,
} from "./fit";
import { fitSources } from "./sources";

// Transaction Script for "Find careers that fit me" (UC-1, ADR-0007, ADR-0011).
// No model call: the shortlist is written by code (Preeti's choice) and shown as cards (D3, ADR-0017).
// Two queries, one after the other: the match, then the records of the (at most 5) matches in
// one query, for pay with its source and year. Never one query per career.

export async function* fitCareers(a: FitAnswers & { ask?: FitAsk }): AsyncGenerator<ChatEvent> {
  // S-1 (ADR-0020): "Filter by pay" / "Change schooling" only ask the question: no query, no model call.
  if (a.ask) {
    yield askFilter(answersOnly(a), a.ask);
    yield { type: "done" };
    return;
  }
  if (chosenInterests(a).length === 0) {
    yield askActivities(a);
    yield { type: "done" };
    return;
  }

  yield { type: "status", message: "Matching your answers to careers in O*NET…" };
  const matches = goodMatches(await matchInterests(matchInput(a)));
  if (matches.length === 0) {
    yield* noFitEvents(a);
    return;
  }
  const profiles = await careerProfiles(matches.map((m) => m.onet_soc_code), SHORTLIST_SIZE);

  yield { type: "text", delta: shortlistIntro(matches, a) };
  yield cardsEvent(fitCards(matches, profiles, a), answersOnly(a), null);
  yield { type: "sources", sources: fitSources(matches, profiles) };
  yield { type: "next_steps", options: fitNextSteps(answersOnly(a)) };
  yield { type: "done" };
}
