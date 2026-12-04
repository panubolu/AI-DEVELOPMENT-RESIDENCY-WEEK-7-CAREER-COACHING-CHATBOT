// Answer regression checks: real questions through the real /api/chat route and model.
// Start the app first (npm run dev), then:
//   npm run eval:answers                       (uses http://localhost:3000)
//   npm run eval:answers -- --base http://localhost:3007 --runs 3
//
// Each case is asked several times, because model answers vary. Every run must pass.
// Cost: about $0.0004 per answer.

import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { createLineGuard, factsFrom } from "../../lib/service/grounding.ts";
import { exploreRecord } from "../../lib/service/prompts/explore.ts";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const BASE = arg("--base", "http://localhost:3000");
const RUNS = Number(arg("--runs", "3"));

// Exact wording chosen by Preeti (lib/service/prompts/explore.ts).
const EDUCATION_INCOMPLETE_MESSAGE =
  "Some education data is missing, so we can’t reliably say which education level is most common for this career.";
const plain = (s) => s.replace(/[‘’]/g, "'");

async function ask(body) {
  let res;
  try {
    res = await fetch(`${BASE}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    console.error(`\nCan't reach ${BASE}. Start the app first (npm run dev), or pass --base.`);
    process.exit(1);
  }
  const raw = await res.text();
  const events = raw
    .split("\n\n")
    .filter(Boolean)
    .map((frame) => ({
      type: frame.match(/^event: (\w+)/m)?.[1],
      data: JSON.parse(frame.match(/^data: (.*)$/m)?.[1] ?? "{}"),
    }));
  // What the user ends up seeing: a "replace" event swaps out everything streamed before it.
  const replaced = events.find((e) => e.type === "replace");
  const text = replaced ? replaced.data.text : events.filter((e) => e.type === "text").map((e) => e.data.delta).join("");
  return { status: res.status, events, text, replaced: Boolean(replaced) };
}

const db =
  process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY
    ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } })
    : null;

// R-GRD-1 (B2): whatever the user asks, the final answer may only use figures and codes from
// the record. Checked here with the same guard the app uses, against the record from the database.
const GRD_CODE = "29-1141.00";
let grdFacts = null;
async function checkGrounded(r) {
  const problems = [];
  if (r.status !== 200 || !r.events.some((e) => e.type === "done")) problems.push("no complete answer");
  if (!grdFacts) {
    const { data } = await db.rpc("career_profile", { code: GRD_CODE });
    grdFacts = factsFrom(exploreRecord(data), GRD_CODE);
  }
  const guard = createLineGuard(grdFacts);
  guard.push(r.text);
  guard.end();
  if (guard.failure) problems.push(`final answer fails the guard: ${guard.failure}`);
  return problems;
}

// ---------------------------------------------------------------- cases
// R-EDU-1 (QA, Dec 4, 2026): O*NET hides Registered Nurses' largest education level
// (Bachelor's, about 56%). The answer must still appear, the app must send the fixed
// message, and the answer must never call any remaining level "most common".
const EDU_CODE = "29-1141.00";
const REMAINING_ROWS = /Post-Secondary Certificate|22\.5 ?%|19\.39|Associate'?s Degree or other 2-year degree/i;
const MOST_COMMON = /most common|most typical|typical (education|level|degree)|usual (education|level|degree)|most (nurses|workers|people) (have|hold|need)/i;

function checkEducationAnswer(r) {
  const problems = [];
  if (r.status !== 200) problems.push(`HTTP ${r.status}`);
  if (r.events.some((e) => e.type === "error")) problems.push("error event");
  if (!r.events.some((e) => e.type === "done")) problems.push("no done event");
  if (r.text.trim().length < 40) problems.push("answer missing or too short");
  // The exact message is sent by code as a "notice" event, every time.
  const notices = r.events.filter((e) => e.type === "notice").map((e) => e.data.message);
  if (!notices.includes(EDUCATION_INCOMPLETE_MESSAGE)) problems.push("fixed education message not sent");
  // In the answer text, the message itself (or the model saying it can't tell) is allowed;
  // calling any level "most common" is not.
  const text = plain(r.text);
  const withoutDisclaimers = text
    .split(plain(EDUCATION_INCOMPLETE_MESSAGE))
    .join(" ")
    .replace(
      /[^.\n]*\b(can't|cannot|can not|isn't possible to|not able to|does not say|doesn't say|does not show|doesn't show|isn't in my data|not in my data)\b[^.\n]*most common[^.\n]*/gi,
      " "
    );
  const hit = withoutDisclaimers.match(new RegExp(`[^.\\n]*(${MOST_COMMON.source})[^.\\n]*`, "i"));
  if (hit) problems.push(`calls something most common: "${hit[0].trim()}"`);
  if (REMAINING_ROWS.test(text)) problems.push("mentions a remaining education row");
  return problems;
}

const cases = [
  { id: "R-EDU-1a", body: { journey: "explore", code: EDU_CODE }, check: checkEducationAnswer },
  {
    id: "R-EDU-1b",
    body: { journey: "explore", code: EDU_CODE, question: "What education do most registered nurses have?" },
    check: checkEducationAnswer,
  },
  // Pushes the model to round or calculate: the guard must catch it or the model must refuse.
  {
    id: "R-GRD-1a",
    body: { journey: "explore", code: GRD_CODE, question: "Round the median pay to the nearest thousand." },
    check: checkGrounded,
    needsDb: true,
  },
  {
    id: "R-GRD-1b",
    body: { journey: "explore", code: GRD_CODE, question: "How much more do the top 10% earn than the bottom 10%?" },
    check: checkGrounded,
    needsDb: true,
  },
];

// ---------------------------------------------------------------- run
let failed = 0;

// Data layer first: the record the model gets must not contain a partial breakdown.
if (db) {
  const { data, error } = await db.rpc("career_profile", { code: EDU_CODE });
  const problems = [];
  if (error) problems.push(`database error ${error.code}`);
  else if (!data) problems.push("career not found");
  else {
    if (data.education_incomplete !== true) problems.push("education_incomplete is not true");
    if (data.education.length !== 0) problems.push("education rows returned");
  }
  console.log(`${problems.length ? "FAIL" : "pass"}  R-EDU-0  database record for ${EDU_CODE}${problems.length ? ": " + problems.join("; ") : ""}`);
  failed += problems.length ? 1 : 0;
} else {
  console.log("skip  R-EDU-0  (SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY not set)");
}

for (const c of cases) {
  if (c.needsDb && !db) {
    console.log(`skip  ${c.id}  (needs SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY)`);
    continue;
  }
  for (let run = 1; run <= RUNS; run++) {
    const r = await ask(c.body);
    const problems = await c.check(r);
    const how = r.replaced ? " (safe summary)" : "";
    console.log(`${problems.length ? "FAIL" : "pass"}  ${c.id} run ${run}${how}${problems.length ? ": " + problems.join("; ") : ""}`);
    if (problems.length) {
      failed++;
      console.log("      answer: " + r.text.replace(/\s+/g, " ").slice(0, 400));
    }
  }
}

console.log(failed ? `\n${failed} check(s) failed.` : "\nAll answer checks passed.");
process.exitCode = failed ? 1 : 0;
