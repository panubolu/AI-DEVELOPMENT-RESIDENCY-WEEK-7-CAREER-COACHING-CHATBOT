// The five "Find careers that fit me" questions (UC-1), asked in the browser one per chat
// turn (Preeti's choice, ADR-0014). The answers are the same fixed values the server checks
// (lib/service/fit.ts), so the labels and the request can never disagree.
// Pure, so it can be unit-tested with `node --test`.

import type { Interest } from "../data/validate.ts";
import { RIASEC } from "../data/validate.ts";
import type { ChatRequest } from "../service/chat-request.ts";
import { ACTIVITIES, AVOID, NO_ANSWERS, SCHOOLING, SETTINGS, WORK_WITH, type FitAnswers } from "../service/fit.ts";

export type FitField = keyof FitAnswers;

export type FitQuestion = {
  field: FitField;
  question: string;
  /** Several answers may be picked (checkboxes and a "Next" button) instead of one tap. */
  multiple: boolean;
  options: { value: string; label: string }[];
  /** The "not sure" / "nothing" button. */
  skipLabel: string;
};

const list = (o: Record<string, { label: string }>) => Object.entries(o).map(([value, { label }]) => ({ value, label }));

export const FIT_QUESTIONS: FitQuestion[] = [
  {
    field: "work_with",
    question: "Do you prefer working with people, information, or things and tools?",
    multiple: false,
    options: list(WORK_WITH),
    skipLabel: "Not sure",
  },
  {
    field: "setting",
    question: "Would you rather work indoors, outdoors, or a mix?",
    multiple: false,
    options: list(SETTINGS),
    skipLabel: "Not sure",
  },
  {
    field: "interests",
    question: "Which activities sound good to you? Pick any that apply.",
    multiple: true,
    options: RIASEC.map((i) => ({ value: i, label: ACTIVITIES[i].label })),
    skipLabel: "Not sure",
  },
  {
    field: "schooling",
    question: "How much more schooling or training are you open to?",
    multiple: false,
    options: list(SCHOOLING),
    skipLabel: "Not sure",
  },
  {
    field: "avoid",
    question: "Is there anything you want to avoid? Pick any that apply.",
    multiple: true,
    options: list(AVOID),
    skipLabel: "Nothing to avoid",
  },
];

export type FitProgress = { step: number; answers: FitAnswers };

export const startFit = (): FitProgress => ({ step: 0, answers: { ...NO_ANSWERS, interests: [], avoid: [] } });

/** The words shown as the user's reply in the chat. */
export function answerLabel(q: FitQuestion, values: string[]): string {
  if (!values.length) return q.skipLabel;
  return values.map((v) => q.options.find((o) => o.value === v)?.label ?? v).join("; ");
}

/**
 * Records the answer to the current question. `values` empty means "not sure" / "nothing".
 * Returns the next step, or the finished request after the last question.
 */
export function answerFit(p: FitProgress, values: string[]): { next: FitProgress } | { request: ChatRequest } {
  const q = FIT_QUESTIONS[p.step];
  const known = values.filter((v) => q.options.some((o) => o.value === v));
  const a: FitAnswers = { ...p.answers };
  if (q.field === "interests") a.interests = known as Interest[];
  else if (q.field === "avoid") a.avoid = known as FitAnswers["avoid"];
  else if (q.field === "work_with") a.work_with = (known[0] ?? null) as FitAnswers["work_with"];
  else if (q.field === "setting") a.setting = (known[0] ?? null) as FitAnswers["setting"];
  else a.schooling = (known[0] ?? null) as FitAnswers["schooling"];

  if (p.step + 1 < FIT_QUESTIONS.length) return { next: { step: p.step + 1, answers: a } };
  return { request: { journey: "fit", ...a } };
}
