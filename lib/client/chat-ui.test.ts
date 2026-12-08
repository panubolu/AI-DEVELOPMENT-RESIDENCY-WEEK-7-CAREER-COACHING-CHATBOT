// Tests for the chat screen's pure parts: reading the stream, formatting answers,
// the fit questions, and how events change an answer. Run with `npm test`.

import assert from "node:assert/strict";
import { test } from "node:test";
import { encodeEvent, type ChatEvent } from "../service/events.ts";
import { inline, plainText, tidyAnswer, toBlocks } from "./answer-text.ts";
import { applyEvent, botTurn, endTurn, finishedMessage, pickProblem, planLabel, planRequest, stopTurn } from "./chat-state.ts";
import { CONNECTION_LOST_MESSAGE } from "./chat-errors.ts";
import { answerFit, answerLabel, FIT_QUESTIONS, startFit, type FitProgress } from "./fit-questions.ts";
import { parseFrame, readEvents, toEvent } from "./sse.ts";

function streamOf(chunks: string[]): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  return new ReadableStream({
    start(c) {
      for (const ch of chunks) c.enqueue(enc.encode(ch));
      c.close();
    },
  });
}

async function collect(body: ReadableStream<Uint8Array>) {
  const out: ChatEvent[] = [];
  for await (const e of readEvents(body)) out.push(e);
  return out;
}

// ------------------------------------------------------------------ sse

test("reads every event the server encodes, even when frames are split across chunks", async () => {
  const events: ChatEvent[] = [
    { type: "status", message: "Looking up this career in O*NET…" },
    { type: "text", delta: "Nurses care for patients.\n" },
    { type: "sources", sources: [{ publisher: "O*NET 31.0", label: "Registered Nurses (29-1141.00)", url: "https://www.onetonline.org/link/summary/29-1141.00" }] },
    { type: "next_steps", options: [{ label: "Pay and outlook", request: { journey: "explore", code: "29-1141.00", question: "x" } }] },
    { type: "done" },
  ];
  const wire = events.map(encodeEvent).join("");
  const chunks = [wire.slice(0, 7), wire.slice(7, 60), wire.slice(60, 61), wire.slice(61)];
  assert.deepEqual(await collect(streamOf(chunks)), events);
});

test("keeps a character split across two chunks whole", async () => {
  const bytes = new TextEncoder().encode(encodeEvent({ type: "text", delta: "Café ✓\n" }));
  const cut = bytes.indexOf(0xc3) + 1; // inside the two bytes of "é"
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      c.enqueue(bytes.slice(0, cut));
      c.enqueue(bytes.slice(cut));
      c.close();
    },
  });
  assert.deepEqual(await collect(body), [{ type: "text", delta: "Café ✓\n" }]);
});

test("drops unknown events, bad JSON and wrong field types", () => {
  assert.equal(parseFrame("event: surprise\ndata: {}"), null);
  assert.equal(parseFrame("event: text\ndata: {not json"), null);
  assert.equal(toEvent("text", { delta: 5 }), null);
  assert.equal(toEvent("next_steps", { options: [{ label: "x", start: "admin" }] }), null);
  assert.equal(toEvent("sources", { sources: [{ publisher: "p", label: "l", url: "javascript:alert(1)" }] }), null);
  assert.deepEqual(toEvent("error", { message: "Oops", retry: "yes" }), { type: "error", message: "Oops", retry: false });
});

// ------------------------------------------------------------------ answer text

test("formats bold, bullets and the shortlist's numbered list with its 'Why it fits' line", () => {
  const text = [
    "Here are 2 careers:",
    "",
    "1. **Chefs** (35-1011.00): Direct cooks.",
    "   Why it fits: hands-on work.",
    "2. **Bakers** (51-3011.00): Mix and bake.",
    "   Why it fits: hands-on work.",
    "- one",
    "- two",
  ].join("\n");
  const blocks = toBlocks(text);
  assert.equal(blocks.length, 3);
  assert.deepEqual(blocks[0], { kind: "p", lines: [[{ text: "Here are 2 careers:", bold: false }]] });
  assert.equal(blocks[1].kind, "ol");
  if (blocks[1].kind === "ol") {
    assert.equal(blocks[1].start, 1);
    assert.equal(blocks[1].items.length, 2);
    assert.deepEqual(blocks[1].items[0][0][0], { text: "Chefs", bold: true });
    assert.deepEqual(blocks[1].items[0][1], [{ text: "Why it fits: hands-on work.", bold: false }]);
  }
  assert.equal(blocks[2].kind, "ul");
});

test("never turns markup into anything but text", () => {
  const parts = inline('<img src=x onerror="alert(1)"> **bold**');
  assert.deepEqual(parts, [
    { text: '<img src=x onerror="alert(1)"> ', bold: false },
    { text: "bold", bold: true },
  ]);
  assert.deepEqual(inline("a ** b"), [{ text: "a ** b", bold: false }]);
  assert.equal(plainText("**Nurses (29-1141.00)**\n- Pay"), "Nurses (29-1141.00)\n- Pay");
});

