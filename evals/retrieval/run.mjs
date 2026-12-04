// Retrieval test set runner (backlog A4).
// Calls search_occupations through the Supabase Data API with the publishable key,
// the same read-only path the app uses, for each case's raw words and search terms.
//
// Usage (from the repo root): npm run eval:retrieval
// Needs SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in .env.local (never printed).
// Writes results/results-<date>.md and .json. Exit code 1 if search terms miss the target.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..", "..");
const envFile = join(repoRoot, ".env.local");
if (existsSync(envFile)) process.loadEnvFile(envFile);
if (!process.env.SUPABASE_URL || !process.env.SUPABASE_PUBLISHABLE_KEY) {
  console.error("SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY must be set in .env.local.");
  process.exit(1);
}

const { cases, top_n: topN, target_pass_rate: target } = JSON.parse(readFileSync(join(here, "cases.json"), "utf8"));
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });

async function search(text) {
  const t0 = performance.now();
  const { data, error } = await db.rpc("search_occupations", { q: text, max_results: topN });
  const ms = Math.round(performance.now() - t0);
  if (error) throw new Error(`search failed (${error.code})`);
  return { hits: data ?? [], ms };
}

const results = [];
for (const c of cases) {
  const raw = await search(c.raw);
  const terms = await search(c.search_terms);
  const score = (r) => {
    const rank = r.hits.findIndex((h) => c.expected.includes(h.onet_soc_code));
    return { pass: rank >= 0, rank: rank >= 0 ? rank + 1 : null, top: r.hits.map((h) => `${h.title} (${h.onet_soc_code})`), ms: r.ms };
  };
  results.push({ ...c, raw_result: score(raw), terms_result: score(terms) });
}

// ---------------------------------------------------------------- summary
const rate = (key) => results.filter((r) => r[key].pass).length / results.length;
const rawRate = rate("raw_result");
const termsRate = rate("terms_result");
const byPersona = {};
for (const r of results) {
  byPersona[r.persona] ??= { cases: 0, raw: 0, terms: 0 };
  byPersona[r.persona].cases++;
  if (r.raw_result.pass) byPersona[r.persona].raw++;
  if (r.terms_result.pass) byPersona[r.persona].terms++;
}
const times = results.flatMap((r) => [r.raw_result.ms, r.terms_result.ms]).sort((a, b) => a - b);
const median = times[Math.floor(times.length / 2)];
const pct = (x) => `${Math.round(x * 100)}%`;

const stamp = new Date().toISOString().slice(0, 16).replace(/[T:]/g, "-");
const md = [
  `# Retrieval test results, ${stamp}`,
  "",
  `Top ${topN} of \`search_occupations\` via the Supabase Data API. Target: ${pct(target)} (ADR-0003).`,
  "",
  "| | Pass rate | Meets target? |",
  "|---|---|---|",
  `| **Search terms** (after AI routing) | **${pct(termsRate)}** (${results.filter((r) => r.terms_result.pass).length}/${results.length}) | ${termsRate >= target ? "Yes" : "No"} |`,
  `| Raw words (no routing) | ${pct(rawRate)} (${results.filter((r) => r.raw_result.pass).length}/${results.length}) | ${rawRate >= target ? "Yes" : "No (expected until routing exists)"} |`,
  "",
  `Median search time: ${median} ms.`,
  "",
  "| Persona | Cases | Search terms | Raw words |",
  "|---|---|---|---|",
  ...Object.entries(byPersona).map(([p, s]) => `| ${p} | ${s.cases} | ${s.terms} | ${s.raw} |`),
  "",
  "## Each case",
  "",
  "| ID | Raw words | Raw | Search terms | Terms | Top result for search terms |",
  "|---|---|---|---|---|---|",
  ...results.map(
    (r) =>
      `| ${r.id} | ${r.raw} | ${r.raw_result.pass ? `✅ #${r.raw_result.rank}` : "❌"} | ${r.search_terms} | ${r.terms_result.pass ? `✅ #${r.terms_result.rank}` : "❌"} | ${r.terms_result.top[0] ?? "(none)"} |`
  ),
  "",
  "## Misses",
  "",
  ...results
    .filter((r) => !r.terms_result.pass || !r.raw_result.pass)
    .map((r) => `- **${r.id}**, expected ${r.expected.join(" or ")}\n  - raw "${r.raw}": ${r.raw_result.top.join("; ") || "(none)"}\n  - terms "${r.search_terms}": ${r.terms_result.top.join("; ") || "(none)"}`),
  "",
].join("\n");

mkdirSync(join(here, "results"), { recursive: true });
writeFileSync(join(here, "results", `results-${stamp}.md`), md);
writeFileSync(join(here, "results", `results-${stamp}.json`), JSON.stringify({ stamp, topN, target, rawRate, termsRate, median_ms: median, results }, null, 2) + "\n");

console.log(md.split("## Each case")[0]);
console.log(`Saved evals/retrieval/results/results-${stamp}.md`);
process.exitCode = termsRate >= target ? 0 : 1;
