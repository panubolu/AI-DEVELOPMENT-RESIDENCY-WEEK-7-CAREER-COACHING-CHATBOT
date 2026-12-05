# ADR-0013 · What the user sees when the AI or the database fails

**Date:** December 4, 2026 · **Status:** Accepted · **Decided by:** Preeti (backlog B5)

## Context

NFR-R1: if the AI gateway fails or times out, the user sees a clear error with "Try again", and their message is kept. NFR-R2: if the database can't be reached, the app says so instead of answering without data. In most journeys the app already has the career records before it calls the model, and the code-written safe summary (ADR-0009) can be built from them without any AI.

## Options when the AI fails after the records are loaded

1. **Safe summary plus "Try again":** show the facts from the records, say a full answer couldn't be written, and put "Try again" first in the next steps
2. **Error plus "Try again" only**, as NFR-R1 is worded

## Decision

**Option 1.** The user still leaves with cited facts, and "Try again" is there for a full answer.

| What fails | What the user gets |
|---|---|
| The AI, after the records are loaded (explore, related careers, plan) | The safe summary, opening "I couldn't write a full answer just now… You can try again for a full answer." Then sources, and next steps with **Try again** first. It resends the same request with the career's code, so the search isn't repeated |
| The AI while reading a typed question (routing) | An `error` event with `retry: true` |
| The database (any journey) | `error` "Career data isn't available right now. Please try again in a minute." with `retry: true` |
| Anything unexpected (a bug) | `error` "Something went wrong. Please try again." with `retry: true`. Only the error's type is logged |
| The rate limit (Vercel, 429) or the connection drops mid-answer | Handled in the browser by `lib/client/chat-errors.ts`: a fixed message, and "Try again" (`canRetry`) |
| A bad request (400) | Our own plain message; no "Try again", since the same request would fail again |

Unchanged: an answer that fails the grounding check or is cut off by the token limit gets the safe summary *without* "Try again" (it opens "I couldn't fully check a longer answer…"), because the facts shown are complete.

## Consequences

- The answer step is now in a pure file (`lib/service/guarded-stream.ts`) and returns one of `answered`, `summary`, `unavailable` or `stopped`. Each outcome is unit-tested with fake model streams, including a failure halfway through an answer, where the half-written text is replaced.
- `GatewayError` moved to its own pure file so tests can use it.
- Checked live with a fake model name (every journey got the summary plus "Try again"; routing got the retryable error) and with an unreachable database (every journey said the data isn't available). The server log held only status codes and reason codes.
- Keeping the user's message and showing the "Try again" button are the chat screen's job (epic F); the events now carry what it needs.
