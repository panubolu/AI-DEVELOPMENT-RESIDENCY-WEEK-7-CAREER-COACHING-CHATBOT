import { test } from "node:test";
import assert from "node:assert/strict";
import { guardStream, type AnswerOutcome } from "./guarded-stream.ts";
import { GatewayError } from "./gateway-error.ts";
import { factsFrom } from "./grounding.ts";
import { exploreRecord } from "./prompts/explore.ts";
import { safeSummary } from "./safe-summary.ts";
import { withTryAgain, exploreNextSteps } from "./next-steps.ts";
import { parseChatRequest } from "./chat-request.ts";
import type { ChatEvent } from "./events.ts";
import type { CareerProfile } from "../data/retrieval.ts";

const nurse: CareerProfile = {
  onet_soc_code: "29-1141.00",
  title: "Registered Nurses",
  description: "Assess patient health problems and needs.",
  job_zone: null,
  tasks: [],
  skills: ["Active Listening"],
  knowledge: [],
  interests: ["Social"],
  education_incomplete: false,
  education: [],
  pay: {
    source: "BLS OEWS", data_year: 2025, bls_code: "29-1141", bls_title: "Registered Nurses", match: "exact",
    median_annual: 93600, pct10_annual: 66030, pct90_annual: 135320, median_hourly: 45,
  },
  outlook: null,
  related: [],
};
const facts = factsFrom(exploreRecord(nurse), nurse.onet_soc_code);

/** A fake model stream. `fail` throws after the given number of pieces. */
function fakeModel(pieces: string[], opts: { finish?: string; failAfter?: number; error?: Error } = {}) {
  const state = { stoppedEarly: false };
  async function* stream(): AsyncGenerator<string, string, undefined> {
    let done = false;
    try {
      for (const [i, p] of pieces.entries()) {
        if (opts.failAfter === i) throw opts.error ?? new GatewayError("timeout");
        yield p;
      }
      if (opts.failAfter === pieces.length) throw opts.error ?? new GatewayError("timeout");
      done = true;
      return opts.finish ?? "stop";
    } finally {
      if (!done) state.stoppedEarly = true;
    }
  }
  return { stream: stream(), state };
}

async function run(stream: AsyncGenerator<string, string, undefined>, signal = new AbortController().signal) {
  const events: ChatEvent[] = [];
  const gen = guardStream({ stream, facts, safeSummary: (r) => safeSummary(nurse, r), signal, purpose: "test" });
  let step = await gen.next();
  while (!step.done) {
    events.push(step.value);
    step = await gen.next();
  }
  return { events, outcome: step.value as AnswerOutcome };
}

const quiet = () => {
  const warn = console.warn;
  console.warn = () => {};
  return () => (console.warn = warn);
};

test("a grounded answer streams line by line", async () => {
  const { events, outcome } = await run(fakeModel(["Nurses assess patients (29-1141.00).\nMedian pay is $93,600 (BLS OEWS, May 2025) (29-1141.00)."]).stream);
  assert.equal(outcome, "answered");
  assert.deepEqual(events.map((e) => e.type), ["text", "text"]);
});

test("a failed check replaces the answer and stops the model call (B2)", async () => {
  const restore = quiet();
  const m = fakeModel(["Median pay is about $94,000 (29-1141.00).\n", "More text that should never be read.\n"]);
  const { events, outcome } = await run(m.stream);
  restore();
  assert.equal(outcome, "summary");
  assert.equal(m.state.stoppedEarly, true);
  const replace = events.find((e) => e.type === "replace");
  assert.ok(replace?.type === "replace" && replace.text.startsWith("I couldn't fully check a longer answer"));
  assert.doesNotMatch(replace.text, /try again/i);
});

test("an answer cut off by the token limit is replaced", async () => {
  const restore = quiet();
  const { events, outcome } = await run(fakeModel(["Nurses assess patients (29-1141.00).\nThey also"], { finish: "length" }).stream);
  restore();
  assert.equal(outcome, "summary");
  assert.equal(events.at(-1)?.type, "replace");
});

test("model fails before any text: the records are shown, with try again (B5, Preeti's choice)", async () => {
  const restore = quiet();
  const { events, outcome } = await run(fakeModel([], { failAfter: 0, error: new GatewayError("timeout") }).stream);
  restore();
  assert.equal(outcome, "unavailable");
  assert.equal(events.some((e) => e.type === "error"), false);
  const replace = events.find((e) => e.type === "replace");
  assert.ok(replace?.type === "replace");
  assert.match(replace.text, /^I couldn't write a full answer just now, so here are the facts about Registered Nurses/);
  assert.match(replace.text, /You can try again for a full answer\./);
  assert.match(replace.text, /\$93,600/);
});

test("model fails mid-answer: the partial answer is replaced, not left half-written", async () => {
  const restore = quiet();
  const { events, outcome } = await run(fakeModel(["Nurses assess patients (29-1141.00).\n", "They also "], { failAfter: 2, error: new GatewayError("stream") }).stream);
  restore();
  assert.equal(outcome, "unavailable");
  assert.deepEqual(events.map((e) => e.type), ["text", "replace"]);
});

test("the user left: nothing more is sent", async () => {
  const abort = new AbortController();
  abort.abort();
  const { events, outcome } = await run(fakeModel(["x"], { failAfter: 0 }).stream, abort.signal);
  assert.equal(outcome, "stopped");
  assert.deepEqual(events, []);
});

test("a bug (not a gateway failure) is not hidden: it reaches the route's generic error", async () => {
  await assert.rejects(run(fakeModel([], { failAfter: 0, error: new TypeError("bug") }).stream), TypeError);
});

test("try again comes first, resends the same request, and keeps at most 5 steps", () => {
  const retry = { journey: "explore" as const, code: "29-1141.00", question: "What do they earn?" };
  const steps = exploreNextSteps("29-1141.00");
  assert.equal(withTryAgain(retry, steps, false), steps);
  const failed = withTryAgain(retry, steps, true);
  assert.equal(failed[0].label, "Try again");
  assert.deepEqual(parseChatRequest(failed[0].request), retry);
  assert.equal(withTryAgain(retry, [...steps, ...steps], true).length, 5);
});
