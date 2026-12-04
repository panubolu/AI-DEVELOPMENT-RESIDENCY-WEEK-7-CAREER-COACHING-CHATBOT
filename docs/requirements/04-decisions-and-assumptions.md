# 4 · Decisions and assumptions

**Product owner:** Preeti · **Decided:** December 3, 2026 · **Status:** Decided

These decisions change the scope and the architecture, so they are made before the technical architecture. Requirements are assumptions to test, so any decision can be reopened if testing shows it was wrong. Decisions that need a technical comparison get their own ADR in [`docs/adr/`](../adr/).

## Summary

| ID | Question | Decision |
|---|---|---|
| D-1 | Wages and outlook in the first release? | **Yes.** Load BLS wages and outlook into Supabase. |
| D-2 | User accounts? | **No.** Anonymous chat, no sign-in. |
| D-3 | How much O*NET data? | **All occupations.** |
| D-4 | How deep is interest matching? | **Guided questions** plus free text. A full quiz is a stretch goal. |
| D-5 | Conversation memory? | **This chat only.** Nothing is saved after the tab closes. |
| D-6 | How do we find the right occupations? | **Keyword and filter search first,** with meaning-based (vector) search added only if tests show it is needed. Final choice in an ADR. |
| D-7 | Licensing and certifications? | **Honest "not in my data."** No extra source. |
| D-8 | Work settings (startup vs. corporation)? | **Honest refusal plus a redirect** to O*NET work context. |

## D-1 · Wages and outlook

**Context.** The homework asks for "wage/outlook information", but the O*NET database download has no wage or outlook files. That data comes from the U.S. Bureau of Labor Statistics (BLS).

**Options.**
- (A) Load BLS wages and outlook into our own database.
- (B) Load wages only; outlook later.
- (C) No wages; always refuse pay questions.

**Decision: A.**
- Download the BLS **Occupational Employment and Wage Statistics (OEWS)** national wage tables and the BLS **Employment Projections** tables once.
- Load them into Supabase and join them to O*NET occupations on the SOC code. An O*NET-SOC code is the SOC code plus a suffix, for example `29-1141.00` → `29-1141`.

**Why.**
- BLS data is public domain and free, and it's the same source O*NET OnLine shows.
- Loading it into our database keeps the app closed: at question time it reads only our own data.
- No API key or registration is needed.

**Consequences.**
- There is a second data source. Answers cite "BLS OEWS" or "BLS Employment Projections" separately from O*NET.
- Some O*NET occupations have no BLS wage row. For those, the bot says pay data isn't available instead of guessing.
- To check before loading: which wage fields to use (median and percentiles), the data year, and how projections map to O*NET codes.

## D-2 · User accounts

**Decision: no sign-in.** Anyone can start chatting straight away.

**Why.**
- A stranger can test the live app with no setup.
- No personal data is stored, so there's less to protect and nothing to delete.
- It's faster to build.

**Consequences.**
- Plans can't be saved to an account. The user can copy or print the plan instead.
- With no sign-in to slow down misuse, the AI endpoint needs rate limiting to protect the gateway budget. This goes in the architecture.

## D-3 · How much O*NET data

**Decision: all occupations** (about 1,016 rows, about 900 with full data), with the files the use cases need:
- occupation data and alternate job titles
- tasks and work activities
- skills, knowledge and abilities
- education, training and experience, and Job Zones
- interests (RIASEC) and work context
- related occupations

**Why.** The dataset is small. Full coverage avoids "not in my data" answers for jobs O*NET actually has.

**Consequences.** The load script must check row counts against the O*NET release and record the version for the attribution.

## D-4 · Interest matching

**Decision: guided questions.** For "find careers that fit me", the bot asks 3–5 quick questions and then matches the answers to O*NET interest (RIASEC), work context and Job Zone data:
- people, data or things?
- indoors or outdoors?
- how much schooling?

The user can also describe their interests in free text.

**Why.**
- People who are stuck often don't know what to type, so the bot should lead (see the conversation principles).
- A full interest quiz is more accurate but could put the deadline at risk.

**Consequences.** The full O*NET Interest Profiler quiz is a **stretch goal**.

## D-5 · Conversation memory

**Decision: this chat only.** The app keeps the recent messages of the open chat so follow-up questions work. Nothing is stored on our server, and nothing is kept after the tab closes.

**Why.** This fits "no sign-in", keeps privacy simple, and needs no database table for chats.

**Consequences.**
- Refreshing the page starts a new chat.
- Only a limited number of recent messages is sent to the model, which keeps cost and response time down.

## D-6 · Finding the right occupations (retrieval)

**Decision: keyword and filter search first.** Use Postgres full-text search over occupation titles, the 54,000 alternate job titles, tasks and skills, plus filters (Job Zone, interests, work context).

**Why.**
- O*NET is structured data with many alternate titles, so keyword search should find most occupations.
- It needs no second AI model and costs nothing extra.

**Consequences.**
- Write a small test set of real questions, for example "what does a data analyst do?" and "I like fixing things".
- If keyword search misses too many of them, add vector search with pgvector.
- The final retrieval design is recorded in an ADR during the technical architecture.

## D-7 · Licensing and certifications

**Decision: honest "not in my data."** The bot shows O*NET education and Job Zone (the level of training needed) and says clearly that licensing and certification requirements aren't in its data.

**Why.** O*NET has no licensing data. Adding another source (CareerOneStop) means terms we haven't checked and a third source to load and cite.

**Consequences.** A possible later improvement, not in the first release.

## D-8 · Work settings

**Decision: honest refusal plus a redirect.** For questions like "what's it like at a startup vs. a corporation?", the bot says this isn't in its data. It then offers what is: O*NET work context for that job, such as indoors or outdoors, teamwork, schedule and pace.

**Why.** No trustworthy, citable data on company culture or company type exists in our sources, and the rule is never invent.

**Consequences.** This is one of the main test cases for the "out of scope" behaviour.

## Assumptions to test

- People who feel stuck will use guided choices (tappable options) more than typing their own questions.
- Keyword search over O*NET titles and tasks finds the right occupation for most everyday questions.
- BLS wage data covers most of the occupations people ask about.
- The bot can stay within the O*NET and BLS data (closed RAG) when the prompt gives it only the retrieved records and clear refusal rules.

## Sources

- O*NET 31.0 Database: https://www.onetcenter.org/database.html (CC BY 4.0)
- BLS Occupational Employment and Wage Statistics: https://www.bls.gov/oes/ (public domain)
- BLS Employment Projections: https://www.bls.gov/emp/ (public domain)
