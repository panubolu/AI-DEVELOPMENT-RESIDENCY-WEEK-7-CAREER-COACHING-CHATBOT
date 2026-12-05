// Checks the JSON body sent to /api/chat (allow-list: only known fields and values).
// Pure, so it can be unit-tested with `node --test`.
//
// A career is named either by its O*NET code (after a tap) or by the words the user typed
// (`job`), which the app then matches to O*NET occupations.

import { cleanCode, cleanQuery, cleanQuestion, InvalidInputError } from "../data/validate.ts";

export type CareerRef = { code: string; job?: undefined } | { job: string; code?: undefined };

export type ChatRequest =
  /** UC-2 Explore a career. question null means "give me an overview". */
  | ({ journey: "explore"; question: string | null } & CareerRef)
  /** UC-3 Use my experience. similar: true for "careers like this one" from UC-2 instead of "my past job". */
  | ({ journey: "experience"; similar: boolean; question: string | null } & CareerRef)
  /** UC-5 A typed question: the app works out which journey fits. */
  | { journey: "message"; message: string };

const FIELDS: Record<string, Set<string>> = {
  explore: new Set(["journey", "code", "job", "question"]),
  experience: new Set(["journey", "code", "job", "similar", "question"]),
  message: new Set(["journey", "message"]),
};

function careerRef(fields: Record<string, unknown>): CareerRef {
  const hasCode = fields.code !== undefined && fields.code !== null;
  const hasJob = fields.job !== undefined && fields.job !== null;
  if (hasCode === hasJob) throw new InvalidInputError("Send either a career code or a job title.");
  return hasCode ? { code: cleanCode(fields.code) } : { job: cleanQuery(fields.job) };
}

export function parseChatRequest(body: unknown): ChatRequest {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new InvalidInputError("Request must be a JSON object.");
  }
  const fields = body as Record<string, unknown>;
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
  const message = cleanQuestion(fields.message);
  if (message === null) throw new InvalidInputError("Type a question first.");
  return { journey: "message", message };
}
