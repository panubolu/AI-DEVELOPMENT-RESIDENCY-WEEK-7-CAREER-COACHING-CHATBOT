# ADR-0017 · Career cards and expandable answer sections

**Date:** December 6, 2026 · **Status:** Accepted · **Decided by:** Preeti (backlog D3 and C2)

## Context

After G1, answers were long blocks of text. The fit shortlist (UC-1) and the related careers (UC-3) were numbered lists with each career's facts in one paragraph, and a separate tick-box list for "Build my plan" (ADR-0016). An "Explore a career" overview (UC-2) was up to 180 words of bullets, with no way to see only the part you care about. UC-2's acceptance criterion asks for 5 items first, then "show more".

## Decisions

| Question | Options | Preeti's choice |
|---|---|---|
| How the careers in a list look | Cards with the tick box inside; cards plus the separate tick-box list; keep the numbered list | **Cards with the tick box inside** |
| Which answers get cards | The fit shortlist and the related careers; the fit shortlist only | **Fit shortlist and related careers** |
| How an explore overview looks | A short AI summary plus sections written by code; the whole AI answer split into sections; leave as is | **AI summary plus code-written sections** |

## How it works

- **`cards` event** replaces `pick`: `{ careers: [{ code, title, summary, details: [{ label, text }] }], answers, past_code }`. It is built by code from the records (`lib/service/cards.ts`), never by the model, so every fact on a card is exact.
  - Fit cards: the one-line description, "Why it fits", "Training" (Job Zone) and "Pay" (BLS median with source and year, plus the wider-group note). Pay needs a second query (`careerProfiles` for the at most 5 careers, in one call), because the match query has no source, year or wider-group flag. The fit answer's Source links now include each BLS pay row a card quotes, once.
  - Related-career cards: "Shared" (X of its Y important skills and knowledge areas), "Skills that carry over" (up to 5) and "Skills to build" (up to 3, or "None listed").
- **Card controls** (`app/components/CareerCards.tsx`): each card is a list item with a heading, an "Add to my plan" tick box and a "Tell me more" button. Their accessible names include the career ("Add to my plan: Cashiers"), so they are unique. The fieldset, the "N of 3 chosen" line, the text error and the "Build my plan for N careers" button work as in ADR-0016. "Tell me more" moved from the "What next?" buttons onto the cards. Older answers show the cards without controls.
- **Shorter text above the cards:** the fit intro is one sentence plus what was left out. The experience prompt now asks for 2 or 3 sentences under 80 words, without listing the careers one by one, and names only the career with the highest shared percent as the one that shares the most (a live test showed the model calling a different career "the closest match").
- **`sections` event** for an explore overview (`question` is null): "What you'd do", "Skills", "Knowledge", "Education and training", "Pay and outlook" and "Careers like this", built by code from the same record the model sees. Empty sections are left out. The education breakdown follows Preeti's B1 rule: when a level is hidden, the fixed message replaces the whole breakdown. Skills and Knowledge are separate sections because O*NET keeps them separate.
- **Sections on screen** (`app/components/AnswerSections.tsx`): native `<details>`/`<summary>`, so keyboard use and the expanded/collapsed state come from the browser. A section with more than 5 items shows 5, then a "Show all N" / "Show fewer" button with `aria-expanded`.
- **After Preeti's review of the preview** (same PR, her choice "add all three"):
  - **Hourly pay:** BLS gives only an hourly median for a few careers with irregular work, such as Actors. Cards and sections then show "Median $29.05 an hour (BLS OEWS, May 2025). BLS gives no yearly figure for this career." instead of "Pay isn't in my data". The BLS row is added to the sources as for yearly pay.
  - **No repeated buttons:** after an overview, "What next?" keeps only "Build my plan" (and "Did you mean…?"), because the sections already cover skills, pay and similar careers. After a specific question, "Skills I'd need", "Pay and outlook" and "Careers like this" stay. Trade-off: "Careers like this" from an overview was the only one-tap way to the skill-comparison cards; from an overview the user now reaches them through "Use my experience".
  - **Education message once:** when a level is hidden, the fixed message shows only in the notice box under the answer, not again inside "Education and training".
  - **Typed job names:** typing just a job ("Fine Artist", "tell me about nurses") into the message box now gets the same overview and sections as "Explore a career" (`typedQuestion` in `prompts/route.ts`). A message with any other words ("What do nurses earn?") stays a specific question. Found in Preeti's preview review.
- **Short overview:** the overview question now asks for a 2–3 sentence bottom line with the median pay. The grounding guard (ADR-0009) still checks it. A specific question ("What are the pay and outlook?") gets no sections, only its answer.

## Consequences

- Less to read before the user can act: the facts are on the cards and in the sections, and the model writes less (lower cost, fewer guard failures).
- The fit journey makes two database queries instead of one, still one after the other and never one per career.
- Unit tests cover the cards, the sections, the fit sources and the browser's checks of both events. The answer eval R-FIT-1 checks the cards against the O*NET sources and that a card with pay has a BLS source.
- Sections are closed when printed. Only plans have a Print button, so this does not affect printing today.

## Follow-up: C3 and G3 (Dec 7, 2026)

Preeti's choices:

| Question | Options | Chosen |
|---|---|---|
| A source on each card? | An O*NET link on each card; the list at the bottom only | **An O*NET link on each card** |
| Plan next steps copied a long O*NET task word for word | Point to the O*NET tasks; ask the AI to reword the task | **Point to the O*NET tasks** |
| Where the eval write-up goes | `evals/README.md`; a doc in `docs/` | **`evals/README.md`** |

- **Card source:** each card ends with "Source: O*NET page (29-1141.00)". The link's screen-reader name adds the career and "(opens in a new tab)". The address is built only from a valid O*NET-SOC code (`lib/onet.ts`), which the cards and the source list share, so other text can never become a link. The full list stays at the bottom of the answer.
- **Plan next steps:** the "day-to-day work, for example: <task>" idea and the "Read the full O*NET profile" idea are replaced by one: "Read the list of daily tasks on the O*NET page for <title> (<code>)". The model no longer receives any task sentence for a plan, so it can't copy one. The code-written fallback plan uses the same ideas.
- **Evals:** new answer cases R-SEC-1, R-TYP-1, R-TYP-2 and R-EXP-1, a source-link check (UC-7) in five cases, and a no-copied-task check in the plan cases. See [evals/README.md](../../evals/README.md).
