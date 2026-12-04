# AI Development Residency, Week 7: Career Coaching Chatbot

A career coaching chatbot built as a **Closed RAG** app: it answers only from the U.S. Department of Labor O*NET dataset, never from the internet or the model's general knowledge. Hosted on Vercel (app and service layer) and Supabase (knowledge base). The goal is enterprise-ready software: usable, accessible, secure, and fast.

## Required skills (always apply)

This project has these skills in `.claude/skills/`. They are **mandatory**, not optional. Before starting any task, decide which of them apply, read their `SKILL.md`, and follow their rules and checklists.

| Skill | File | Apply when the task involves |
|---|---|---|
| UX design | `.claude/skills/ux-design/SKILL.md` | Any screen, page, flow, form, or feature a person uses |
| Accessibility | `.claude/skills/accessibility/SKILL.md` | Any user interface: HTML, components, colors, images, forms |
| Security | `.claude/skills/security/SKILL.md` | Input, logins, data, secrets, APIs, databases, dependencies |
| Performance | `.claude/skills/performance/SKILL.md` | Pages, images, scripts, data fetching, anything deployed |

### Secure coding with OWASP (from my teacher)

`.claude/skills/owasp-secure-coding-bdd/SKILL.md` is my teacher's OWASP secure-coding skill. Apply it **together with** the Security skill on any change that touches input, the AI model, the service layer, the database, secrets, dependencies, or CI. The `LLM_Prompt_Injection_Prevention` and `AI_Agent_Security` cheat sheets apply to the chatbot. Do **not** run its scripts or `tools/vendor-owasp.mjs` without asking me first.

## How to use them

1. **At the start of every task**, state in one line which skills apply (for example: "Skills: UX, Accessibility, Security").
2. **Read** each applicable `SKILL.md` before writing code; do not rely on memory of it.
3. **Before finishing**, run each applicable skill's "Checklist before finishing" and report the result of every item.
4. If a rule cannot be met, say which rule and why. Never skip a rule silently.
5. When rules conflict, priority is: **Security → Accessibility → UX → Performance**.

## Product rules (from the Week 7 homework)

- **Closed RAG:** every career fact comes from the O*NET data loaded into our own database. If the data doesn't have the answer, the bot says so instead of guessing. No web search tools.
- **Show the source:** every answer names the O*NET occupation(s) it used (title and O*NET-SOC code).
- **Never invent** a career, salary, requirement, or outlook that isn't in the data.
- **The AI key stays server-side:** the model is called through OpenRouter (or an equivalent AI gateway) only from the service layer. No secret ever has a `NEXT_PUBLIC_` prefix or reaches the browser.
- **Keep layers separate:** UI (pages and components), service layer (API routes, the agent and its tools), data layer (database access).
- **O*NET attribution (CC BY 4.0)** is shown in the app and the README: "This site includes information from the O*NET [version] Database by the U.S. Department of Labor, Employment and Training Administration (USDOL/ETA). Used under the CC BY 4.0 license. O*NET® is a trademark of USDOL/ETA."

## Architecture decisions

The technical architecture and product requirements live in `docs/`. Read them before making changes, and write a new ADR in `docs/adr/` for every big decision.

## Working in this repository

- Make changes on a branch, never directly on `main` (a GitHub ruleset enforces this); merge through a pull request.
- Explain what each Git command does when asking me to run it. I am learning.
- This is a separate project from FirstStep (`D:\Code\Week-3-Web-App`); don't change that repository from here.
- "What I Did" and "What I Learned" in the submission are written by me, without AI. Add my text word for word.
