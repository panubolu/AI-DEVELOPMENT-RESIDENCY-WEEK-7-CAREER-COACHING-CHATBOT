// Checks the JSON body sent to /api/chat (allow-list: only known fields and values).
// Pure, so it can be unit-tested with `node --test`.

import { cleanCode, cleanQuestion, InvalidInputError } from "../data/validate.ts";

export type ChatRequest = {
  journey: "explore";
  /** O*NET-SOC code of the career the user picked, e.g. 29-1141.00 */
  code: string;
  /** What the user typed, or null for an overview */
  question: string | null;
};

const ALLOWED_FIELDS = new Set(["journey", "code", "question"]);

export function parseChatRequest(body: unknown): ChatRequest {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new InvalidInputError("Request must be a JSON object.");
  }
  const fields = body as Record<string, unknown>;
  for (const key of Object.keys(fields)) {
    if (!ALLOWED_FIELDS.has(key)) throw new InvalidInputError("Request has an unknown field.");
  }
  // B1 builds one journey end-to-end. The others are added in B3.
  if (fields.journey !== "explore") throw new InvalidInputError("Unknown journey.");
  return { journey: "explore", code: cleanCode(fields.code), question: cleanQuestion(fields.question) };
}
