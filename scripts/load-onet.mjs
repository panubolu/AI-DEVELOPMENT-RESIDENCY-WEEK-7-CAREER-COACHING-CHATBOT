// One-time loader: creates the knowledge-base tables (SQL migrations) and loads
// the O*NET 31.0 database text files into Supabase Postgres.
//
// Run from YOUR computer only (ADR-0006), from the repo root:
//   node scripts/load-onet.mjs "D:\path\to\db_31_0_text"
//
// Needs in .env.local (never committed, never printed):
//   DATABASE_URL=postgresql://...      Supabase "Session pooler" connection string
//   DATABASE_CA_CERT=C:\path\prod-ca-2021.crt   (optional; verifies the server certificate)
//
// Data: O*NET 31.0 Database by USDOL/ETA, used under CC BY 4.0.

import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const envFile = join(repoRoot, ".env.local");
if (existsSync(envFile)) process.loadEnvFile(envFile);

const onetDir = process.argv[2];
const DRY_RUN = process.argv.includes("--dry-run");
if (!onetDir || !existsSync(join(onetDir, "Occupation Data.txt"))) {
  console.error('Usage: node scripts/load-onet.mjs "<folder containing the O*NET 31.0 text files>" [--dry-run]');
  process.exit(1);
}
if (!DRY_RUN && !process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set. Add it to .env.local at the repo root (see scripts/README.md).");
  process.exit(1);
}

const ONET_VERSION = "31.0 (August 2026 release)";
const ATTRIBUTION =
  "This site includes information from the O*NET 31.0 Database by the U.S. Department of Labor, Employment and Training Administration (USDOL/ETA). Used under the CC BY 4.0 license. O*NET® is a trademark of USDOL/ETA.";

// ---------------------------------------------------------------- read files
function readTable(file) {
  const lines = readFileSync(join(onetDir, file), "utf8").split(/\r?\n/).filter(Boolean);
  const header = lines[0].split("\t");
  return lines.slice(1).map((line) => {
    const cells = line.split("\t");
    return Object.fromEntries(header.map((h, i) => [h, cells[i]]));
  });
}
const num = (v) => (v === undefined || v === "" || v === "n/a" ? null : Number(v));
const CODE = "O*NET-SOC Code";

const occupations = readTable("Occupation Data.txt");
const occupationCodes = new Set(occupations.map((r) => r[CODE]));
const jobZoneByCode = Object.fromEntries(readTable("Job Zones.txt").map((r) => [r[CODE], Number(r["Job Zone"])]));
const jobZoneRef = readTable("Job Zone Reference.txt");

// Descriptor files → (category, scale for "importance", optional level scale)
const DESCRIPTOR_FILES = [
  { file: "Essential Skills.txt", category: "essential_skill", imp: "IM", lvl: "LV" },
  { file: "Transferable Skills.txt", category: "transferable_skill", imp: "IM", lvl: "LV" },
  { file: "Knowledge.txt", category: "knowledge", imp: "IM", lvl: "LV" },
  { file: "Abilities.txt", category: "ability", imp: "IM", lvl: "LV" },
  { file: "Work Activities.txt", category: "work_activity", imp: "IM", lvl: "LV" },
  { file: "Career Interest Types.txt", category: "interest", imp: "OI", lvl: null },
  { file: "Work Context.txt", category: "work_context", imp: "CX", lvl: null },
];

const descriptors = new Map(); // element_id -> { name, category }
const edges = new Map(); // `${code}|${element}` -> { code, element, importance, level }
let suppressed = 0;
for (const { file, category, imp, lvl } of DESCRIPTOR_FILES) {
  for (const r of readTable(file)) {
    const scale = r["Scale ID"];
    if (scale !== imp && scale !== lvl) continue;
    if (!occupationCodes.has(r[CODE])) continue;
    if (r["Recommend Suppress"] === "Y") {
      suppressed++;
      continue;
    }
    const element = r["Element ID"];
    if (!descriptors.has(element)) descriptors.set(element, { name: r["Element Name"], category });
    const key = `${r[CODE]}|${element}`;
    const edge = edges.get(key) ?? { code: r[CODE], element, importance: null, level: null };
    if (scale === imp) edge.importance = num(r["Data Value"]);
    else edge.level = num(r["Data Value"]);
    edges.set(key, edge);
  }
}

const related = readTable("Related Occupations.txt").filter(
  (r) => occupationCodes.has(r[CODE]) && occupationCodes.has(r["Related O*NET-SOC Code"])
);
const titles = readTable("Job Titles.txt").filter((r) => occupationCodes.has(r[CODE]));
const tasks = readTable("Task Statements.txt").filter((r) => occupationCodes.has(r[CODE]));
const eduLabels = Object.fromEntries(
  readTable("Education Categories.txt")
    .filter((r) => r["Scale ID"] === "RL")
    .map((r) => [r.Category, r["Category Description"]])
);
const education = readTable("Education.txt").filter(
  (r) => r["Scale ID"] === "RL" && occupationCodes.has(r[CODE]) && r["Recommend Suppress"] !== "Y"
);

if (DRY_RUN) {
  console.log("Dry run: files read, nothing sent to the database.");
  console.table({
    occupations: occupations.length,
    job_zones_used: new Set(Object.values(jobZoneByCode)).size,
    descriptors: descriptors.size,
    occupation_descriptors: edges.size,
    related_occupations: related.length,
    alternate_titles: titles.length,
    tasks: tasks.length,
    education: education.length,
    suppressed_values_skipped: suppressed,
  });
  process.exit(0);
}

