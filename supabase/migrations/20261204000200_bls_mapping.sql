-- BLS pay and outlook: labels and the O*NET -> BLS link (backlog A2, decision OD-3).
--
-- OD-3 choices (Preeti, Dec 4, 2026):
--   * Pay: BLS OEWS national median yearly pay, 10th-90th percentile range, median hourly pay.
--   * Outlook: BLS Employment Projections % change and average yearly openings.
--   * When BLS only reports a wider group, show it WITH a label (bls_title + match).
--
-- Several O*NET careers share one 6-digit SOC code, and some codes are only
-- published by BLS at the "broad" group level. occupation_bls records, for every
-- O*NET career, which BLS row to use and whether it is an exact or a wider-group match.
-- No row (or a null code) means "not in data".
--
-- Safe to run more than once.

alter table public.wages_bls   add column if not exists bls_title text;
alter table public.wages_bls   add column if not exists bls_level text check (bls_level in ('detailed', 'broad'));
alter table public.outlook_bls add column if not exists bls_title text;

create table if not exists public.occupation_bls (
  onet_soc_code text primary key references public.occupations (onet_soc_code) on delete cascade,
  wage_code     text references public.wages_bls (soc_code),
  wage_match    text check (wage_match in ('exact', 'wider_group')),
  outlook_code  text references public.outlook_bls (soc_code),
  outlook_match text check (outlook_match in ('exact', 'wider_group')),
  check ((wage_code is null) = (wage_match is null)),
  check ((outlook_code is null) = (outlook_match is null))
);

create index if not exists occupation_bls_wage_idx    on public.occupation_bls (wage_code);
create index if not exists occupation_bls_outlook_idx on public.occupation_bls (outlook_code);
-- For the stretch filter by pay (S-1)
create index if not exists wages_bls_median_idx       on public.wages_bls (median_annual);

-- Read-only for the app, same as every other knowledge-base table (ADR-0006).
alter table public.occupation_bls enable row level security;
drop policy if exists "public read" on public.occupation_bls;
create policy "public read" on public.occupation_bls for select to anon, authenticated using (true);
revoke insert, update, delete, truncate, references, trigger on public.occupation_bls from anon, authenticated;
grant select on public.occupation_bls to anon, authenticated;
