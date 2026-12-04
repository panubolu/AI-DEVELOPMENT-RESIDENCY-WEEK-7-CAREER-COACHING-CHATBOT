# ADR-0009 · Grounding guardrail: check each line before it is shown

**Date:** December 4, 2026 · **Status:** Accepted · **Decided by:** Preeti (backlog B2)

## Context

Every answer must come only from the O*NET and BLS records (NFR-D1) and cite the occupation it uses (ADR-0004). The prompt asks for this, but a model can still slip: cite a code it wasn't given, round a pay figure, or work out a new number. Answers stream to the user (B1), so text can reach the screen before a check at the end could run.

## Options

**When to check**
1. Line by line: hold each line until it is complete, check it, then send it
2. Whole answer first: hold the full answer, check it, then send it at once
3. Stream, then check at the end, and take the answer back if it fails

**What the user gets when a check fails**
1. A safe summary written by code straight from the record, with no AI
2. A friendly error with "Try again"
3. Ask the model once more

**What to check**
1. Codes and numbers
2. Codes only

## Decision

- **Line by line.** Unchecked text is never shown, and the answer still appears progressively.
- **Safe summary** on failure. The streamed lines are replaced (`replace` event) by a short answer built in code from the record: description, top tasks, skills, Job Zone guidance, pay and outlook, all cited.
- **Codes and numbers.**
  - Every O*NET code in a line must be in the record the model was given (BLS-style codes such as `29-1141` must belong to one of them).
  - The answer must cite the career's own code at least once.
  - Every figure must match a number in the record exactly. Rounding and calculated figures (for example a difference between two pay levels) count as mismatches. Small counts (up to 12) and "the lowest/highest 10 percent" are allowed as wording.

## Consequences

- The model call stops as soon as a line fails, so a failed answer costs no more.
- The server log records only the reason (`unknown_code`, `unknown_number`, `no_citation`), never the answer text.
- Strict number matching can replace a correct answer that does simple maths. In live testing after tuning, 0 of 46 answers were replaced by mistake; the one real catch was a calculated pay difference.
- The check is in `lib/service/grounding.ts`, shared by all journeys (ADR-0007). B3 reuses it for the other journeys.
