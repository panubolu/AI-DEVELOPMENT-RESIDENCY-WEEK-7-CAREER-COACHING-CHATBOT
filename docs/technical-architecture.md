# Technical architecture

**Product owner:** Preeti · **Written:** December 3, 2026 · **Status:** Draft for review

This architecture follows the Language of Change steps from Week 4. The first three steps are already covered by the product requirements, and each big decision has its own ADR in [`adr/`](adr/).

## Steps 1–3 · Problem, goals and success measures

- **Problem scenarios:** [part 1](requirements/01-problem-personas-vision.md), "What's happening now"
- **Goals and needs:** [part 1](requirements/01-problem-personas-vision.md), "Goals and needs"
- **Success measures:** [part 1](requirements/01-problem-personas-vision.md), "Success measures"; quality targets in the [NFRs](requirements/03-scope-backlog-nfrs.md#non-functional-requirements)

## Step 4 · Patterns

| Concern | Pattern | ADR |
|---|---|---|
| Overall | Three tiers: browser → Vercel (Next.js UI and service layer) → Supabase (Postgres) | [ADR-0001](adr/0001-stack-nextjs-mui-vercel-supabase.md) |
| Layers | Presentation, service, domain logic and data source, each in its own folder; the UI never talks to the AI or the database | [ADR-0001](adr/0001-stack-nextjs-mui-vercel-supabase.md) |
| Domain logic | **Transaction Script:** one function per journey | [ADR-0007](adr/0007-service-layer-transaction-script.md) |
| Agent | **Hybrid, app-led:** the model routes typed questions and writes answers; code does all retrieval | [ADR-0004](adr/0004-agent-design-hybrid-app-led.md) |
| Knowledge base | **Relational tables plus graph edges** in Postgres | [ADR-0002](adr/0002-data-model-relational-graph.md) |
| Retrieval | **Keyword and filter search first** (Postgres full-text search); vectors only if tests need them | [ADR-0003](adr/0003-retrieval-keyword-first.md) |
| AI gateway | **OpenRouter**, server-side only | [ADR-0005](adr/0005-ai-gateway-openrouter.md) |
| Data access | **Publishable key plus read-only RLS**; no secret database key in the app | [ADR-0006](adr/0006-db-access-publishable-key-readonly-rls.md) |

## How a question flows through the app

```mermaid
sequenceDiagram
    participant U as Browser (UI)
    participant S as Service layer (Vercel API route)
    participant M as AI model (via OpenRouter)
    participant D as Supabase (O*NET + BLS tables)

    U->>S: message or journey choice (+ recent chat)
    S->>S: validate input (rate limit already applied by the Vercel Firewall)
    alt typed question
        S->>M: route: which journey + details? (structured output)
        M-->>S: { journey, occupation phrase, ... }
    end
    S->>D: read-only queries for that journey
    D-->>S: matching occupations and records
    alt no records
        S-->>U: honest "not in my data" + a next step (no model call)
    else records found
        S->>M: rules + retrieved records only + question
        M-->>S: answer, streamed, citing codes
        S->>S: check every cited code is in the retrieved records
        S-->>U: streamed answer + sources + next-step buttons
    end
```

The model never sees the database and never chooses a query. It only sees what the service layer puts in the prompt. This is the "pretend agent" from the Week 7 lecture, with an app-led loop: **guidance** (rules) → **reasoning** (routing) → **tools** (our read-only queries) → **action** (answer from records) → **response** (cited and checked).

## Step 5 · Domain logic and service layer

One Transaction Script per request type ([ADR-0007](adr/0007-service-layer-transaction-script.md)):

| Script | Use case | Retrieves |
|---|---|---|
| `exploreCareer` | UC-2 | occupation, top tasks, skills, knowledge, education and Job Zone, BLS pay and outlook, related careers |
| `fitCareers` | UC-1 | occupations ranked by RIASEC interests and work context, filtered by Job Zone and things to avoid; the shortlist is written by code ([ADR-0011](adr/0011-fit-and-plan.md)) |
| `relatedCareersJourney` | UC-3 | past occupation, related occupations ranked by shared skills and knowledge, plus gaps |
| `buildPlan` | UC-4 | records for 1–3 chosen occupations in one query, plus a skills comparison with the past job when known ([ADR-0011](adr/0011-fit-and-plan.md)) |
| `routeMessage` | UC-5 | none (model call with structured output), then hands off to one of the scripts above |

Rules that apply to every script:
- **Refuse in code** when retrieval returns nothing (UC-6). No model call is made.
- **Citation check:** after the answer, every O*NET-SOC code in it must be one of the retrieved records. If not, the answer is replaced with a safe fallback.
- **Next-step buttons** are produced by code for each journey, not invented by the model.

## Step 6 · Data layer

**Sources:**
- O*NET 31.0 database, tab-delimited text files (CC BY 4.0).
- BLS OEWS national wages and BLS Employment Projections (public domain).

**Loading:**
- A one-time load script (`scripts/`) run from Preeti's computer reads the files and inserts them into tables created by SQL migrations (`supabase/migrations/`).
- The live app never downloads anything ([ADR-0002](adr/0002-data-model-relational-graph.md)).

**Schema outline** (final columns decided when building epic A):

```
occupations            (onet_soc_code PK, title, description, job_zone)        ← node
alternate_titles       (onet_soc_code FK, title, short_title)                   ← search
tasks                  (onet_soc_code FK, task, task_type, importance)
descriptors            (element_id PK, name, category: skill|knowledge|ability|
                        interest|work_context|work_activity)                    ← node
occupation_descriptors (onet_soc_code FK, element_id FK, importance, level)     ← edge
related_occupations    (onet_soc_code FK, related_code FK, tier, rank)          ← edge
education              (onet_soc_code FK, category, percent)
wages_bls              (soc_code PK, bls_title, bls_level, median_annual, pct10…pct90_annual,
                        median_hourly, data_year)                               ← BLS OEWS
outlook_bls            (soc_code PK, bls_title, pct_change, annual_openings, period) ← BLS EP
occupation_bls         (onet_soc_code PK FK, wage_code FK, wage_match,
                        outlook_code FK, outlook_match)                         ← edge
data_sources           (source, version, loaded_at, attribution)
```

**BLS link (OD-3):** O*NET codes like `15-2051.01` share the 6-digit BLS code `15-2051`.
- `exact`: BLS reports that 6-digit code. The figures may still be for a group shared by several O*NET careers, so the app labels them with `bls_title` whenever it differs from the O*NET title.
- `wider_group`: BLS reports only the broad group (code ending in 0), labelled the same way.
- No code: "not in data".

Coverage as loaded (Dec 4, 2026): pay for 995 of 1,016 careers (961 exact, 34 wider group), and outlook for 991. The careers with no pay are mostly military, which BLS does not survey.

**Search:**
- Postgres full-text search indexes on occupation titles, alternate titles and tasks.
- B-tree indexes on codes and Job Zone ([ADR-0003](adr/0003-retrieval-keyword-first.md)).

**Retrieval functions (A3, B3):** Preeti chose to keep search and ranking in the database. Six read-only SQL functions are called through the Supabase Data API from `lib/data/retrieval.ts`, a server-only Data Access Layer that validates every input first.

| Function | Used by | What it returns |
|---|---|---|
| `search_occupations(q)` | C1, UC-2, UC-3 | Best-matching occupations for everyday wording, and what matched (title, alternate title or task) |
| `match_interests(interests, job_zones, prefer_context, avoid_context, min_median_annual)` | UC-1, S-1 | Occupations ranked by the chosen RIASEC interests (80%) and preferred work settings (20%), with optional Job Zone and pay filters. Leaves out careers where an avoided item happens weekly or more (rating 4–5 of 5). Returns each description and Job Zone name in the same query |
| `related_by_skills(code)` | UC-3 | O*NET's related occupations for a past job, ranked by the share of their important skills and knowledge (importance ≥ 3 of 5) the past job already has, with shared skills and gaps (Preeti's choice) |
| `career_profile(code)` | UC-2, UC-4 | One JSON record: description, Job Zone, 8 tasks, top skills, knowledge, interests, education, BLS pay and outlook with labels, and 5 related careers |
| `career_profiles(codes)` | UC-4 | Up to 3 of those records in one query, in the order given |
| `compare_skills(past_code, codes)` | UC-4 | For a plan from a past job: shared skills and gaps for any careers the user picked, by the same rules as `related_by_skills` |

