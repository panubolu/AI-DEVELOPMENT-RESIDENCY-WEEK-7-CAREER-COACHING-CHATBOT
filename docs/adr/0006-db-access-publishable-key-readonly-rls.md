# ADR-0006 · Database access: publishable key with read-only RLS

**Date:** December 3, 2026 · **Status:** Accepted · **Decided by:** Preeti

## Context

The app only reads public career data, and it has no users or accounts. A powerful secret key in the app is a risk: if it leaked, anyone could change or delete the knowledge base.

## Options

1. **Publishable key with read-only RLS.** Every table has RLS on with a SELECT-only policy and no write policies.
2. **Server secret (service_role) key.** It bypasses RLS.

## Decision

**Option 1.**
- The service layer reads Supabase with the publishable key, kept in a server-only environment variable even though it isn't secret, because the browser doesn't need it.
- Every table has RLS enabled with a SELECT-only policy.
- No INSERT, UPDATE or DELETE is possible through the API.
- The one-time load script runs from Preeti's own computer with her own credentials, and those credentials are never stored in Vercel or the repo.

## Consequences

- No secret database key exists in the deployed app, so a leaked key could only read public data.
- Each new table needs RLS and a SELECT policy in its migration. Supabase's Security Advisor checks this.
- If the rate limit (OD-2) needs a counter in Postgres, it needs a narrow write path, decided in its own ADR.
