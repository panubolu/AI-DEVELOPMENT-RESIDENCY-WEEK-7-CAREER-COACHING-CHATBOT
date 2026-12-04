-- search_occupations ranking fix (found by the A4 retrieval test set).
--
-- Problem: "medical assistant" ranked "Medical Secretaries and Administrative
-- Assistants" above "Medical Assistants", because both titles contain every
-- searched word and nothing preferred the closer title.
--
-- Fix: when a title (or alternate title) contains ALL the searched words, add a
-- bonus for how much of the title those words cover:
--   "Medical Assistants": 2 of 2 title words -> +1.0
--   "Medical Secretaries and Administrative Assistants": 2 of 4 -> +0.5
-- Long, vague sentences rarely contain all their words in one title, so raw
-- questions are mostly unaffected; the routing step's short search terms benefit.
--
-- Same signature and security settings as migration 20261204000300.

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
           + case when lower(o.title) = p.q_exact then 5 else 0 end as s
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
