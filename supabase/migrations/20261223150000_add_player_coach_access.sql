alter table public.user_roles
  add column if not exists coach_enabled boolean not null default false;

create or replace function public.enable_coach_access()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in to enable coach access.' using errcode = '42501';
  end if;

  update public.user_roles
  set coach_enabled = true
  where user_id = (select auth.uid())
    and role = 'player';

  if not found then
    raise exception 'Only player accounts can add coach access.' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.has_coach_access()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = (select auth.uid())
      and (role = 'coach' or (role = 'player' and coach_enabled))
  );
$$;

revoke all on function public.enable_coach_access() from public, anon;
revoke all on function public.has_coach_access() from public, anon;
grant execute on function public.enable_coach_access() to authenticated;
grant execute on function public.has_coach_access() to authenticated;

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

create or replace function public.get_coach_teams()
returns table(team_id uuid, team_name text, join_code text, created_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.has_coach_access()) then
    raise exception 'Only coach accounts can view coach teams.' using errcode = '42501';
  end if;

  return query
  select team.id, team.name, team.join_code, team.created_at
  from public.teams as team
  where team.coach_id = (select auth.uid())
  order by team.created_at desc;
end;
$$;

revoke all on function public.create_coach_team(text) from public, anon;
revoke all on function public.get_coach_teams() from public, anon;
grant execute on function public.create_coach_team(text) to authenticated;
grant execute on function public.get_coach_teams() to authenticated;
