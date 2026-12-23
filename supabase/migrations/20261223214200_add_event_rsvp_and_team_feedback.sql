alter table public.team_events
  add column if not exists notes text not null default ''
    check (char_length(notes) <= 2000);

drop function if exists public.get_coach_team_roster(uuid);
create function public.get_coach_team_roster(p_team_id uuid)
returns table(player_id uuid, player_name text, positions text[], joined_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.is_team_coach(p_team_id)) then
    raise exception 'You can only view the roster for your own team.' using errcode = '42501';
  end if;

  return query
  select membership.user_id,
         coalesce(profile.name, 'Player completing profile'),
         coalesce(profile.positions, array[]::text[]),
         membership.joined_at
  from public.team_memberships as membership
  left join public.player_profiles as profile on profile.user_id = membership.user_id
  where membership.team_id = p_team_id
  order by membership.joined_at;
end;
$$;

create table if not exists public.team_event_rsvps (
  event_id uuid not null references public.team_events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  response text not null check (response in ('yes', 'no')),
  updated_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create index if not exists team_event_rsvps_user_id_idx
  on public.team_event_rsvps(user_id);

alter table public.team_event_rsvps enable row level security;
revoke all on public.team_event_rsvps from anon, authenticated;

create table if not exists public.team_feedback (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  player_id uuid not null references auth.users(id) on delete cascade,
  coach_id uuid not null references auth.users(id) on delete cascade,
  event_id uuid references public.team_events(id) on delete set null,
  message text not null default '',
  audio_path text,
  created_at timestamptz not null default now(),
  constraint team_feedback_content_check check (
    char_length(message) <= 5000
    and (char_length(btrim(message)) > 0 or audio_path is not null)
  )
);

create index if not exists team_feedback_player_created_idx
  on public.team_feedback(player_id, created_at desc);
create index if not exists team_feedback_team_player_created_idx
  on public.team_feedback(team_id, player_id, created_at desc);

alter table public.team_feedback enable row level security;
revoke all on public.team_feedback from anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'team-feedback',
  'team-feedback',
  false,
  15728640,
  array['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/mpeg', 'audio/wav']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.can_upload_team_feedback_audio(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.teams as team
    join public.team_memberships as membership
      on membership.team_id = team.id
    where team.id::text = split_part(p_path, '/', 1)
      and membership.user_id::text = split_part(p_path, '/', 2)
      and team.coach_id = (select auth.uid())
      and split_part(p_path, '/', 3) <> ''
      and split_part(p_path, '/', 4) = ''
  );
$$;

create or replace function public.can_read_team_feedback_audio(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.team_feedback as feedback
    where feedback.audio_path = p_path
      and (
        feedback.player_id = (select auth.uid())
        or feedback.coach_id = (select auth.uid())
      )
  );
$$;

create or replace function public.can_delete_unreferenced_team_feedback_audio(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.teams as team
    join public.team_memberships as membership
      on membership.team_id = team.id
    where team.id::text = split_part(p_path, '/', 1)
      and membership.user_id::text = split_part(p_path, '/', 2)
      and team.coach_id = (select auth.uid())
      and split_part(p_path, '/', 3) <> ''
      and split_part(p_path, '/', 4) = ''
  )
  and not exists (
    select 1 from public.team_feedback where audio_path = p_path
  );
$$;

drop policy if exists "Coaches upload team feedback audio" on storage.objects;
create policy "Coaches upload team feedback audio"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'team-feedback'
    and (select public.can_upload_team_feedback_audio(name))
  );

drop policy if exists "Team feedback participants read audio" on storage.objects;
create policy "Team feedback participants read audio"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'team-feedback'
    and (select public.can_read_team_feedback_audio(name))
  );

drop policy if exists "Coaches delete unreferenced team feedback audio" on storage.objects;
create policy "Coaches delete unreferenced team feedback audio"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'team-feedback'
    and (select public.can_delete_unreferenced_team_feedback_audio(name))
  );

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
  no_count bigint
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
    event.id, team.id, team.name, team.color, event.event_type,
    event.title, event.starts_at, event.location, event.notes,
    count(rsvp.user_id) filter (where rsvp.response = 'yes'),
    count(rsvp.user_id) filter (where rsvp.response = 'no')
  from public.team_events as event
  join public.teams as team on team.id = event.team_id
  left join public.team_event_rsvps as rsvp on rsvp.event_id = event.id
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
  no_count bigint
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
    event.id, team.id, team.name, team.color, event.event_type,
    event.title, event.starts_at, event.location, event.notes,
    own_rsvp.response,
    count(all_rsvps.user_id) filter (where all_rsvps.response = 'yes'),
    count(all_rsvps.user_id) filter (where all_rsvps.response = 'no')
  from public.team_events as event
  join public.teams as team on team.id = event.team_id
  left join public.team_event_rsvps as own_rsvp
    on own_rsvp.event_id = event.id
    and own_rsvp.user_id = (select auth.uid())
  left join public.team_event_rsvps as all_rsvps on all_rsvps.event_id = event.id
  where event.team_id = p_team_id
  group by event.id, team.id, own_rsvp.response
  order by event.starts_at;
