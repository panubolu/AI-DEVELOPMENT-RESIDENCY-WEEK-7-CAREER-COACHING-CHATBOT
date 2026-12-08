# AI Development Residency, Week 7: Career Coaching Chatbot

**Career Coach** helps people explore careers, see what a career takes, and leave with a short plan. It answers **only** from U.S. Department of Labor data: the **O\*NET 31.0** database for careers, plus **BLS** pay and outlook figures. It is a *closed RAG* app: no web search, and no general knowledge from the AI model. When something isn't in the data, it says so.

- **Live app:** https://career-coach-week7.vercel.app (private: see [Access](#access))
- **Dataset files:** the [v1.0 release](https://github.com/panubolu/AI-DEVELOPMENT-RESIDENCY-WEEK-7-CAREER-COACHING-CHATBOT/releases/tag/v1.0) (zip, 9.5 MB)
- **Submission:** [SUBMISSION.md](SUBMISSION.md)

## What it does

The opening screen offers three journeys, and you can also type any question.

| Journey | What you get |
|---|---|
| **Find careers that fit me** | 5 quick questions (interests, work style, education, what to avoid), then a shortlist of career cards. **Filter by pay** and **Change schooling** narrow it without starting over ([ADR-0020](docs/adr/0020-pay-and-schooling-filter.md)) |
| **Explore a career** | A short summary plus sections for daily work, skills, knowledge, education and training, and pay and outlook. A misspelled job name gets "Did you mean one of these?" ([ADR-0021](docs/adr/0021-typo-search.md)) |
| **Use my experience** | Careers that reuse the skills from your last job, with the skills that carry over and the ones to build |

From any shortlist you tick 1–3 career cards and choose **Build my plan**. The plan can be copied or printed.

Every answer shows its sources: each career card links to its O\*NET page, and pay and outlook figures name their BLS table.

## How it works

```mermaid
flowchart LR
    B["Browser<br/>(chat screen, no keys)"] -->|"/api/chat (SSE)"| S["Service layer<br/>Next.js API route on Vercel"]
    S -->|"read-only queries<br/>(publishable key + RLS)"| D[("Supabase Postgres<br/>O*NET 31.0 + BLS")]
    S -->|"records + rules only<br/>(server-side key)"| M["Claude Haiku 5.5<br/>via OpenRouter"]
    S -->|"grounding check:<br/>every code and number<br/>must be in the records"| S
```

1. **Code retrieves; the model only writes.** The service layer finds the careers with Postgres full-text search and database functions. The model never chooses a query or sees the database. It gets only the retrieved records and the rules ([ADR-0004](docs/adr/0004-agent-design-hybrid-app-led.md)).
2. **Code builds the facts on screen.** Career cards, sections, pay figures and source links are built from the records by code. The model writes a short summary or a plan ([ADR-0017](docs/adr/0017-career-cards-and-sections.md)).
3. **A grounding guard checks every answer.** Each career code and number the model writes must exactly match a retrieved record. If any line fails, the app replaces the answer with a summary built by code ([ADR-0009](docs/adr/0009-grounding-guardrail.md)).
4. **Honest gaps.** No match, out-of-scope questions and missing data each get a plain "not in my data" answer plus a next step, with no model call.

### Layers

| Layer | Folder | Notes |
|---|---|---|
| Presentation | `app/`, `lib/client/` | Next.js 16.5 + MUI. Static page; talks only to `/api/chat` |
| Service | `app/api/chat/`, `lib/service/` | One Transaction Script per journey ([ADR-0007](docs/adr/0007-service-layer-transaction-script.md)); prompts in `lib/service/prompts/` |
| Data | `lib/data/`, `supabase/migrations/` | Relational tables + graph edges ([ADR-0002](docs/adr/0002-data-model-relational-graph.md)); keyword-first search ([ADR-0003](docs/adr/0003-retrieval-keyword-first.md)) |
| Load (one-time) | `scripts/` | Loads O\*NET and BLS from your own computer only |

### Knowledge base

- **O\*NET 31.0** (August 2026): 1,016 occupations, with job titles, tasks, skills, knowledge, abilities, work activities, work context, interests, education, job zones and related occupations. About 202,000 career-to-item links.
- **BLS:** OEWS May 2025 pay (median, 10th–90th percentile, hourly) for 995 careers, and Employment Projections 2025–35 outlook for 991.
- Shared or wider BLS groups are labelled with the BLS title. Careers with incomplete O\*NET education data show a notice instead of a guess.

## Security

- The OpenRouter key exists only on the server (Vercel environment variable, marked Sensitive). No variable starts with `NEXT_PUBLIC_`.
- The app reads Supabase with the **publishable** key. Row Level Security allows SELECT only, and writes are revoked. No `service_role` key is used anywhere ([ADR-0006](docs/adr/0006-db-access-publishable-key-readonly-rls.md)).
- Input is validated on the server (length and shape). Answers are rendered as text, never as HTML.
- Strict security headers, including a Content-Security-Policy ([ADR-0015](docs/adr/0015-private-deploy-and-security-headers.md)).
- Rate limit: 10 chat requests per IP per 10 minutes (Vercel Firewall, [ADR-0012](docs/adr/0012-rate-limit-vercel-firewall.md)). The OpenRouter key has a $2 spending limit.
- The chat is not saved. It is gone when you close the tab, and no user text is logged.

## Run it yourself

### You need

- Node.js 26 and npm
- A free [Supabase](https://supabase.com) project
- An [OpenRouter](https://openrouter.ai) API key (with a credit limit)
- The dataset files: the [v1.0 release](https://github.com/panubolu/AI-DEVELOPMENT-RESIDENCY-WEEK-7-CAREER-COACHING-CHATBOT/releases/tag/v1.0) zip, or download them from O\*NET and BLS as described in [scripts/README.md](scripts/README.md)

### Steps

1. **Get the code and install exact package versions:**
   ```powershell
   git clone https://github.com/panubolu/AI-DEVELOPMENT-RESIDENCY-WEEK-7-CAREER-COACHING-CHATBOT.git
   cd AI-DEVELOPMENT-RESIDENCY-WEEK-7-CAREER-COACHING-CHATBOT
   npm ci
   ```
2. **Create `.env.local`:** copy `.env.example` to `.env.local` and fill it in. Never commit it.

   | Name | Used by | Value |
   |---|---|---|
   | `OPENROUTER_API_KEY` | App (server only) | Your OpenRouter key |
   | `AI_MODEL` | App | `anthropic/claude-haiku-5.5` |
   | `SUPABASE_URL` | App | `https://<project>.supabase.co` |
   | `SUPABASE_PUBLISHABLE_KEY` | App | The `sb_publishable_…` key (never the secret or service_role key) |
   | `DATABASE_URL` | Load scripts only | Supabase **Session pooler** connection string |
   | `DATABASE_CA_CERT` | Load scripts only (optional) | Path to Supabase's CA certificate |

3. **Load the knowledge base** (one time, from your computer). Unzip the dataset into `data/raw/` (Git ignores it), then:
   ```powershell
   node scripts/load-onet.mjs "data\raw\onet"
   node scripts/load-bls.mjs "data\raw\bls"
   ```
   The first script creates the tables and read-only rules from `supabase/migrations/`, then loads O\*NET. Each script prints row counts with OK or MISMATCH. Full details are in [scripts/README.md](scripts/README.md).
4. **Start the app:**
   ```powershell
   npm run dev
   ```
   Open http://localhost:3000.

### Checks

| Command | What it checks |
|---|---|
| `npm run lint` | Code style and common mistakes (ESLint) |
| `npm run typecheck` | TypeScript types |
| `npm test` | 88 unit tests (no network) |
| `npm run build` | Production build |
| `npm run eval:retrieval` | Does search find the right career? (26 questions) |
| `npm run eval:answers` | AI behaviour evals: grounding, refusals, sources, routing (calls the model, costs a few cents) |

GitHub Actions runs lint, types, tests, build and `npm audit` on every pull request, and `main` requires them to pass ([ADR-0018](docs/adr/0018-ci-checks.md)). The evals are run by hand; see [evals/README.md](evals/README.md).

## Deploy

Follow [docs/setup/vercel-deploy.md](docs/setup/vercel-deploy.md):
1. Import the repo into Vercel and add the 4 app variables only (never `DATABASE_URL`).
2. Lock all deployments with Vercel Authentication.
3. Add the Firewall rate-limit rule ([docs/setup/vercel-rate-limit.md](docs/setup/vercel-rate-limit.md)). It is a setting, not code, so add it again if the Vercel project is ever recreated.

## Access

The live app is private (Vercel Authentication on all deployments), which keeps AI costs and testers under control. Testers and the instructor get a share link directly. It is not published in this repository.

## Documents

| Document | What's in it |
|---|---|
| [Requirements](docs/requirements/) | Problem, personas and vision; use cases; scope, backlog and non-functional requirements; decisions |
| [Technical architecture](docs/technical-architecture.md) | Patterns, layers and data flow |
| [ADRs](docs/adr/) | 21 architecture decision records, one per decision |
| [Evals](evals/README.md) | Model comparison, retrieval and AI behaviour test suites, with results |
| [Security scenarios](features/security.feature) | Security requirements written as BDD scenarios |

## Data attribution

This includes information from the [O\*NET 31.0 Database](https://www.onetcenter.org/database.html) by the U.S. Department of Labor, Employment and Training Administration (USDOL/ETA). Used under the [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) license. O\*NET® is a trademark of USDOL/ETA. Career Coach has modified some of this information; USDOL/ETA has not approved, endorsed or tested these modifications.

Pay and outlook: U.S. Bureau of Labor Statistics, Occupational Employment and Wage Statistics (May 2025) and Employment Projections (2025–35). BLS data are in the public domain.
