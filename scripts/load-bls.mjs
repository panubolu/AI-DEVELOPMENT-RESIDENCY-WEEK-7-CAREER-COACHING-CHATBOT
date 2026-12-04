// One-time loader: BLS pay (OEWS) and outlook (Employment Projections) into Supabase,
// plus the link from every O*NET career to its BLS row (backlog A2, decision OD-3).
//
// Run from YOUR computer only (ADR-0006), from the repo root, AFTER load-onet.mjs:
//   node scripts/load-bls.mjs "data\raw\bls" [--dry-run]
//
// The folder must contain (downloaded by hand from bls.gov; see scripts/README.md):
//   national_M2025_dl.xlsx   OEWS national estimates (inside oesm25nat.zip)
//   occupation.xlsx          Employment Projections, Table 1.2
//
// BLS data are in the public domain. Source is credited in the app and README.

import { readdirSync, statSync, existsSync } from "node:fs";
import { join, basename } from "node:path";
import ExcelJS from "exceljs";
import { repoRoot, loadEnv, requireDatabaseUrl, createClient, applyMigrations, insertRows, verifyCounts, upsertSource } from "./lib/db.mjs";

loadEnv();

const blsDir = process.argv[2];
const DRY_RUN = process.argv.includes("--dry-run");
if (!blsDir || !existsSync(blsDir)) {
  console.error('Usage: node scripts/load-bls.mjs "<folder with the BLS files>" [--dry-run]');
  process.exit(1);
}
if (!DRY_RUN) requireDatabaseUrl();

// ---------------------------------------------------------------- find files
function findFile(dir, test) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      const found = findFile(full, test);
      if (found) return found;
    } else if (test(name)) return full;
  }
  return null;
}
const oewsFile = findFile(blsDir, (n) => /^national_M\d{4}_dl\.xlsx$/i.test(n));
const epFile = findFile(blsDir, (n) => n.toLowerCase() === "occupation.xlsx");
if (!oewsFile || !epFile) {
  console.error(`Missing file(s): ${!oewsFile ? "national_M####_dl.xlsx (OEWS) " : ""}${!epFile ? "occupation.xlsx (Projections)" : ""}`);
  process.exit(1);
}
const OEWS_YEAR = Number(basename(oewsFile).match(/M(\d{4})/i)[1]);

// ---------------------------------------------------------------- read helpers
const cellValue = (c) => {
  if (!c || typeof c !== "object") return c;
  if (Array.isArray(c.richText)) return c.richText.map((r) => r.text).join(""); // formatted text
  return c.result ?? c.text ?? null; // formula result or hyperlink text
};
// BLS uses "*" (not available), "#" (top-coded) and "—" (no data). Treat all as unknown.
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const SOC = /^\d{2}-\d{4}$/;
const wider = (soc) => soc.slice(0, 6) + "0"; // BLS "broad" group code, e.g. 15-2051 -> 15-2050

async function readSheet(file, pick) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  return pick(wb);
}

// ---------------------------------------------------------------- OEWS (pay)
const oewsSheet = await readSheet(oewsFile, (wb) => wb.worksheets[0]);
const oewsHeader = oewsSheet.getRow(1).values.map(cellValue);
const col = (name) => {
  const i = oewsHeader.indexOf(name);
  if (i < 0) throw new Error(`OEWS file has no column ${name}`);
  return i;
};
const C = Object.fromEntries(
  ["OCC_CODE", "OCC_TITLE", "O_GROUP", "A_PCT10", "A_PCT25", "A_MEDIAN", "A_PCT75", "A_PCT90", "H_MEDIAN"].map((h) => [h, col(h)])
);
const wages = new Map(); // soc -> row
oewsSheet.eachRow((row, i) => {
  if (i === 1) return;
  const v = row.values.map(cellValue);
  const code = String(v[C.OCC_CODE] ?? "").trim();
  const level = v[C.O_GROUP];
  if (!SOC.test(code) || (level !== "detailed" && level !== "broad")) return;
  wages.set(code, {
    code,
    title: String(v[C.OCC_TITLE]).trim(),
    level,
    pct10: num(v[C.A_PCT10]),
    pct25: num(v[C.A_PCT25]),
    median: num(v[C.A_MEDIAN]),
    pct75: num(v[C.A_PCT75]),
    pct90: num(v[C.A_PCT90]),
    hourly: num(v[C.H_MEDIAN]),
  });
});