// ------------------------------------------------------------------ fit questions

test("the five fit questions build the request the server expects", () => {
  let p: FitProgress = startFit();
  const answers = [["people"], ["indoors"], ["Social", "Artistic"], [], ["hazards", "made_up"]];
  let request;
  for (const values of answers) {
    const r = answerFit(p, values);
    if ("next" in r) p = r.next;
    else request = r.request;
  }
  assert.deepEqual(request, {
    journey: "fit",
    work_with: "people",
    setting: "indoors",
    interests: ["Social", "Artistic"],
    schooling: null,
    avoid: ["hazards"],
    min_pay: null, // S-1: set only by "Filter by pay" after the shortlist, never by the 5 questions
  });
  assert.equal(FIT_QUESTIONS.length, 5);
});

test("the user's reply shows the answer labels, or the skip label", () => {
  assert.equal(answerLabel(FIT_QUESTIONS[0], ["things"]), "Things and tools");
  assert.equal(answerLabel(FIT_QUESTIONS[4], []), "Nothing to avoid");
});

// ------------------------------------------------------------------ chat state

const req = { journey: "explore" as const, code: "29-1141.00", question: null };

test("text lines add up; replace swaps everything shown so far", () => {
  let t = botTurn(1, req);
  t = applyEvent(t, { type: "status", message: "Looking…" });
  t = applyEvent(t, { type: "text", delta: "Line one\n" });
  t = applyEvent(t, { type: "text", delta: "Line two" });
  assert.equal(t.text, "Line one\nLine two");
  t = applyEvent(t, { type: "replace", text: "Safe summary" });
  assert.equal(t.text, "Safe summary");
  assert.equal(t.replaced, true);
  t = applyEvent(t, { type: "done" });
  assert.equal(t.phase, "done");
  assert.equal(t.status, null);
});

test("a stream that ends without done or error counts as a dropped connection, with Try again", () => {
  const t = endTurn(applyEvent(botTurn(1, req), { type: "text", delta: "Half" }));
  assert.equal(t.phase, "error");
  assert.deepEqual(t.error, { message: CONNECTION_LOST_MESSAGE, retry: true });
  assert.equal(t.text, "Half"); // what was shown stays
});

test("Stop keeps the text and says it was stopped; finished turns are left alone", () => {
  const stopped = stopTurn(applyEvent(botTurn(1, req), { type: "text", delta: "Part" }));
  assert.equal(stopped.phase, "done");
  assert.deepEqual(stopped.notices, ["You stopped this answer."]);
  assert.equal(finishedMessage(stopped), "Answer stopped.");
  const done = applyEvent(botTurn(2, req), { type: "done" });
  assert.equal(stopTurn(done), done);
  assert.equal(endTurn(done), done);
});

test("screen readers hear a short message when the answer finishes", () => {
  const withSteps = applyEvent(applyEvent(botTurn(1, req), { type: "next_steps", options: [{ label: "a", start: "fit" }, { label: "b", start: "fit" }] }), { type: "done" });
  assert.equal(finishedMessage(withSteps), "Answer ready. 2 next steps below.");
  const failed = applyEvent(botTurn(1, req), { type: "error", message: "Career data isn't available right now.", retry: true });
  assert.equal(finishedMessage(failed), "Career data isn't available right now.");
});

// ---------------------------------------------------------------- career cards (ADR-0016, ADR-0017)

const card = (code: string, title: string) => ({
  code,
  title,
  summary: `${title} do this work.`,
  details: [{ label: "Training", text: "Job Zone 3: medium preparation needed." }],
});

const cardsEvent: Extract<ChatEvent, { type: "cards" }> = {
  type: "cards",
  careers: [
    card("25-3041.00", "Tutors"),
    card("25-2011.00", "Preschool Teachers, Except Special Education"),
    card("39-9011.00", "Childcare Workers"),
  ],
  answers: { work_with: "people", setting: null, interests: ["Social"], schooling: "one_to_two_years", avoid: [], min_pay: null },
  past_code: null,
};

test("the cards event survives the stream, and broken ones are dropped", () => {
  const { type, ...data } = cardsEvent;
  assert.deepEqual(parseFrame(encodeEvent(cardsEvent).trim()), cardsEvent);
  assert.equal(toEvent(type, { ...data, careers: [] }), null, "no cards");
  assert.equal(toEvent(type, { ...data, careers: [{ ...card("nurse", "Nurse") }] }), null, "not an O*NET code");
  assert.equal(toEvent(type, { ...data, careers: [{ ...card("29-1141.00", "Nurse"), summary: 5 }] }), null, "summary not text");
  assert.equal(toEvent(type, { ...data, careers: [{ ...card("29-1141.00", "Nurse"), details: [{ label: "Pay" }] }] }), null, "detail without text");
  assert.equal(toEvent(type, { ...data, past_code: "cashier" }), null);
  assert.equal(toEvent(type, { ...data, answers: "Social" }), null);
  // A summary may be missing (null), and unknown fields are dropped.
  const extra = toEvent(type, { ...data, careers: [{ ...card("29-1141.00", "Nurse"), summary: null, html: "<b>x</b>" }] });
  assert.deepEqual(extra && extra.type === "cards" ? extra.careers[0] : null, { ...card("29-1141.00", "Nurse"), summary: null });
});

