// Decides what to do with the O*NET matches for a job the user typed (UC-2 step 2, UC-3 step 1).
// Pure, so it can be unit-tested with `node --test`.
//
// Preeti's choice (Dec 4, 2026): "Ask only when close".
//   - Clear winner: answer about it, and offer the next closest as "Did you mean...?".
//   - Close matches: ask which one first, with 2-4 choices.
// The thresholds come from real search scores (see resolve.test.ts):
//   "electrician" -> Electricians 7.00, next 2.81  (clear)
//   "nurse"       -> Registered Nurses 6.94, Critical Care Nurses 6.72  (close: ask)
//   "customer service representative" -> Credit Authorizers 4.73, Customer Service Representatives 3.70 (ask)

import type { SearchHit } from "../data/retrieval.ts";

export type Resolution =
  | { kind: "none" }
  | { kind: "clear"; hit: SearchHit; alternatives: SearchHit[] }
  | { kind: "ask"; options: SearchHit[] };

const STRONG_SCORE = 4; // a title or alternate-title match; weaker scores come from task text only
const CLOSE_RATIO = 0.75; // the runner-up is "close" if it scores at least 75% of the top match
const OPTION_RATIO = 0.5; // options shown when asking must score at least half the top match
const ALTERNATIVE_RATIO = 0.4; // "Did you mean...?" suggestions after a clear winner

const singular = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim().replace(/s$/, "");

/** Matches worth offering as choices: at least half as strong as the best one. */
export function closeMatches(hits: SearchHit[], max = 4): SearchHit[] {
  return hits.filter((h) => h.score >= OPTION_RATIO * hits[0].score).slice(0, max);
}

export function resolveJob(query: string, hits: SearchHit[]): Resolution {
  if (hits.length === 0) return { kind: "none" };
  const [top, second] = hits;
  // Typing the occupation's own title ("medical assistant" -> "Medical Assistants") is never ambiguous.
  const exactTitle = singular(top.title) === singular(query);
  const clear =
    !second || exactTitle || (top.score >= STRONG_SCORE && second.score < CLOSE_RATIO * top.score);
  if (clear) {
    return {
      kind: "clear",
      hit: top,
      alternatives: hits.slice(1).filter((h) => h.score >= ALTERNATIVE_RATIO * top.score).slice(0, 2),
    };
  }
  const options = closeMatches(hits);
  // Always offer at least two choices when asking.
  return { kind: "ask", options: options.length >= 2 ? options : hits.slice(0, 2) };
}
