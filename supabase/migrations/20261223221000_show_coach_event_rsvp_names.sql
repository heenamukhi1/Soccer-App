drop function if exists public.get_coach_calendar();
create function public.get_coach_calendar()
returns table(
  event_id uuid,
  team_id uuid,
  team_name text,
  team_color text,
  event_type text,
  title text,
  starts_at timestamptz,
  location text,
  notes text,
  yes_count bigint,
  no_count bigint,
  yes_players text[],
  no_players text[]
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
  select
    event.id,
    team.id,
    team.name,
    team.color,
    event.event_type,
    event.title,
    event.starts_at,
    event.location,
    event.notes,
    count(rsvp.user_id) filter (where rsvp.response = 'yes'),
    count(rsvp.user_id) filter (where rsvp.response = 'no'),
    coalesce(
      array_agg(coalesce(nullif(btrim(profile.name), ''), 'Player completing profile') order by profile.name)
        filter (where rsvp.response = 'yes'),
      array[]::text[]
    ),
    coalesce(
      array_agg(coalesce(nullif(btrim(profile.name), ''), 'Player completing profile') order by profile.name)
        filter (where rsvp.response = 'no'),
      array[]::text[]
    )
  from public.team_events as event
  join public.teams as team on team.id = event.team_id
  left join public.team_event_rsvps as rsvp on rsvp.event_id = event.id
  left join public.player_profiles as profile on profile.user_id = rsvp.user_id
  where team.coach_id = (select auth.uid())
  group by event.id, team.id
  order by event.starts_at;
end;
$$;

drop function if exists public.get_team_calendar(uuid);
create function public.get_team_calendar(p_team_id uuid)
returns table(
  event_id uuid,
  team_id uuid,
  team_name text,
  team_color text,
  event_type text,
  title text,
  starts_at timestamptz,
  location text,
  notes text,
  rsvp_status text,
  yes_count bigint,
  no_count bigint,
  yes_players text[],
  no_players text[]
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
  select
    event.id,
    team.id,
    team.name,
    team.color,
    event.event_type,
    event.title,
    event.starts_at,
    event.location,
    event.notes,
    own_rsvp.response,
    count(all_rsvps.user_id) filter (where all_rsvps.response = 'yes'),
    count(all_rsvps.user_id) filter (where all_rsvps.response = 'no'),
    case when public.is_team_coach(p_team_id) then
      coalesce(
        array_agg(coalesce(nullif(btrim(profile.name), ''), 'Player completing profile') order by profile.name)
          filter (where all_rsvps.response = 'yes'),
        array[]::text[]
      )
    else null::text[] end,
    case when public.is_team_coach(p_team_id) then
      coalesce(
        array_agg(coalesce(nullif(btrim(profile.name), ''), 'Player completing profile') order by profile.name)
          filter (where all_rsvps.response = 'no'),
        array[]::text[]
      )
    else null::text[] end
  from public.team_events as event
  join public.teams as team on team.id = event.team_id
  left join public.team_event_rsvps as own_rsvp
    on own_rsvp.event_id = event.id
    and own_rsvp.user_id = (select auth.uid())
  left join public.team_event_rsvps as all_rsvps on all_rsvps.event_id = event.id
  left join public.player_profiles as profile on profile.user_id = all_rsvps.user_id
  where event.team_id = p_team_id
  group by event.id, team.id, own_rsvp.response
  order by event.starts_at;
end;
$$;

revoke all on function public.get_coach_calendar() from public, anon;
revoke all on function public.get_team_calendar(uuid) from public, anon;
grant execute on function public.get_coach_calendar() to authenticated;
grant execute on function public.get_team_calendar(uuid) to authenticated;
