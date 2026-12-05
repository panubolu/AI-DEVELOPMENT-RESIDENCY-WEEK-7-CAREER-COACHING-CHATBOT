// Input checks for the retrieval layer. Pure functions with no imports, so they can
// be unit-tested with `node --test` outside Next.js.
//
// Every value that reaches the database is checked here first (OWASP input validation:
// allow-list, length limits, type checks). The SQL functions also cap lengths and
// counts, so this is a second, earlier line of defence.

export const RIASEC = ["Realistic", "Investigative", "Artistic", "Social", "Enterprising", "Conventional"] as const;
export type Interest = (typeof RIASEC)[number];

export class InvalidInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidInputError";
  }
}

const MAX_QUERY_CHARS = 200;
const ONET_CODE = /^\d{2}-\d{4}\.\d{2}$/;
const WORK_CONTEXT_ID = /^4\.C\.\d(\.[a-z0-9]+){1,4}$/;
// Unicode control characters (except ordinary spaces) are removed from search text.
const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f]/g;

export function cleanQuery(value: unknown): string {
  if (typeof value !== "string") throw new InvalidInputError("Search text must be text.");
  const cleaned = value.replace(CONTROL_CHARS, " ").replace(/\s+/g, " ").trim();
  if (cleaned.length === 0) throw new InvalidInputError("Search text is empty.");
  if (cleaned.length > MAX_QUERY_CHARS) throw new InvalidInputError(`Search text is longer than ${MAX_QUERY_CHARS} characters.`);
  return cleaned;
}

const MAX_QUESTION_CHARS = 500;

/** A question the user typed about a career. Optional: null means "give me an overview". */
export function cleanQuestion(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new InvalidInputError("Question must be text.");
  // Keep line breaks out too: the question is placed inside the prompt as one block of data.
  const cleaned = value.replace(CONTROL_CHARS, " ").replace(/\s+/g, " ").trim();
  if (cleaned.length === 0) return null;
  if (cleaned.length > MAX_QUESTION_CHARS) throw new InvalidInputError(`Question is longer than ${MAX_QUESTION_CHARS} characters.`);
  return cleaned;
}

export function cleanCode(value: unknown): string {
  if (typeof value !== "string" || !ONET_CODE.test(value)) {
    throw new InvalidInputError("Career code must look like 29-1141.00.");
  }
  return value;
}

/** 1 to `max` different career codes, in the order given (for "Build my plan"). */
export function cleanCodes(value: unknown, max = 3): string[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > max) throw new InvalidInputError(`Choose 1 to ${max} careers.`);
  const codes = [...new Set(value)].map(cleanCode);
  if (codes.length !== value.length) throw new InvalidInputError("Each career can be chosen once.");
  return codes;
}

export function cleanInterests(value: unknown): Interest[] {
  if (!Array.isArray(value) || value.length === 0) throw new InvalidInputError("Choose at least one interest.");
  const unique = [...new Set(value)];
  if (unique.length > 3) throw new InvalidInputError("Choose up to three interests.");
  for (const v of unique) {
    if (!RIASEC.includes(v as Interest)) throw new InvalidInputError("Unknown interest.");
  }
  return unique as Interest[];
}

export function cleanJobZones(value: unknown): number[] | null {
  if (value === undefined || value === null) return null;
  if (!Array.isArray(value) || value.length === 0 || value.length > 5) throw new InvalidInputError("Job Zones must be a list of 1 to 5 values.");
  const zones = [...new Set(value)];
  for (const z of zones) {
    if (!Number.isInteger(z) || z < 1 || z > 5) throw new InvalidInputError("Job Zone must be a whole number from 1 to 5.");
  }
  return zones as number[];
}

export function cleanWorkContext(value: unknown, max = 5): string[] | null {
  if (value === undefined || value === null) return null;
  if (!Array.isArray(value) || value.length === 0 || value.length > max) throw new InvalidInputError(`Choose 1 to ${max} work settings.`);
  const ids = [...new Set(value)];
  for (const id of ids) {
    if (typeof id !== "string" || !WORK_CONTEXT_ID.test(id)) throw new InvalidInputError("Unknown work setting.");
  }
  return ids as string[];
}

export function cleanMinPay(value: unknown): number | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1_000_000) {
    throw new InvalidInputError("Minimum pay must be a number from 0 to 1,000,000.");
  }
  return Math.round(value);
}

export function cleanLimit(value: unknown, fallback: number, max: number): number {
  if (value === undefined || value === null) return fallback;
  if (!Number.isInteger(value) || (value as number) < 1 || (value as number) > max) {
    throw new InvalidInputError(`Result count must be a whole number from 1 to ${max}.`);
  }
  return value as number;
}
