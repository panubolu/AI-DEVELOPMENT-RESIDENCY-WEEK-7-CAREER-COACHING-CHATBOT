-- Security Advisor fix: "Public / Signed-in users can execute SECURITY DEFINER function".
--
-- public.rls_auto_enable() is created by Supabase when "Enable RLS on new tables
-- automatically" is ticked. It runs from the "ensure_rls" event trigger, which
-- does not need anyone to hold EXECUTE on it. Visitors never need to call it,
-- so least privilege says: take EXECUTE away from everyone except the owner.
--
-- Idempotent: does nothing if the function does not exist.
-- To undo: grant execute on function public.rls_auto_enable() to anon, authenticated;

do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end
$$;
