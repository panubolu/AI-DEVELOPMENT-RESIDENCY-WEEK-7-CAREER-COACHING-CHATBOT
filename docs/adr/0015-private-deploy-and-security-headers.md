# ADR-0015 · A private Vercel site, security headers, and "keeping" careers

**Date:** December 4, 2026 · **Status:** Accepted · **Decided by:** Preeti (backlog G1)

## Context

The first user test needs a real link. Testers must be the only ones who can open it, and the security headers and rate limit must be in place before they do. Vercel's Hobby plan offers **Vercel Authentication** (sign-in with a Vercel account) and **one shareable link in total**; Password Protection and Trusted IPs are not available on Hobby.

## Decisions

| Question | Options | Preeti's choice |
|---|---|---|
| Who can open the site | Lock every address ("All Deployments") and give testers the one shareable link; or lock previews only ("Standard Protection", the default, which leaves the main address public) | **Lock every address + one share link**, turned off after each test |
| How strict the Content-Security-Policy is | Strict with inline scripts allowed, page stays pre-built; or nonces, every page built per request | **Strict, page stays static** |
| What "saving careers" means for the next UI work | Kept in this chat only; or also remembered in the browser | **This chat only.** Decision D-5 is unchanged: nothing is stored; Copy and Print are how users keep their plan |

## The headers (`lib/security-headers.ts`, applied in `next.config.ts`)

- **Content-Security-Policy:** everything from this site only (`default-src 'self'`), no outside origins at all, the chat may call only this site (`connect-src 'self'`), no plugins, no framing by other sites, `upgrade-insecure-requests`. Inline scripts and styles are allowed because Next.js and MUI add them; `'unsafe-eval'` only in development.
- **Strict-Transport-Security** (2 years), **X-Content-Type-Options: nosniff**, **X-Frame-Options: DENY**, **Referrer-Policy: strict-origin-when-cross-origin**, **Permissions-Policy** (no camera, microphone, location or ad topics). `X-Powered-By` is turned off.

## Consequences

- Allowing inline scripts is the remaining CSP weakness. It is acceptable here because the app never renders answer text as HTML (ADR-0014) and loads no third-party scripts. If either changes, revisit nonces or Next.js's experimental hash-based (SRI) CSP.
- Checked with a local production build: all headers present, the page and `/api/chat` work, no CSP errors in the console. Unit tests check the policy.
- Vercel's preview toolbar is blocked by the CSP (expected).
- The rate-limit check now opens the share link first, because the locked site answers 401 without its cookie ([vercel-rate-limit.md](../setup/vercel-rate-limit.md)).
- Setup steps are in [vercel-deploy.md](../setup/vercel-deploy.md). Preeti does them in her own account; any service-role variables the Supabase Marketplace integration adds to the Vercel project must be deleted.
