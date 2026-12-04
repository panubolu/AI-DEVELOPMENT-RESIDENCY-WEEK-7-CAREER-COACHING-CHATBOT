# ADR-0003 · Retrieval: keyword and filter search first

**Date:** December 3, 2026 · **Status:** Accepted · **Decided by:** Preeti (decision D-6)

## Context

The app must find the right occupation for everyday wording ("nurse", "I like fixing things") and must never answer without data. O*NET includes about 54,000 alternate job titles, which cover most of the ways people name jobs.

## Options

1. Postgres full-text and filter search
2. Vector (meaning-based) search with pgvector
3. Both (hybrid search)

## Decision

**Option 1 first.**
- Full-text search over occupation titles, alternate titles and tasks, ranked by relevance.
- Structured filters and scores for interests (RIASEC), work context and Job Zone.
- Related-occupation lookup through the edge table.

## Consequences

- No embeddings model, no second AI cost, and fast, explainable results.
- Vague wording may miss. The retrieval test set (backlog A4) measures this. If fewer than 8 of 10 questions return the right occupation in the top 3, add pgvector in a new ADR.
- When a typed question is vague, the routing step (ADR-0004) can turn it into search terms before searching.

## Follow-up: test result (Dec 4, 2026)

The A4 retrieval test set ([evals/retrieval](../../evals/retrieval/README.md)) has 26 questions, 5 of them written by Preeti. It found the right occupation in the top 3 for **26 of 26** using search terms, and **18 of 26** using raw words. The target is met, so **pgvector is not needed**. Most raw-word misses are interest statements, which the routing step must rewrite or send to interest matching.
