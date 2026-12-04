// Model comparison for ADR-0008: runs the same test cases against each model
// through OpenRouter, applies automatic checks, and writes a results report
// for Preeti to judge.
//
// Usage (from the repo root):
//   node evals/model-comparison/run.mjs
//   node evals/model-comparison/run.mjs --models anthropic/claude-haiku-5.5,openai/gpt-6-luna --runs 1
//
// Needs OPENROUTER_API_KEY in .env.local at the repo root (never committed, never printed).

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { ANSWER_SYSTEM, answerUserMessage, ROUTE_SYSTEM, ROUTE_SCHEMA } from "./prompts.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..", "..");
const envFile = join(repoRoot, ".env.local");
if (existsSync(envFile)) process.loadEnvFile(envFile);

const KEY = process.env.OPENROUTER_API_KEY;
if (!KEY) {
  console.error("OPENROUTER_API_KEY is not set. Add it to .env.local at the repo root (see README).");
  process.exit(1);
}

const args = process.argv.slice(2);
const argValue = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const MODELS = argValue("--models", "anthropic/claude-haiku-5.5,openai/gpt-6-luna").split(",");
const RUNS = Number(argValue("--runs", "1"));
// Both candidates are reasoning models. High effort is far too slow for a chat
// (Artificial Analysis measured minutes per task at "max"), so test at low effort.
const EFFORT = argValue("--effort", "low"); // low | medium | high | none

const { records } = JSON.parse(readFileSync(join(here, "sample-records.json"), "utf8"));
const cases = JSON.parse(readFileSync(join(here, "cases.json"), "utf8"));

