alter table public.teams
  add column if not exists color text;

update public.teams
set color = (array[
  '#F3C6C6', '#C6D9F2', '#C9E6D2', '#F2E2B8',
  '#DCCCF0', '#F4D0B5', '#BFE3DF', '#E5D2B5'
])[1 + get_byte(decode(substr(md5(id::text), 1, 2), 'hex'), 0) % 8]
where color is null;

alter table public.teams
  alter column color set default (
    array[
      '#F3C6C6', '#C6D9F2', '#C9E6D2', '#F2E2B8',
      '#DCCCF0', '#F4D0B5', '#BFE3DF', '#E5D2B5'
    ]
  )[1 + floor(random() * 8)::integer],
  alter column color set not null;

alter table public.teams
  drop constraint if exists teams_color_check;

alter table public.teams
  add constraint teams_color_check check (color in (
    '#F3C6C6', '#C6D9F2', '#C9E6D2', '#F2E2B8',
    '#DCCCF0', '#F4D0B5', '#BFE3DF', '#E5D2B5'
  ));

create table if not exists public.team_events (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  event_type text not null check (event_type in ('practice', 'game')),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  starts_at timestamptz not null,
  location text not null default '' check (char_length(location) <= 200),
  created_at timestamptz not null default now()
);

create index if not exists team_events_team_starts_at_idx
  on public.team_events(team_id, starts_at);

alter table public.team_events enable row level security;
revoke all on public.team_events from anon, authenticated;

drop function if exists public.get_coach_teams();
create function public.get_coach_teams()
returns table(
  team_id uuid,
  team_name text,
  join_code text,
  team_color text,
  player_count bigint,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.has_coach_access()) then
    raise exception 'Only coach accounts can view coach teams.' using errcode = '42501';
  end if;

  return query
  select
    team.id,
    team.name,
    team.join_code,
    team.color,
    count(membership.user_id),
    team.created_at
  from public.teams as team
  left join public.team_memberships as membership on membership.team_id = team.id
  where team.coach_id = (select auth.uid())
  group by team.id
  order by team.created_at desc;
end;
$$;

drop function if exists public.get_coach_team_roster(uuid);
create function public.get_coach_team_roster(p_team_id uuid)
returns table(player_name text, positions text[], joined_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.is_team_coach(p_team_id)) then
    raise exception 'You can only view the roster for your own team.' using errcode = '42501';
  end if;

  return query
  select
    coalesce(profile.name, 'Player completing profile'),
    coalesce(profile.positions, array[]::text[]),
    membership.joined_at
  from public.team_memberships as membership
  left join public.player_profiles as profile on profile.user_id = membership.user_id
  where membership.team_id = p_team_id
  order by membership.joined_at;
end;
$$;

create or replace function public.get_coach_calendar()
returns table(
  event_id uuid,
  team_id uuid,
  team_name text,
  team_color text,
  event_type text,
  title text,
  starts_at timestamptz,
  location text
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.has_coach_access()) then
    raise exception 'Only coach accounts can view this calendar.' using errcode = '42501';
  end if;

  return query
  select event.id, team.id, team.name, team.color, event.event_type,
         event.title, event.starts_at, event.location
  from public.team_events as event
  join public.teams as team on team.id = event.team_id
  where team.coach_id = (select auth.uid())
  order by event.starts_at;
end;
$$;

create or replace function public.get_team_calendar(p_team_id uuid)
returns table(
  event_id uuid,
  team_id uuid,
  team_name text,
  team_color text,
  event_type text,
  title text,
  starts_at timestamptz,
  location text
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.is_team_coach(p_team_id))
     and not (select public.is_team_member(p_team_id)) then
    raise exception 'You are not a member of this team.' using errcode = '42501';
  end if;

  return query
  select event.id, team.id, team.name, team.color, event.event_type,
         event.title, event.starts_at, event.location
  from public.team_events as event
  join public.teams as team on team.id = event.team_id
  where event.team_id = p_team_id
  order by event.starts_at;
end;
$$;

create or replace function public.get_player_calendar()
returns table(
  event_id uuid,
  team_id uuid,
  team_name text,
  team_color text,
  event_type text,
  title text,
  starts_at timestamptz,
  location text
)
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
    raise exception 'Only player accounts can view this calendar.' using errcode = '42501';
  end if;

  return query
  select event.id, team.id, team.name, team.color, event.event_type,
         event.title, event.starts_at, event.location
  from public.team_events as event
  join public.teams as team on team.id = event.team_id
  join public.team_memberships as membership on membership.team_id = team.id
  where membership.user_id = (select auth.uid())
  order by event.starts_at;
end;
$$;

create or replace function public.create_team_event(
  p_team_id uuid,
  p_event_type text,
  p_title text,
  p_starts_at timestamptz,
  p_location text default ''
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event_id uuid;
  v_title text := btrim(coalesce(p_title, ''));
  v_location text := btrim(coalesce(p_location, ''));
begin
  if not (select public.is_team_coach(p_team_id)) then
    raise exception 'Only this team’s coach can add calendar events.' using errcode = '42501';
  end if;

  if p_event_type is null or p_event_type not in ('practice', 'game') then
    raise exception 'Choose practice or game.' using errcode = '22023';
  end if;

  if char_length(v_title) not between 1 and 120 then
    raise exception 'Event name must be between 1 and 120 characters.' using errcode = '22023';
  end if;

  if p_starts_at is null or char_length(v_location) > 200 then
    raise exception 'Enter a valid date and location.' using errcode = '22023';
  end if;

  insert into public.team_events (team_id, event_type, title, starts_at, location)
  values (p_team_id, p_event_type, v_title, p_starts_at, v_location)
  returning id into v_event_id;

  return v_event_id;
end;
$$;

create or replace function public.delete_team_event(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.team_events as event
  using public.teams as team
  where event.id = p_event_id
    and team.id = event.team_id
    and team.coach_id = (select auth.uid())
    and (select public.has_coach_access());

  if not found then
    raise exception 'Event not found or you do not manage its team.' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.update_team_color(p_team_id uuid, p_color text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.is_team_coach(p_team_id)) then
    raise exception 'Only this team’s coach can change its color.' using errcode = '42501';
  end if;

  update public.teams
  set color = p_color
  where id = p_team_id
    and p_color = any(array[
      '#F3C6C6', '#C6D9F2', '#C9E6D2', '#F2E2B8',
      '#DCCCF0', '#F4D0B5', '#BFE3DF', '#E5D2B5'
    ]);

  if not found then
    raise exception 'Choose one of the available team colors.' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.get_coach_teams() from public, anon;
revoke all on function public.get_coach_team_roster(uuid) from public, anon;
revoke all on function public.get_coach_calendar() from public, anon;
revoke all on function public.get_team_calendar(uuid) from public, anon;
revoke all on function public.get_player_calendar() from public, anon;
revoke all on function public.create_team_event(uuid, text, text, timestamptz, text) from public, anon;
revoke all on function public.delete_team_event(uuid) from public, anon;
revoke all on function public.update_team_color(uuid, text) from public, anon;
grant execute on function public.get_coach_teams() to authenticated;
grant execute on function public.get_coach_team_roster(uuid) to authenticated;
grant execute on function public.get_coach_calendar() to authenticated;
grant execute on function public.get_team_calendar(uuid) to authenticated;
grant execute on function public.get_player_calendar() to authenticated;
grant execute on function public.create_team_event(uuid, text, text, timestamptz, text) to authenticated;
grant execute on function public.delete_team_event(uuid) to authenticated;
grant execute on function public.update_team_color(uuid, text) to authenticated;
