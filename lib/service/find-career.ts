import "server-only";
import { searchOccupations, type SearchHit } from "../data/retrieval";
import type { CareerRef } from "./chat-request";
import type { ChatEvent, Option } from "./events";
import { notFound, whichOne } from "./next-steps";
import { resolveJob } from "./resolve";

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
    yield* notFound(start);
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
