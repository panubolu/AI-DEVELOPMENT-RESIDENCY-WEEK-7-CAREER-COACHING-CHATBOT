import "server-only";
import { RetrievalError } from "../data/retrieval";
import { buildPlan } from "./build-plan";
import type { ChatRequest } from "./chat-request";
import { fitCareers } from "./fit-careers";
import type { ChatEvent } from "./events";
import { exploreCareer } from "./explore-career";
import { DATA_UNAVAILABLE } from "./find-career";
import { routeMessage } from "./route-message";
import { relatedCareersJourney } from "./related-careers";

/** Runs one chat turn: picks the journey's Transaction Script (ADR-0007). */
export async function* runChat(req: ChatRequest, signal: AbortSignal): AsyncGenerator<ChatEvent> {
  try {
    if (req.journey === "explore") yield* exploreCareer(req, signal);
    else if (req.journey === "experience") yield* relatedCareersJourney(req, signal);
    else if (req.journey === "fit") yield* fitCareers(req);
    else if (req.journey === "plan") yield* buildPlan(req, signal);
    else yield* routeMessage(req.message, signal);
  } catch (err) {
    // NFR-R2: if the database can't be reached, say so instead of answering without data.
    if (err instanceof RetrievalError) {
      yield DATA_UNAVAILABLE;
      return;
    }
    throw err;
  }
}
