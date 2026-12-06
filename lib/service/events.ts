// The labelled events that /api/chat streams to the browser (Server-Sent Events).
// Pure: only a type import, so it can be unit-tested with `node --test`.
//
//   status      short progress line, sent within 1 second (NFR: progress < 1 s)
//   text        a checked line of the answer (ADR-0009)
//   replace     the answer failed the grounding check: replace ALL answer text shown so far with this
//   choices     the app needs one answer before it can go on (e.g. "Which one did you mean?")
//   notice      a fixed message from the app about a gap in the data (exact wording, never from the model)
//   sources     the records the answer was built from (O*NET, BLS)
//   cards       a list of careers as cards, each with "Tell me more" and a tick box for "Build my plan" (D3, ADR-0016/0017)
//   sections    expandable sections about one career, written by code from its record (C2, ADR-0017)
//   next_steps  2-5 tappable follow-ups (UC rule 1: the app leads)
//   done        the turn is complete
//   error       a friendly message; never internal details. Ends the turn. retry: true = offer "Try again"

import type { ChatRequest } from "./chat-request.ts";
import type { FitAnswers } from "./fit.ts";

/** A plan covers 1 to 3 careers (UC-4; the server checks this again in chat-request.ts). */
export const PLAN_MAX_CAREERS = 3;

/**
 * One career card (D3). Every word comes from the records, laid out by code: `summary` is
 * O*NET's one-line description, `details` are labelled facts such as "Why it fits".
 */
export type CareerCard = { code: string; title: string; summary: string | null; details: { label: string; text: string }[] };

/** One expandable section about a career (C2), e.g. "What you'd do" with its tasks. */
export type Section = { title: string; items: string[] };

export type Source = {
  /** e.g. "O*NET 31.0" or "BLS OEWS, May 2025" */
  publisher: string;
  /** e.g. "Registered Nurses (29-1141.00)" */
  label: string;
  /** Extra context, e.g. "Figures are for the wider BLS group ..." */
  note?: string;
  url?: string;
};

/**
 * A tappable option. `request` is sent back to /api/chat as-is when tapped.
 * `start` opens a guided journey's first question in the browser instead.
 */
export type Option = { label: string; request?: ChatRequest; start?: "explore" | "experience" | "fit" };

export type ChatEvent =
  | { type: "status"; message: string }
  | { type: "text"; delta: string }
  | { type: "replace"; text: string }
  | { type: "choices"; question: string; options: Option[] }
  | { type: "notice"; message: string }
  | { type: "sources"; sources: Source[] }
  /** The browser sends { journey: "plan", codes: <the ticked codes>, answers, past_code }. */
  | { type: "cards"; careers: CareerCard[]; answers: FitAnswers | null; past_code: string | null }
  | { type: "sections"; sections: Section[] }
  | { type: "next_steps"; options: Option[] }
  | { type: "done" }
  /** retry: true means the browser should offer "Try again", resending the same request (NFR-R1). */
  | { type: "error"; message: string; retry?: boolean };

/** One SSE frame. JSON.stringify escapes line breaks, so `data:` is always a single line. */
export function encodeEvent(event: ChatEvent): string {
  const { type, ...data } = event;
  return `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
}
