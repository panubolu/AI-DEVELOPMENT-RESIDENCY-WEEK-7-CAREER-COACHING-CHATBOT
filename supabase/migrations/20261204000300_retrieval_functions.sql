-- Retrieval functions (backlog A3, ADR-0003). Preeti's choices (Dec 4, 2026):
--   * Search and ranking live in the database as read-only SQL functions, called
--     through the Supabase Data API with the publishable key (ADR-0006).
--   * "Use my experience" starts from O*NET's Related Occupations list and ranks it
--     by shared important skills, then names the gaps.
--
-- Every function is:
--   * SECURITY INVOKER: it runs with the caller's read-only rights, so RLS applies.
--   * STABLE and read-only: it cannot change data.
--   * search_path = '' with fully qualified names (Supabase Security Advisor lint).
--   * Bounded: input text is cut to 200 characters and result counts are capped.
--
-- Safe to run more than once (create or replace).

-- ---------------------------------------------------------------- 1. search_occupations
-- Match everyday job wording to occupations through titles, ~54,000 alternate
-- titles and task statements. Returns why each one matched.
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
      lower(btrim(left(coalesce(q, ''), 200))) as q_exact,
      least(greatest(coalesce(max_results, 5), 1), 20) as n
  ),
  hits as (
    select o.onet_soc_code, 'title'::text as src, o.title as txt,
           ts_rank(o.search, p.q_any)
           + case when o.search @@ p.q_all then 0.5 else 0 end
           + case when lower(o.title) = p.q_exact then 5 else 0 end as s
    from public.occupations o cross join params p
    where p.q_any is not null and o.search @@ p.q_any
    union all
    select a.onet_soc_code, 'alternate_title', a.title,
           ts_rank(a.search, p.q_any)
           + case when a.search @@ p.q_all then 0.5 else 0 end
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

-- ---------------------------------------------------------------- 2. match_interests
-- "Find careers that fit me" (UC-1): rank occupations by the chosen RIASEC
-- interests, optionally by preferred work settings, Job Zones and minimum pay.
create or replace function public.match_interests(
  interests         text[],            -- e.g. {Realistic,Investigative}
  job_zones         smallint[] default null,
  prefer_context    text[] default null, -- work_context element_ids, e.g. {4.C.2.a.1.c}
  min_median_annual numeric default null,
  max_results       int default 10
)
returns table (
  onet_soc_code  text,
  title          text,
  job_zone       smallint,
  interest_score numeric,  -- 0..1
  context_score  numeric,  -- 0..1, null when no preference given
  score          numeric,  -- 0..1
  top_interests  text[],
  median_annual  numeric   -- BLS, null when not in data
)
language sql
stable
security invoker
set search_path = ''
as $$
  with params as (
    select (select array_agg(distinct x) from unnest(interests[1:6]) as x) as chosen,
           (select array_agg(distinct x) from unnest(prefer_context[1:10]) as x) as ctx,
           least(greatest(coalesce(max_results, 10), 1), 25) as n
  ),
  interest_rows as (
    select od.onet_soc_code, d.name, od.importance
    from public.occupation_descriptors od
    join public.descriptors d on d.element_id = od.element_id
    where d.category = 'interest'
  ),
  by_interest as (
    -- O*NET interest scores run 1..7; scale the average of the chosen ones to 0..1
    select ir.onet_soc_code, round((avg(ir.importance) - 1) / 6, 3) as interest_score
    from interest_rows ir cross join params p
    where ir.name = any (p.chosen)
    group by ir.onet_soc_code
    having count(*) = (select cardinality(chosen) from params)
  ),
  by_context as (
    -- Work context scores run 1..5; scale to 0..1
    select od.onet_soc_code, round((avg(od.importance) - 1) / 4, 3) as context_score
    from public.occupation_descriptors od cross join params p
    where p.ctx is not null and od.element_id = any (p.ctx)
    group by od.onet_soc_code
  ),
  tops as (
    select ir.onet_soc_code, (array_agg(ir.name order by ir.importance desc))[1:3] as top_interests
    from interest_rows ir
    group by ir.onet_soc_code
  )
  select o.onet_soc_code, o.title, o.job_zone, bi.interest_score, bc.context_score,
         case when bc.context_score is null then bi.interest_score
              else round(0.8 * bi.interest_score + 0.2 * bc.context_score, 3) end as score,
         t.top_interests, w.median_annual
  from by_interest bi
  join public.occupations o on o.onet_soc_code = bi.onet_soc_code
  left join by_context bc on bc.onet_soc_code = bi.onet_soc_code
  left join tops t on t.onet_soc_code = bi.onet_soc_code
  left join public.occupation_bls ob on ob.onet_soc_code = bi.onet_soc_code
  left join public.wages_bls w on w.soc_code = ob.wage_code
  where (job_zones is null or o.job_zone = any (job_zones))
    -- With a pay filter, careers with no BLS pay are left out; the app says so (S-1)
    and (min_median_annual is null or w.median_annual >= min_median_annual)
  order by score desc, o.title
  limit (select n from params)
$$;

-- ---------------------------------------------------------------- 3. related_by_skills
-- "Use my experience" (UC-3): O*NET's related occupations for a past job, ranked by
-- how many of the related job's important skills and knowledge areas (importance >= 3
-- of 5) the past job already has. Names shared skills and gaps.
create or replace function public.related_by_skills(code text, max_results int default 8)
returns table (
  onet_soc_code text,
  title         text,
  job_zone      smallint,
  onet_tier     text,
  onet_rank     smallint,
  shared_count  int,
  needed_count  int,
  coverage      numeric,  -- shared_count / needed_count, 0..1
  shared_skills text[],   -- up to 5, most important first
  gaps          text[]    -- up to 5, most important first
)
language sql
stable
security invoker
set search_path = ''
as $$
  -- Compared by name: O*NET has a skill AND a knowledge area called "Mathematics",
  -- which people see as one thing.
  with past as (
    select distinct d.name
    from public.occupation_descriptors od
    join public.descriptors d on d.element_id = od.element_id
    where od.onet_soc_code = code
      and d.category in ('essential_skill', 'transferable_skill', 'knowledge')
      and od.importance >= 3
  ),
  rel as (
    select r.related_code, r.tier, r.rank
    from public.related_occupations r
    where r.onet_soc_code = code
  ),
  needed as (
    select r.related_code, d.name, max(od.importance) as importance
    from rel r
    join public.occupation_descriptors od on od.onet_soc_code = r.related_code
    join public.descriptors d on d.element_id = od.element_id
    where d.category in ('essential_skill', 'transferable_skill', 'knowledge')
      and od.importance >= 3
    group by r.related_code, d.name
  ),
  scored as (
    select n.related_code,
           count(p.name)::int as shared_count,
           count(*)::int as needed_count,
           (array_agg(n.name order by n.importance desc) filter (where p.name is not null))[1:5] as shared_skills,
           (array_agg(n.name order by n.importance desc) filter (where p.name is null))[1:5] as gaps
    from needed n
    left join past p on p.name = n.name
    group by n.related_code
  )
  select o.onet_soc_code, o.title, o.job_zone, r.tier, r.rank,
         s.shared_count, s.needed_count,
         round(s.shared_count::numeric / nullif(s.needed_count, 0), 2),
         coalesce(s.shared_skills, '{}'), coalesce(s.gaps, '{}')
  from scored s
  join rel r on r.related_code = s.related_code
  join public.occupations o on o.onet_soc_code = s.related_code
  order by round(s.shared_count::numeric / nullif(s.needed_count, 0), 2) desc nulls last, r.rank
  limit least(greatest(coalesce(max_results, 8), 1), 20)
