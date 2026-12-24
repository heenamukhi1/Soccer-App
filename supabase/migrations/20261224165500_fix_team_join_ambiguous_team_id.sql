create or replace function public.join_team_with_code(p_join_code text)
returns table(team_id uuid, team_name text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_team_id uuid;
  v_team_name text;
  v_join_code text := upper(regexp_replace(coalesce(p_join_code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if v_user_id is null then
    raise exception 'Sign in to join a team.' using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.user_roles
    where user_id = v_user_id
      and role = 'player'
  ) then
    raise exception 'Only player accounts can join teams.' using errcode = '42501';
  end if;

  if v_join_code !~ '^[A-F0-9]{12}$' then
    raise exception 'Enter a valid 12-character team code.' using errcode = '22023';
  end if;

  select id, name
  into v_team_id, v_team_name
  from public.teams
  where join_code = v_join_code;

  if v_team_id is null then
    raise exception 'No team matches that join code.' using errcode = 'P0002';
  end if;

  insert into public.team_memberships (team_id, user_id)
  values (v_team_id, v_user_id)
  on conflict on constraint team_memberships_pkey do nothing;

  return query select v_team_id, v_team_name;
end;
$$;

revoke all on function public.join_team_with_code(text) from public, anon;
grant execute on function public.join_team_with_code(text) to authenticated;