// ---------------------------------------------------------------- Projections (outlook)
const epSheet = await readSheet(epFile, (wb) => wb.getWorksheet("Table 1.2"));
if (!epSheet) throw new Error('Projections file has no sheet "Table 1.2"');
const epTitle = String(cellValue(epSheet.getRow(1).values[1]) ?? "");
const period = (epTitle.match(/(\d{4})[–-](\d{2,4})/) || [])[0]?.replace("-", "–") ?? "unknown";
const epHeader = epSheet.getRow(2).values.map(cellValue);
const epCol = (pattern) => {
  const i = epHeader.findIndex((h) => typeof h === "string" && pattern.test(h));
  if (i < 0) throw new Error(`Projections file has no column matching ${pattern}`);
  return i;
};
const E = {
  title: epCol(/National Employment Matrix title$/),
  code: epCol(/National Employment Matrix code$/),
  pct: epCol(/^Employment change, percent/),
  openings: epCol(/^Occupational openings/),
};
const outlook = new Map();
epSheet.eachRow((row, i) => {
  if (i <= 2) return;
  const v = row.values.map(cellValue);
  const code = String(v[E.code] ?? "").trim();
  if (!SOC.test(code)) return;
  const openingsThousands = num(v[E.openings]);
  outlook.set(code, {
    code,
    title: String(v[E.title]).trim(),
    pct: num(v[E.pct]),
    // Table 1.2 reports openings in thousands
    openings: openingsThousands === null ? null : Math.round(openingsThousands * 1000),
  });
});

// ---------------------------------------------------------------- O*NET -> BLS links
// Read O*NET codes from the database in a real run; from the O*NET files in a dry run.
async function onetCodes(client) {
  if (client) return (await client.query("select onet_soc_code from public.occupations")).rows.map((r) => r.onet_soc_code);
  const { readFileSync } = await import("node:fs");
  const file = join(repoRoot, "data", "raw", "db_31_0_text", "Occupation Data.txt");
  return readFileSync(file, "utf8").split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split("\t")[0]);
}

function link(codes) {
  const rows = [];
  const usedWages = new Set();
  const usedOutlook = new Set();
  const stats = { careers: codes.length, pay_exact: 0, pay_wider_group: 0, pay_not_in_data: 0, outlook_exact: 0, outlook_wider_group: 0, outlook_not_in_data: 0 };
  for (const onet of codes) {
    const soc = onet.slice(0, 7);
    let wageCode = null, wageMatch = null, outCode = null, outMatch = null;
    if (wages.has(soc)) [wageCode, wageMatch] = [soc, "exact"];
    else if (wages.has(wider(soc))) [wageCode, wageMatch] = [wider(soc), "wider_group"];
    if (outlook.has(soc)) [outCode, outMatch] = [soc, "exact"];
    else if (outlook.has(wider(soc))) [outCode, outMatch] = [wider(soc), "wider_group"];
    stats[wageMatch ? `pay_${wageMatch}` : "pay_not_in_data"]++;
    stats[outMatch ? `outlook_${outMatch}` : "outlook_not_in_data"]++;
    if (wageCode) usedWages.add(wageCode);
    if (outCode) usedOutlook.add(outCode);
    rows.push([onet, wageCode, wageMatch, outCode, outMatch]);
  }
  return { rows, usedWages, usedOutlook, stats };
}

if (DRY_RUN) {
  const { usedWages, usedOutlook, stats } = link(await onetCodes(null));
  console.log(`Dry run: files read, nothing sent to the database. OEWS May ${OEWS_YEAR}; Projections ${period}.`);
  console.table({ wages_bls: usedWages.size, outlook_bls: usedOutlook.size, ...stats });
  process.exit(0);
}

// ---------------------------------------------------------------- database
const client = createClient();
const counts = {};
let stats;
try {
  await client.connect();
  await applyMigrations(client);

  await client.query("begin");
  await client.query("truncate public.occupation_bls, public.wages_bls, public.outlook_bls");

  const linked = link(await onetCodes(client));
  stats = linked.stats;
  // Store only the BLS rows that some O*NET career uses.
  counts.wages_bls = await insertRows(
    client,
    "wages_bls",
    ["soc_code", "bls_title", "bls_level", "median_annual", "pct10_annual", "pct25_annual", "pct75_annual", "pct90_annual", "median_hourly", "data_year"],
    [...linked.usedWages].map((c) => wages.get(c)).map((w) => [w.code, w.title, w.level, w.median, w.pct10, w.pct25, w.pct75, w.pct90, w.hourly, OEWS_YEAR])
  );
  counts.outlook_bls = await insertRows(
    client,
    "outlook_bls",
    ["soc_code", "bls_title", "pct_change", "annual_openings", "period"],
    [...linked.usedOutlook].map((c) => outlook.get(c)).map((o) => [o.code, o.title, o.pct, o.openings, period])
  );
  counts.occupation_bls = await insertRows(
    client,
    "occupation_bls",
    ["onet_soc_code", "wage_code", "wage_match", "outlook_code", "outlook_match"],
    linked.rows
  );

  await upsertSource(
    client,
    "BLS OEWS",
    `May ${OEWS_YEAR} national estimates`,
    `Pay: U.S. Bureau of Labor Statistics, Occupational Employment and Wage Statistics, May ${OEWS_YEAR} (public domain).`
  );
  await upsertSource(
    client,
    "BLS Employment Projections",
    period,
    `Outlook: U.S. Bureau of Labor Statistics, Employment Projections ${period} (public domain).`
  );
  await client.query("commit");

  const ok = await verifyCounts(client, counts);
  console.log("\nHow O*NET careers link to BLS:");
  console.table(stats);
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
