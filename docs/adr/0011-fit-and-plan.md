# ADR-0011 · "Find careers that fit me" and "Build my plan"

**Date:** December 4, 2026 · **Status:** Accepted · **Decided by:** Preeti (backlog B3, second PR)

## Context

UC-1 asks up to five guided questions and shows the top 5 careers, each with a one-line description, why it matches and its O*NET code. UC-4 builds a short plan for 1 to 3 careers: why each fits, skills likely held and skills to build, the education level, pay and outlook, and 2 to 3 next steps drawn only from the data. Every fact must be cited, and the app must never claim the user has a skill.

## Decisions

Preeti chose three things:

| Question | Options | Choice |
|---|---|---|
| Who writes the shortlist? | **Code** · the model, checked by the guard | **Code.** Every line comes straight from the records; no model call, no cost, nothing to check |
| Who writes the plan? | **The model, checked by the guard (ADR-0009)** · code only | **The model with the check.** A plan written by code is the fallback, as in B2 |
| "Anything you want to avoid?" | **Leave out careers** · rank them lower · ignore | **Leave them out** when O*NET rates the item 4 or 5 of 5 (once a week or more). If nothing is left, say so and offer to relax that answer |

## How the answers map to O*NET

| Question | Answer → data |
|---|---|
| People, information, or things and tools? | People → Social, Enterprising · Information → Investigative, Conventional · Things → Realistic |
| Indoors, outdoors or a mix? | Ranks careers higher by work context: Indoors, Environmentally Controlled (4.C.2.a.1.a) · Outdoors, Exposed to All Weather (4.C.2.a.1.c) · a mix ranks nothing |
| Which activities sound good? | One plain-words option per Holland interest type, up to 3 |
| How much more schooling? | Job Zones up to that level: a few months → 1-2 · up to 2 years → 1-3 · bachelor's → 1-4 · graduate → 1-5 |
| Anything to avoid? | 7 fixed options mapped to work-context items, for example "Dealing with angry people or conflict" → 4.C.1.d.2 and 4.C.1.d.1 |

Every answer has "not sure" (null). Requests carry only these fixed values; raw O*NET IDs and typed text are rejected.

## Details decided while building (for Preeti to review)

- **Activities win.** When both are answered, the activities answer is used, because it is more specific; "people, information or things" is used only when no activity was picked. With neither, the app asks the activities question once.
- **Unrated means left out.** A career with no O*NET rating for an avoided item is also left out, because the data can't show it is clear of it.
- **Weak matches are dropped.** Matching ranks every career, so there is always a "top 5", but with tight answers the fifth can be a poor fit (score 0.36). Careers below 0.5 (an average interest rating under 4 of 7, the middle of the scale) are left out. If none are left, the app says so and offers to relax an answer (UC-1, UC-6); if a few are left, it says "Only 3 careers in my data fit your answers well".
- **The plan gets no typed text.** Its request has only career codes, the fixed answers and the past job's code. "Why it fits", the skills, and a short list of next-step ideas are worked out in code first; the model may only reword them. The plan uses the Job Zone, never the education breakdown, so the education gap (B1) can't come back here.
- **Typed messages search first.** "I like painting signs and fixing up old furniture" is better served by the search (Painting, Coating, and Decorating Workers) than by its interest types alone (which gave Models and Dancers in live testing). So the search runs first, and "Careers that match my interests" is one tap away. Interests are used straight away only when the search finds nothing.
- **Answers cut off by the token limit are replaced.** Live testing showed a 3-career plan, and "Use my experience", stopping mid-answer without Sources. Now every journey treats an answer that ends because of `max_tokens` like one that fails the guard: the safe summary replaces it. The plan's limit is 1,800 tokens (about 1,300 used for 3 careers), and "Use my experience" now allows 800.

## Data changes

- `match_interests` gets `avoid_context` and returns each career's description and Job Zone name in the same query (migration `20261204000600`).
- `career_profiles(codes)` returns up to 3 career records in one query, and `compare_skills(past_code, codes)` compares any careers with a past job, by the same rules as `related_by_skills` (migration `20261204000700`). Both are read-only, `SECURITY INVOKER`, with a fixed empty `search_path`.

## Consequences

- The shortlist costs nothing and takes about 0.4 seconds. A plan costs about $0.0007 to $0.001 and takes 3 to 5 seconds.
- "Build my plan" is now offered after UC-1, UC-2 and UC-3, as UC-4 asks.
- The 0.5 cut-off and the mappings above are covered by unit tests (`lib/service/fit-plan.test.ts`). The plan is checked by the answer evals (R-FIT-1, R-PLN-1, R-PLN-2).
- Copy and Print for the plan belong to the UI (epic C).
