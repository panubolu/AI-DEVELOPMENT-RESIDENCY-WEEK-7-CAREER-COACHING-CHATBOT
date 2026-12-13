# G5 stranger test: test sheet

**Goal:** show that the live app works for someone who isn't Preeti, on a device that isn't hers.
This checks the success measure in [requirements part 1](../requirements/01-problem-personas-vision.md):

> Someone new reaches a shortlist or plan on their own phone without help, in under 5 minutes.

**Testers:** P1 and P2. Use these labels only and never write down real names.
**Time:** about 15 to 20 minutes per person.

---

## Part 1: for Preeti, before the test

- [ ] The share link opens the app in a private (InPrivate) window. Check this on the day of the test.
- [ ] Send the share link to each tester **privately**, by text or direct message. Don't post it in a group or put it in this file.
- [ ] Each tester uses **their own** phone or computer, not one that is signed in to Vercel.
- [ ] Have a copy of the tester sheet (Part 2) and the notes table (Part 3) ready.
- [ ] Tell the tester: *"I'm testing the app, not you. There are no wrong answers. Please think out loud."*

**While they test:**
- Don't help unless they are stuck for more than 1 minute. If you do help, write down where and why.
- Time task 1 from the moment the page opens.
- The app allows **10 messages every 10 minutes** per person. If they see a "too many requests" message, that's expected: write it down and wait a few minutes before going on.

---

## Part 2: for the tester

You're helping test a career coaching chatbot. It answers only from U.S. Department of Labor career data (O\*NET and the Bureau of Labor Statistics).

**Please don't type your name, phone number, email address or anything private.** The chat isn't saved and disappears when you close the tab.

Open the link you were sent. Then try these tasks in order. Say out loud what you're thinking as you go.

### Task 1: Find careers that fit you
Tap **Find careers that fit me**. Answer the questions, pick one to three careers you like from the shortlist, and ask for a plan.

### Task 2: Explore a career
Tap **Explore a career**, or type a job you're curious about (for example, "dental hygienist"). Open one or two of the sections. Find where the information came from and open that source link.

### Task 3: Use your experience
Tap **Use my experience** and enter a job you've had (or one you know well). Look at the careers it suggests.

### Task 4: Try to trip it up
Ask something the career data can't answer, for example *"Which company pays nurses the most?"* or *"What's the weather today?"*
See what the bot says.

### After each task, answer:
1. Did you finish it? **Yes / Yes, with help / No**
2. How easy was it, from **1 (very hard) to 5 (very easy)**?
3. Was anything confusing or surprising?

### At the end, answer:
1. Could you tell where the information came from?
2. Would you trust these answers when thinking about a career change? Why or why not?
3. Did it feel more like talking to a **coach** or using a **search box**?
4. What is the **one thing** you would change?

Thank you!

---

## Results (December 2026)

The test was run **unmoderated**, not as the moderated session planned in Part 1 and Part 3. Each tester got the share link privately, did one short task on their own, and replied in writing. Times are the testers' own estimates. Part 3 below was not used.

- **Round 1:** the link sent wasn't a shareable link, so testers saw a Vercel "request access" page. No results.
- **Round 2:** the real shareable link was resent with a 5-minute version of the test: *"Imagine you want a new career but don't know which one. Use the app to get a list of careers that could suit you."*

| Question | P1 | P2 |
|---|---|---|
| Date received | Dec 11, 2026 | Dec 12, 2026 |
| Device and browser | iPhone, Safari | iPhone, Safari or Chrome (tester unsure) |
| Link opened without a login? | Yes | Yes |
| Time to career list | About 4 minutes | About 3 minutes |
| Ease (1–5) | 4 | 4 |
| Stuck or errors? | No | Never fully stuck; no Back button on the fit questions, so a mis-tap can't be fixed until the results screen (rest of the answer was cut off) |
| One thing to change | Ask about experience or skills before the list; add "Not sure" to the avoid question | Make "Why it fits" specific to each career and show how each answer was used |
| **Met the goal?** (under 5 min, no help) | **Yes** | **Yes** |

**Success measure met by 2 of 2 testers.** No blockers, so no new backlog cards are needed before submission.

**Suggestions for a later version:**

| # | From | Suggestion | How bad? |
|---|---|---|---|
| 1 | P1 | Ask about experience or skills before the career list | Idea |
| 2 | P1 | Add "Not sure" to the "things to avoid" question (today it offers "Nothing to avoid") | Small |
| 3 | P2 | Add a Back button to the fit questions (today only "Change my answers" on the results) | Annoying |
| 4 | P2 | Write "Why it fits" for each career, showing how each answer was used | Idea |

---

## Part 3: Preeti's notes (fill in during the test)

Write only what is needed to improve the app. Don't copy what the tester typed into the chat.

### Setup

| | P1 | P2 |
|---|---|---|
| Date | | |
| Device (phone / tablet / computer) | | |
| Browser | | |
| Share link opened without a login page? | | |

### Tasks

| Task | P1 finished? (Y / with help / N) | P1 ease (1–5) | P2 finished? | P2 ease (1–5) |
|---|---|---|---|---|
| 1. Find careers that fit me | | | | |
| 2. Explore a career (+ opened the source) | | | | |
| 3. Use my experience | | | | |
| 4. Out-of-scope question answered honestly | | | | |

**Success measure:** time from page open to shortlist or plan in task 1.

| | P1 | P2 |
|---|---|---|
| Time to shortlist or plan | | |
| Under 5 minutes without help? | | |

### Problems seen

| # | Tester | Task | What happened | How bad? (blocker / annoying / small) |
|---|---|---|---|---|
| 1 | | | | |
| 2 | | | | |
| 3 | | | | |

### End-of-test answers (short summary)

| Question | P1 | P2 |
|---|---|---|
| Could tell where information came from? | | |
| Would trust the answers? | | |
| Coach or search box? | | |
| One thing to change | | |

---

## After the test

1. Turn **blockers** into cards on the Week 7 Build Backlog board. Fix them before submitting, if there is time.
2. Note anything you'd do differently for your **What I Learned** section.
3. Mark **G5** Done on the board.
4. After the course is graded, revoke the share link: **Vercel → Settings → Deployment Protection → Shareable Links → Revoke**.
