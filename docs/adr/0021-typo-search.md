# ADR-0021 · Typo help and singular/plural ranking in job search

**Date:** December 8, 2026 · **Status:** Accepted · **Decided by:** Preeti

## Context

The instructor's example task flows expect fuzzy matching for typos ("phlebotmist" → "Did you mean Phlebotomists?"). A check on December 8 found:

- **Typed in the message box:** the AI routing step already corrects spelling ("What does an electricain do?" → Electricians).
- **Typed after "Explore a career" or "Use my experience":** the words go straight to the search, which matches whole words only. "electricain" and "phlebotmist" found nothing.
- **A ranking bug:** "phlebotomist" opened *Healthcare Support Workers, All Other*, not *Phlebotomists*. O\*NET lists the singular "Phlebotomist" as an alternate title of the catch-all, which got the exact-alternate-title bonus, while the real title is plural and got no exact-title bonus.

## Decisions

| Question | Options | Choice |
|---|---|---|
| What happens after a misspelled job | Ask "Did you mean…?"; answer the closest match | **Ask.** "I couldn't find that exact job. Did you mean one of these?" with up to 3 careers, each with its O\*NET code, plus "Try another job title". The app never answers about a guess |
| Database change | Switch on pg_trgm and update the search; Preeti runs the SQL; no database change | **Switch on pg_trgm** (Supabase's built-in fuzzy-matching extension, in the `extensions` schema) and apply the migration. Applied by Claude on December 8 with Preeti's approval |
| Singular/plural ranking | Fix; leave as is | **Fix:** the exact-title bonus also counts the plural ("phlebotomist" → "Phlebotomists") |

## How it works

1. The normal search runs first, unchanged except for the plural rule.
2. Only if it finds nothing, `suggest_title(q)` returns the O\*NET title or alternate title spelled most like the words (trigram similarity 0.3 or more, input 3–60 characters), or nothing.
3. The app runs the normal search again on that word, so the usual ranking rules still decide the order, and shows the top 3 as "Did you mean…?" choices.

Measured similarity (0 to 1): "acountant" → Accountant 0.75, "phlebotmist" → Phlebotomist 0.67, "electricain" → Electrician 0.50, "nurce" → Nurse 0.33, "zzzz" → 0.09 (no suggestion). Trigram indexes on the titles keep it fast.

## Consequences

- Migration `20261208000100_typo_search.sql`: the extension, two trigram indexes, `suggest_title`, and the updated `search_occupations`. Read-only for the app (same grants as the other functions).
- A miss now costs up to two more queries, and only on a miss.
- Retrieval test set: unchanged at 26 of 26 with search terms; median search time 153 ms (was 191 ms).
- New evals R-TYP-3 ("electricain") and R-TYP-4 ("phlebotmist") check that the app asks and offers the right career first.
- Typed questions in the message box keep using the AI's correction; this change covers the two job boxes.
