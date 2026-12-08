# Project documents

| Document | Status | Written by |
|---|---|---|
| [`technical-architecture.md`](technical-architecture.md) | Draft (Dec 3, 2026) | Preeti, with Claude |
| [`requirements/01-problem-personas-vision.md`](requirements/01-problem-personas-vision.md) | Draft (Dec 3, 2026) | Preeti, with Claude |
| [`requirements/02-use-cases.md`](requirements/02-use-cases.md) | Draft (Dec 3, 2026) | Preeti, with Claude |
| [`requirements/03-scope-backlog-nfrs.md`](requirements/03-scope-backlog-nfrs.md) | Draft (Dec 3, 2026) | Preeti, with Claude |
| [`requirements/04-decisions-and-assumptions.md`](requirements/04-decisions-and-assumptions.md) | Decided (Dec 3, 2026) | Preeti, with Claude |
| [`adr/`](adr/) | ADR-0001 to ADR-0021 accepted | Preeti, with Claude |
| [`setup/`](setup/) | Deploy, rate-limit and required-checks guides | Preeti, with Claude |
| [`testing/g5-stranger-test.md`](testing/g5-stranger-test.md) | Ready (Dec 8, 2026); results filled in by Preeti | Claude, for Preeti |
| [`requirements/05-task-flows.md`](requirements/05-task-flows.md) | Matches the live app (Dec 8, 2026) | Claude, from the built app, for Preeti's review |

## Research notes (O*NET, December 3, 2026)

- **O*NET 31.0 Database**, CC BY 4.0, from https://www.onetcenter.org/database.html. Download formats: CSV, JSON, Excel, and SQL packages (MySQL/PostgreSQL-compatible). Check the version on the download day; an update was scheduled for November 2026.
- **Files most relevant to the chatbot:** Occupation Data (titles and descriptions), Job Titles (alternate and "lay" titles), Task Statements, Work Activities, Knowledge, Essential / Transferable / Software Skills, Education, Training and Experience, Job Zones (preparation levels 1–5), Career Interest Types (RIASEC), Work Context (for example, working outdoors), Related Occupations.
- **Wages and outlook are not in the database download.** They come from the Bureau of Labor Statistics through O*NET Web Services v2 (free registration, `X-API-Key` header), for example `/mnm/careers/{code}/job_outlook`: an outlook category (Bright, Average, Below Average) and BLS salary percentiles. **Decided (D-1):** use the public-domain BLS bulk files (OEWS wages, Employment Projections outlook) loaded into our database instead, so the live app reads only our own data and needs no API key.
- **Attribution text:** see CLAUDE.md, "Product rules".
