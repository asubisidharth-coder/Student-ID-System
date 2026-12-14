-- StudentID V31: safely revoke another administrator's StudentID admin role.
-- Keeps the Supabase Auth user and profile record; does not delete the account.
create or replace function public.admin_revoke_admin_access(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_count integer;
  v_email text;
  v_name text;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access required';
  end if;
  if p_user_id is null then
    raise exception 'Choose an administrator to remove';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'You cannot remove your own administrator access';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(731942, 5);
  select count(*)::integer into v_count from public.profiles p where p.role = 'admin';
  if v_count <= 1 then
    raise exception 'The last administrator cannot be removed';
  end if;
  select p.email, p.full_name into v_email, v_name
  from public.profiles p
  where p.id = p_user_id and p.role = 'admin'
  for update;
  if not found then
    raise exception 'This administrator no longer exists or has already been removed';
  end if;
  update public.profiles
  set role = 'student', status = 'inactive', updated_at = pg_catalog.now()
  where id = p_user_id and role = 'admin';
  if not found then
    raise exception 'Administrator access could not be revoked';
  end if;
  return pg_catalog.jsonb_build_object(
    'email', v_email,
    'full_name', coalesce(v_name, ''),
    'admin_count', v_count - 1,
    'admin_limit', 5,
    'login_account_preserved', true
  );
end;
$function$;
revoke all on function public.admin_revoke_admin_access(uuid) from public, anon;
grant execute on function public.admin_revoke_admin_access(uuid) to authenticated;
