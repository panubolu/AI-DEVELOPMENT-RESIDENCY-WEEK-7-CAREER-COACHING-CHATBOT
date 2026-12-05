# ADR-0012 · Rate limiting with a Vercel Firewall rule (OD-2)

**Date:** December 4, 2026 · **Status:** Accepted · **Decided by:** Preeti (backlog B4)

## Context

There is no sign-in (D-2), so anyone can call `/api/chat`, and each call can cost a model answer. NFR-S6 asks for about 20 messages per visitor per hour, with a friendly message when the limit is reached. NFR-C1 keeps AI spending under $10 a month. The OpenRouter key already has a hard credit limit (ADR-0005), so spending can't run away, but without a rate limit one visitor could use up the whole budget and stop the app for everyone.

## Options

1. **Vercel Firewall rate-limit rule** on `/api/chat`
2. **Postgres counter** in Supabase: a table and one locked-down function, the app's first write path (ADR-0006 said this would need its own ADR)
3. **Upstash Redis** through `@upstash/ratelimit`: a new account, secret and dependency

What Vercel's docs say (read December 4, 2026; rate-limiting page updated August 28, 2026):
- "WAF Rate Limiting is available on all plans". Hobby gets **1 rate-limit rule per project**, counted by **IP** (or JA4 digest).
- Hobby uses a **fixed window from 10 seconds to 10 minutes**.
- 1,000,000 allowed requests are included.
- The action can be 429 Too Many Requests (the default), Log, Deny (403) or Challenge.
- Traffic stopped by the rule doesn't count toward CDN requests or data transfer.

## Decision

**Option 1.** One rule, set in the Vercel dashboard (steps in [docs/setup/vercel-rate-limit.md](../setup/vercel-rate-limit.md)):

| Setting | Value |
|---|---|
| If | Request Path equals `/api/chat` |
| Counting key | IP |
| Window | 10 minutes (the longest on Hobby), fixed |
| Limit | 10 requests |
| Then | Too Many Requests (429) |

- **10 per 10 minutes** is the nearest Hobby can get to "about 20 an hour" without stopping a normal conversation. A guided conversation sends one request per tap, so a strict 20 an hour would cut people off. At most this allows 60 requests an hour from one IP. At about $0.001 for the most expensive answer (a plan), that's about $0.06 an hour per visitor at worst.
- The 429 comes from Vercel before our code runs, so the friendly message comes from the chat screen. `lib/client/chat-errors.ts` turns a 429 into "You've sent a lot of messages in a short time. Please wait about 10 minutes, then try again."

## Consequences

- No new code path on the server, no new secret, no new package, and the database stays read-only (ADR-0006 unchanged).
- The rule can't be tested locally (`npm run dev` has no firewall). It's checked after deployment (G1) by sending 11 requests in a row and expecting the 11th to get 429 (steps in the setup guide).
- Everyone behind one shared IP (a library, an office) shares one allowance. Vercel counts per region, so traffic from several regions could slightly exceed the limit. Both are acceptable for this app; the OpenRouter credit limit stays the backstop.
- It's a setting, not code: if the Vercel project is ever recreated, the rule must be added again. The setup guide and the README deploy steps (G4) say so.
- Hobby's one rate-limit rule is used up. Another limit would need a Pro plan.
