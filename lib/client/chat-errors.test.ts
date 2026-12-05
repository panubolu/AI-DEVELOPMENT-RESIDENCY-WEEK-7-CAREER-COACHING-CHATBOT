import { test } from "node:test";
import assert from "node:assert/strict";
import { chatErrorMessage, RATE_LIMIT_MESSAGE } from "./chat-errors.ts";

test("rate limit (Vercel Firewall 429): friendly message, whatever the body (NFR-S6)", () => {
  assert.equal(chatErrorMessage(429), RATE_LIMIT_MESSAGE);
  assert.equal(chatErrorMessage(429, { error: "Too Many Requests" }), RATE_LIMIT_MESSAGE);
  assert.match(RATE_LIMIT_MESSAGE, /wait about 10 minutes/);
});

test("our own 400 messages are shown; anything odd is not", () => {
  assert.equal(chatErrorMessage(400, { error: "Choose 1 to 3 careers." }), "Choose 1 to 3 careers.");
  assert.equal(chatErrorMessage(400, { error: "<script>alert(1)</script>" }), "Something went wrong. Please try again.");
  assert.equal(chatErrorMessage(400, { error: "x".repeat(201) }), "Something went wrong. Please try again.");
  assert.equal(chatErrorMessage(400, "not json"), "Something went wrong. Please try again.");
  assert.equal(chatErrorMessage(400), "Something went wrong. Please try again.");
});

test("other statuses get fixed plain messages", () => {
  assert.match(chatErrorMessage(413), /too long/);
  assert.match(chatErrorMessage(403), /own website/);
  assert.match(chatErrorMessage(502), /isn't available right now/);
  assert.equal(chatErrorMessage(404), "Something went wrong. Please try again.");
});
