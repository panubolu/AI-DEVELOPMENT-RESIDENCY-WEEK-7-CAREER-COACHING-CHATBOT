# Week 7 Submission: Career Coaching Chatbot

**Student:** Preeti · **Course:** AI Development Residency, Week 7

# Links

1. **GitHub repository:** https://github.com/panubolu/AI-DEVELOPMENT-RESIDENCY-WEEK-7-CAREER-COACHING-CHATBOT
2. **Hosted Vercel app:** https://career-coach-week7.vercel.app
   The app is private. The access link is in my email to the instructor.
3. **Dataset files (the agent's brain):** https://github.com/panubolu/AI-DEVELOPMENT-RESIDENCY-WEEK-7-CAREER-COACHING-CHATBOT/releases/tag/v1.0

# Documents

1. **Notion documents**
   - [Week 7 Coding Challenge page](https://small-surgeon-eb7.notion.site/Week-7-Coding-Challenge-Build-an-AI-Chatbot-for-Career-Coaching-67e360ed631c828890a38152a6ddfc12)
   - [Week 7 Build Backlog (board)](https://small-surgeon-eb7.notion.site/42c360ed631c81a391f8d94cb9f6502d?v=42c360ed631c8107a2a7000ce110477a)
2. **Other documents (in this repository)**
   - [README: setup, run and architecture](README.md)
   - [Requirements: problem, personas and vision](docs/requirements/01-problem-personas-vision.md)
   - [Requirements: use cases](docs/requirements/02-use-cases.md)
   - [Requirements: scope, backlog and non-functional requirements](docs/requirements/03-scope-backlog-nfrs.md)
   - [Requirements: decisions and assumptions](docs/requirements/04-decisions-and-assumptions.md)
   - [Task flows: every journey step by step, with diagrams](docs/requirements/05-task-flows.md)
   - [Technical architecture](docs/technical-architecture.md)
   - [Architecture decision records (ADR-0001 to ADR-0021)](docs/adr/)
   - [Evals: model comparison, retrieval and AI behaviour](evals/README.md)
3. **Prototype**
   - [Career chatbot prototype in Figma](https://www.figma.com/design/cormiXsmTSjvI5n4DdfZwT) (page "Career chatbot prototype"; some content is sample text, as noted on the page)

# What I Did

The Week 7 project of career coach chatbot initiative was focused on providing career guidance via a chatbot. Since individuals often feel lost without a dedicated coach, we developed a tool that offers tailored career paths along with an actionable plan. We built a career coaching chatbot that uses O\*NET dataset (a “Closed RAG” system) that helps people learn about possible career paths and requirements for careers and helps them build a plan to proceed in that direction.

To begin, I explored the problem domain by examining the core challenges individuals face during a job search. Because most job seekers require guidance to identify and pursue roles aligned with their interests, I investigated what specific information would be most relevant and beneficial to them. Afterward, I created personas, vision statement, and requirements, which were subsequently converted into task flows and prototypes. For implementation, I hosted the application on Vercel, managed the codebase using GitHub, and utilized Supabase for the database.

To implement the technical architecture, I loaded O\*NET 31.0 and BLS pay and outlook data into a read-only Supabase database. I integrated BLS data specifically to ensure accurate salary information alongside O\*NET career details.

- **Search:** I enabled job title matching against O\*NET titles and 54,000 alternate titles, adding "Did you mean…?" handling for misspellings.
- **AI Integration:** I configured model calls to Claude Haiku 5.5 via OpenRouter strictly from the server side to protect API keys, and built validation logic to verify codes and numbers against the underlying dataset.
- **Safety and Quality:** I established rate limits and automated PR checks. Validation logic comparing codes and numbers with the dataset prevents hallucinated facts, while evaluations test that the app doesn't make things up and manages out-of-scope queries.
- **Tools:** I leveraged Claude Code to accelerate development while following recommended tooling practices.

I designed and built three distinct core user journeys on the home screen:

1. **Find careers that fit me:** I created a five-question interactive flow covering preferences like work environment, activities, and education level. It presents up to five matching career cards with dynamic filtering options for pay and schooling, helping users who are undecided on a path.
2. **Explore a career:** I implemented a targeted search where typing a title retrieves comprehensive summaries, task breakdowns, skill requirements, and education directly from O\*NET, along with pay and outlook data from BLS, complete with spell-check suggestions.
3. **Use my experience:** I set up a skill-mapping feature allowing users to input previous roles to uncover related career paths, highlighting transferable skills alongside areas for growth.

Across all flows, I enabled users to select target careers to generate, copy, or print a personalized action plan, while integrating an interactive chat box that routes user questions to the appropriate journey.

# What I Learned

## Key Learnings

Individuals exploring or transitioning between different careers frequently encounter substantial obstacles, including a scarcity of resources, structured guidance, and clear direction—often leaving them feeling lost without a dedicated career coach. To overcome these challenges, we designed a solution that empowers users to pursue careers they love by delivering multiple tailored career paths and an action plan they can print or copy

## Process & Methodology

- Research & Persona Development: **Conducted initial research to build user personas and gain a deeper understanding of the core challenges and pain points surrounding career transitions and job searches.**
- Vision & Requirements: **Leveraged these insights and available resources to establish a unified vision and define product requirements.**
- Design & Prototyping: **Translated requirements into detailed task flows and interactive prototypes.**

Job seekers often face roadblocks due to uncertainty surrounding specific job titles, difficulty identifying how their transferable skills map to new career paths, and hesitation regarding the reliability of AI tools—which require careful human judgment to validate. To address these challenges, we designed a solution covering both technical and non-technical roles. Our platform provides users with diverse career options while detailing the necessary skills, qualifications, and responsibilities, empowering them to make well-informed career decisions.

As next steps to this project I would add an API; The application currently integrates external APIs, utilizing OpenRouter for AI models and Supabase for career data.

- An upcoming phase involves building a **read-only career API** to allow third-party applications to access the data.
- This API will enforce existing security controls, including read-only permissions, rate limiting, and server-side key management.
- Subsequent plans involve exposing these utilities via **MCP**, enabling integration with AI assistants like Claude.

In future iterations, I plan to conduct additional user research to uncover underlying pain points and refine the outcomes to align with evolving requirements. Additionally, I aim to integrate my learnings around AI agents to enhance future projects, making them more interactive and intuitive.

The work I did in this project would help future team work in following ways:

- **Personas & Task Flows:** Developing user personas and task flows added valuable clarity to decision-making and effectively demonstrated the solution to team members.
- **Backlog Management:** Introducing a structured product backlog will help teams coordinate and track work in a synchronized, orderly manner.
- **Architectural Decision Records (ADRs):** Documenting ADRs provides crucial context and insights for new teammates onboarding or reviewing the project architecture.
