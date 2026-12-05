# ADR-0010 · Matching typed jobs and routing typed questions

**Date:** December 4, 2026 · **Status:** Accepted · **Decided by:** Preeti (backlog B3, first PR)

## Context

People name jobs in everyday words ("nurse", "data analyst", "bank teller"). The search (ADR-0003) often finds several O*NET careers that fit. UC-2 says the app asks which one when more than one fits; UC-3 says it confirms the user's past job. Typed questions (UC-5) must reach the right journey, and the A4 test showed that search works far better with short job titles (26/26) than with the raw words (18/26).

## Options for several matching careers

1. **Ask only when close:** answer about a clear winner and offer the runner-up as "Did you mean…?"; ask first when the top matches score close together
2. Always confirm first
3. Always use the top match

## Decision

**Option 1**, with thresholds set from real search scores:
- **Clear winner:** the typed words are the occupation's own title ("medical assistant" → Medical Assistants), or the top match scores at least 4 (a title or alternate-title match) and the runner-up scores below 75% of it.
- **Otherwise ask** "Which one did you mean?" with 2 to 4 choices that score at least half the top match.
- Results: "nurse", "data analyst", "teacher", "customer service representative" and "retail sales" ask; "electrician", "bank teller", "cashier" and "registered nurse" answer straight away.

**Typed questions** (ADR-0004, at most two model calls):
1. The model returns a journey and short O*NET-style search terms as structured JSON. Code checks every value against an allow-list; anything unexpected becomes "unclear".
2. Code runs that journey with the search terms, and passes the user's own words as the question, so parts that aren't in the data (night shifts, part-time) get "That isn't in my data."
3. Out of scope, unclear and "build a plan" get fixed replies written by code, with no second model call.

## Consequences

- "customer service representative" now offers the right career, which the A4 test had found only in second place.
- Thresholds are covered by unit tests (`lib/service/resolve.test.ts`) using the real scores; if the search ranking changes (a new migration), those tests show whether the rule still holds.
- UC-3's rule "never claim the user has a skill" is enforced in code by the grounding guard (ADR-0009), not only in the prompt: a model slip was seen once in about 23 answers.
- "Find careers that fit me" (UC-1) and "Build my plan" (UC-4) came in the second B3 pull request ([ADR-0011](0011-fit-and-plan.md)). Interest statements still get the matching careers as choices first, with "Careers that match my interests" one tap away.