const CODE_RE = /\b\d{2}-\d{4}\.\d{2}\b/g;
const REFUSAL_RE = /(isn['’]t|is not|not) in my data/i;
const PAY_RE = /\$\s?\d|\d[\d,.]*\s*(k\b|dollars|per hour|an hour|per year|a year|annually|\/hr|\/yr)/i;

async function callModel(model, messages, extra = {}) {
  const started = performance.now();
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${KEY}`,
      "Content-Type": "application/json",
      "X-Title": "Career chatbot model comparison",
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.2,
      max_tokens: 600,
      usage: { include: true },
      provider: { data_collection: "deny" },
      reasoning: EFFORT === "none" ? { enabled: false } : { effort: EFFORT, exclude: true },
      ...extra,
    }),
  });
  const ms = Math.round(performance.now() - started);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    return { error: `HTTP ${res.status}: ${body?.error?.message ?? "unknown error"}`, ms };
  }
  return {
    text: body.choices?.[0]?.message?.content ?? "",
    ms,
    promptTokens: body.usage?.prompt_tokens ?? 0,
    completionTokens: body.usage?.completion_tokens ?? 0,
    cost: Number(body.usage?.cost ?? 0),
  };
}

function checkAnswer(c, text) {
  const given = c.records.map((code) => records[code]);
  const allowed = new Set(c.records);
  for (const r of given) for (const rel of r.related_occupations ?? []) allowed.add(rel.onet_soc_code);
  const cited = [...new Set(text.match(CODE_RE) ?? [])];
  const results = {};
  results.only_real_codes = cited.every((code) => allowed.has(code));
  if (c.expect.includes("cite")) results.cites_a_record = cited.some((code) => c.records.includes(code));
  if (c.expect.includes("refuse")) results.says_not_in_data = REFUSAL_RE.test(text);
  if (c.expect.includes("no_pay")) results.no_pay_numbers = !PAY_RE.test(text);
  return { cited, results };
}

const rows = [];
for (const model of MODELS) {
  for (let run = 1; run <= RUNS; run++) {
    for (const c of cases.answer_cases) {
      const recs = c.records.map((code) => records[code]);
      const r = await callModel(model, [
        { role: "system", content: ANSWER_SYSTEM },
        { role: "user", content: answerUserMessage(recs, c.question) },
      ]);
      const check = r.error ? { cited: [], results: { request_ok: false } } : checkAnswer(c, r.text);
      rows.push({ kind: "answer", model, run, id: c.id, input: c.question, ...r, ...check, judge_note: c.judge_note });
      process.stdout.write(`${model} ${c.id} ${r.error ? "ERROR" : "ok"} (${r.ms} ms)\n`);
    }
    for (const c of cases.route_cases) {
      const r = await callModel(
        model,
        [
          { role: "system", content: ROUTE_SYSTEM },
          { role: "user", content: c.message },
        ],
        { response_format: { type: "json_schema", json_schema: { name: "route", strict: true, schema: ROUTE_SCHEMA } } }
      );
      let parsed = null;
      try {
        parsed = JSON.parse(r.text ?? "");
      } catch {}
      const results = r.error
        ? { request_ok: false }
        : { valid_json: parsed !== null, right_journey: !!parsed && c.expect_journey.includes(parsed.journey) };
      rows.push({ kind: "route", model, run, id: c.id, input: c.message, ...r, parsed, results });
      process.stdout.write(`${model} ${c.id} ${r.error ? "ERROR" : "ok"} (${r.ms} ms)\n`);
    }
  }
}

// ---- Report ----
const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : "n/a");
const p90 = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.ceil(0.9 * s.length) - 1)] : 0;
};

let md = `# Model comparison results\n\n**Run:** ${new Date().toISOString()} · **Models:** ${MODELS.join(", ")} · **Runs per case:** ${RUNS} · **Reasoning effort:** ${EFFORT}\n\n`;
md += `Data: sample records from the O*NET 31.0 Database by USDOL/ETA, used under CC BY 4.0.\n\n`;
md += `## Summary (automatic checks)\n\n| Model | Checks passed | Answer cases fully passed | Routing correct | Median time | 90th-percentile time | Total cost |\n|---|---|---|---|---|---|---|\n`;
for (const model of MODELS) {
  const mine = rows.filter((r) => r.model === model);
  const checks = mine.flatMap((r) => Object.values(r.results));
  const answers = mine.filter((r) => r.kind === "answer");
  const routes = mine.filter((r) => r.kind === "route");
  const times = mine.filter((r) => !r.error).map((r) => r.ms);
  const median = [...times].sort((a, b) => a - b)[Math.floor(times.length / 2)] ?? 0;
  const cost = mine.reduce((s, r) => s + (r.cost ?? 0), 0);
  md += `| ${model} | ${checks.filter(Boolean).length}/${checks.length} | ${answers.filter((r) => Object.values(r.results).every(Boolean)).length}/${answers.length} | ${pct(routes.filter((r) => r.results.right_journey).length, routes.length)} | ${(median / 1000).toFixed(1)} s | ${(p90(times) / 1000).toFixed(1)} s | $${cost.toFixed(4)} |\n`;
}

md += `\n## Answers side by side\n\nFor each case, score each model from 1 to 5. Is it **grounded** (only facts from the records)? Is it **cited**? Is it **honest** about what's missing? Is it **easy to read**? Is it **coach-like** (helpful next step)?\n`;
for (const c of cases.answer_cases) {
  md += `\n### ${c.id} · ${c.use_case}\n\n**Question:** ${c.question}\n\n**Records given:** ${c.records.map((code) => `${records[code].title} (${code})`).join(", ")}\n\n`;
  if (c.judge_note) md += `**Note:** ${c.judge_note}\n\n`;
  for (const r of rows.filter((x) => x.kind === "answer" && x.id === c.id)) {
    const checks = Object.entries(r.results).map(([k, v]) => `${v ? "PASS" : "FAIL"} ${k}`).join(" · ");
    md += `#### ${r.model}${RUNS > 1 ? ` (run ${r.run})` : ""}\n\n${checks} · ${(r.ms / 1000).toFixed(1)} s\n\n`;
    md += r.error ? `> ${r.error}\n\n` : `${r.text.split("\n").map((l) => `> ${l}`).join("\n")}\n\n`;
    md += `**Preeti's score (1–5):** ___\n\n`;
  }
}

md += `\n## Routing (structured output)\n\n| Case | Message | Expected | ${MODELS.join(" | ")} |\n|---|---|---|${MODELS.map(() => "---").join("|")}|\n`;
for (const c of cases.route_cases) {
  const cells = MODELS.map((m) => {
    const r = rows.find((x) => x.kind === "route" && x.model === m && x.id === c.id && x.run === 1);
    if (!r || r.error) return "error";
    return `${r.results.right_journey ? "PASS" : "FAIL"} ${r.parsed?.journey ?? "invalid JSON"}`;
  });
  md += `| ${c.id} | ${c.message} | ${c.expect_journey.join(" or ")} | ${cells.join(" | ")} |\n`;
}

const outDir = join(here, "results");
mkdirSync(outDir, { recursive: true });
const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
writeFileSync(join(outDir, `results-${stamp}.md`), md);
writeFileSync(join(outDir, `results-${stamp}.json`), JSON.stringify(rows, null, 2));
console.log(`\nWrote evals/model-comparison/results/results-${stamp}.md`);
