# 1 · Problem, personas and vision

**Product owner:** Preeti · **Written:** December 3, 2026 · **Status:** Draft for review

Method: Language of Change (Week 4). Define the problem and the people first, agree on outcomes and how we measure success, and only then choose solutions. Everything here is an assumption to test (Week 2), not settled fact.

## Vision

> Help people who feel stuck in their job search leave with a clear, trustworthy next step toward a career that fits them.

## 1. What's happening now

### The situation (December 2026)

- **Layoffs rose in November 2026.** Employers announced 75,321 US job cuts, 71% more than in October. AI was the stated reason for about 28% of the November cuts and about 21% of cuts so far this year. Layoffs for the year as a whole are still lower than in 2025. (Challenger, Gray & Christmas, reported by [The Hill](https://thehill.com/business/6256191-november-layoffs-71-percent-increase-data-shows/) and [Quartz](https://qz.com/us-employer-layoff-plans-november-ai-driver-120326))
- **Early-career workers are hit hardest** when AI contributes to job cuts. (OECD research cited by [Goldman Sachs via Yahoo Finance](https://finance.yahoo.com/markets/article/goldman-sachs-is-seeing-the-first-signs-of-ai-taking-american-jobs-191438734.html))
- **Job searches are long.** About 1.9 million people have been looking for work for six months or more, in a "low-hire, low-fire" market. ([secondary source citing BLS](https://aijobanalyzer.com/us-unemployed-job-search-ai-jobs-2026); check against the BLS Employment Situation report)

*Caveat:* "AI was the reason" figures are what employers said when they announced cuts, not a proven cause.

### Problem statements

People who feel stuck are not short of effort; they are short of trustworthy information.

1. **They don't see which of their skills transfer.** Someone laid off from one field doesn't know which careers could use what they already know, so they keep applying for the same kind of job or start over from zero.
2. **They can't trust AI or web career advice.** General AI chatbots invent careers, salaries and requirements, and web advice is noisy, out of date and has no source. For a big life decision, a confident wrong answer is worse than no answer.
3. **They don't know what's out there.** They can't name careers that might suit them, and the same job has many different titles, so they don't know what to search for. This is especially hard for people new to work or returning after a break.

## 2. Who we're serving

**Primary persona: the Stuck Job Seeker.** An adult who is actively looking for work or a new direction. They're motivated but low on confidence after a long search, and wary of being misled. They want specific, trustworthy answers and a clear next step.

| Priority | Persona | Where they are | What they ask | What they need |
|---|---|---|---|---|
| 1 | **The Switcher** | Laid off, or unhappy, in an existing field | "What else could I do with my experience?" | Careers that reuse their skills, and what's missing to get there |
| 2 | **The Starter / Returner** | New graduate, or coming back after a break (caregiving, illness) | "What jobs could I start in?" · "What does this job need?" | Careers that match their education level, what the work involves, and how to get in |
| 3 | **The Explorer** | Doesn't know what they want | "What careers fit someone who likes working outdoors?" | Careers matched to their interests and preferred work setting |

**Not in the first release:** veterans (O*NET has a military crosswalk), Spanish-first users, and employers or career counselors.

## 3. Goals and needs

**User goals**
- Find careers that fit me, starting from what I already know or what I like.
- Understand what a career really involves and what it takes to get in.
- See where each answer came from, so I can trust it.
- Be told honestly when the tool doesn't know.
- Leave with a next step, not just more information.

**Project goals**
- Show a secure Closed RAG agent app: grounded, cited, and able to refuse.
- Build an enterprise-ready data layer from O*NET, plus BLS for wages and outlook (see [decision D-1](04-decisions-and-assumptions.md)).
- Ship a live app a stranger can use on their own phone.

## 4. Success measures

| Measure | Target | How we check |
|---|---|---|
| **Zero made-up facts** (most important) | 0 invented careers, pay figures or requirements in the test set; every out-of-scope question gets an honest "not in my data" | AI behaviour evals on a written test set |
| **Every answer cites a source** | 100% of career answers name the occupation title and O*NET-SOC code (and "BLS" for pay or outlook) | Evals plus manual review |
| **The right career comes back** | The correct occupation is in the top 3 results for at least 8 of 10 everyday questions | Retrieval test set (see decision D-6) |
| **A stranger finishes a journey** | Someone new reaches a shortlist or plan on their own phone without help, in under 5 minutes | Usability test with testers P1 and P2 |
