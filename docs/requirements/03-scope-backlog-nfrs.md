# 3 · Scope, backlog and non-functional requirements

**Product owner:** Preeti · **Written:** December 3, 2026 · **Status:** Draft for review

This turns the [problems and personas](01-problem-personas-vision.md) and the [use cases](02-use-cases.md) into a release scope, a backlog (epics → features → tasks), and the non-functional requirements. Following the Week 2 rule, the foundation (data, service layer, security) is built **before** the features.

**Tracking:** this file is the master backlog. While building, each task is tracked as a card on a Notion board in the Week 7 Notion space, and linked to its pull request.

## Release scope

| Value | Problem it solves | Outcome | Scope items |
|---|---|---|---|
| Careers that reuse my experience | Switchers don't see which skills transfer | User sees 3–5 related careers with shared skills and gaps | UC-3, UC-4 |
| Careers that fit me | People don't know what's out there or what to call it | User gets a matched shortlist from a few guided questions | UC-1, UC-4 |
| What a career really takes | Job posts hide the tasks, skills, training and pay | User understands any O*NET career, with cited pay and outlook | UC-2, UC-7 |
| Trust | AI and web advice invent things | Zero made-up facts; honest refusals; visible sources | UC-6, UC-7, evals |
| A coach, not a search box | Stuck people don't know what to ask | Guided journeys, next-step buttons, visible progress, a plan to keep | UC-4, UC-5, UC-8 |
| Live, secure, usable by anyone | Must work for a stranger on their own device | Keys server-side, accessible, fast on a phone | Epics A, B, G |

## Backlog

Build order: **A → B → C → D/E → F → G**. A and B are the non-functional foundation; nothing user-facing is built until retrieval and the service layer work on their own.

### Epic A · Data and retrieval foundation

- **A1 · Load O*NET 31.0 into Supabase** (decision D-3)
  - ADR: data format and schema
  - Load script for all needed files
  - Check row counts against the release
  - Record the version for the attribution
- **A2 · Load BLS wages and outlook** (D-1)
  - Download OEWS national wages and the Employment Projections tables
  - Map them to O*NET codes through the SOC code
  - Record the data year and any occupations with no wage
- **A3 · Retrieval service** (D-6)
  - Match job wording to occupations through titles and alternate titles
  - Match interests and work context (UC-1)
  - Look up related occupations by shared skills (UC-3)
  - Rank the results
- **A4 · Retrieval test set**
  - About 20 real questions, each with its expected occupation
  - Target: the right occupation in the top 3 for at least 8 of 10 questions

### Epic B · Service layer and AI gateway

- **B1 · Chat API route** on Vercel
  - Calls the AI gateway server-side only
  - Key stored in server environment variables, never with `NEXT_PUBLIC_`
- **B2 · Grounding guardrail**
  - The prompt contains only the retrieved records plus the rules
  - No records means refuse (UC-6)
  - Answers must cite a code from the records
- **B3 · Prompt templates** for each journey, plus a check that the citations match the records
- **B4 · Abuse and cost protection**
  - Per-visitor rate limit
  - Input length limit
  - Spending cap in the gateway
  - Prompt-injection defences (OWASP LLM cheat sheet)
- **B5 · Error handling**
  - Gateway timeout or failure: a clear message with "Try again"
  - Nothing sensitive in error messages or logs
- **B6 · ADRs:** gateway and model choice, layer structure

### Epic C · Explore a career (UC-2, UC-7)

- **C1** Match a job and ask which one when it's unclear
- **C2** Career summary with expandable sections: tasks, skills, education, pay and outlook
- **C3** Citation display and links to O*NET OnLine

### Epic D · Discovery journeys (UC-1, UC-3)

- **D1** Guided questions for "Find careers that fit me" (one at a time, tappable, "not sure")
- **D2** "Use my experience": confirm the past job, then show related careers with shared skills and gaps
- **D3** Shortlist cards with why each one matches

### Epic E · Coaching conversation (UC-4, UC-5, UC-6, UC-8)

- **E1** Next-step buttons after every answer
- **E2** Route typed questions to journeys, with one clarifying question when unclear
- **E3** Out-of-scope and no-match replies with a redirect
- **E4** Build the plan, plus copy and print
- **E5** Memory for the current chat only (D-5)

### Epic F · Chat interface

- **F1** Opening screen with three journeys and the attribution footer
- **F2** Chat with streaming answers and a progress status in a live region
- **F3** Mobile-first layout using Next.js and Material UI
- **F4** Accessibility pass (WCAG 2.2 AA)

### Epic G · Hosting, quality and documentation