All six are `SECURITY INVOKER` (read-only rights, RLS applies), `STABLE`, use a fixed empty `search_path`, cut text to 200 characters and cap result counts.

**Security:**
- RLS on every table, with a SELECT-only policy.
- No write policies, so the app role cannot write ([ADR-0006](adr/0006-db-access-publishable-key-readonly-rls.md)).
- The load script runs with Preeti's own credentials from her computer only, never in Vercel.

## Step 7 · Presentation layer

- **Next.js (App Router) and Material UI**, mobile first.
- **Screens:**
  - Opening screen with three journey buttons and the attribution footer.
  - Chat view with streaming answers, a progress status (polite live region), expandable answer sections, source chips and next-step buttons.
  - Plan view with Copy and Print.
- **Built (F1–F3, D1, E1, [ADR-0014](adr/0014-chat-screen.md)):**
  - **Preeti's choices:** calm blue light theme; fit questions one per chat turn; designed in code and reviewed live.
  - **Code layout:**
    - `app/page.tsx` is static, with the attribution footer.
    - `app/components/` holds `Chat`, `BotAnswer`, `AnswerText` and `FitQuestion`.
    - `lib/client/` holds the pure helpers: stream reader, answer formatter (no HTML), fit questions, chat state and error messages.
- **No secrets and no direct database or AI access in the browser.** The UI calls only our own `/api/chat` route.
- The chat history is kept in browser memory for the open tab only ([D-5](requirements/04-decisions-and-assumptions.md)).