// ---------------------------------------------------------------- database
const caPath = process.env.DATABASE_CA_CERT;
const ssl = caPath ? { ca: readFileSync(caPath, "utf8"), rejectUnauthorized: true } : { rejectUnauthorized: false };
if (!caPath) {
  console.warn("Note: DATABASE_CA_CERT not set. The connection is encrypted, but the server certificate is not verified.");
}
const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl });

// Parameterized multi-row insert in batches (no values are ever joined into SQL text).
async function insertRows(table, columns, rows, batchSize = 1000) {
  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize);
    const params = [];
    const tuples = batch.map((row) => {
      const placeholders = row.map((value) => {
        params.push(value);
        return `$${params.length}`;
      });
      return `(${placeholders.join(", ")})`;
    });
    await client.query(`insert into public.${table} (${columns.join(", ")}) values ${tuples.join(", ")}`, params);
  }
  return rows.length;
}

const counts = {};
try {
  await client.connect();

  // 1. Migrations (idempotent)
  const migrationsDir = join(repoRoot, "supabase", "migrations");
  for (const file of readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort()) {
    await client.query(readFileSync(join(migrationsDir, file), "utf8"));
    console.log(`Applied migration ${file}`);
  }

  // 2. Load everything in one transaction: all or nothing
  await client.query("begin");
  await client.query(
    "truncate public.occupation_descriptors, public.related_occupations, public.alternate_titles, public.tasks, public.education, public.descriptors, public.occupations, public.job_zones cascade"
  );

  const zoneRows = jobZoneRef.map((r) => [Number(r["Job Zone"]), r.Name, r.Experience, r.Education, r["Job Training"], r.Examples]);
  // Add any zone used by occupations but missing from the reference file
  for (const z of new Set(Object.values(jobZoneByCode))) {
    if (!zoneRows.some((row) => row[0] === z)) zoneRows.push([z, `Job Zone ${z}`, null, null, null, null]);
  }
  counts.job_zones = await insertRows("job_zones", ["job_zone", "name", "experience", "education", "job_training", "examples"], zoneRows);

  counts.occupations = await insertRows(
    "occupations",
    ["onet_soc_code", "title", "description", "job_zone"],
    occupations.map((r) => [r[CODE], r.Title, r.Description, jobZoneByCode[r[CODE]] ?? null])
  );
  counts.descriptors = await insertRows(
    "descriptors",
    ["element_id", "name", "category"],
    [...descriptors].map(([id, d]) => [id, d.name, d.category])
  );
  counts.occupation_descriptors = await insertRows(
    "occupation_descriptors",
    ["onet_soc_code", "element_id", "importance", "level"],
    [...edges.values()].map((e) => [e.code, e.element, e.importance, e.level])
  );
  counts.related_occupations = await insertRows(
    "related_occupations",
    ["onet_soc_code", "related_code", "tier", "rank"],
    related.map((r) => [r[CODE], r["Related O*NET-SOC Code"], r["Relatedness Tier"], Number(r.Index)])
  );
  counts.alternate_titles = await insertRows(
    "alternate_titles",
    ["onet_soc_code", "title", "short_title"],
    titles.map((r) => [r[CODE], r["Job Title"], r["Short Title"] === "n/a" ? null : r["Short Title"]])
  );
  counts.tasks = await insertRows(
    "tasks",
    ["task_id", "onet_soc_code", "task", "task_type"],
    tasks.map((r) => [Number(r["Task ID"]), r[CODE], r.Task, r["Task Type"] === "n/a" ? null : r["Task Type"]])
  );
  counts.education = await insertRows(
    "education",
    ["onet_soc_code", "category", "category_label", "percent"],
    education.map((r) => [r[CODE], Number(r.Category), eduLabels[r.Category] ?? `Category ${r.Category}`, num(r["Data Value"])])
  );

  await client.query(
    `insert into public.data_sources (source, version, loaded_at, attribution) values ($1, $2, now(), $3)
     on conflict (source) do update set version = excluded.version, loaded_at = excluded.loaded_at, attribution = excluded.attribution`,
    ["O*NET", ONET_VERSION, ATTRIBUTION]
  );
  await client.query("commit");

  // 3. Verify: rows in the database match rows read from the files
  console.log("\nTable                    loaded   in database");
  let ok = true;
  for (const [table, expected] of Object.entries(counts)) {
    const { rows } = await client.query(`select count(*)::int as n from public.${table}`);
    const match = rows[0].n === expected;
    ok &&= match;
    console.log(`${table.padEnd(24)} ${String(expected).padStart(7)} ${String(rows[0].n).padStart(12)} ${match ? "OK" : "MISMATCH"}`);
  }
  console.log(`\nSkipped ${suppressed} values that O*NET marks "Recommend Suppress".`);
  console.log(ok ? "Load complete: all counts match." : "Load finished with count mismatches. Check the table above.");
  process.exitCode = ok ? 0 : 1;
} catch (err) {
  await client.query("rollback").catch(() => {});
  // Show the database's message only: never the connection string.
  console.error(`Load failed and was rolled back: ${err.message}`);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