end;
$$;

drop function if exists public.get_player_calendar();
create function public.get_player_calendar()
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
  rsvp_status text
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.user_roles
    where user_id = (select auth.uid()) and role = 'player'
  ) then
    raise exception 'Only player accounts can view this calendar.' using errcode = '42501';
  end if;

  return query
  select
    event.id, team.id, team.name, team.color, event.event_type,
    event.title, event.starts_at, event.location, event.notes, rsvp.response
  from public.team_events as event
  join public.teams as team on team.id = event.team_id
  join public.team_memberships as membership on membership.team_id = team.id
  left join public.team_event_rsvps as rsvp
    on rsvp.event_id = event.id and rsvp.user_id = (select auth.uid())
  where membership.user_id = (select auth.uid())
  order by event.starts_at;
end;
$$;

drop function if exists public.create_team_event(uuid, text, text, timestamptz, text);
create function public.create_team_event(
  p_team_id uuid,
  p_event_type text,
  p_title text,
  p_starts_at timestamptz,
  p_location text default '',
  p_notes text default ''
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
  v_notes text := btrim(coalesce(p_notes, ''));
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
  if p_starts_at is null or char_length(v_location) > 200 or char_length(v_notes) > 2000 then
    raise exception 'Check the event date, location, and notes.' using errcode = '22023';
  end if;

  insert into public.team_events (team_id, event_type, title, starts_at, location, notes)
  values (p_team_id, p_event_type, v_title, p_starts_at, v_location, v_notes)
  returning id into v_event_id;
  return v_event_id;
end;
$$;

create or replace function public.rsvp_team_event(p_event_id uuid, p_response text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.team_events as event
    join public.team_memberships as membership on membership.team_id = event.team_id
    where event.id = p_event_id and membership.user_id = (select auth.uid())
  ) then
    raise exception 'Join the team to RSVP to this event.' using errcode = '42501';
  end if;

  if p_response is null then
    delete from public.team_event_rsvps
    where event_id = p_event_id and user_id = (select auth.uid());
    return;
  end if;

  if p_response not in ('yes', 'no') then
    raise exception 'Choose yes or no.' using errcode = '22023';
  end if;

  insert into public.team_event_rsvps (event_id, user_id, response, updated_at)
  values (p_event_id, (select auth.uid()), p_response, now())
  on conflict (event_id, user_id) do update
    set response = excluded.response, updated_at = excluded.updated_at;
end;
$$;

create or replace function public.create_team_feedback(
  p_team_id uuid,
  p_player_id uuid,
  p_message text default '',
  p_event_id uuid default null,
  p_audio_path text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_feedback_id uuid;
  v_message text := btrim(coalesce(p_message, ''));
  v_audio_path text := nullif(btrim(coalesce(p_audio_path, '')), '');
begin
  if not (select public.is_team_coach(p_team_id)) then
    raise exception 'Only this team’s coach can send feedback.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.team_memberships
    where team_id = p_team_id and user_id = p_player_id
  ) then
    raise exception 'This player is not on the selected team.' using errcode = '42501';
  end if;
  if p_event_id is not null and not exists (
    select 1 from public.team_events
    where id = p_event_id and team_id = p_team_id
  ) then
    raise exception 'Choose an event from this team.' using errcode = '22023';
  end if;
  if char_length(v_message) > 5000 or (char_length(v_message) = 0 and v_audio_path is null) then
    raise exception 'Add a message or record a voice note.' using errcode = '22023';
  end if;
  if v_audio_path is not null and (
    split_part(v_audio_path, '/', 1) <> p_team_id::text
    or split_part(v_audio_path, '/', 2) <> p_player_id::text
    or split_part(v_audio_path, '/', 3) = ''
    or split_part(v_audio_path, '/', 4) <> ''
  ) then
    raise exception 'The voice note path is not valid for this team and player.' using errcode = '22023';
  end if;
  if v_audio_path is not null and not exists (
    select 1
    from storage.objects
    where bucket_id = 'team-feedback' and name = v_audio_path
  ) then
    raise exception 'The uploaded voice note could not be found.' using errcode = 'P0002';
  end if;

  insert into public.team_feedback (
    team_id, player_id, coach_id, event_id, message, audio_path
  )
  values (
    p_team_id, p_player_id, (select auth.uid()), p_event_id, v_message, v_audio_path
  )
  returning id into v_feedback_id;
  return v_feedback_id;
end;
$$;

create or replace function public.get_coach_player_feedback(p_team_id uuid, p_player_id uuid)
returns table(
  feedback_id uuid,
  message text,
  audio_path text,
  created_at timestamptz,
  event_id uuid,
  event_title text,
  event_starts_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.is_team_coach(p_team_id))
     or not exists (
       select 1 from public.team_memberships
       where team_id = p_team_id and user_id = p_player_id
     ) then
    raise exception 'You can only view feedback for your own team players.' using errcode = '42501';
  end if;

  return query
  select feedback.id, feedback.message, feedback.audio_path, feedback.created_at,
         feedback.event_id, event.title, event.starts_at
  from public.team_feedback as feedback
  left join public.team_events as event on event.id = feedback.event_id
  where feedback.team_id = p_team_id and feedback.player_id = p_player_id
  order by feedback.created_at;
end;
$$;

create or replace function public.get_player_feedback()
returns table(
  feedback_id uuid,
  team_id uuid,
  team_name text,
  team_color text,
  coach_name text,
  message text,
  audio_path text,
  created_at timestamptz,
  event_id uuid,
  event_title text,
  event_starts_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.user_roles
    where user_id = (select auth.uid()) and role = 'player'
  ) then
    raise exception 'Only player accounts can view player feedback.' using errcode = '42501';
  end if;

  return query
  select feedback.id, team.id, team.name, team.color,
         coalesce(coach_profile.name, coach_user.raw_user_meta_data ->> 'full_name', 'Your coach'),
         feedback.message, feedback.audio_path, feedback.created_at,
         feedback.event_id, event.title, event.starts_at
  from public.team_feedback as feedback
  join public.teams as team on team.id = feedback.team_id
  join public.team_memberships as membership
    on membership.team_id = feedback.team_id and membership.user_id = (select auth.uid())
  join auth.users as coach_user on coach_user.id = feedback.coach_id
  left join public.player_profiles as coach_profile on coach_profile.user_id = feedback.coach_id
  left join public.team_events as event on event.id = feedback.event_id
  where feedback.player_id = (select auth.uid())
  order by feedback.created_at;
end;
$$;

revoke all on function public.get_coach_calendar() from public, anon;
revoke all on function public.get_coach_team_roster(uuid) from public, anon;
revoke all on function public.get_team_calendar(uuid) from public, anon;
revoke all on function public.get_player_calendar() from public, anon;
revoke all on function public.create_team_event(uuid, text, text, timestamptz, text, text) from public, anon;
revoke all on function public.rsvp_team_event(uuid, text) from public, anon;
revoke all on function public.create_team_feedback(uuid, uuid, text, uuid, text) from public, anon;
revoke all on function public.get_coach_player_feedback(uuid, uuid) from public, anon;
revoke all on function public.get_player_feedback() from public, anon;
revoke all on function public.can_upload_team_feedback_audio(text) from public, anon;
revoke all on function public.can_read_team_feedback_audio(text) from public, anon;
revoke all on function public.can_delete_unreferenced_team_feedback_audio(text) from public, anon;
grant execute on function public.get_coach_calendar() to authenticated;
grant execute on function public.get_coach_team_roster(uuid) to authenticated;
grant execute on function public.get_team_calendar(uuid) to authenticated;
grant execute on function public.get_player_calendar() to authenticated;
grant execute on function public.create_team_event(uuid, text, text, timestamptz, text, text) to authenticated;
grant execute on function public.rsvp_team_event(uuid, text) to authenticated;
grant execute on function public.create_team_feedback(uuid, uuid, text, uuid, text) to authenticated;
grant execute on function public.get_coach_player_feedback(uuid, uuid) to authenticated;
grant execute on function public.get_player_feedback() to authenticated;
grant execute on function public.can_upload_team_feedback_audio(text) to authenticated;
grant execute on function public.can_read_team_feedback_audio(text) to authenticated;
grant execute on function public.can_delete_unreferenced_team_feedback_audio(text) to authenticated;