### The `/api/chat` contract (backlog B1, B3)

- **Request:** `POST` with JSON, at most 2,000 bytes, only from this site (Origin check). A career is named by its `code` (after a tap) **or** by the `job` the user typed (up to 200 characters), never both. `question` is optional, up to 500 characters.

| Journey | Body |
|---|---|
| UC-2 Explore a career | `{ "journey": "explore", "code" or "job", "question"? }` |
| UC-3 Use my experience | `{ "journey": "experience", "code" or "job", "question"? }` |
| UC-2 "Careers like this" | `{ "journey": "experience", "code", "similar": true }` |
| UC-1 Find careers that fit me | `{ "journey": "fit", "work_with"?, "setting"?, "interests"?, "schooling"?, "avoid"? }`: fixed values only, null or missing for "not sure" ([ADR-0011](adr/0011-fit-and-plan.md)) |
| UC-4 Build my plan | `{ "journey": "plan", "codes": [1–3 codes], "answers"?: { the UC-1 answers }, "past_code"? }`: no typed text |
| UC-5 Typed question | `{ "journey": "message", "message" }` (routed by the model, [ADR-0010](adr/0010-job-matching-and-routing.md)) |

  Unknown fields, journeys, codes or answers get a `400` with a plain message.
- **Response:** labelled Server-Sent Events (`text/event-stream`):

| Event | Data | When |
|---|---|---|
| `status` | `{ message }` | Right away ("Looking up this career in O*NET…"), then once the record is found |
| `text` | `{ delta }` | Each line of the answer, sent only after it passes the grounding check ([ADR-0009](adr/0009-grounding-guardrail.md)) |
| `replace` | `{ text }` | A line failed the check: replace all answer text shown so far with this safe summary, written by code from the record |
| `notice` | `{ message }` | After the answer, when the data has a known gap. Fixed wording sent by code, never by the model |
| `sources` | `{ sources: [{ publisher, label, note?, url? }] }` | After the answer. Built in code from the records, not from the model |
| `choices` | `{ question, options: [{ label, request? , start? }] }` | The app needs one answer first, e.g. "Which one did you mean?" A tap sends `request` back as-is; `start` opens a journey's first question in the browser |
| `cards` | `{ careers: [{ code, title, summary, details: [{ label, text }] }], answers, past_code }` | After a list of careers (UC-1 shortlist, UC-3 related careers): one card per career, written by code, each with an "Add to my plan" tick box and a "Tell me more" button. The browser sends `{ journey: "plan", codes: <1–3 ticked>, answers, past_code }` ([ADR-0016](adr/0016-plan-picker-and-tidy-answers.md), [ADR-0017](adr/0017-career-cards-and-sections.md)) |
| `sections` | `{ sections: [{ title, items }] }` | After an "Explore a career" overview (UC-2): expandable sections written by code from the record, 5 items first, then "Show all" ([ADR-0017](adr/0017-career-cards-and-sections.md)) |
| `next_steps` | `{ options: [{ label, request?, start? }] }` | 2–5 tappable follow-ups at the end of a turn, built in code. After UC-2 this includes "Build my plan" for that one career |
| `done` | `{}` | The answer is complete |
| `error` | `{ message, retry? }` | A friendly message only; details go to the server log. Ends the turn. `retry: true` means the screen offers "Try again", resending the same request ([ADR-0013](adr/0013-error-handling.md)) |

