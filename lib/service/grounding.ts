// Grounding guardrail (backlog B2, ADR-0004). Pure, so it can be unit-tested with `node --test`.
//
// Preeti's choices (Dec 4, 2026):
//   - Check LINE BY LINE: each line of the answer is held until it is complete, checked,
//     and only then sent. Unchecked text is never shown.
//   - Check CODES AND NUMBERS: every cited O*NET code must be in the record the model was
//     given, at least one must be cited, and every figure must match the record exactly
//     (rounding counts as a mismatch).
//   - On failure, the caller replaces the answer with a safe summary built in code.

/** The facts the model was given: the codes and numbers it may use. */
export type Facts = {
  codes: Set<string>;
  numbers: number[];
  /** The career's own code: the answer must cite it at least once. */
  mainCode: string;
  /** Wording a journey must never use, e.g. claiming the user has a skill (UC-3). */
  forbidden?: RegExp;
};

export type Failure = "unknown_code" | "unknown_number" | "no_citation" | "forbidden_wording";

/** UC-3: "The app never claims the user has a skill they didn't state." */
export const CLAIMS_USER_SKILL = /\byour (skills|knowledge|abilities|strengths)\b|\byou (have|already have|possess|bring)\b/i;

const ONET_CODE = /\b\d{2}-\d{4}\.\d{2}\b/g;
const SOC_CODE = /\b\d{2}-\d{4}\b(?!\.\d)/g; // BLS-style code without the .00
const NUMBER = /(\$\s?)?(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?\s*(%|percent\b)?/gi;
// Labels the model may repeat from the prompt header, e.g. "O*NET 31.0".
const PROMPT_LABELS = "O*NET 31.0";

function numbersIn(text: string): number[] {
  return [...text.replace(ONET_CODE, " ").matchAll(NUMBER)].map((m) => Number(`${m[2].replace(/,/g, "")}${m[3] ?? ""}`));
}

/** Collect every code and number in the record, including numbers written inside text. */
export function factsFrom(record: unknown, mainCode: string, forbidden?: RegExp): Facts {
  const codes = new Set<string>();
  const numbers = new Set<number>(numbersIn(PROMPT_LABELS));
  const walk = (value: unknown) => {
    if (typeof value === "number") numbers.add(Math.abs(value));
    else if (typeof value === "string") {
      for (const c of value.match(ONET_CODE) ?? []) codes.add(c);
      for (const n of numbersIn(value)) numbers.add(n);
      // A period like "2025–35" also allows its full end year, 2035.
      for (const m of value.matchAll(/\b(\d{2})(\d{2})[–-](\d{2})\b/g)) numbers.add(Number(m[1] + m[3]));
    } else if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === "object") Object.values(value).forEach(walk);
  };
  walk(record);
  return { codes, numbers: [...numbers], mainCode, forbidden };
}

const sameNumber = (a: number, b: number) => Math.abs(a - b) < 1e-9;

/** Problems in one complete line; an empty list means the line may be shown. */
export function checkLine(line: string, facts: Facts): Failure[] {
  const problems = new Set<Failure>();
  if (facts.forbidden?.test(line)) problems.add("forbidden_wording");
  for (const code of line.match(ONET_CODE) ?? []) {
    if (!facts.codes.has(code)) problems.add("unknown_code");
  }
  for (const soc of line.match(SOC_CODE) ?? []) {
    if (![...facts.codes].some((c) => c.startsWith(soc))) problems.add("unknown_code");
  }
  const withoutCodes = line.replace(ONET_CODE, " ").replace(SOC_CODE, " ");
  for (const m of withoutCodes.matchAll(NUMBER)) {
    const value = Number(`${m[2].replace(/,/g, "")}${m[3] ?? ""}`);
    const isMoney = Boolean(m[1]);
    const isPercent = Boolean(m[4]);
    if (facts.numbers.some((n) => sameNumber(n, value))) continue;
    // "the lowest 10 percent" / "the highest 90th percentile" describe the pay range itself.
    if (isPercent && (value === 10 || value === 90) && /lowest|highest|bottom|top/i.test(line)) continue;
    // Small plain counts ("3 tasks", "Job Zone 4", "1-2 years") are wording, not data.
    if (!isMoney && !isPercent && Number.isInteger(value) && value <= 12) continue;
    problems.add("unknown_number");
  }
  return [...problems];
}

/**
 * Holds streamed text until each line is complete, checks it, and releases checked lines.
 * After the first failure it releases nothing more.
 */
export function createLineGuard(facts: Facts) {
  let buffer = "";
  let failure: Failure | null = null;
  let citedMain = false;

  function release(lines: string[], last: boolean): string[] {
    const out: string[] = [];
    for (let i = 0; i < lines.length && !failure; i++) {
      const line = lines[i];
      const problems = checkLine(line, facts);
      if (problems.length) {
        failure = problems[0];
        break;
      }
      if (line.includes(facts.mainCode)) citedMain = true;
      out.push(last && i === lines.length - 1 ? line : `${line}\n`);
    }
    return out;
  }

  return {
    /** Feed a piece of the answer; returns the complete, checked lines to send. */
    push(delta: string): string[] {
      if (failure) return [];
      buffer += delta;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      return release(lines, false);
    },
    /** Call when the model has finished; checks the last line and the whole answer. */
    end(): string[] {
      if (failure) return [];
      const out = buffer ? release([buffer], true) : [];
      buffer = "";
      if (!failure && !citedMain) failure = "no_citation";
      return failure ? [] : out;
    },
    get failure(): Failure | null {
      return failure;
    },
  };
}
