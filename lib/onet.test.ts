// UC-7 / C3: every career's O*NET OnLine link, on the cards and in the source list.
import assert from "node:assert/strict";
import { test } from "node:test";
import { onetUrl } from "./onet.ts";
import { onetSource } from "./service/sources.ts";

test("O*NET link: only a valid O*NET-SOC code makes an address", () => {
  assert.equal(onetUrl("29-1141.00"), "https://www.onetonline.org/link/summary/29-1141.00");
  for (const bad of ["", "29-1141", "29-1141.00/../x", "javascript:alert(1)", "29-1141.00?x=1"]) assert.equal(onetUrl(bad), null, bad);
});

test("O*NET source: title, code and the same link the card uses", () => {
  assert.deepEqual(onetSource("Registered Nurses", "29-1141.00"), {
    publisher: "O*NET 31.0",
    label: "Registered Nurses (29-1141.00)",
    url: "https://www.onetonline.org/link/summary/29-1141.00",
  });
});
