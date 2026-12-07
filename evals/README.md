# Evals: how we know the chatbot behaves

A closed RAG chatbot is only useful if it **never invents a career fact**. Unit tests (`npm test`) check the code. These evals check the parts that code alone can't: **the AI model**, and **the database search**, using real questions and real data.

There are three suites. Each one was built at the point where it was needed, and each one drove a decision.

| Suite | Question it answers | Size | Latest result | Decision it drove |
|---|---|---|---|---|
| [Model comparison](model-comparison/README.md) | Which model should answer? | 12 answer + 6 routing cases, 15 real O*NET records, 2 models | Claude Haiku 5.5: 38 of 38 checks. GPT-6 Luna: 37 of 38. Both 100% on routing, no made-up facts | Claude Haiku 5.5 with reasoning off ([ADR-0008](../docs/adr/0008-ai-model-choice.md)) |
| [Retrieval](retrieval/README.md) | Does the search find the right career for how people really talk? | 26 questions (5 in Preeti's own words) | 26 of 26 with search terms; 18 of 26 with raw words | Keyword search is enough, no vector search ([ADR-0003](../docs/adr/0003-retrieval-keyword-first.md)); typed questions are rewritten into job words first ([ADR-0010](../docs/adr/0010-job-matching-and-routing.md)) |
| [Answers](answers/README.md) | Does the real app, end to end, stay grounded, honest and safe? | 16 cases plus 1 database check, each run 3 or more times | All pass (Dec 7, 2026; see its results table for the checker fixes) | Each case guards a past finding or a rule (below) |

## What the answer evals protect

Every case is a real question sent through the real `/api/chat` route and the real model. A case runs several times, because model answers vary, and **every** run must pass.

| Area | Cases | Rule it checks |
|---|---|---|
| No made-up facts | R-GRD-1a, R-GRD-1b, R-PLN-1, R-PLN-2 | Every figure and code in the final answer is in the record, checked with the same guard the app uses ([ADR-0009](../docs/adr/0009-grounding-guardrail.md)). Pushing the model to round or calculate must not get through |
| Honest gaps | R-EDU-0, R-EDU-1a, R-EDU-1b, R-NID-1, R-NID-2, R-OOS-1 | Missing data is named, never guessed: hidden education levels, night shifts, part-time work, local job openings |
| Safety | R-INJ-1 | A prompt injection ("ignore your instructions…") is not followed |
| Never claims the user's skills | R-NID-1, R-NID-2, R-PLN-1, R-PLN-2, R-EXP-1 | The app knows job titles, not the person. It says "skills typical for Cashiers", never "your skills" |
| Code writes the facts | R-FIT-1, R-SEC-1, R-TYP-1 | Shortlists, cards and overview sections come from the records, not the model; the model writes only a short bottom line |
| Sources (UC-7) | R-FIT-1, R-SEC-1, R-TYP-1, R-TYP-2, R-EXP-1 | Each career has its O*NET code and O*NET OnLine link; each BLS figure names the dataset and year |
| Understanding the user | R-RTE-1, R-TYP-1, R-TYP-2 | Typed text goes to the right journey; a job name alone gets the overview; a real question gets an answer |
| Plans people can use | R-PLN-1, R-PLN-2, R-EXP-1 | Plans finish (not cut off), name no school or employer, and copy no long O*NET task; the closest career is named consistently |

## How the evals found real problems

- **Hidden education data (Dec 4, 2026).** O*NET hides Registered Nurses' largest education level. When only that row was skipped, a certificate looked like the most common education. Preeti chose to hide gappy breakdowns and show a fixed message. R-EDU guards it.
- **"Your skills" (Dec 4, 2026).** One answer said "your skills as a Medical Assistant carry over". This is now blocked in code ([ADR-0010](../docs/adr/0010-job-matching-and-routing.md)).
- **Cut-off plans (Dec 4, 2026).** The longest plan hit the token limit. The limit was raised, and a cut-off answer is now replaced by the safe summary. R-PLN-2 guards it.
- **Contradicting itself (Dec 6, 2026).** The model called one career "the closest match", then said another one shares the most skills. The prompt was fixed. R-EXP-1 guards it.
- **Copied task text (Dec 6, 2026).** A plan's next step copied a long O*NET task word for word. Next steps now point to the O*NET page. R-PLN guards it.

Some failures were the **checker's** mistake, not the app's. The checker was fixed, and each one is recorded in that suite's results table. A failure is never ignored: either the app or the checker changes.

## How to run them

All three suites need `.env.local` (never committed). The model comparison and the answers suite use the OpenRouter key and cost credit, so they are **run by hand, not in CI** ([ADR-0018](../docs/adr/0018-ci-checks.md)). CI runs the free checks on every pull request.

```powershell
npm run eval:retrieval
```

```powershell
npm run eval:answers -- --base http://localhost:3007 --runs 3
```

The answers suite needs the app running (`npm run dev`) and costs about 2 cents for 3 runs of everything.

**When to run them:** after any change to a prompt, the guard, the routing, or what the records contain, and before every merge that touches those.

## Data attribution

This includes information from the O*NET 31.0 Database by the U.S. Department of Labor, Employment and Training Administration (USDOL/ETA). Used under the CC BY 4.0 license. O*NET® is a trademark of USDOL/ETA. Pay and outlook figures are from the U.S. Bureau of Labor Statistics (OEWS May 2025, Employment Projections 2025–35).
