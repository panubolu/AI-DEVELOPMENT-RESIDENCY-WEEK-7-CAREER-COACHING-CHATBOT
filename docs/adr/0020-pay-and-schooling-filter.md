# ADR-0020 · Pay and schooling filter on the shortlist (S-1)

**Date:** December 8, 2026 · **Status:** Accepted · **Decided by:** Preeti (stretch S-1)

## Context

Stretch goal S-1 ([use cases](../requirements/02-use-cases.md)): *"As a job seeker, I want to filter a shortlist by minimum pay or education level, so that I only see careers that work for my situation."* The acceptance criteria ask for BLS median pay in steps, education by Job Zone, and careers with no BLS wage must not be hidden without a word.

What already existed:
- **Education** was already a filter: question 4 of "Find careers that fit me" ("How much more schooling or training are you open to?") limits the shortlist to Job Zones up to that level (ADR-0011).
- **Pay** was ready in the database but had no button: `match_interests` already takes `min_median_annual` and leaves out careers without a yearly BLS median when it is set.

## Decisions

| Question | Options | Choice |
|---|---|---|
| Where people set a minimum pay | Button after the shortlist; a 6th question; both | **"Filter by pay" button after the shortlist.** The 5 questions stay short, and the filter narrows a list the person has already seen |
| Pay steps | $40k/$60k/$80k/$100k; $30k/$50k/$70k/$90k; $50k/$75k/$100k | **$40,000, $60,000, $80,000, $100,000 or more a year, plus "Any pay"** |
| Careers with no yearly BLS pay | Leave out and say so; keep them marked "pay not available" | **Leave out and say so.** The shortlist says: "I left out careers with no yearly pay figure in my data, because I can't tell if they meet it." |
| A schooling button after the shortlist | Add "Change schooling"; question 4 is enough | **Add "Change schooling"**, so the level can change without answering all 5 questions again |

## How it works

- The fit answers get one more field, `min_pay` (`"40k"`, `"60k"`, `"80k"`, `"100k"` or null). The server accepts only these fixed values (allow-list in `chat-request.ts`); a number or any other text is refused.
- After the shortlist the next steps are **Filter by pay**, **Change schooling** and **Change my answers**.
- Tapping a filter button sends the current answers with `ask: "min_pay"` or `ask: "schooling"`. The server answers with the question only (a `choices` event): no database query and no model call. Each choice sends the answers again with the new value, and the shortlist is redrawn with every other answer kept.
- The shortlist intro says which filters are on ("Schooling you're open to: …", "Pay: $60,000 or more a year (BLS median) …").
- When nothing fits, "Any pay" is offered next to the existing ways to relax the answers.
- A plan built from a filtered shortlist receives the pay answer too, but the plan prompt does not use it.

## Consequences

- The filter itself needs no database change: it uses the existing `match_interests` parameter.
- **Bug found and fixed on the way:** `career_profiles` returned at most 3 careers (it was written for plans), but the shortlist has 5, so cards 4 and 5 never showed pay. That was already the case on the live site. Migration `20261208000000_career_profiles_five.sql` raises the limit to 5; Preeti approved applying it to the shared Supabase database on December 8. Plans still send at most 3 careers. New eval R-FIT-2 checks that every filtered card shows its pay.
- Using a filter costs two requests (the question, then the new shortlist). With the 10-requests-per-10-minutes limit (ADR-0012), a full fit journey with one filter and a plan uses about 4.
- Careers with only an hourly BLS figure (for example Actors) and careers with no BLS pay drop out when a pay filter is on. This is stated on the shortlist, not hidden.
- The filter is only on "Find careers that fit me". "Use my experience" and "Careers like this" lists are not filtered.
