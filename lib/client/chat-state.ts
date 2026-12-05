// The chat as a list of turns, and how each streamed event changes the answer being shown.
// Pure, so it can be unit-tested with `node --test`. The chat lives in this tab's memory
// only and is gone when the tab closes (decision D-5): nothing is stored or sent elsewhere.

import type { ChatRequest } from "../service/chat-request.ts";
import type { ChatEvent, Option, Source } from "../service/events.ts";
import { CONNECTION_LOST_MESSAGE } from "./chat-errors.ts";

export type Start = NonNullable<Option["start"]>;

export type UserTurn = { id: number; role: "user"; text: string };

/** A question the browser asks itself, before anything is sent: a fit question or "which job?". */
export type AskTurn =
  | { id: number; role: "ask"; kind: "fit"; step: number }
  | { id: number; role: "ask"; kind: "job"; start: "explore" | "experience"; question: string };

export type BotTurn = {
  id: number;
  role: "bot";
  phase: "working" | "done" | "error";
  /** The latest progress line ("Looking up this career…"). */
  status: string | null;
  text: string;
  /** The answer was swapped for the code-written safe summary (ADR-0009, ADR-0013). */
  replaced: boolean;
  choices: { question: string; options: Option[] } | null;
  notices: string[];
  sources: Source[];
  nextSteps: Option[];
  error: { message: string; retry: boolean } | null;
  /** The request this answers, resent by "Try again". */
  request: ChatRequest;
};

export type Turn = UserTurn | AskTurn | BotTurn;

export const JOB_QUESTIONS: Record<"explore" | "experience", string> = {
  explore: 'Which career would you like to explore? Type a job title, for example "nurse" or "data analyst".',
  experience: "What was your most recent job? Type the job title, and I'll find careers that use the same skills.",
};

export function botTurn(id: number, request: ChatRequest): BotTurn {
  return {
    id,
    role: "bot",
    phase: "working",
    status: null,
    text: "",
    replaced: false,
    choices: null,
    notices: [],
    sources: [],
    nextSteps: [],
    error: null,
    request,
  };
}

/** The answer after one more event. Never changes the turn it is given. */
export function applyEvent(t: BotTurn, e: ChatEvent): BotTurn {
  switch (e.type) {
    case "status":
      return { ...t, status: e.message };
    case "text":
      // Checked lines arrive with their own line breaks (lib/service/grounding.ts).
      return { ...t, text: t.text + e.delta };
    case "replace":
      return { ...t, text: e.text, replaced: true };
    case "choices":
      return { ...t, choices: { question: e.question, options: e.options } };
    case "notice":
      return { ...t, notices: [...t.notices, e.message] };
    case "sources":
      return { ...t, sources: e.sources };
    case "next_steps":
      return { ...t, nextSteps: e.options };
    case "done":
      return { ...t, phase: "done", status: null };
    case "error":
      return { ...t, phase: "error", status: null, error: { message: e.message, retry: e.retry === true } };
  }
}

/** The request failed before streaming (HTTP error) or the user's connection dropped. */
export function failTurn(t: BotTurn, message: string, retry: boolean): BotTurn {
  return { ...t, phase: "error", status: null, error: { message, retry } };
}

/** The stream ended with neither "done" nor "error": treat it as a dropped connection. */
export function endTurn(t: BotTurn): BotTurn {
  return t.phase === "working" ? failTurn(t, CONNECTION_LOST_MESSAGE, true) : t;
}

export const STOPPED_MESSAGE = "You stopped this answer.";

/** The user pressed "Stop": keep what was shown, and say it was stopped. */
export function stopTurn(t: BotTurn): BotTurn {
  return t.phase === "working" ? { ...t, phase: "done", status: null, notices: [...t.notices, STOPPED_MESSAGE] } : t;
}

/** What a screen reader hears when the answer finishes (polite live region). */
export function finishedMessage(t: BotTurn): string {
  if (t.phase === "error") return t.error?.message ?? "";
  if (t.notices.includes(STOPPED_MESSAGE)) return "Answer stopped.";
  if (t.choices) return `${t.choices.question} ${t.choices.options.length} choices below.`;
  return t.nextSteps.length ? `Answer ready. ${t.nextSteps.length} next steps below.` : "Answer ready.";
}
