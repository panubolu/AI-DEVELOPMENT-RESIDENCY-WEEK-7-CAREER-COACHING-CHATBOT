-- Typo-tolerant job search and a singular/plural ranking fix (ADR-0021). Safe to run again.
-- Approved by Preeti on December 8, 2026.
--
-- 1. pg_trgm (Supabase's built-in fuzzy-matching extension), in the "extensions" schema so
--    the Security Advisor stays clean.
-- 2. suggest_title(q): when the normal search finds nothing ("electricain"), the closest
--    O*NET title or alternate title by spelling ("Electrician"), or null. The app then runs
--    the normal search on that word and ASKS "Did you mean ...?" (never answers silently).
-- 3. search_occupations: an exact title bonus now also counts the plural, so "phlebotomist"
--    ranks "Phlebotomists" above "Healthcare Support Workers, All Other" (whose alternate
--    title is the singular "Phlebotomist").

create extension if not exists pg_trgm with schema extensions;

-- Trigram indexes so the spelling search stays fast (it scans ~55,000 titles otherwise).
create index if not exists occupations_title_trgm on public.occupations using gin (lower(title) extensions.gin_trgm_ops);
create index if not exists alternate_titles_title_trgm on public.alternate_titles using gin (lower(title) extensions.gin_trgm_ops);

-- ---------------------------------------------------------------- suggest_title
-- Similarity runs from 0 (nothing shared) to 1 (same). Measured Dec 8, 2026:
--   "acountant" -> Accountant 0.75, "phlebotmist" -> Phlebotomist 0.67,
--   "electricain" -> Electrician 0.50, "nurce" -> Nurse 0.33, "zzzz" -> best 0.09.
-- The cut-off is 0.3. Only short input (a job name, at most 60 characters) is checked.
create or replace function public.suggest_title(q text)
returns text
language sql
stable
security invoker
set search_path = ''
set pg_trgm.similarity_threshold = 0.3
as $$
  with p as (select lower(btrim(left(coalesce(q, ''), 60))) as q),
  c as (
    select o.title as txt, extensions.similarity(lower(o.title), p.q) as sim
    from public.occupations o, p
    where length(p.q) between 3 and 60 and lower(o.title) operator(extensions.%) p.q
    union all
    select a.title, extensions.similarity(lower(a.title), p.q)
    from public.alternate_titles a, p
    where length(p.q) between 3 and 60 and lower(a.title) operator(extensions.%) p.q
  )
  select c.txt from c order by c.sim desc, length(c.txt), c.txt limit 1
$$;

revoke execute on function public.suggest_title(text) from public;
grant execute on function public.suggest_title(text) to anon, authenticated;

-- ---------------------------------------------------------------- search_occupations
-- Same as migration 20261204000400, except the exact-title bonus (+5) also applies when the
-- title is the plural of what was typed ("phlebotomist" -> "Phlebotomists").
create or replace function public.search_occupations(q text, max_results int default 5)
returns table (
  onet_soc_code text,
  title         text,
  job_zone      smallint,
  score         real,
  matched_on    text,  -- 'title' | 'alternate_title' | 'task'
  matched_text  text
)
language sql
stable
security invoker
set search_path = ''
as $$
  with params as (
    select
      websearch_to_tsquery('english', left(coalesce(q, ''), 200)) as q_all,
      -- Same words joined with OR, so partly matching wording still finds something
      nullif(replace(plainto_tsquery('english', left(coalesce(q, ''), 200))::text, ' & ', ' | '), '')::tsquery as q_any,
      -- How many distinct words (after stemming) the person searched for
      coalesce(cardinality(tsvector_to_array(to_tsvector('english', left(coalesce(q, ''), 200)))), 0) as q_words,
      lower(btrim(left(coalesce(q, ''), 200))) as q_exact,
      least(greatest(coalesce(max_results, 5), 1), 20) as n
  ),
  hits as (
    select o.onet_soc_code, 'title'::text as src, o.title as txt,
           ts_rank(o.search, p.q_any)
           + case when o.search @@ p.q_all then 0.5 else 0 end
           + case when to_tsvector('english', o.title) @@ p.q_all
                  then least(1.0, p.q_words::real / greatest(cardinality(tsvector_to_array(to_tsvector('english', o.title))), 1))
                  else 0 end
           + case when lower(o.title) in (p.q_exact, p.q_exact || 's', p.q_exact || 'es') then 5 else 0 end as s
    from public.occupations o cross join params p
    where p.q_any is not null and o.search @@ p.q_any
    union all
    select a.onet_soc_code, 'alternate_title', a.title,
           ts_rank(a.search, p.q_any)
           + case when a.search @@ p.q_all then 0.5 else 0 end
           + case when a.search @@ p.q_all
                  then least(1.0, p.q_words::real / greatest(cardinality(tsvector_to_array(a.search)), 1))
                  else 0 end
           + case when lower(a.title) = p.q_exact or lower(a.short_title) = p.q_exact then 3 else 0 end
    from public.alternate_titles a cross join params p
    where p.q_any is not null and a.search @@ p.q_any
    union all
    select t.onet_soc_code, 'task', t.task,
           0.3 * ts_rank(t.search, p.q_any)
           + case when t.search @@ p.q_all then 0.15 else 0 end
    from public.tasks t cross join params p
    where p.q_any is not null and t.search @@ p.q_any
  ),
  per_code as (
    select h.onet_soc_code,
           coalesce(max(h.s) filter (where h.src = 'title'), 0)
           + coalesce(max(h.s) filter (where h.src = 'alternate_title'), 0)
           + least(coalesce(sum(h.s) filter (where h.src = 'task'), 0), 0.5)
           + 0.05 * ln(1 + count(*) filter (where h.src = 'alternate_title')) as score
    from hits h
    group by h.onet_soc_code
  ),
  best as (
    select distinct on (h.onet_soc_code) h.onet_soc_code, h.src, h.txt
    from hits h
    order by h.onet_soc_code, h.s desc
  )
  select o.onet_soc_code, o.title, o.job_zone, pc.score::real, b.src, b.txt
  from per_code pc
  join public.occupations o on o.onet_soc_code = pc.onet_soc_code
  join best b on b.onet_soc_code = pc.onet_soc_code
  order by pc.score desc, o.title
  limit (select n from params)
$$;

revoke execute on function public.search_occupations(text, int) from public;
grant execute on function public.search_occupations(text, int) to anon, authenticated;
