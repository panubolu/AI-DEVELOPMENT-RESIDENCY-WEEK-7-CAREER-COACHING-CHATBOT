import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveJob } from "./resolve.ts";
import type { SearchHit } from "../data/retrieval.ts";

// Real top-4 scores from search_occupations (Dec 4, 2026).
const real: Record<string, [string, number][]> = {
  nurse: [["Registered Nurses", 6.94], ["Critical Care Nurses", 6.72], ["Acute Care Nurses", 6.2], ["Nursing Assistants", 3.39]],
  "registered nurse": [["Registered Nurses", 3.63], ["Nurse Practitioners", 2.14], ["Nurse Anesthetists", 1.95], ["Critical Care Nurses", 1.77]],
  "data analyst": [["Business Intelligence Analysts", 5.61], ["Data Scientists", 5.12], ["Financial Quantitative Analysts", 5.04], ["Statisticians", 4.87]],
  "bank teller": [["Tellers", 5.08], ["Coin, Vending, and Amusement Machine Servicers and Repairers", 1.15]],
  "customer service representative": [["Credit Authorizers, Checkers, and Clerks", 4.73], ["Customer Service Representatives", 3.7], ["Sales Representatives of Services", 1.86], ["First-Line Supervisors of Office and Administrative Support Workers", 1.52]],
  electrician: [["Electricians", 7], ["Helpers--Electricians", 2.81], ["Electrical and Electronics Installers", 1.43]],
  cashier: [["Cashiers", 6.85], ["Gambling Change Persons and Booth Cashiers", 5.98], ["Tellers", 4.93], ["Office and Administrative Support Workers, All Other", 4.6]],
  "medical assistant": [["Medical Assistants", 3.61], ["Medical Secretaries and Administrative Assistants", 3.23], ["Ophthalmic Medical Technicians", 2.27]],
  "retail sales": [["First-Line Supervisors of Retail Sales Workers", 2.86], ["First-Line Supervisors of Non-Retail Sales Workers", 1.78], ["Retail Salespersons", 1.75], ["Merchandise Displayers and Window Trimmers", 1.44]],
  manager: [["Managers, All Other", 3.41], ["Security Managers", 3.33], ["Range Managers", 3.32], ["Compliance Managers", 3.32]],
  hairdresser: [["Hairdressers, Hairstylists, and Cosmetologists", 6.2], ["Makeup Artists, Theatrical and Performance", 0.17]],
};
const hits = (q: string): SearchHit[] =>
  real[q].map(([title, score], i) => ({
    onet_soc_code: `00-000${i}.00`, title, score, job_zone: 3, matched_on: "alternate_title", matched_text: q,
  }));

test("clear winners are answered straight away", () => {
  for (const [q, title] of [
    ["registered nurse", "Registered Nurses"],
    ["bank teller", "Tellers"],
    ["electrician", "Electricians"],
    ["cashier", "Cashiers"],
    ["medical assistant", "Medical Assistants"],
    ["hairdresser", "Hairdressers, Hairstylists, and Cosmetologists"],
  ]) {
    const r = resolveJob(q, hits(q));
    assert.equal(r.kind, "clear", q);
    assert.equal(r.kind === "clear" && r.hit.title, title, q);
  }
});

test("close matches ask which one, with 2 to 4 choices", () => {
  for (const q of ["nurse", "data analyst", "customer service representative", "retail sales", "manager"]) {
    const r = resolveJob(q, hits(q));
    assert.equal(r.kind, "ask", q);
    if (r.kind === "ask") assert.ok(r.options.length >= 2 && r.options.length <= 4, q);
  }
  // The A4 weak spot: the right career is offered even though it is second.
  const csr = resolveJob("customer service representative", hits("customer service representative"));
  assert.ok(csr.kind === "ask" && csr.options.some((o) => o.title === "Customer Service Representatives"));
  const retail = resolveJob("retail sales", hits("retail sales"));
  assert.ok(retail.kind === "ask" && retail.options.some((o) => o.title === "Retail Salespersons"));
});

test("clear winners offer close runners-up as 'Did you mean'", () => {
  const r = resolveJob("cashier", hits("cashier"));
  assert.ok(r.kind === "clear");
  assert.deepEqual(r.alternatives.map((h) => h.title), ["Gambling Change Persons and Booth Cashiers", "Tellers"]);
  const e = resolveJob("electrician", hits("electrician"));
  assert.ok(e.kind === "clear" && e.alternatives.length === 1); // 2.81 >= 40% of 7; 1.43 is not
});

test("no matches and single matches", () => {
  assert.deepEqual(resolveJob("xyz", []), { kind: "none" });
  const one = resolveJob("x", [hits("bank teller")[0]]);
  assert.equal(one.kind, "clear");
});
