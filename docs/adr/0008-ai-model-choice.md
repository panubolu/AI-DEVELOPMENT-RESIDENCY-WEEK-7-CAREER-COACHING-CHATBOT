# ADR-0008 · AI model choice

**Date:** December 3–4, 2026 · **Status:** Accepted · **Decided by:** Preeti · **Decides:** open decision OD-1

## Context

The model has two jobs (ADR-0004):
1. **Route** a typed question to a journey, using structured JSON output.
2. **Write the answer** using only the O*NET and BLS records it is given, with citations and honest refusals.

Requirements:
- **Zero made-up facts** (the most important success measure)
- Every answer cited
- Answer complete in under 8 seconds (NFR-F2)
- AI spend under $10 a month (NFR-C1)
- Reached through OpenRouter (ADR-0005)

The Week 7 method has two steps: **look at benchmarks** for a general idea, then **"you be the judge"**, because the person building the app, not a benchmark, decides whether a model meets the criteria.

## Step 1 · Benchmarks

**Shortlist (chosen by Preeti):** two low-cost models from different companies, at the same price.

| | Claude Haiku 5.5 | GPT-6 Luna |
|---|---|---|
| Company, released | Anthropic, Oct 2026 | OpenAI, Sep 2026 |
| OpenRouter price (per 1M tokens, in / out) | $0.10 / $0.50 | $0.10 / $0.50 |
| AA Intelligence Index, at max effort | **37** (#1 of 42 in its price class) | 28 (#14 of 42) |
| AA Intelligence Index, at low effort | 19 | 10 |
| Time per AA task, at max effort | 15.2 min | 9.0 min |
| Time per AA task, at low effort | 2.3 min | **0.5 min** |
| Output speed | **248 tokens/s** | 140 tokens/s |
| Verbosity | Very verbose (#42 of 42) | Average (#23 of 42) |
| Context window | 1M tokens | 1M tokens |
| Structured output (for routing) | Yes | Yes |

Source: [Artificial Analysis](https://artificialanalysis.ai/models), model pages for [Claude Haiku 5.5](https://artificialanalysis.ai/models/claude-haiku-5-5) and [GPT-6 Luna](https://artificialanalysis.ai/models/gpt-6-luna), read December 3, 2026. Prices are from the OpenRouter model list on the same day.

**What the benchmarks tell us:**
- **Haiku 5.5 is the stronger model on general tasks,** and well above the median (22) for its price class.
- **Both are reasoning models.** At high effort they "think" for a long time, which would break the 8-second target. The app should run them at **low effort or with reasoning off**. That's how the comparison tests them.
- **Haiku 5.5 is very wordy.** Our prompt limits answers to about 180 words, and the test checks whether it obeys.
- **The benchmarks don't measure our real task:** grounded answers from given records, refusals, and citations. The Artificial Analysis tests are hard reasoning, coding and agent tasks. That's why step 2 matters more.
- **Cost isn't a deciding factor.** At about 4,000 input and 500 output tokens per message, both cost about $0.00065 per message, so roughly 15,000 messages fit in $10.

## Step 2 · You be the judge

See [`evals/model-comparison/`](../../evals/model-comparison/). Both models get the same 12 answer questions and 6 routing questions, using real O*NET 31.0 records.
- **Automatic checks:** only real codes, cites a record, says "not in my data", no made-up pay, right journey.
- **Timing and cost.**
- **Preeti scores each answer from 1 to 5** for grounded, cited, honest, easy to read and coach-like.

**Results (December 4, 2026):**

| Run | Model | Checks passed | Routing | Median / 90th-percentile time | Cost of the run |
|---|---|---|---|---|---|
| [Reasoning low](../../evals/model-comparison/results/results-2026-12-04-19-45.md) | Claude Haiku 5.5 | 37/38 | 6/6 | 1.4 s / 3.0 s | $0.0046 |
| | GPT-6 Luna | 38/38 | 6/6 | 1.1 s / 1.6 s | $0.0027 |
| [Reasoning off](../../evals/model-comparison/results/results-2026-12-04-19-47.md) | Claude Haiku 5.5 | **38/38** | 6/6 | 1.4 s / 2.8 s | $0.0043 |
| | GPT-6 Luna | 37/38 | 6/6 | 1.1 s / 1.4 s | $0.0027 |

What we observed (Claude's notes; Preeti's scores are in the result files):
- **Neither model invented a career, a pay figure or an O*NET code,** in any case, including the prompt-injection attempt and the astronaut question.
- **Haiku's one failure at low reasoning was a setup problem.** Its hidden reasoning used up the 600-token output limit, so the bank-teller answer came back empty and the data-analyst answer was cut off. With reasoning off, every check passed. The app must run with reasoning off, or with a higher token limit.
- **Luna's one failure with reasoning off** was the startup-vs-big-company question. It said honestly that the records don't compare them, but it didn't use the exact "That isn't in my data" wording.
- **Haiku's answers are fuller and more coach-like.** On refusals it adds useful facts from the record, such as education and related roles, and its details were checked against the records and were grounded. **Luna's answers are shorter and faster**, but often only one line for refusals.
- **Both are far under the 8-second target,** and both cost well under one cent per answer.

## Decision

**Claude Haiku 5.5** (`anthropic/claude-haiku-5.5`) through OpenRouter, with **reasoning turned off**, for both routing and answers.

Preeti chose it after reading the answers side by side:
- It passed every automatic check with reasoning off.
- It never invented a fact.
- Its answers are fuller and more coach-like, which supports the "a coach, not a search box" goal.
- On "not in my data" questions it still offers something useful from the record.

## Consequences

- **Settings:**
  - Reasoning is off (`reasoning: { enabled: false }`) so every answer is fast and complete.
  - The output token limit is about 600.
  - The model ID is kept in one server-side setting (for example `AI_MODEL`), so it can be switched later and re-tested with the same eval set.
- **Speed:** about 1.4 s median and 2.8 s at the 90th percentile in testing, well inside NFR-F2 (8 s). Streaming will make answers feel faster still.
- **Cost:** about $0.0004 per answer in testing, so the $10 monthly budget (NFR-C1) covers far more traffic than expected.
- **Watch for:**
  - Haiku is wordy by nature. The prompt's word limit must stay, and the evals (G3) should keep checking length.
  - Haiku sometimes adds a short remark that isn't cited, for example "check those locally". The prompt step should tighten this.
- **Fallback:** GPT-6 Luna also passed and is faster and cheaper. If Haiku becomes unavailable or too slow, switch the setting to Luna and re-run the evals.
- **Privacy:** requests use OpenRouter's `data_collection: "deny"`, and Preeti's account has training on prompts turned off.
