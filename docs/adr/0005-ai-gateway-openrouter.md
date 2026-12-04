# ADR-0005 · AI gateway: OpenRouter

**Date:** December 3, 2026 · **Status:** Accepted · **Decided by:** Preeti

## Context

The homework requires calling the model through OpenRouter or an equivalent gateway, from a service layer, with the key never in the browser. The budget is under $10 a month (NFR-C1).

## Options

1. OpenRouter
2. Vercel AI Gateway

## Decision

**OpenRouter.**
- Called only from the Next.js service layer.
- The key is in the server-only environment variable `OPENROUTER_API_KEY` in Vercel and `.env.local` locally, never `NEXT_PUBLIC_`.
- The key has a hard credit limit set in OpenRouter.

## Consequences

- One key gives access to many models, so 2–3 models can be compared on our own evals before choosing (open decision OD-1, which becomes ADR-0008).
- The credit limit stops spending at the budget even if the app is abused.
- OpenRouter is a third party that receives users' messages, so the privacy note names it (NFR-P2). Check its data and logging settings, and prefer models whose providers don't train on prompts.
- If OpenRouter is down, the app shows the error with "Try again" (NFR-R1).
