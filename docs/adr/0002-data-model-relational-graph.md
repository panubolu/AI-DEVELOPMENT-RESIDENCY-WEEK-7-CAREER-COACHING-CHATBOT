# ADR-0002 · Data model: relational tables plus graph edges in Postgres

**Date:** December 3, 2026 · **Status:** Accepted · **Decided by:** Preeti

## Context

The homework asks: "SQL? JSON? CSV? What is enterprise ready?" O*NET is graph-shaped: occupations are linked to skills, knowledge, interests and work context (each with importance and level scores) and to related occupations. The use cases need filtering (Job Zone, pay), matching across careers (shared skills) and keyword search.

## Options

1. **Normalized relational tables with graph edges.** Occupations and descriptors are nodes; link tables with scores are edges.
2. **One JSON document per career.**
3. **Both:** tables as the source of truth, plus a generated "career profile" view.

## Decision

**Option 1.** O*NET's official tab-delimited text files and the BLS tables are loaded by a one-time script into normalized Postgres tables, with:
- primary keys and foreign keys (`onet_soc_code`, `element_id`)
- full-text search indexes on titles and tasks
- B-tree indexes on codes and Job Zone

Edges are `occupation_descriptors` (with importance and level) and `related_occupations`. A `data_sources` table records the version and load date for attribution. The schema is created with SQL migrations kept in the repo.

## Consequences

- **Enterprise ready:** constraints keep the data consistent, SQL can filter and join, and the data is easy to refresh when O*NET or BLS release updates.
- "Shared skills between two careers" is a simple join on the edge table.
- The service layer has to assemble a career's records for the prompt. If that gets repetitive, a read-only "career profile" view can be added later (option 3) without changing the tables.
- BLS wages join on the 6-digit SOC code (the O*NET-SOC code without its `.xx` suffix). Some occupations will have no wage row.
