import "server-only";
import { searchOccupations, suggestTitle, type SearchHit } from "../data/retrieval";
import type { CareerRef } from "./chat-request";
import type { ChatEvent, Option } from "./events";
import { didYouMean, notFound, whichOne } from "./next-steps";
import { closeMatches, resolveJob } from "./resolve";

// Shared step for every journey that starts from one career (ADR-0007: shared helpers).
// A tapped code is used as-is; typed words are matched to O*NET occupations first.
// Yields the events for "not found" or "which one?" and returns null; otherwise returns the code.

export type FoundCareer = { code: string; alternatives: SearchHit[] };

export async function* findCareer(
  ref: CareerRef,
  start: "explore" | "experience",
  toRequest: (code: string) => NonNullable<Option["request"]>
): AsyncGenerator<ChatEvent, FoundCareer | null> {
  if (ref.code !== undefined) return { code: ref.code, alternatives: [] };

  yield { type: "status", message: "Finding that job in O*NET…" };
  const hits = await searchOccupations(ref.job, 5);
  const result = resolveJob(ref.job, hits);
  if (result.kind === "none") {
    // ADR-0021: maybe a typo. Find the closest spelled title, search for that word the normal
    // way (so the ranking rules still apply), and ask. Two more queries, only on a miss.
    const suggestion = await suggestTitle(ref.job);
    const corrected = suggestion && suggestion.toLowerCase() !== ref.job.toLowerCase() ? closeMatches(await searchOccupations(suggestion, 5), 3) : [];
    if (corrected.length > 0) yield* didYouMean(corrected, toRequest, start);
    else yield* notFound(start);
    return null;
  }
  if (result.kind === "ask") {
    yield whichOne(result.options, toRequest);
    yield { type: "done" };
    return null;
  }
  return { code: result.hit.onet_soc_code, alternatives: result.alternatives };
}

export const DATA_UNAVAILABLE: ChatEvent = {
  type: "error",
  message: "Career data isn't available right now. Please try again in a minute.",
  retry: true,
};
