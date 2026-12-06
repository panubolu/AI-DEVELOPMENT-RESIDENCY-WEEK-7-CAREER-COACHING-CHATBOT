# ADR-0016 · Choosing careers for a plan, and easier-to-read answers

**Date:** December 6, 2026 · **Status:** Accepted · **Decided by:** Preeti (after the first live test of G1)

## Context

In the first live test, "Build my plan" always used the **top 3** careers of the list. Users could not choose. The copied plan also had **two "Sources:" lists** (the model's short one and the app's linked one), the O*NET code repeated on **every line**, and the BLS pay and outlook sources had **no links**.

Preeti also saw an empty band between the last content and the message box on the live site.

## Decisions

| Question | Options | Preeti's choice |
|---|---|---|
| How people choose careers for a plan | Tick boxes on the list; an "Add to My careers" list across the whole chat; keep the top 3 with a "Change" button | **Tick boxes on the list** (pick 1 to 3) |
| Which lists get tick boxes | The fit shortlist and the related-careers list; the fit shortlist only | **Both lists.** "Explore a career" keeps its one-career "Build my plan" button |
| How the plan text looks | One linked source list and each code once; only remove the duplicate list; leave as is | **One linked list, each code once** |

## How it works

- A new event, **`pick`** (`{ careers: [{ code, title }], answers, past_code }`), comes after the shortlist (UC-1) and the related careers (UC-3). It replaces the "Build my plan" button there. The browser sends `{ journey: "plan", codes, answers, past_code }` with the ticked codes, in list order. The server still checks the request (1 to 3 known codes) in `chat-request.ts`. The browser checks the event before using it (`lib/client/sse.ts`).
- **Tick boxes** (`app/components/PlanPicker.tsx`): native checkboxes in a fieldset whose legend says "Build my plan. Tick 1 to 3 careers for your plan.", with an "N of 3 chosen" line. Nothing is ticked at first, because choosing is the point. Boxes are never disabled. Ticking none or more than 3 shows a text error when the button is pressed ("Error: A plan covers up to 3 careers. Untick 1 career to go on."). The error is announced (`role="alert"`) and the ticks are kept. The button names the count ("Build my plan for 2 careers").
- **Tidy answers** (`tidyAnswer` in `lib/client/answer-text.ts`): only what is **shown, copied and printed** changes. When the app shows its linked source list, the model's own "Sources:" list is dropped, and each O*NET code is kept at its first mention only. The grounding check (ADR-0009) still runs on the full text on the server, so nothing about accuracy changes.
- **BLS links:** the pay source links to the OEWS tables page, and the outlook source to the Employment Projections occupation table. We use these stable dataset pages because BLS has no page for some of the wider groups we use, so a guessed per-occupation address could break.
- **Layout:** the main area no longer stretches to the window height. The message box follows the content, and on a tall window the footer fills the rest.

## Consequences

- One plan request per tap, as before. Nothing is stored (D-5 unchanged).
- The answer evals check the shortlist's tick boxes instead of the old button (R-FIT-1).
- "Working on it…" was stored with broken characters in `BotAnswer.tsx` and showed as "Working on itâ€¦". This is fixed.
