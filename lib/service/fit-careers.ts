import "server-only";
import { matchInterests } from "../data/retrieval";
import type { ChatEvent } from "./events";
import { pickForPlan } from "./next-steps";
import {
  answersOnly,
  askActivities,
  chosenInterests,
  fitNextSteps,
  goodMatches,
  matchInput,
  noFitEvents,
  shortlistText,
  type FitAnswers,
} from "./fit";
import { onetSource } from "./sources";

// Transaction Script for "Find careers that fit me" (UC-1, ADR-0007, ADR-0011).
// One database query and no model call: the shortlist is written by code (Preeti's choice).

export async function* fitCareers(a: FitAnswers): AsyncGenerator<ChatEvent> {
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

  yield { type: "text", delta: shortlistText(matches, a) };
  yield { type: "sources", sources: matches.map((m) => onetSource(m.title, m.onet_soc_code)) };
  yield pickForPlan(matches, answersOnly(a), null);
  yield { type: "next_steps", options: fitNextSteps(matches) };
  yield { type: "done" };
}
