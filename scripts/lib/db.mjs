// Shared helpers for the one-time load scripts (run from YOUR computer only, ADR-0006).
// Reads DATABASE_URL (and optional DATABASE_CA_CERT) from .env.local. Never prints them.

import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

export const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

export function loadEnv() {
  const envFile = join(repoRoot, ".env.local");
  if (existsSync(envFile)) process.loadEnvFile(envFile);
}

export function requireDatabaseUrl() {
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is not set. Add it to .env.local at the repo root (see scripts/README.md).");
    process.exit(1);
  }
}

export function createClient() {
  const caPath = process.env.DATABASE_CA_CERT;
  const ssl = caPath ? { ca: readFileSync(caPath, "utf8"), rejectUnauthorized: true } : { rejectUnauthorized: false };
  if (!caPath) {
    console.warn("Note: DATABASE_CA_CERT not set. The connection is encrypted, but the server certificate is not verified.");
  }
  return new pg.Client({ connectionString: process.env.DATABASE_URL, ssl });
}

// Apply every SQL migration in order. Each one is written to be safe to run again.
export async function applyMigrations(client) {
  const migrationsDir = join(repoRoot, "supabase", "migrations");
  for (const file of readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort()) {
    await client.query(readFileSync(join(migrationsDir, file), "utf8"));
    console.log(`Applied migration ${file}`);
  }
}

// Parameterized multi-row insert in batches (no values are ever joined into SQL text).
// Table and column names come from the script itself, never from data.
export async function insertRows(client, table, columns, rows, batchSize = 1000) {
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

// Compare loaded counts with what is in the database. Returns true when all match.
export async function verifyCounts(client, counts) {
  console.log("\nTable                    loaded   in database");
  let ok = true;
  for (const [table, expected] of Object.entries(counts)) {
    const { rows } = await client.query(`select count(*)::int as n from public.${table}`);
    const match = rows[0].n === expected;
    ok &&= match;
    console.log(`${table.padEnd(24)} ${String(expected).padStart(7)} ${String(rows[0].n).padStart(12)} ${match ? "OK" : "MISMATCH"}`);
  }
  return ok;
}

export async function upsertSource(client, source, version, attribution) {
  await client.query(
    `insert into public.data_sources (source, version, loaded_at, attribution) values ($1, $2, now(), $3)
     on conflict (source) do update set version = excluded.version, loaded_at = excluded.loaded_at, attribution = excluded.attribution`,
    [source, version, attribution]
  );
}
