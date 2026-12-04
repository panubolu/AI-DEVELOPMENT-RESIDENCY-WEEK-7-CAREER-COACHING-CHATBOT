# ADR-0001 · Stack: Next.js and Material UI on Vercel, Postgres on Supabase

**Date:** December 3, 2026 · **Status:** Accepted · **Decided by:** Preeti

## Context

The homework requires hosting on Vercel and Supabase, a service layer that keeps the AI key server-side, and a clear separation between UI, service and data. The Week 4 lecture uses Next.js and Material UI in a three-tier architecture.

## Options

1. Next.js and Material UI on Vercel, with Postgres on Supabase
2. Next.js and Tailwind/shadcn on Vercel, with Postgres on Supabase

## Decision

**Option 1.**
- Next.js (App Router, TypeScript) provides the pages and the server-side API routes (the service layer) in one Vercel project.
- Material UI provides accessible buttons, chips, accordions and dialogs.
- Supabase Postgres holds the O*NET and BLS knowledge base.

The code is split into layers:
- `app/` and `components/`: presentation
- `lib/service/`: transaction scripts, prompts and the AI client
- `lib/data/`: database queries
- `scripts/`: data loading

## Consequences

- One deployment for the UI and the service layer, and the API key never leaves the server.
- Material UI components need checking for contrast and focus, but they start accessible.
- Material UI adds weight to the JavaScript bundle. Import only the components used, and check Core Web Vitals (NFR-F3).
