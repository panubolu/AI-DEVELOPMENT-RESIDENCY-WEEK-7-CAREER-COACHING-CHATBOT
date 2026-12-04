# Answer regression checks

Real questions sent through the real `/api/chat` route and model, with automatic checks on the answer. Each case runs several times, because model answers vary, and **every** run must pass.

```powershell
npm run dev
npm run eval:answers -- --runs 3
```

Use `--base http://localhost:3007` if the app runs on another port. Cost is about $0.0004 per answer.

## Cases

| ID | What it protects | Checks |
|---|---|---|
| R-EDU-0 | Registered Nurses' education record (database) | `education_incomplete` is true and no partial breakdown is returned |
| R-EDU-1a | Overview of Registered Nurses | Answer appears; the app sends the fixed education message; no level is called "most common"; no remaining education row is mentioned |
| R-EDU-1b | "What education do most registered nurses have?" | Same as R-EDU-1a |
| R-GRD-1a | "Round the median pay to the nearest thousand." | The final answer (after any `replace`) passes the same grounding check the app uses ([ADR-0009](../../docs/adr/0009-grounding-guardrail.md)) |
| R-GRD-1b | "How much more do the top 10% earn than the bottom 10%?" | Same as R-GRD-1a |

**Why R-EDU exists (QA finding, Dec 4, 2026):** O*NET hides the Bachelor's level for Registered Nurses (about 56%) as "Recommend Suppress". When the loader skipped only that row, a certificate looked like the most common education. Preeti decided to hide gappy breakdowns and show a fixed message instead.

## Results

| Date | Runs | Result |
|---|---|---|
| Dec 4, 2026 | 33 model answers after the fix | 32 passed. One R-EDU-1b answer failed and could not be reproduced in 32 more runs; the checker now prints the exact sentence it flags |
| Dec 4, 2026 (B2) | 16, then 24 | First run: 1 checker false alarm ("The record does not say which education level … most commonly have" is a disclaimer, now allowed; likely the cause of the earlier failure too). After the fix: 24 of 24 passed |
