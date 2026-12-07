# ADR-0014 · The chat screen: fit questions, look, and how we design it

**Date:** December 4, 2026 · **Status:** Accepted · **Decided by:** Preeti (backlog F1–F3, D1, E1)

## Context

Epic B finished the `/api/chat` service. The browser now needs one page: an opening screen with the three journeys, a chat that streams answers, and buttons for every next step. Three design choices were Preeti's.

## Decisions

| Question | Options | Preeti's choice |
|---|---|---|
| How the 5 "Find careers that fit me" questions appear | One per chat turn, or one card with all 5 | **One per chat turn**, with "Question 2 of 5", tappable answers and "Not sure" on each. "Pick any" questions use checkboxes and a "Next" button |
| The look | Calm blue (light), warm teal (light), or blue that follows the device's light/dark setting | **Calm blue, light.** Primary `#1a4c9c` (about 8:1 on white), system fonts (nothing to download) |
| How we design | Build in code and review it live, or wireframe in Figma first | **Build in code, review live** at phone and desktop widths |

## How it works

- **One page** (`app/page.tsx`): header, chat, and the O*NET / BLS attribution footer, pre-rendered as static HTML. Only `app/components/Chat.tsx` runs in the browser.
- **The browser asks some questions itself:** the fit questions, "Which career would you like to explore?" and "What was your most recent job?" Nothing is sent until the answer is complete, so these cost nothing.
- **Pure helpers in `lib/client/`**, unit-tested with `node --test`:
  - `sse.ts` reads the stream and keeps only known events with the right field types. Source links must start with `https://`.
  - `answer-text.ts` turns `**bold**`, `- ` bullets and `1. ` numbers into React elements. It never makes HTML, so answer text can't inject markup.
  - `fit-questions.ts` builds the questions from the same fixed values the server checks (`lib/service/fit.ts`).
  - `chat-state.ts` covers how each event changes an answer, plus Stop and a dropped connection.
- **Accessibility:**
  - Each turn is an `<article>` with a hidden heading.
  - After a tap removes the buttons, focus moves to the new turn.
  - Progress and "Answer ready" are read out by a polite live region, not every streamed line.
  - Every button and link has a 3px focus outline.
  - The page leaves room so the sticky message box never covers the focused item.
- **Errors (ADR-0013):** the user's message stays in the chat. "Try again" resends the same request when `retry` or `canRetry` says it helps.
- **Recovery:**
  - "Stop" ends an answer and keeps what was shown.
  - "Start over" clears the chat, with Undo for 10 seconds.
- **Plan (UC-4):** "Copy plan" and "Print plan". Print shows only that plan.

## Consequences

- The AI's answer ends with its own "Sources:" lines (the eval checks need them), so the app's linked list is titled **"Source links"** to avoid two "Sources" headings.
- Not in this change:
  - expandable answer sections (C2)
  - picking which 1–3 careers go into a plan (the plan uses the top careers)
  - a "Back" button inside the fit questions ("Change my answers" restarts them)
  - security headers such as Content-Security-Policy (deploy, G1)
- Copy uses the browser clipboard. It was blocked inside the desktop app's preview browser, where the fallback message showed, so it still needs a check in a normal browser.

## Follow-up: F4 accessibility fixes (Dec 7, 2026)

An axe 4.14 check (WCAG 2.2 AA + best practice) and a keyboard pass on the cards and sections found two things. Preeti chose to fix both.

- **Message box landmark:** the message box form had no name, so it wasn't a landmark and sat outside every page region (axe "region"). It is now named "Send a message", so screen reader users can jump to it. axe now reports 0 violations.
- **Undo has no time limit (WCAG 2.2.1):** "Chat cleared." used to close after 10 seconds, which is short for keyboard and screen reader users. It now stays until the person chooses **Undo** or **Dismiss**, presses Escape, or starts a new chat (when Undo no longer makes sense). After Undo or Dismiss, focus goes back to the message box. Status-only messages such as "Plan copied." still close by themselves after 4 seconds.

Everything else checked passed: tab order follows the screen, the focus outline is visible (3 px) and never hidden behind the message box, Space ticks a card, sections open with Enter, text contrast is 7.65:1 or higher, and there is no sideways scrolling at 320 px. Preeti's own keyboard pass and Lighthouse run follow on the live site.
