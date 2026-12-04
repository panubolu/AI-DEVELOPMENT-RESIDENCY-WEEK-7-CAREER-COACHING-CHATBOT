# ADR-0007 · Service layer pattern: Transaction Script

**Date:** December 3, 2026 · **Status:** Accepted · **Decided by:** Preeti

## Context

The Week 4 lecture offers three domain-logic patterns: Transaction Script, Table Module and Domain Model. This app is read-only and its logic is simple: find records, build a prompt, call the model, check citations.

## Options

1. Transaction Script
2. Domain Model

## Decision

**Transaction Script.** There is one function per request type:
- `exploreCareer`
- `findCareersThatFit`
- `useMyExperience`
- `buildPlan`
- `routeTypedQuestion`

Each function calls data-layer query functions (`lib/data/`), builds the prompt (`lib/service/prompts/`), calls the gateway, and runs the shared citation check.

## Consequences

- Each journey can be read top to bottom and tested on its own.
- Shared steps (citation check, refusal, next-step buttons) live in small helper functions so they aren't copied into each script.
- If the logic grows, for example scoring plans or saving user profiles, moving to a Domain Model can be decided in a new ADR.
