-- S-1 follow-up (ADR-0020). Safe to run again.
-- career_profiles returned at most 3 records (codes[1:3]), written for "Build my plan".
-- The fit shortlist has 5 cards and asks for 5, so cards 4 and 5 had no Pay line.
-- Found in the S-1 live check: with "$80,000 or more" on, two cards that passed the
-- filter showed no pay. Now up to 5. The plan still sends at most 3 (checked in the app,
-- lib/data/validate.ts cleanCodes and chat-request.ts).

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
    from unnest(codes[1:5]) with ordinality as c(code, ord)
  ) x
  where x.profile is not null
$$;

revoke execute on function public.career_profiles(text[]) from public;
grant execute on function public.career_profiles(text[]) to anon, authenticated;
