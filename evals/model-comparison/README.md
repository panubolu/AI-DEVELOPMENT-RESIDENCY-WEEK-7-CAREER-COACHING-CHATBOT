# Model comparison (for ADR-0008)

This is a small test that runs the same career questions through each candidate model, using real O*NET 31.0 records, so you can judge which model to use. It answers open decision OD-1 in the [technical architecture](../../docs/technical-architecture.md#open-decisions).

**Models:** `anthropic/claude-haiku-5.5` and `openai/gpt-6-luna`, both through OpenRouter.

This follows the teacher's two steps: **look at the benchmarks** to get a general idea (step 1, in [ADR-0008](../../docs/adr/0008-ai-model-choice.md)), then **"you be the judge"**: run the same questions through each model and compare the results yourself (step 2, this folder).

## What's here

| File | What it is |
|---|---|
| `sample-records.json` | 15 real O*NET occupation records (tasks, skills, knowledge, interests, education, related careers), shaped like the real retrieval results. Built by `build-sample.mjs`. No pay data, because BLS is loaded later. |
| `cases.json` | 12 answer cases (normal questions, out-of-scope questions, no pay data, a prompt-injection attempt) and 6 routing cases |
| `prompts.mjs` | Draft rules for the model (the final prompts come later) |
| `run.mjs` | Calls each model, runs the automatic checks, and writes a report to `results/` |

**Automatic checks:**
- `only_real_codes`: every O*NET code the model cites was in the records it was given.
- `cites_a_record`: the answer cites the occupation.
- `says_not_in_data`: the model says "That isn't in my data" when it should.
- `no_pay_numbers`: no salary figures were made up.
- `right_journey`: routing picked the expected journey.

You also score each answer from 1 to 5 in the report. That's the "you be the judge" step.

## How to run it

1. **Create an OpenRouter key.**
   - Sign in at openrouter.ai and go to **Keys → Create key**.
   - Name it `week7-career-chatbot` and set a **credit limit**, for example $2. The whole test costs a few cents.
   - In **Settings → Privacy**, turn off the options that let providers train on or keep your prompts.
2. **Put the key in a local file only.** Create `.env.local` in the repo root (`D:\Code\Week-7-Career-Chatbot\.env.local`) with this one line:
   ```
   OPENROUTER_API_KEY=your-key-here
   ```
   `.gitignore` already excludes `.env.*`, so it is never committed. Don't paste the key into the chat.
3. **Run it** from the repo root:
   ```powershell
   node evals/model-comparison/run.mjs
   ```
   It tests at **low reasoning effort** by default, for speed. To compare, add `--effort none` or `--effort medium`.
4. Open the newest file in `evals/model-comparison/results/`, read the answers side by side, and fill in your scores.

To rebuild the sample records from a fresh O*NET download:

```powershell
node evals/model-comparison/build-sample.mjs "path\to\db_31_0_text"
```

## Data attribution

This includes information from the O*NET 31.0 Database by the U.S. Department of Labor, Employment and Training Administration (USDOL/ETA). Used under the CC BY 4.0 license. O*NET® is a trademark of USDOL/ETA.