- If the career is not in the data, the route answers "That career isn't in my data…" **without calling the model**.
- **Failures (B5, Preeti's decision, [ADR-0013](adr/0013-error-handling.md)):** if the model fails or times out after the records are loaded, the user gets the safe summary from the records, with "Try again" first in the next steps. Routing, database and unexpected failures send an `error` with `retry: true`. Rate limits and dropped connections are handled in the browser (`lib/client/chat-errors.ts`).
- **Education gaps (Preeti's decision, Dec 4, 2026):** O*NET hides ("Recommend Suppress") some education levels. For 94 careers a level is hidden, and for 56 it is the most common one (for example Bachelor's for Registered Nurses). For these careers the loader stores **no** education breakdown and sets `occupations.education_incomplete` (migration `20261204000500`). The career still appears; the app sends the `notice` "Some education data is missing, so we can’t reliably say which education level is most common for this career." and the model is told never to call any level the most common. Regression check: `npm run eval:answers` (case R-EDU-1).
- The model call goes through `lib/service/gateway.ts` (built-in `fetch`, reasoning off, `data_collection: "deny"`, 25-second timeout; routing: structured JSON, 10-second timeout). Token limits: 600 for an answer about one career, 800 for related careers, 1,800 for a plan. An answer cut off by the limit is replaced by the safe summary, like one that fails the grounding check. The server log records model, time, tokens and cost only, never user text.
- **Code layout (ADR-0007):** `lib/service/chat.ts` picks the Transaction Script: `explore-career.ts`, `related-careers.ts`, `fit-careers.ts`, `build-plan.ts` or `route-message.ts`. Shared steps: `find-career.ts` (typed job → career, or "which one?"), `answer.ts` with `guarded-stream.ts` (guarded streaming and its four outcomes), `fit.ts` (UC-1 answers and the shortlist), `next-steps.ts`, `sources.ts`, `safe-summary.ts`. Prompts are in `lib/service/prompts/`.

## Step 8 · Network and hosting

| Piece | Where | Notes |
|---|---|---|
| UI and service layer | Vercel (Hobby) | Server-only environment variables: `OPENROUTER_API_KEY`, `AI_MODEL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (none with `NEXT_PUBLIC_`). **Private** (Preeti's choice, [ADR-0015](adr/0015-private-deploy-and-security-headers.md)): Vercel Authentication on all deployments, testers use the one shareable link. Security headers including a strict CSP on every response. Setup: [docs/setup/vercel-deploy.md](setup/vercel-deploy.md) |
| Database | Supabase (Free) | Postgres with RLS; SSL enforced |
| AI | OpenRouter | Key with a hard credit limit, so the $10/month budget can't be exceeded |
| Code | GitHub | Protected `main`, PRs, Dependabot, CI |

## Step 9 · Security and quality (cross-cutting)

- **Secrets:** server-only; `.env.local` is ignored by Git; no secret is ever logged.
- **Input:** a maximum message length, and history cut to the last few turns.
- **Prompt injection:** user text is placed in a clearly marked data section, the rules come first and are fixed, the model has no tools, and its output is checked against the retrieved records (OWASP LLM Prompt Injection and AI Agent Security cheat sheets).
- **Rate limiting:** about 20 messages per visitor per hour ([NFR-S6](requirements/03-scope-backlog-nfrs.md#security-highest-priority)), enforced by one Vercel Firewall rule: 10 requests per IP per 10 minutes on `/api/chat`, answered with 429 before our code runs ([ADR-0012](adr/0012-rate-limit-vercel-firewall.md), setup in [docs/setup/vercel-rate-limit.md](setup/vercel-rate-limit.md)). The chat screen shows a friendly message for 429 (`lib/client/chat-errors.ts`). The OpenRouter credit limit stays the backstop.
- **Headers:** CSP, HSTS, `X-Content-Type-Options` and `Referrer-Policy` set in Next.js config.
- **Testing:**
  - unit tests for the scripts and the citation check
  - the retrieval test set (A4)
  - AI behaviour evals (G3)
  - CI on every PR

## Open decisions

| ID | Decision | When |
|---|---|---|
| OD-1 | ~~Which AI model~~ **Decided:** Claude Haiku 5.5 with reasoning off, after benchmarks and a side-by-side test ([ADR-0008](adr/0008-ai-model-choice.md)) | Done, Dec 4, 2026 |
| OD-2 | ~~How to enforce the rate limit~~ **Decided:** one Vercel Firewall rate-limit rule (Hobby allows one): 10 requests per IP per 10 minutes on `/api/chat`, 429, with the friendly message in the chat screen ([ADR-0012](adr/0012-rate-limit-vercel-firewall.md)) | Done, Dec 4, 2026 |
| OD-3 | ~~Exact BLS fields and year, and the SOC mapping~~ **Decided:** OEWS May 2025 national median, 10th–90th range and median hourly pay; Employment Projections 2025–35 % change and yearly openings; shared or wider-group figures are shown with the BLS title as a label (see the BLS link note in Step 6) | Done, Dec 4, 2026 |
