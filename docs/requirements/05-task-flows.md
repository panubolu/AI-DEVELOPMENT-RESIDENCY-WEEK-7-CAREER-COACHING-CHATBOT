# 5 · Task flows

**Product owner:** Preeti · **Written:** December 8, 2026 · **Status:** Matches the live app, including the S-1 filter (PR #29) and typo help (PR #31)

These task flows show, step by step, how the app carries out the [use cases](02-use-cases.md). They describe the app **as built**, so each step names what the person sees and taps. Where the app differs from the use cases, the last section says so.

**Prototype:** [Career chatbot prototype in Figma](https://www.figma.com/design/cormiXsmTSjvI5n4DdfZwT), page "Career chatbot prototype". It shows the same flows at phone size (375 px) and two desktop screens. Some of its content is sample text: the career titles and O\*NET codes are real, but tasks, skills and anything in [brackets] are placeholders.

Each diagram is followed by the same flow in numbered steps, for anyone who can't see the diagram.

---

## Rules every flow follows

| Rule | What it means on screen |
|---|---|
| **Three ways in** | A journey starts from an opening button, from a next-step button at the end of another answer, or from a typed question (UC-5). |
| **The app leads** | Every answer ends with tappable next steps. The app never asks "What do you want to know?" |
| **One question at a time** | Guided questions are asked one per chat turn, each with a "Not sure" or "Nothing" choice. |
| **Bottom line first** | A one-line summary first, then cards or sections that open in place (5 items, then "Show all"). |
| **Read vs. act** | Sections and cards are for reading. Buttons below them (Tell me more, Build my plan, filters) start the next flow. |
| **Ask only when close** | Typed job names are matched against O\*NET titles and 54,000 alternate titles. If two careers match about equally, the app asks "Which one did you mean?"; otherwise it answers and offers "Did you mean …?" (ADR-0010). |
| **Never a dead end** | No match or an out-of-scope question gets an honest "isn't in my data" and buttons to go on (UC-6). |
| **Sources** | Every career shows its O\*NET code and link; pay and outlook name the BLS dataset and year (UC-7). |
| **Progress** | A status line appears within a second ("Matching your answers to careers in O\*NET…"), with **Stop** (UC-8). |

---

## Opening screen

```mermaid
flowchart TD
  A([Open the app]) --> B[Welcome line + 3 journey buttons + message box]
  B -->|Find careers that fit me| F[Flow 1]
  B -->|Explore a career| E[Flow 2]
  B -->|Use my experience| X[Flow 3]
  B -->|Types a question| T[Flow 5]
```

1. The person opens the app and sees a one-line welcome, three journey buttons and a message box.
2. Tapping a button starts flow 1, 2 or 3. Typing a question starts flow 5.

---

## Flow 1 · Find careers that fit me (UC-1, S-1)

```mermaid
flowchart TD
  S([Tap Find careers that fit me]) --> Q1[Q1 People, information or things?]
  Q1 --> Q2[Q2 Indoors, outdoors or a mix?]
  Q2 --> Q3[Q3 Which activities sound good? pick any]
  Q3 --> Q4[Q4 How much more schooling?]
  Q4 --> Q5[Q5 Anything to avoid? pick any]
  Q5 --> I{Any interest chosen?}
  I -->|No, Not sure twice| A[Ask the activities question once more]
  A --> M
  I -->|Yes| M[Status: Matching your answers…]
  M --> G{Good matches?}
  G -->|None| N[None fit all your answers well + relax buttons:<br/>Don't leave anything out / Allow more schooling / Any pay / Change my answers]
  N --> M
  G -->|1 to 5| L[Shortlist intro + up to 5 career cards<br/>Why it fits · Training · Pay · O*NET source]
  L --> C{What next?}
  C -->|Tell me more on a card| E[Flow 2 overview]
  C -->|Tick 1-3 cards, Build my plan| P[Flow 4]
  C -->|Filter by pay| FP[$40k / $60k / $80k / $100k or more / Any pay]
  C -->|Change schooling| FS[Schooling choices / Not sure]
  FP --> M
  FS --> M
  C -->|Change my answers| Q1
```

1. The person taps **Find careers that fit me**.
2. The app asks five questions, one at a time: people, information or things; indoors, outdoors or a mix; which activities sound good (pick any); how much more schooling; anything to avoid (pick any). Each has "Not sure" or "Nothing to avoid".
3. If no interest was chosen, the app asks the activities question once more.
4. The app shows "Matching your answers to careers in O\*NET…".
5. **If nothing fits well**, it says so and offers to relax one answer: "Don't leave anything out", "Allow more schooling", "Any pay" (when a pay filter is on) or "Change my answers".
6. **Otherwise** it shows up to 5 career cards, best match first. Each card has the O\*NET description, "Why it fits", the training level (Job Zone), BLS pay and its O\*NET source. The intro says what was left out and which filters are on.
7. Next, the person can:
   - tap **Tell me more** on a card (flow 2, overview)
   - tick 1–3 cards and tap **Build my plan** (flow 4)
   - tap **Filter by pay** and pick $40,000, $60,000, $80,000 or $100,000 or more, or Any pay; the shortlist is redrawn with the other answers kept (S-1, ADR-0020)
   - tap **Change schooling** and pick a new level; the shortlist is redrawn
   - tap **Change my answers** to start again at question 1

---

## Flow 2 · Explore a career (UC-2)

```mermaid
flowchart TD
  S([Tap Explore a career]) --> J[Which career would you like to explore? Type a job title]
  J --> W[Status: Finding that job in O*NET…]
  W --> R{How well does it match?}
  R -->|No match, close spelling found| DM[I couldn't find that exact job. Did you mean one of these? up to 3 choices + Try another job title]
  DM --> O
  R -->|No match| NF[I couldn't find that occupation + Try another job title / Find careers that fit me]
  R -->|Two or more close| WO[A few careers match that. Which one did you mean? 2-4 choices]
  WO --> O
  R -->|One clear match| O[Status: Found X. Writing your answer…]
  O --> B[2-3 sentence bottom line + 6 sections:<br/>What you'd do · Skills · Knowledge · Education and training · Pay and outlook · Careers like this]
  B --> NX{What next?}
  NX -->|Build my plan| P[Flow 4]
  NX -->|Did you mean ...?| O
  NX -->|Types a follow-up question| Q[Answer to that question + Skills I'd need / Pay and outlook / Careers like this / Build my plan]
  Q -->|Careers like this| X[Flow 3 from this career]
```

1. The person taps **Explore a career**. The app asks "Which career would you like to explore? Type a job title, for example "nurse" or "data analyst"."
2. The person types a job. The app shows "Finding that job in O\*NET…".
3. **Misspelled job** (for example "electricain"): if no title matches but one is spelled closely, the app says "I couldn't find that exact job. Did you mean one of these?" with up to 3 careers and **Try another job title** (ADR-0021).
4. **No match:** "I couldn't find that occupation in my data…", with **Try another job title** and **Find careers that fit me**.
5. **Two or more close matches:** "A few careers match that. Which one did you mean?" with 2–4 choices, each with its O\*NET code.
6. **One clear match:** "Found Registered Nurses. Writing your answer…", then a 2–3 sentence bottom line and six sections that open in place: what you'd do, skills, knowledge, education and training, pay and outlook, careers like this. Sources are listed below.
7. Next steps: **Build my plan**, plus **Did you mean …?** when another career was a close runner-up.
8. A typed follow-up question (for example "What are the pay and job outlook?") gets a direct answer, then **Skills I'd need**, **Pay and outlook**, **Careers like this** and **Build my plan**.
9. Licensing and other facts that aren't in O\*NET or BLS get "That isn't in my data" (decision D-7).

---

## Flow 3 · Use my experience (UC-3)

```mermaid
flowchart TD
  S([Tap Use my experience]) --> J[What was your most recent job? Type the job title]
  J --> R{Match the job}
  R -->|No match, close spelling found| DM[Did you mean one of these? up to 3 choices]
  DM --> F
  R -->|No match| NF[I couldn't find that occupation + Try another job title / Find careers that fit me]
  R -->|Two or more close| WO[Which one did you mean?]
  WO --> F
  R -->|One clear match| F[Status: Finding careers that use the same skills…]
  F --> H{Related careers found?}
  H -->|None| TD[Try a different job]
  H -->|Yes| C[Short summary + related career cards:<br/>Shared · Skills that carry over · Skills to build · O*NET source]
  C --> NX{What next?}
  NX -->|Tell me more on a card| E[Flow 2 overview]
  NX -->|Tick 1-3 cards, Build my plan| P[Flow 4, with the past job]
  NX -->|Try a different job| J
```

1. The person taps **Use my experience**. The app asks "What was your most recent job? Type the job title, and I'll find careers that use the same skills."
2. The job is matched the same way as in flow 2 (misspelled job with "Did you mean one of these?", no match, "Which one did you mean?", or one clear match).
3. The app shows "Finding careers that use the same skills…".
4. It shows O\*NET's related careers as cards, ranked by how many of their important skills and knowledge areas the past job shares. Each card shows the share, the skills that carry over and up to 3 skills to build. The text says these skills are typical for the past job; it never says the person has them.
5. Next: **Tell me more** on a card (flow 2), tick 1–3 cards and **Build my plan** (flow 4, compared with the past job), or **Try a different job**.
6. **Careers like this** (from flow 2) runs the same flow, starting from the career being explored instead of a past job.

---

## Flow 4 · Build my plan (UC-4)

```mermaid
flowchart TD
  S([Tick 1-3 career cards, tap Build my plan]) --> G[Status: Gathering the records for your plan…]
  G --> OK{Records found?}
  OK -->|No| NO[Explain + Find careers that fit me / Explore a career]
  OK -->|Yes| W[Status: Writing your plan for N careers…]
  W --> CHK{Every line passes the grounding check?}
  CHK -->|Yes| PL[Plan per career: why it fits · skills to build · training · pay and outlook · next steps · Sources]
  CHK -->|No, or AI fails| SS[Safe summary built by code + Try again]
  PL --> A[Copy plan · Print · Tell me more: each career · Find more careers]
  SS --> A
```

1. From a shortlist (flow 1), related careers (flow 3) or an overview (flow 2), the person ticks 1–3 careers and taps **Build my plan**.
2. The app shows "Gathering the records for your plan…", then "Writing your plan for 2 careers…".
3. The AI writes the plan from the records only. Every line is checked: each O\*NET code and number must match the records (ADR-0009).
4. The plan has, for each career: why it fits (from the fit answers or the past job), skills to build, the training level, pay and outlook, and next steps that point to the O\*NET page. It ends with sources.
5. If a line fails the check, or the AI service fails, the app shows a safe summary written by code, with **Try again**.
6. The person can **Copy** or **Print** the plan, tap **Tell me more** for each career, or **Find more careers**. Nothing is saved (decision D-5).

---

## Flow 5 · Typed question (UC-5, UC-6)

```mermaid
flowchart TD
  S([Types in the message box, Send]) --> R[Status: Reading your question…]
  R --> AI[AI picks a journey and search words only, checked by code]
  AI --> J{Journey}
  J -->|Explore a career| E[Flow 2 with the search words + the question]
  J -->|Use my experience| X[Flow 3 with the search words]
  J -->|Find careers that fit| F{Search finds careers?}
  F -->|Yes| CH[These careers match what you described. Which one? + Careers that match my interests / Answer a few questions instead]
  F -->|No, but interests found| FIT[Flow 1 shortlist from those interests]
  J -->|Out of scope| OS[That isn't in my data + the 3 journeys]
  J -->|Build a plan| BP[Let's find careers first + the 3 journeys]
  J -->|Unclear| UC[What would you like to do? + the 3 journeys]
```

1. The person types a question and taps **Send**. The app shows "Reading your question…".
2. The AI picks a journey and the search words. It never sees the database; code checks its answer (ADR-0004, ADR-0010).
3. **About one career** ("What does a dental hygienist earn?"): flow 2, answering that question.
4. **About a past job** ("I was a bank teller, what else could I do?"): flow 3.
5. **Describing what they like** ("I like fixing things"): careers that match the description, as choices, plus **Careers that match my interests** and **Answer a few questions instead**. If no career matches the words, a shortlist from the interests (flow 1).
6. **Out of scope** ("Which companies are hiring near me?"): "That isn't in my data. I can tell you what a career involves, its pay and outlook, or which careers use your experience.", plus the three journeys.
7. **Asking for a plan** too early: "I can build a plan once we've picked 1 to 3 careers. Let's find them first.", plus the three journeys.
8. **Unclear:** one clarifying question, "What would you like to do?", with the three journeys.
9. Text that tries to change the rules ("ignore your instructions") is not followed (eval R-INJ-1).

---

## Errors and limits (every flow)

```mermaid
flowchart TD
  S([Any request]) --> L{Too many requests?<br/>10 per 10 minutes}
  L -->|Yes| RL[Friendly limit message: wait a few minutes]
  L -->|No| D{Data or AI available?}
  D -->|Database down| DE[Career data isn't available right now + Try again]
  D -->|AI fails after records found| SS[Safe summary from the records + Try again]
  D -->|Connection drops| CL[Text so far kept + Try again]
  D -->|OK| OK([Answer])
  OK --> ST[Stop: keeps the text, says it was stopped]
  OK --> SO[Start over: clears the chat, Undo until closed]
```

1. More than 10 chat requests in 10 minutes from one address gets a friendly "too many requests" message (ADR-0012).
2. If the career data can't be reached: "Career data isn't available right now. Please try again in a minute." with **Try again** (ADR-0013).
3. If the AI fails after the records were found, a safe summary built from the records is shown, with **Try again**.
4. If the connection drops mid-answer, the text so far stays, with **Try again**.
5. **Stop** ends an answer and keeps what was shown. **Start over** clears the chat, with **Undo** until it is dismissed (F4).

---

## Where the app differs from the use cases

| Use case says | App does | Why |
|---|---|---|
| UC-1 step 4: "Tell me more" and "Build my plan" as next steps | They are on each career card instead (a button and a tick box) | ADR-0016, ADR-0017: picking 1–3 careers needs tick boxes |
| UC-2 step 4: four next steps after every answer | After an overview, only **Build my plan** (and "Did you mean…?"); the sections already cover skills, pay and similar careers | Preeti's choice in review (ADR-0017) |
| UC-3 step 2: optional "Anything you liked or want to leave behind?" | Not built | Not needed to reach the outcome; left for a later version |
| UC-3 step 4: "Show more options" | Not built; the cards show the top related careers | O\*NET lists about 10 related careers; the top ones are shown |
| S-1: careers with no BLS wage shown as "pay not available" | With a pay filter on, they are left out and the shortlist says so | Preeti's choice (ADR-0020): the app can't tell whether they meet the minimum |
| Rule "Ask only when close" covers typos | Done. A misspelled job name ("electricain") gets "Did you mean one of these?" with up to 3 careers, in **Explore a career** and **Use my experience** | Added after the task flows were written (ADR-0021). Typed questions in the message box go through the AI first, which may already correct the spelling |
