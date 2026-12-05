-- B3 part 2, "Build my plan" (UC-4, ADR-0011). Safe to run again.

-- ---------------------------------------------------------------- career_profiles
-- The records for 1 to 3 careers in ONE query (no query per career), in the order
-- given. Codes not in the data are skipped.
create or replace function public.career_profiles(codes text[])
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(jsonb_agg(x.profile order by x.ord), '[]'::jsonb)
  from (
    select public.career_profile(c.code) as profile, c.ord
    from unnest(codes[1:3]) with ordinality as c(code, ord)
  ) x
  where x.profile is not null
$$;

-- ---------------------------------------------------------------- compare_skills
-- For a plan that starts from a past job: which of each career's important skills and
-- knowledge areas (importance >= 3 of 5) are also important in the past job, and the
-- gaps. Same rules as related_by_skills, but for any careers the user picked.
create or replace function public.compare_skills(past_code text, codes text[])
returns table (
  onet_soc_code text,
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
  with targets as (
    select distinct t.code from unnest(codes[1:3]) as t(code)
  ),
  past as (
    select distinct d.name
    from public.occupation_descriptors od
    join public.descriptors d on d.element_id = od.element_id
    where od.onet_soc_code = past_code
      and d.category in ('essential_skill', 'transferable_skill', 'knowledge')
      and od.importance >= 3
  ),
  needed as (
    select t.code, d.name, max(od.importance) as importance
    from targets t
    join public.occupation_descriptors od on od.onet_soc_code = t.code
    join public.descriptors d on d.element_id = od.element_id
    where d.category in ('essential_skill', 'transferable_skill', 'knowledge')
      and od.importance >= 3
    group by t.code, d.name
  )
  select n.code,
         count(p.name)::int,
         count(*)::int,
         round(count(p.name)::numeric / nullif(count(*), 0), 2),
         coalesce((array_agg(n.name order by n.importance desc) filter (where p.name is not null))[1:5], '{}'),
         coalesce((array_agg(n.name order by n.importance desc) filter (where p.name is null))[1:5], '{}')
  from needed n
  left join past p on p.name = n.name
  group by n.code
$$;

-- Only the API roles may call these; they still run with read-only rights.
revoke execute on function public.career_profiles(text[]) from public;
grant execute on function public.career_profiles(text[]) to anon, authenticated;
revoke execute on function public.compare_skills(text, text[]) from public;
grant execute on function public.compare_skills(text, text[]) to anon, authenticated;
