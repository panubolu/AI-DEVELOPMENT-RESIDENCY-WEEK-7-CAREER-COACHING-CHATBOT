# Project documents

| Document | Status | Written by |
|---|---|---|
| `technical-architecture.md` | To do | Preeti |
| `product-requirements.md` | To do | Preeti |
| `adr/` | One file per big decision | Preeti, with Claude |

## Research notes (O*NET, December 3, 2026)

- **O*NET 31.0 Database**, CC BY 4.0, from https://www.onetcenter.org/database.html. Download formats: CSV, JSON, Excel, and SQL packages (MySQL/PostgreSQL-compatible). Check the version on the download day; an update was scheduled for November 2026.
- **Files most relevant to the chatbot:** Occupation Data (titles and descriptions), Job Titles (alternate and "lay" titles), Task Statements, Work Activities, Knowledge, Essential / Transferable / Software Skills, Education, Training and Experience, Job Zones (preparation levels 1–5), Career Interest Types (RIASEC), Work Context (for example, working outdoors), Related Occupations.
- **Wages and outlook are not in the database download.** They come from the Bureau of Labor Statistics through O*NET Web Services v2 (free registration, `X-API-Key` header), for example `/mnm/careers/{code}/job_outlook`: an outlook category (Bright, Average, Below Average) and BLS salary percentiles. Option: fetch them once with a load script into our database, so the live app still reads only our own data.
- **Attribution text:** see CLAUDE.md, "Product rules".