$$;

-- ---------------------------------------------------------------- 4. career_profile
-- "Explore a career" (UC-2): one record with everything the answer may cite.
-- Returns null when the code is not in the data.
create or replace function public.career_profile(code text)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'onet_soc_code', o.onet_soc_code,
    'title', o.title,
    'description', o.description,
    'job_zone', (select jsonb_build_object('zone', jz.job_zone, 'name', jz.name, 'education', jz.education,
                                           'experience', jz.experience, 'job_training', jz.job_training)
                 from public.job_zones jz where jz.job_zone = o.job_zone),
    'tasks', coalesce((select jsonb_agg(t.task order by t.core desc, t.task_id)
                       from (select tk.task, tk.task_id, (tk.task_type = 'Core') as core
                             from public.tasks tk where tk.onet_soc_code = o.onet_soc_code
                             order by (tk.task_type = 'Core') desc, tk.task_id limit 8) t), '[]'::jsonb),
    'skills', coalesce((select jsonb_agg(x.name order by x.importance desc)
                        from (select d.name, od.importance from public.occupation_descriptors od
                              join public.descriptors d on d.element_id = od.element_id
                              where od.onet_soc_code = o.onet_soc_code
                                and d.category in ('essential_skill', 'transferable_skill')
                              order by od.importance desc limit 8) x), '[]'::jsonb),
    'knowledge', coalesce((select jsonb_agg(x.name order by x.importance desc)
                           from (select d.name, od.importance from public.occupation_descriptors od
                                 join public.descriptors d on d.element_id = od.element_id
                                 where od.onet_soc_code = o.onet_soc_code and d.category = 'knowledge'
                                 order by od.importance desc limit 6) x), '[]'::jsonb),
    'interests', coalesce((select jsonb_agg(x.name order by x.importance desc)
                           from (select d.name, od.importance from public.occupation_descriptors od
                                 join public.descriptors d on d.element_id = od.element_id
                                 where od.onet_soc_code = o.onet_soc_code and d.category = 'interest'
                                 order by od.importance desc limit 3) x), '[]'::jsonb),
    'education', coalesce((select jsonb_agg(jsonb_build_object('level', x.category_label, 'percent', x.percent)
                                            order by x.percent desc)
                           from (select e.category_label, e.percent from public.education e
                                 where e.onet_soc_code = o.onet_soc_code
                                 order by e.percent desc limit 3) x), '[]'::jsonb),
    'pay', (select jsonb_build_object('source', 'BLS OEWS', 'data_year', w.data_year,
                                      'bls_code', w.soc_code, 'bls_title', w.bls_title, 'match', ob.wage_match,
                                      'median_annual', w.median_annual, 'pct10_annual', w.pct10_annual,
                                      'pct90_annual', w.pct90_annual, 'median_hourly', w.median_hourly)
            from public.occupation_bls ob join public.wages_bls w on w.soc_code = ob.wage_code
            where ob.onet_soc_code = o.onet_soc_code),
    'outlook', (select jsonb_build_object('source', 'BLS Employment Projections', 'period', ol.period,
                                          'bls_code', ol.soc_code, 'bls_title', ol.bls_title, 'match', ob.outlook_match,
                                          'pct_change', ol.pct_change, 'annual_openings', ol.annual_openings)
                from public.occupation_bls ob join public.outlook_bls ol on ol.soc_code = ob.outlook_code
                where ob.onet_soc_code = o.onet_soc_code),
    'related', coalesce((select jsonb_agg(jsonb_build_object('onet_soc_code', ro.onet_soc_code, 'title', ro.title)
                                          order by x.rank)
                         from (select r.related_code, r.rank from public.related_occupations r
                               where r.onet_soc_code = o.onet_soc_code order by r.rank limit 5) x
                         join public.occupations ro on ro.onet_soc_code = x.related_code), '[]'::jsonb)
  )
  from public.occupations o
  where o.onet_soc_code = code
$$;

-- ---------------------------------------------------------------- access
-- Only the API roles may call these; they still run with read-only rights.
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.search_occupations(text, int)',
    'public.match_interests(text[], smallint[], text[], numeric, int)',
    'public.related_by_skills(text, int)',
    'public.career_profile(text)'
  ]
  loop
    execute format('revoke execute on function %s from public', f);
    execute format('grant execute on function %s to anon, authenticated', f);
  end loop;
end
$$;
