create or replace function public.create_coach_team(p_team_name text)
returns table(team_id uuid, team_name text, join_code text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_team_id uuid;
  v_join_code text;
  v_name text := btrim(coalesce(p_team_name, ''));
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in to create a team.' using errcode = '42501';
  end if;

  if not (select public.has_coach_access()) then
    raise exception 'Only coach accounts can create teams.' using errcode = '42501';
  end if;

  if char_length(v_name) not between 1 and 80 then
    raise exception 'Team name must be between 1 and 80 characters.' using errcode = '22023';
  end if;

  loop
    v_join_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));

    insert into public.teams (coach_id, name, join_code)
    values ((select auth.uid()), v_name, v_join_code)
    on conflict on constraint teams_join_code_key do nothing
    returning id into v_team_id;

    if v_team_id is not null then
      return query select v_team_id, v_name, v_join_code;
      return;
    end if;
  end loop;
end;
$$;

revoke all on function public.create_coach_team(text) from public, anon;
grant execute on function public.create_coach_team(text) to authenticated;