test("ticking cards builds a plan request in list order, with the answers", () => {
  const turn = applyEvent(botTurn(1, { journey: "fit", ...cardsEvent.answers! }), cardsEvent);
  assert.ok(turn.cards);
  const ticked = ["39-9011.00", "25-3041.00"]; // ticked in a different order
  assert.deepEqual(planRequest(turn.cards, ticked), {
    journey: "plan", codes: ["25-3041.00", "39-9011.00"], answers: cardsEvent.answers, past_code: null,
  });
  assert.equal(planLabel(turn.cards, ticked), "Build my plan: Tutors and Childcare Workers");
  assert.equal(planLabel(turn.cards, ["25-2011.00"]), "Build my plan: Preschool Teachers, Except Special Education");
  assert.equal(
    finishedMessage(applyEvent(turn, { type: "done" })),
    "Answer ready. 3 careers below. Tick up to 3 to build your plan, or choose a next step."
  );
});

test("the overview's sections survive the stream, and broken ones are dropped", () => {
  const event: Extract<ChatEvent, { type: "sections" }> = {
    type: "sections",
    sections: [{ title: "Skills", items: ["Active Listening", "Speaking"] }, { title: "Pay and outlook", items: ["Median $93,600 a year."] }],
  };
  assert.deepEqual(parseFrame(encodeEvent(event).trim()), event);
  assert.equal(toEvent("sections", { sections: [] }), null);
  assert.equal(toEvent("sections", { sections: [{ title: "Skills", items: [] }] }), null, "empty section");
  assert.equal(toEvent("sections", { sections: [{ title: "Skills", items: [1] }] }), null, "item not text");
  const turn = applyEvent(applyEvent(botTurn(1, req), event), { type: "done" });
  assert.equal(turn.sections.length, 2);
  assert.equal(finishedMessage(turn), "Answer ready. 2 sections of details below.");
});

test("a plan needs 1 to 3 careers, with a message that says how to fix it", () => {
  assert.equal(pickProblem(0), "Tick at least 1 career for your plan.");
  assert.equal(pickProblem(1), null);
  assert.equal(pickProblem(3), null);
  assert.equal(pickProblem(4), "A plan covers up to 3 careers. Untick 1 career to go on.");
  assert.equal(pickProblem(5), "A plan covers up to 3 careers. Untick 2 careers to go on.");
});

// ---------------------------------------------------------------- easier-to-read answers (ADR-0016)

const planText = [
  "**Tutors (25-3041.00)**",
  "- Why it fits: Matches your interest in helping people. (25-3041.00)",
  "- Pay: Median annual pay is $40,000 (BLS OEWS, May 2025). (25-3041.00)",
  "",
  "**Childcare Workers (39-9011.00)**",
  "- Skills: Speaking. (39-9011.00)",
  "",
  "Sources:",
  "- Tutors (25-3041.00)",
  "- Childcare Workers (39-9011.00)",
].join("\n");

test("each code is shown once, and the model's own Sources list goes when the app shows its list", () => {
  assert.equal(
    tidyAnswer(planText, true),
    [
      "**Tutors (25-3041.00)**",
      "- Why it fits: Matches your interest in helping people.",
      "- Pay: Median annual pay is $40,000 (BLS OEWS, May 2025).",
      "",
      "**Childcare Workers (39-9011.00)**",
      "- Skills: Speaking.",
    ].join("\n")
  );
  // No app list (e.g. a refusal): keep the model's Sources lines.
  assert.match(tidyAnswer(planText, false), /Sources:\n- Tutors\n- Childcare Workers$/);
  // "**Sources:**" and "## Sources:" count too; a sentence that merely starts with "Source" does not.
  assert.equal(tidyAnswer("Pay is $1.\n**Sources:** O*NET", true), "Pay is $1.");
  assert.equal(tidyAnswer("Pay is $1.\n## Sources:", true), "Pay is $1.");
  assert.equal(tidyAnswer("Sourcing materials is part of the job.", true), "Sourcing materials is part of the job.");
  // BLS codes (no ".00") are not O*NET codes and stay.
  assert.equal(tidyAnswer("Teaching Assistants (25-9040), wider group (25-9040)", true), "Teaching Assistants (25-9040), wider group (25-9040)");
});
