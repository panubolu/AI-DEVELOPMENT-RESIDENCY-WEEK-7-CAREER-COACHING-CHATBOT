// Unit tests for retrieval input checks. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  InvalidInputError,
  cleanCode,
  cleanInterests,
  cleanJobZones,
  cleanLimit,
  cleanMinPay,
  cleanQuery,
  cleanWorkContext,
} from "./validate.ts";

const rejects = (fn: () => unknown) => assert.throws(fn, InvalidInputError);

test("cleanQuery trims, collapses spaces and removes control characters", () => {
  assert.equal(cleanQuery("  bank\u0000  teller\n"), "bank teller");
});

test("cleanQuery rejects empty, too long and non-text input", () => {
  rejects(() => cleanQuery("   "));
  rejects(() => cleanQuery("x".repeat(201)));
  rejects(() => cleanQuery(42));
  assert.equal(cleanQuery("x".repeat(200)).length, 200);
});

test("cleanQuery keeps SQL-looking text as plain text (the database treats it as data)", () => {
  assert.equal(cleanQuery("'); drop table public.tasks; --"), "'); drop table public.tasks; --");
});

test("cleanCode accepts O*NET-SOC codes only", () => {
  assert.equal(cleanCode("29-1141.00"), "29-1141.00");
  rejects(() => cleanCode("29-1141"));
  rejects(() => cleanCode("29-1141.00; select 1"));
  rejects(() => cleanCode(null));
});

test("cleanInterests allows 1 to 3 known RIASEC names, de-duplicated", () => {
  assert.deepEqual(cleanInterests(["Social", "Social", "Artistic"]), ["Social", "Artistic"]);
  rejects(() => cleanInterests([]));
  rejects(() => cleanInterests(["Realistic", "Social", "Artistic", "Conventional"]));
  rejects(() => cleanInterests(["Adventurous"]));
  rejects(() => cleanInterests("Social"));
});

test("cleanJobZones allows whole numbers 1 to 5 or nothing", () => {
  assert.equal(cleanJobZones(undefined), null);
  assert.deepEqual(cleanJobZones([2, 3, 3]), [2, 3]);
  rejects(() => cleanJobZones([0]));
  rejects(() => cleanJobZones([2.5]));
  rejects(() => cleanJobZones([]));
});

test("cleanWorkContext allows O*NET work context ids only", () => {
  assert.deepEqual(cleanWorkContext(["4.C.2.a.1.c"]), ["4.C.2.a.1.c"]);
  assert.equal(cleanWorkContext(null), null);
  rejects(() => cleanWorkContext(["2.A.1.a"]));
  rejects(() => cleanWorkContext(["4.C.2.a.1.c' or 1=1"]));
});

test("cleanMinPay and cleanLimit enforce ranges", () => {
  assert.equal(cleanMinPay(50000.4), 50000);
  assert.equal(cleanMinPay(undefined), null);
  rejects(() => cleanMinPay(-1));
  rejects(() => cleanMinPay("50000"));
  assert.equal(cleanLimit(undefined, 5, 20), 5);
  assert.equal(cleanLimit(20, 5, 20), 20);
  rejects(() => cleanLimit(21, 5, 20));
  rejects(() => cleanLimit(1.5, 5, 20));
});
