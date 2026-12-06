// The chat as a list of turns, and how each streamed event changes the answer being shown.
// Pure, so it can be unit-tested with `node --test`. The chat lives in this tab's memory
// only and is gone when the tab closes (decision D-5): nothing is stored or sent elsewhere.

import type { ChatRequest } from "../service/chat-request.ts";
import { PLAN_MAX_CAREERS, type ChatEvent, type Option, type Section, type Source } from "../service/events.ts";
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
  /** Career cards, each with a tick box for "Build my plan" (ADR-0016, ADR-0017). */
  cards: Cards | null;
  /** The overview's expandable sections, written by code from the record (ADR-0017). */
  sections: Section[];
  nextSteps: Option[];
  error: { message: string; retry: boolean } | null;
  /** The request this answers, resent by "Try again". */
  request: ChatRequest;
};

export type Turn = UserTurn | AskTurn | BotTurn;

export type Cards = Omit<Extract<ChatEvent, { type: "cards" }>, "type">;

/** What is wrong with ticking `count` careers, or null when the plan can be built (UC-4: 1 to 3). */
export function pickProblem(count: number): string | null {
  if (count === 0) return "Tick at least 1 career for your plan.";
  if (count > PLAN_MAX_CAREERS) return `A plan covers up to ${PLAN_MAX_CAREERS} careers. Untick ${count - PLAN_MAX_CAREERS === 1 ? "1 career" : `${count - PLAN_MAX_CAREERS} careers`} to go on.`;
  return null;
}

/** The plan request for the ticked careers, in the order they are listed (best match first). */
export function planRequest(cards: Cards, ticked: string[]): ChatRequest {
  const codes = cards.careers.map((c) => c.code).filter((code) => ticked.includes(code));
  return { journey: "plan", codes, answers: cards.answers, past_code: cards.past_code };
}

/** What the chat shows as the user's reply, e.g. "Build my plan: Tutors and Cashiers". */
export function planLabel(cards: Cards, ticked: string[]): string {
  const titles = cards.careers.filter((c) => ticked.includes(c.code)).map((c) => c.title);
  const list = titles.length > 1 ? `${titles.slice(0, -1).join(", ")} and ${titles.at(-1)}` : titles[0];
  return `Build my plan: ${list}`;
}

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
    cards: null,
    sections: [],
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
    case "cards":
      return { ...t, cards: { careers: e.careers, answers: e.answers, past_code: e.past_code } };
    case "sections":
      return { ...t, sections: e.sections };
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
  if (t.cards) {
    const n = t.cards.careers.length;
    return `Answer ready. ${n === 1 ? "1 career" : `${n} careers`} below. Tick up to ${PLAN_MAX_CAREERS} to build your plan, or choose a next step.`;
  }
  if (t.sections.length) return `Answer ready. ${t.sections.length} sections of details below.`;
  return t.nextSteps.length ? `Answer ready. ${t.nextSteps.length} next steps below.` : "Answer ready.";
}
