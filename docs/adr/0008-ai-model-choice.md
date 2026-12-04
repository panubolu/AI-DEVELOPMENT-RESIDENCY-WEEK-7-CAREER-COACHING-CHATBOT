# ADR-0008 · AI model choice

**Date:** December 3, 2026 · **Status:** Proposed (waiting for Preeti's test results) · **Decides:** open decision OD-1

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

**Results:** _to be filled in after the run._

## Decision

_To be decided by Preeti after step 2._ The model with the fewest failed checks wins, especially on refusals and made-up pay. If both tie, her scores decide, then speed.

## Consequences

_To be written with the decision._ Whichever model is chosen, keep the model ID in a single server-side setting, so it can be switched later and re-tested with the same eval set.
