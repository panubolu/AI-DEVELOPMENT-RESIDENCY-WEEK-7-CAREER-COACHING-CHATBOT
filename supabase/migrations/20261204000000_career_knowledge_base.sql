-- Career knowledge base: O*NET 31.0 (+ BLS tables, filled later), stored as
-- relational tables with graph edges (ADR-0002), searchable by keyword (ADR-0003),
-- and READ-ONLY for the app through Row Level Security (ADR-0006).
--
-- Safe to run more than once: tables use IF NOT EXISTS and policies are re-created.

-- ---------------------------------------------------------------- nodes
create table if not exists public.job_zones (
  job_zone      smallint primary key,
  name          text not null,
  experience    text,
  education     text,
  job_training  text,
  examples      text
);

create table if not exists public.occupations (
  onet_soc_code text primary key check (onet_soc_code ~ '^\d{2}-\d{4}\.\d{2}$'),
  soc_code      text generated always as (left(onet_soc_code, 7)) stored,
  title         text not null,
  description   text not null,
  job_zone      smallint references public.job_zones (job_zone),
  search        tsvector generated always as (
                  setweight(to_tsvector('english', title), 'A') ||
                  setweight(to_tsvector('english', description), 'C')
                ) stored
);

create table if not exists public.descriptors (
  element_id text primary key,
  name       text not null,
  category   text not null check (category in (
               'essential_skill', 'transferable_skill', 'knowledge', 'ability',
               'work_activity', 'interest', 'work_context'))
);

-- ---------------------------------------------------------------- edges and details
create table if not exists public.occupation_descriptors (
  onet_soc_code text not null references public.occupations (onet_soc_code) on delete cascade,
  element_id    text not null references public.descriptors (element_id) on delete cascade,
  -- importance: IM scale (1-5); for interests the OI scale (1-7); for work context the CX scale (1-5)
  importance    numeric(5, 2),
  -- level: LV scale (0-7), where O*NET provides one
  level         numeric(5, 2),
  primary key (onet_soc_code, element_id)
);

create table if not exists public.related_occupations (
  onet_soc_code text not null references public.occupations (onet_soc_code) on delete cascade,
  related_code  text not null references public.occupations (onet_soc_code) on delete cascade,
  tier          text not null,
  rank          smallint not null,
  primary key (onet_soc_code, related_code)
);

create table if not exists public.alternate_titles (
  id            bigint generated always as identity primary key,
  onet_soc_code text not null references public.occupations (onet_soc_code) on delete cascade,
  title         text not null,
  short_title   text,
  search        tsvector generated always as (to_tsvector('english', title)) stored
);

create table if not exists public.tasks (
  task_id       integer primary key,
  onet_soc_code text not null references public.occupations (onet_soc_code) on delete cascade,
  task          text not null,
  task_type     text,
  search        tsvector generated always as (to_tsvector('english', task)) stored
);

create table if not exists public.education (
  onet_soc_code  text not null references public.occupations (onet_soc_code) on delete cascade,
  category       smallint not null,
  category_label text not null,
  percent        numeric(5, 2) not null,
  primary key (onet_soc_code, category)
);

-- BLS pay and outlook (decision D-1). Filled by a later load script (backlog A2).
create table if not exists public.wages_bls (
  soc_code     text primary key check (soc_code ~ '^\d{2}-\d{4}$'),
  median_annual numeric(10, 0),
  pct10_annual  numeric(10, 0),
  pct25_annual  numeric(10, 0),
  pct75_annual  numeric(10, 0),
  pct90_annual  numeric(10, 0),
  median_hourly numeric(7, 2),
  data_year     smallint not null
);

create table if not exists public.outlook_bls (
  soc_code        text primary key check (soc_code ~ '^\d{2}-\d{4}$'),
  pct_change      numeric(6, 1),
  annual_openings numeric(10, 0),
  period          text not null
);

create table if not exists public.data_sources (
  source      text primary key,
  version     text not null,
  loaded_at   timestamptz not null default now(),
  attribution text not null
);

-- ---------------------------------------------------------------- indexes
create index if not exists occupations_search_idx      on public.occupations using gin (search);
create index if not exists occupations_job_zone_idx    on public.occupations (job_zone);
create index if not exists occupations_soc_code_idx    on public.occupations (soc_code);
create index if not exists alternate_titles_search_idx on public.alternate_titles using gin (search);
create index if not exists alternate_titles_code_idx   on public.alternate_titles (onet_soc_code);
create index if not exists tasks_search_idx            on public.tasks using gin (search);
create index if not exists tasks_code_idx              on public.tasks (onet_soc_code);
create index if not exists occ_desc_element_idx        on public.occupation_descriptors (element_id, importance desc);
create index if not exists related_related_code_idx    on public.related_occupations (related_code);

-- ---------------------------------------------------------------- read-only access (ADR-0006)
-- Every table: RLS on, a SELECT-only policy, and no write privileges for the API roles.
do $$
declare
  t text;
begin
  foreach t in array array[
    'job_zones', 'occupations', 'descriptors', 'occupation_descriptors',
    'related_occupations', 'alternate_titles', 'tasks', 'education',
    'wages_bls', 'outlook_bls', 'data_sources'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "public read" on public.%I', t);
    execute format('create policy "public read" on public.%I for select to anon, authenticated using (true)', t);
    execute format('revoke insert, update, delete, truncate, references, trigger on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to anon, authenticated', t);
  end loop;
end $$;
