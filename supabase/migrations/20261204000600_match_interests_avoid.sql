-- B3 part 2, "Find careers that fit me" (UC-1, ADR-0011).
--
-- 1. "Anything you want to avoid?": careers where an avoided work-context item happens
--    once a week or more (O*NET CX rating 4 or 5 of 5) are left out. Careers with no
--    rating for an avoided item are left out too, because the data can't show they're clear.
-- 2. The shortlist needs a one-line description and the Job Zone name for every career,
--    so they come back in the same query (no extra query per career).
--
-- The return type changes, so the old function is dropped first. Safe to run again:
-- the loaders re-run every migration in order.

drop function if exists public.match_interests(text[], smallint[], text[], numeric, int);

create or replace function public.match_interests(
  interests         text[],             -- e.g. {Realistic,Investigative}
  job_zones         smallint[] default null,
  prefer_context    text[] default null, -- work_context element_ids to rank higher
  avoid_context     text[] default null, -- work_context element_ids to leave out when frequent
  min_median_annual numeric default null,
  max_results       int default 10
)
returns table (
  onet_soc_code  text,
  title          text,
  description    text,
  job_zone       smallint,
  job_zone_name  text,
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
           (select array_agg(distinct x) from unnest(avoid_context[1:10]) as x) as avoid,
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
  clear_of_avoided as (
    -- Rated for every avoided item, and none of them weekly or more often
    select od.onet_soc_code
    from public.occupation_descriptors od cross join params p
    where p.avoid is not null and od.element_id = any (p.avoid)
    group by od.onet_soc_code
    having count(*) = (select cardinality(avoid) from params) and max(od.importance) < 4
  ),
  tops as (
    select ir.onet_soc_code, (array_agg(ir.name order by ir.importance desc))[1:3] as top_interests
    from interest_rows ir
    group by ir.onet_soc_code
  )
  select o.onet_soc_code, o.title, o.description, o.job_zone, jz.name,
         bi.interest_score, bc.context_score,
         case when bc.context_score is null then bi.interest_score
              else round(0.8 * bi.interest_score + 0.2 * bc.context_score, 3) end as score,
         t.top_interests, w.median_annual
  from by_interest bi
  join public.occupations o on o.onet_soc_code = bi.onet_soc_code
  left join public.job_zones jz on jz.job_zone = o.job_zone
  left join by_context bc on bc.onet_soc_code = bi.onet_soc_code
  left join tops t on t.onet_soc_code = bi.onet_soc_code
  left join public.occupation_bls ob on ob.onet_soc_code = bi.onet_soc_code
  left join public.wages_bls w on w.soc_code = ob.wage_code
  where (job_zones is null or o.job_zone = any (job_zones))
    and ((select avoid from params) is null
         or bi.onet_soc_code in (select c.onet_soc_code from clear_of_avoided c))
    -- With a pay filter, careers with no BLS pay are left out; the app says so (S-1)
    and (min_median_annual is null or w.median_annual >= min_median_annual)
  order by score desc, o.title
  limit (select n from params)
$$;

-- Only the API roles may call it; it still runs with read-only rights.
revoke execute on function public.match_interests(text[], smallint[], text[], text[], numeric, int) from public;
grant execute on function public.match_interests(text[], smallint[], text[], text[], numeric, int) to anon, authenticated;
