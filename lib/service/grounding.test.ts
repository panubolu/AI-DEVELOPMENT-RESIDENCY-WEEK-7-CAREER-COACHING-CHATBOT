import { test } from "node:test";
import assert from "node:assert/strict";
import { checkLine, createLineGuard, factsFrom } from "./grounding.ts";
import { safeSummary } from "./safe-summary.ts";
import { exploreRecord } from "./prompts/explore.ts";
import type { CareerProfile } from "../data/retrieval.ts";

// Real figures for Registered Nurses from the database (Dec 4, 2026).
const nurse: CareerProfile = {
  onet_soc_code: "29-1141.00",
  title: "Registered Nurses",
  description: "Assess patient health problems and needs. Licensing or registration required.",
  job_zone: {
    zone: 4,
    name: "Considerable Preparation Needed",
    education: "Most of these occupations require a four-year bachelor's degree, but some do not.",
    experience: null,
    job_training: null,
  },
  tasks: ["Monitor, record, and report symptoms or changes in patients' conditions."],
  skills: ["Social Perceptiveness", "Active Listening"],
  knowledge: ["Medicine and Dentistry"],
  interests: ["Social", "Investigative"],
  education_incomplete: true,
  education: [],
  pay: {
    source: "BLS OEWS", data_year: 2025, bls_code: "29-1141", bls_title: "Registered Nurses", match: "exact",
    median_annual: 97550, pct10_annual: 68940, pct90_annual: 137470, median_hourly: 46.9,
  },
  outlook: {
    source: "BLS Employment Projections", period: "2025–35", bls_code: "29-1141", bls_title: "Registered nurses",
    match: "exact", pct_change: 5.6, annual_openings: 180800,
  },
  related: [{ onet_soc_code: "29-1171.00", title: "Nurse Practitioners" }],
};
const facts = factsFrom(exploreRecord(nurse), nurse.onet_soc_code);

test("real answer lines pass", () => {
  const lines = [
    "Registered nursing is a hands-on, people-focused career (29-1141.00).",
    "- **Pay:** Median annual pay is $97,550, or $46.90 per hour (BLS OEWS, May 2025). The lowest 10 percent earn less than $68,940, and the highest 10 percent earn more than $137,470 (29-1141.00).",
    "- **Outlook:** Employment is projected to change 5.6 percent, with about 180,800 openings per year (BLS Employment Projections 2025–35) (29-1141.00).",
    "- Related: Nurse Practitioners (29-1171.00).",
    "- Job Zone 4 guidance: most need a four-year degree; 1-2 years of training (29-1141.00).",
    "Registered Nurses, 29-1141.00 · BLS OEWS 29-1141 · O*NET 31.0",
    // Found in live testing: the period "2025–35" written out in full.
    "- BLS projects employment to change by 5.6% from 2025 to 2035 (29-1141.00).",
  ];
  for (const line of lines) assert.deepEqual(checkLine(line, facts), [], line);
});

test("codes that are not in the record fail", () => {
  assert.deepEqual(checkLine("Software developers earn more (15-1252.00).", facts), ["unknown_code"]);
  assert.deepEqual(checkLine("BLS group 15-1252 is similar.", facts), ["unknown_code"]);
});

test("numbers that are not in the record fail, including rounding", () => {
  for (const line of [
    "Median pay is about $98,000 (29-1141.00).",
    "Median pay is $97k (29-1141.00).",
    "Employment will grow 6% (29-1141.00).",
    "About 200,000 openings a year (29-1141.00).",
    "Pay grows 10% a year (29-1141.00).",
    "Nurses work 36 hours a week (29-1141.00).",
    // Found in live testing: a figure the model worked out itself (137,470 - 68,940).
    "- Top earners make more than the bottom earners by at least $68,530 per year (29-1141.00)",
  ]) {
    assert.deepEqual(checkLine(line, facts), ["unknown_number"], line);
  }
});

test("the guard holds partial lines and sends only checked ones", () => {
  const guard = createLineGuard(facts);
  assert.deepEqual(guard.push("Nurses care for patients (29-11"), []);
  assert.deepEqual(guard.push("41.00).\n- Pay: $97,5"), ["Nurses care for patients (29-1141.00).\n"]);
  assert.deepEqual(guard.push("50 (BLS OEWS, May 2025)\nSources: Registered Nurses, 29-1141.00"), [
    "- Pay: $97,550 (BLS OEWS, May 2025)\n",
  ]);
  assert.deepEqual(guard.end(), ["Sources: Registered Nurses, 29-1141.00"]);
  assert.equal(guard.failure, null);
});

test("the guard stops at the first failing line and sends nothing after it", () => {
  const guard = createLineGuard(facts);
  assert.deepEqual(guard.push("Nurses care for patients (29-1141.00).\nMedian pay is $120,000.\nMore (29-1141.00).\n"), [
    "Nurses care for patients (29-1141.00).\n",
  ]);
  assert.equal(guard.failure, "unknown_number");
  assert.deepEqual(guard.push("anything\n"), []);
  assert.deepEqual(guard.end(), []);
});

test("an answer that never cites the career fails", () => {
  const guard = createLineGuard(facts);
  assert.deepEqual(guard.push("Nursing is a caring job.\n"), ["Nursing is a caring job.\n"]);
  assert.deepEqual(guard.end(), []);
  assert.equal(guard.failure, "no_citation");
});

test("the safe summary always passes the check", () => {
  const variants: CareerProfile[] = [
    nurse,
    { ...nurse, pay: null, outlook: null },
    { ...nurse, pay: { ...nurse.pay!, match: "wider_group", bls_title: "Nurses, All" } },
    { ...nurse, outlook: { ...nurse.outlook!, pct_change: -13.2, annual_openings: null } },
  ];
  for (const p of variants) {
    const summary = safeSummary(p);
    const guard = createLineGuard(factsFrom(exploreRecord(p), p.onet_soc_code));
    const sent = [...guard.push(summary), ...guard.end()].join("");
    assert.equal(guard.failure, null, summary);
    assert.equal(sent, summary);
  }
  assert.match(safeSummary(nurse), /\$97,550 a year/);
  assert.match(safeSummary({ ...nurse, pay: null }), /Pay isn't in my data/);
});
