// Checks the JSON body sent to /api/chat (allow-list: only known fields and values).
// Pure, so it can be unit-tested with `node --test`.
//
// A career is named either by its O*NET code (after a tap) or by the words the user typed
// (`job`), which the app then matches to O*NET occupations.

import { cleanCode, cleanCodes, cleanInterests, cleanQuery, cleanQuestion, InvalidInputError } from "../data/validate.ts";
import { AVOID, FIT_ASK, MIN_PAY, SCHOOLING, SETTINGS, WORK_WITH, type Avoid, type FitAnswers, type FitAsk } from "./fit.ts";

export type CareerRef = { code: string; job?: undefined } | { job: string; code?: undefined };

export type ChatRequest =
  /** UC-2 Explore a career. question null means "give me an overview". */
  | ({ journey: "explore"; question: string | null } & CareerRef)
  /** UC-3 Use my experience. similar: true for "careers like this one" from UC-2 instead of "my past job". */
  | ({ journey: "experience"; similar: boolean; question: string | null } & CareerRef)
  /** UC-1 Find careers that fit me: the guided answers. `ask` (S-1) asks a filter question instead of matching. */
  | ({ journey: "fit"; ask?: FitAsk } & FitAnswers)
  /** UC-4 Build my plan for 1-3 careers, with the UC-1 answers or the UC-3 past job when known. */
  | { journey: "plan"; codes: string[]; answers: FitAnswers | null; past_code: string | null }
  /** UC-5 A typed question: the app works out which journey fits. */
  | { journey: "message"; message: string };

const FIT_FIELDS = ["work_with", "setting", "interests", "schooling", "avoid", "min_pay"];

const FIELDS: Record<string, Set<string>> = {
  explore: new Set(["journey", "code", "job", "question"]),
  experience: new Set(["journey", "code", "job", "similar", "question"]),
  fit: new Set(["journey", "ask", ...FIT_FIELDS]),
  plan: new Set(["journey", "codes", "answers", "past_code"]),
  message: new Set(["journey", "message"]),
};

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function careerRef(fields: Record<string, unknown>): CareerRef {
  const hasCode = fields.code !== undefined && fields.code !== null;
  const hasJob = fields.job !== undefined && fields.job !== null;
  if (hasCode === hasJob) throw new InvalidInputError("Send either a career code or a job title.");
  return hasCode ? { code: cleanCode(fields.code) } : { job: cleanQuery(fields.job) };
}

/** One of the fixed answers in `choices`, or null for "not sure". */
function oneOf<T extends object>(choices: T, value: unknown, what: string): keyof T | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string" || !Object.hasOwn(choices, value)) throw new InvalidInputError(`Unknown ${what}.`);
  return value as keyof T;
}

/** The UC-1 answers, from a fit request or the `answers` of a plan request. */
export function parseFitAnswers(fields: Record<string, unknown>): FitAnswers {
  const interests =
    fields.interests === undefined || fields.interests === null || (Array.isArray(fields.interests) && fields.interests.length === 0)
      ? []
      : cleanInterests(fields.interests);

  let avoid: Avoid[] = [];
  if (fields.avoid !== undefined && fields.avoid !== null) {
    const list = fields.avoid;
    if (!Array.isArray(list) || list.length > Object.keys(AVOID).length) throw new InvalidInputError("Unknown things to avoid.");
    avoid = [...new Set(list.map((v) => oneOf(AVOID, v, "thing to avoid") ?? invalid("Unknown thing to avoid.")))];
  }

  return {
    work_with: oneOf(WORK_WITH, fields.work_with, "answer"),
    setting: oneOf(SETTINGS, fields.setting, "work setting"),
    interests,
    schooling: oneOf(SCHOOLING, fields.schooling, "schooling answer"),
    avoid,
    min_pay: oneOf(MIN_PAY, fields.min_pay, "pay level"),
  };
}

/** S-1: which filter question to ask, if any. */
function parseAsk(value: unknown): FitAsk | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string" || !(FIT_ASK as readonly string[]).includes(value)) invalid("Unknown filter question.");
  return value as FitAsk;
}

function invalid(message: string): never {
  throw new InvalidInputError(message);
}

function parsePlan(fields: Record<string, unknown>): ChatRequest {
  let answers: FitAnswers | null = null;
  if (fields.answers !== undefined && fields.answers !== null) {
    if (!isObject(fields.answers)) invalid("answers must be an object.");
    for (const key of Object.keys(fields.answers)) {
      if (!FIT_FIELDS.includes(key)) invalid("answers has an unknown field.");
    }
    answers = parseFitAnswers(fields.answers);
  }
  const pastCode = fields.past_code === undefined || fields.past_code === null ? null : cleanCode(fields.past_code);
  return { journey: "plan", codes: cleanCodes(fields.codes), answers, past_code: pastCode };
}

export function parseChatRequest(body: unknown): ChatRequest {
  if (!isObject(body)) throw new InvalidInputError("Request must be a JSON object.");
  const fields = body;
  const journey = fields.journey;
  if (typeof journey !== "string" || !Object.hasOwn(FIELDS, journey)) throw new InvalidInputError("Unknown journey.");
  for (const key of Object.keys(fields)) {
    if (!FIELDS[journey].has(key)) throw new InvalidInputError("Request has an unknown field.");
  }

  if (journey === "explore") return { journey, question: cleanQuestion(fields.question), ...careerRef(fields) };
  if (journey === "experience") {
    if (fields.similar !== undefined && typeof fields.similar !== "boolean") throw new InvalidInputError("similar must be true or false.");
    return { journey, similar: fields.similar === true, question: cleanQuestion(fields.question), ...careerRef(fields) };
  }
  if (journey === "fit") {
    const ask = parseAsk(fields.ask);
    return ask ? { journey, ...parseFitAnswers(fields), ask } : { journey, ...parseFitAnswers(fields) };
  }
  if (journey === "plan") return parsePlan(fields);
  const message = cleanQuestion(fields.message);
  if (message === null) throw new InvalidInputError("Type a question first.");
  return { journey: "message", message };
}