- **G1** Vercel project and environment variables; Supabase project with RLS on every table
- **G2** CI: lint, type check, unit tests, build, dependency audit
- **G3** AI behaviour evals: no made-up facts, citations, refusals, injection attempts
- **G4** README (setup and run), ADRs in `docs/adr/`, submission file
- **G5** Stranger test with P1 and P2 on their own phones

### Stretch

- **S-1** Filter a shortlist by pay or education. Only after A–G are done.

## Non-functional requirements

### Security (highest priority)

| ID | Requirement |
|---|---|
| NFR-S1 | The AI gateway key and any database secret exist only on the server. No secret appears in client code, in a `NEXT_PUBLIC_` variable, or in the repo. |
| NFR-S2 | The browser never talks to the AI gateway directly. All model calls go through the service layer. |
| NFR-S3 | The database is read-only for the app: RLS is on every table, the public role can only read career data, and nothing can write. |
| NFR-S4 | User input is limited in length and treated as data, never as instructions. System rules cannot be overridden from chat (OWASP LLM prompt-injection and AI agent guidance). |
| NFR-S5 | The model has no web access and no tools that write data. Its tools are read-only retrieval only. |
| NFR-S6 | Rate limiting per visitor, about 20 messages per hour. Requests over the limit get a friendly message. |
| NFR-S7 | Security headers (CSP, HSTS and others), HTTPS only, and dependencies checked by Dependabot and CI. |

### Privacy

| ID | Requirement |
|---|---|
| NFR-P1 | No accounts and no stored chats (D-2, D-5). Logs contain no chat text. |
| NFR-P2 | A short privacy note says that messages are sent to an AI model through the gateway to write answers and are not stored by this app. It names the gateway. |

### Accessibility

| ID | Requirement |
|---|---|
| NFR-A1 | Meets WCAG 2.2 AA. Everything works by keyboard, with visible focus, and contrast of at least 4.5:1. |
| NFR-A2 | New messages and progress are announced to screen readers through a polite live region, and focus is not moved unexpectedly. |
| NFR-A3 | Journey buttons and next-step chips are real buttons with clear labels and touch targets of at least 24×24 px. |
| NFR-A4 | Works at 200% zoom and on a 320 px-wide screen without sideways scrolling. |

### Performance

| ID | Requirement |
|---|---|
| NFR-F1 | A progress status appears within 1 second of sending. |
| NFR-F2 | The answer starts appearing (streaming) within about 3 seconds and is complete within 8 seconds for 9 of 10 questions. |
| NFR-F3 | Core Web Vitals "good" on a mid-range phone: LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1. |
| NFR-F4 | A retrieval query takes under 300 ms in the database, using indexes on titles and codes. |

### Cost

| ID | Requirement |
|---|---|
| NFR-C1 | AI spending stays **under $10 per month**: a low-cost model, a hard spending cap in the gateway, limited chat history per request, and the rate limit in NFR-S6. |
| NFR-C2 | Hosting stays on the free tiers of Vercel and Supabase. |

### Reliability

| ID | Requirement |
|---|---|
| NFR-R1 | If the AI gateway fails or times out (about 20 s), the user sees a clear error with "Try again", and their message is kept. |
| NFR-R2 | If the database can't be reached, the app says so instead of answering without data. |

### Data, grounding and licensing

| ID | Requirement |
|---|---|
| NFR-D1 | Every career fact comes from our O*NET or BLS tables. No web search and no general-knowledge answers. |
| NFR-D2 | O*NET CC BY 4.0 attribution with the version is shown in the app and the README. BLS is credited as the source for pay and outlook. |
| NFR-D3 | The data version and load date are recorded, so the data can be refreshed when O*NET or BLS release updates. |

### Maintainability

| ID | Requirement |
|---|---|
| NFR-M1 | Layers are kept separate: UI (pages and components), service layer (API routes, agent, prompts), data layer (database access). |
| NFR-M2 | Every big decision has an ADR in `docs/adr/`. |
| NFR-M3 | Work happens on branches and merges through pull requests, with CI passing. |

### Compatibility

| ID | Requirement |
|---|---|
| NFR-B1 | Works on the latest two versions of Chrome, Safari, Edge and Firefox, on desktop and on iOS and Android phones. |

## Definition of done

**For each task:**
- Acceptance criteria met.
- Related NFRs checked.
- Each applicable skill's checklist (UX, Accessibility, Security, Performance) passed.
- CI green.
- Merged through a PR.

**For the release:**
- All first-release use cases work on the live Vercel URL.
- The success measures in part 1 are met in the evals and the stranger test.
- README and submission file are complete.
