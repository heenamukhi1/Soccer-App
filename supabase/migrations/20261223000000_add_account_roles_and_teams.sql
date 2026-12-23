create table if not exists public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('player', 'coach')),
  created_at timestamptz not null default now()
);

insert into public.user_roles (user_id, role)
select id, 'player'
from auth.users
on conflict (user_id) do nothing;

alter table public.user_roles enable row level security;
revoke all on public.user_roles from anon, authenticated;
grant select, insert on public.user_roles to authenticated;

create policy "Users can view their own role"
  on public.user_roles for select
  using ((select auth.uid()) = user_id);

create policy "Users can choose their own role once"
  on public.user_roles for insert
  with check ((select auth.uid()) = user_id);

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  join_code text not null unique check (join_code ~ '^[A-F0-9]{12}$'),
  created_at timestamptz not null default now()
);

create table if not exists public.team_memberships (
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (team_id, user_id)
);

create index if not exists team_memberships_user_id_idx
  on public.team_memberships(user_id);

alter table public.teams enable row level security;
alter table public.team_memberships enable row level security;
revoke all on public.teams, public.team_memberships from anon, authenticated;

create or replace function public.is_team_coach(p_team_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.teams
    where id = p_team_id
      and coach_id = (select auth.uid())
  );
$$;

create or replace function public.is_team_member(p_team_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.team_memberships
    where team_id = p_team_id
      and user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_team_coach(uuid) from public, anon;
revoke all on function public.is_team_member(uuid) from public, anon;
grant execute on function public.is_team_coach(uuid) to authenticated;
grant execute on function public.is_team_member(uuid) to authenticated;

create policy "Coaches and team members can view their teams"
  on public.teams for select
  using (
    coach_id = (select auth.uid())
    or (select public.is_team_member(id))
  );

create policy "Coaches and players can view relevant memberships"
  on public.team_memberships for select
  using (
    user_id = (select auth.uid())
    or (select public.is_team_coach(team_id))
  );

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

  if not exists (
    select 1
    from public.user_roles
    where user_id = (select auth.uid())
      and role = 'coach'
  ) then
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
  on conflict (team_id, user_id) do nothing;

  return query select v_team_id, v_team_name;
end;
$$;

create or replace function public.get_coach_teams()
returns table(team_id uuid, team_name text, join_code text, created_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.user_roles
    where user_id = (select auth.uid())
      and role = 'coach'
  ) then
    raise exception 'Only coach accounts can view coach teams.' using errcode = '42501';
  end if;

  return query
  select team.id, team.name, team.join_code, team.created_at
  from public.teams as team
  where team.coach_id = (select auth.uid())
  order by team.created_at desc;
end;
$$;

create or replace function public.get_player_teams()
returns table(team_id uuid, team_name text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.user_roles
    where user_id = (select auth.uid())
      and role = 'player'
  ) then
    raise exception 'Only player accounts can view player teams.' using errcode = '42501';
  end if;

  return query
  select team.id, team.name
  from public.team_memberships as membership
  join public.teams as team on team.id = membership.team_id
  where membership.user_id = (select auth.uid())
  order by membership.joined_at;
end;
$$;

create or replace function public.get_coach_team_roster(p_team_id uuid)
returns table(player_name text, joined_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.is_team_coach(p_team_id)) then
    raise exception 'You can only view the roster for your own team.' using errcode = '42501';
  end if;

  return query
  select coalesce(profile.name, 'Player completing profile'), membership.joined_at
  from public.team_memberships as membership
  left join public.player_profiles as profile
    on profile.user_id = membership.user_id
  where membership.team_id = p_team_id
  order by membership.joined_at;
end;
$$;

revoke all on function public.create_coach_team(text) from public, anon;
revoke all on function public.join_team_with_code(text) from public, anon;
revoke all on function public.get_coach_teams() from public, anon;
revoke all on function public.get_player_teams() from public, anon;
revoke all on function public.get_coach_team_roster(uuid) from public, anon;
grant execute on function public.create_coach_team(text) to authenticated;
grant execute on function public.join_team_with_code(text) to authenticated;
grant execute on function public.get_coach_teams() to authenticated;
grant execute on function public.get_player_teams() to authenticated;
grant execute on function public.get_coach_team_roster(uuid) to authenticated;
