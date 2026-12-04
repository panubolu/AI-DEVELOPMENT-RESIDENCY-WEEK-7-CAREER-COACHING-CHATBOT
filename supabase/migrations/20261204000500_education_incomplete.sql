-- Education breakdowns with a hidden row (Preeti's decision, Dec 4, 2026: "Hide gappy breakdowns").
--
-- O*NET marks some education estimates "Recommend Suppress" (not precise enough to publish).
-- Skipping only those rows leaves a gap, and the gap can be the most common level: for
-- Registered Nurses, Bachelor's (about 56%) was hidden, so a certificate looked most common.
-- 94 of 758 careers with education data have such a gap; for 56 the hidden row is the largest.
--
-- So: when ANY row is suppressed, the loader stores no education rows for that career and
-- sets education_incomplete. career_profile returns the flag and an empty list; the app shows
-- a fixed message instead of the breakdown. The career itself stays visible.

alter table public.occupations
  add column if not exists education_incomplete boolean not null default false;

comment on column public.occupations.education_incomplete is
  'True when O*NET suppresses at least one education row for this career, so no breakdown is shown.';

-- Same function as 20261204000300, plus 'education_incomplete'.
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
    'education_incomplete', o.education_incomplete,
    -- Belt and braces: never return a partial breakdown, even if rows exist.
    'education', case when o.education_incomplete then '[]'::jsonb else
                 coalesce((select jsonb_agg(jsonb_build_object('level', x.category_label, 'percent', x.percent)
                                            order by x.percent desc)
                           from (select e.category_label, e.percent from public.education e
                                 where e.onet_soc_code = o.onet_soc_code
                                 order by e.percent desc limit 3) x), '[]'::jsonb) end,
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

revoke execute on function public.career_profile(text) from public;
grant execute on function public.career_profile(text) to anon, authenticated;
