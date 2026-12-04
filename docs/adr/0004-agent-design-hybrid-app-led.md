# ADR-0004 · Agent design: hybrid, app-led

**Date:** December 3, 2026 · **Status:** Accepted · **Decided by:** Preeti

## Context

The homework asks for an agent-based app that answers only from O*NET (closed RAG). The Week 7 lecture describes the agent loop: guidance → reasoning → tools → action → response. The conversation design says the app leads. The security rules (OWASP AI Agent Security) favour giving a model as little freedom and as few tools as possible.

## Options

1. **Hybrid, app-led.** Journeys run fixed steps in code. For typed questions, the model picks the journey and extracts details (structured output). Code runs the read-only queries, and the model writes the answer from the retrieved records only.
2. **The model calls tools.** It gets read-only tools and decides which to call, in a loop.
3. **No agent.** Code does everything, and the model only writes the final answer.

## Decision

**Option 1.**
- The model makes at most two calls per message: one to route the question (typed input only) and one to answer.
- It has no tools, no web access and no database access.
- Code refuses when retrieval is empty and checks every cited code against the retrieved records.

## Consequences

- The agent loop is still visible:
  - **Guidance:** fixed rules
  - **Reasoning:** routing
  - **Tools:** our queries
  - **Action:** answer from records
  - **Response:** checked and cited
- Predictable and easy to test, with lower cost and less prompt-injection surface than option 2.
- Less flexible for unusual multi-step questions. These get one clarifying question or a journey suggestion (UC-5).
- If a future feature needs the model to choose among several lookups, option 2 can be reconsidered in a new ADR.
