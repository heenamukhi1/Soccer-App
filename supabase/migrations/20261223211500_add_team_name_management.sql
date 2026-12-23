create or replace function public.update_team_name(p_team_id uuid, p_team_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_team_name, ''));
begin
  if not (select public.is_team_coach(p_team_id)) then
    raise exception 'Only this team’s coach can change its name.' using errcode = '42501';
  end if;

  if char_length(v_name) not between 1 and 80 then
    raise exception 'Team name must be between 1 and 80 characters.' using errcode = '22023';
  end if;

  update public.teams
  set name = v_name
  where id = p_team_id
    and coach_id = (select auth.uid());

  if not found then
    raise exception 'Team not found.' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.update_team_name(uuid, text) from public, anon;
grant execute on function public.update_team_name(uuid, text) to authenticated;
