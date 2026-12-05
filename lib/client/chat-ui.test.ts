// Tests for the chat screen's pure parts: reading the stream, formatting answers,
// the fit questions, and how events change an answer. Run with `npm test`.

import assert from "node:assert/strict";
import { test } from "node:test";
import { encodeEvent, type ChatEvent } from "../service/events.ts";
import { inline, plainText, toBlocks } from "./answer-text.ts";
import { applyEvent, botTurn, endTurn, finishedMessage, stopTurn } from "./chat-state.ts";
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
