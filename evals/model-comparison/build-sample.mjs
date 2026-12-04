// Builds sample-records.json: a small set of O*NET 31.0 occupation records,
// shaped like what the real retrieval step will hand to the model.
//
// Usage: node build-sample.mjs <path-to-extracted-db_31_0_text-folder>
//
// Data: O*NET 31.0 Database by USDOL/ETA, used under CC BY 4.0.

import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const onetDir = process.argv[2];
if (!onetDir) {
  console.error("Usage: node build-sample.mjs <path-to-db_31_0_text>");
  process.exit(1);
}

const CODES = [
  "29-1141.00", // Registered Nurses
  "15-2051.00", // Data Scientists ("data analyst" alternate title)
  "15-2051.01", // Business Intelligence Analysts ("data analyst")
  "15-2041.00", // Statisticians ("data analyst")
  "43-3071.00", // Tellers
  "43-4141.00", // New Accounts Clerks (related to Tellers)
  "41-2011.00", // Cashiers (related)
  "43-4041.00", // Credit Authorizers, Checkers, and Clerks (related)
  "43-3031.00", // Bookkeeping, Accounting, and Auditing Clerks (related)
  "43-4011.00", // Brokerage Clerks (related)
  "47-2111.00", // Electricians
  "15-1252.00", // Software Developers
  "19-4071.00", // Forest and Conservation Technicians
  "37-3011.00", // Landscaping and Groundskeeping Workers
  "31-9092.00", // Medical Assistants
];
const wanted = new Set(CODES);

function rows(file) {
  const lines = readFileSync(join(onetDir, file), "utf8").split(/\r?\n/).filter(Boolean);
  const header = lines[0].split("\t");
  return lines.slice(1).map((l) => {
    const cells = l.split("\t");
    return Object.fromEntries(header.map((h, i) => [h, cells[i]]));
  });
}

const code = "O*NET-SOC Code";
const titles = Object.fromEntries(rows("Occupation Data.txt").map((r) => [r[code], r.Title]));

function topByImportance(file, n) {
  const out = {};
  for (const r of rows(file)) {
    if (!wanted.has(r[code]) || r["Scale ID"] !== "IM" || r["Recommend Suppress"] === "Y") continue;
    (out[r[code]] ??= []).push({ name: r["Element Name"], importance: Number(r["Data Value"]) });
  }
  for (const k in out) out[k] = out[k].sort((a, b) => b.importance - a.importance).slice(0, n).map((x) => x.name);
  return out;
}

const records = {};
for (const r of rows("Occupation Data.txt")) {
  if (wanted.has(r[code])) records[r[code]] = { onet_soc_code: r[code], title: r.Title, description: r.Description };
}
for (const r of rows("Job Zones.txt")) if (wanted.has(r[code])) records[r[code]].job_zone = Number(r["Job Zone"]);

for (const r of rows("Task Statements.txt")) {
  if (!wanted.has(r[code]) || r["Task Type"] !== "Core") continue;
  const rec = records[r[code]];
  rec.core_tasks ??= [];
  if (rec.core_tasks.length < 6) rec.core_tasks.push(r.Task);
}

const essential = topByImportance("Essential Skills.txt", 6);
const transferable = topByImportance("Transferable Skills.txt", 5);
const knowledge = topByImportance("Knowledge.txt", 5);
for (const c of CODES) {
  records[c].essential_skills = essential[c] ?? [];
  records[c].transferable_skills = transferable[c] ?? [];
  records[c].knowledge = knowledge[c] ?? [];
}

const interests = {};
for (const r of rows("Career Interest Types.txt")) {
  if (!wanted.has(r[code]) || r["Scale ID"] !== "OI") continue;
  (interests[r[code]] ??= []).push({ name: r["Element Name"], v: Number(r["Data Value"]) });
}
for (const c of CODES) records[c].top_interests = (interests[c] ?? []).sort((a, b) => b.v - a.v).slice(0, 3).map((x) => x.name);

const eduCats = Object.fromEntries(
  rows("Education Categories.txt").filter((r) => r["Scale ID"] === "RL").map((r) => [r.Category, r["Category Description"]])
);
const edu = {};
for (const r of rows("Education.txt")) {
  if (!wanted.has(r[code]) || r["Scale ID"] !== "RL") continue;
  (edu[r[code]] ??= []).push({ level: eduCats[r.Category], percent: Number(r["Data Value"]) });
}
for (const c of CODES) {
  records[c].education_most_common = (edu[c] ?? [])
    .sort((a, b) => b.percent - a.percent)
    .slice(0, 2)
    .map((x) => `${x.level} (${x.percent.toFixed(0)}% of workers)`);
}

for (const r of rows("Related Occupations.txt")) {
  if (!wanted.has(r[code]) || !r["Relatedness Tier"].startsWith("Primary")) continue;
  const rec = records[r[code]];
  rec.related_occupations ??= [];
  if (rec.related_occupations.length < 5) {
    rec.related_occupations.push({ onet_soc_code: r["Related O*NET-SOC Code"], title: titles[r["Related O*NET-SOC Code"]] });
  }
}

for (const c of CODES) records[c].pay_and_outlook = "Not included in this sample (BLS data is loaded later).";

const here = dirname(fileURLToPath(import.meta.url));
const output = {
  source: "O*NET 31.0 Database (August 2026 release) by USDOL/ETA, used under CC BY 4.0. O*NET is a trademark of USDOL/ETA.",
  records,
};
writeFileSync(join(here, "sample-records.json"), JSON.stringify(output, null, 2) + "\n");
console.log(`Wrote ${Object.keys(records).length} records to sample-records.json`);
