# Retrieval test set (backlog A4)

Checks that `search_occupations` finds the right O*NET career for how people really talk. The target is **the right career in the top 3 for at least 8 of 10 questions** ([ADR-0003](../../docs/adr/0003-retrieval-keyword-first.md)).

## Rules (chosen by Preeti, Dec 4, 2026)

- **Two scores per question:**
  - **Raw words:** exactly what a person typed.
  - **Search terms:** what the AI routing step (backlog B, [ADR-0004](../../docs/adr/0004-agent-design-hybrid-app-led.md)) should turn it into.

  Raw words show today's limits. Search terms show whether the database search is good enough once routing exists.
- **Any listed career counts.** Each question lists 1–3 acceptable careers, because some job names are genuinely ambiguous ("nurse"). The chatbot asks "which one did you mean?" (C1).
- **Draft plus real wording:** 21 draft questions across the three personas, plus 5 written by Preeti in her own words (`"author": "Preeti"`).

## Run

```powershell
npm run eval:retrieval
```

Needs `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in `.env.local`. It uses the same read-only path as the app. Results are saved in `results/` as Markdown and JSON. The exit code is 1 if the search-terms score falls below the target, so CI (G2) can use it.

## Results so far

| Run | Questions | Search terms | Raw words | Note |
|---|---|---|---|---|
| 2026-12-04 22:48 | 21 | 21/21 (100%) | 15/21 (71%) | First baseline |
| 2026-12-04 22:54 | 26 | 26/26 (100%) | 18/26 (69%) | Preeti's 5 questions added |
| 2026-12-04 22:55 | 26 | 26/26 (100%) | 18/26 (69%) | Ranking fix (migration `…0400`): "medical assistant" now finds Medical Assistants **#1** (was #2); Teaching Assistants #2 (was #3) |

**What this tells us:**
- **Keyword search is good enough. No vector search is needed** (ADR-0003's condition is met with search terms).
- **Most raw-word misses are interest statements**, not job names: "I like fixing cars", "I'm good with numbers and like spreadsheets", "the one everyone calls when their laptop acts up". The routing step must either rewrite these into job words, or send them to the *Find careers that fit me* journey (interest matching). The B-epic prompt work should use these cases.
- **Some questions ask for data we don't have.** "Night shifts" (P02) and "part-time" (P04) aren't in O*NET or BLS. The answer must say so (decision D-7). These are carried into the AI behaviour evals (G3).
- **Still weak:** "customer service representative" puts the right career at #2, behind Credit Authorizers. It passes, but watch it.
