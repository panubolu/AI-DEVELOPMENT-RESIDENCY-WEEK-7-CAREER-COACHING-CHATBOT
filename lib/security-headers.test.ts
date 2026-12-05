import assert from "node:assert/strict";
import { test } from "node:test";
import { contentSecurityPolicy, securityHeaders } from "./security-headers.ts";

const directive = (csp: string, name: string) => csp.split("; ").find((d) => d.startsWith(`${name} `));

test("production CSP allows only this site, no eval, no framing, no plugins", () => {
  const csp = contentSecurityPolicy(false);
  assert.equal(directive(csp, "default-src"), "default-src 'self'");
  assert.equal(directive(csp, "script-src"), "script-src 'self' 'unsafe-inline'");
  assert.equal(directive(csp, "connect-src"), "connect-src 'self'");
  assert.equal(directive(csp, "frame-ancestors"), "frame-ancestors 'none'");
  assert.equal(directive(csp, "object-src"), "object-src 'none'");
  assert.ok(csp.includes("upgrade-insecure-requests"));
  assert.ok(!csp.includes("unsafe-eval"));
  assert.ok(!/https?:\/\//.test(csp), "no outside origins are allowed");
});

test("development adds only what fast refresh needs", () => {
  const csp = contentSecurityPolicy(true);
  assert.ok(csp.includes("'unsafe-eval'"));
  assert.ok(csp.includes("connect-src 'self' ws: wss:"));
  assert.ok(!csp.includes("upgrade-insecure-requests"));
});

test("every response gets the full set of security headers", () => {
  const keys = securityHeaders(false).map((h) => h.key);
  assert.deepEqual(keys, [
    "Content-Security-Policy",
    "Strict-Transport-Security",
    "X-Content-Type-Options",
    "X-Frame-Options",
    "Referrer-Policy",
    "Permissions-Policy",
  ]);
});
