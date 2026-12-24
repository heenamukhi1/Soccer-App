create table if not exists public.team_game_videos (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  event_id uuid not null unique references public.team_events(id) on delete cascade,
  coach_id uuid not null references auth.users(id) on delete cascade,
  storage_path text not null unique,
  file_name text not null check (char_length(file_name) between 1 and 255),
  created_at timestamptz not null default now()
);

create index if not exists team_game_videos_team_created_idx
  on public.team_game_videos(team_id, created_at desc);

create table if not exists public.team_game_video_notes (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references public.team_game_videos(id) on delete cascade,
  player_id uuid not null references auth.users(id) on delete cascade,
  timestamp_seconds numeric(9, 2) not null check (timestamp_seconds between 0 and 21600),
  note text not null check (char_length(btrim(note)) between 1 and 1000),
  include_in_analysis boolean not null default false,
  analyzed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists team_game_video_notes_player_recent_idx
  on public.team_game_video_notes(player_id, created_at desc)
  where include_in_analysis and analyzed_at is null;
create index if not exists team_game_video_notes_video_player_idx
  on public.team_game_video_notes(video_id, player_id, created_at);

alter table public.team_game_videos enable row level security;
alter table public.team_game_video_notes enable row level security;
revoke all on public.team_game_videos, public.team_game_video_notes from anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'team-game-footage',
  'team-game-footage',
  false,
  262144000,
  array['video/mp4', 'video/quicktime']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.can_upload_team_game_footage(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.teams as team
    join public.team_events as event on event.team_id = team.id
    where team.id::text = split_part(p_path, '/', 1)
      and event.id::text = split_part(p_path, '/', 2)
      and team.coach_id = (select auth.uid())
      and event.event_type = 'game'
      and split_part(p_path, '/', 3) = (select auth.uid())::text
      and split_part(p_path, '/', 4) ~ '^[0-9a-f-]{36}\.(mp4|mov)$'
      and split_part(p_path, '/', 5) = ''
  );
$$;

create or replace function public.can_read_team_game_footage(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.team_game_videos as video
    where video.storage_path = p_path
      and (
        video.coach_id = (select auth.uid())
        or exists (
          select 1 from public.team_memberships as membership
          where membership.team_id = video.team_id
            and membership.user_id = (select auth.uid())
        )
      )
  );
$$;

create or replace function public.can_delete_team_game_footage(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.teams as team
    join public.team_events as event on event.team_id = team.id
    where team.id::text = split_part(p_path, '/', 1)
      and event.id::text = split_part(p_path, '/', 2)
      and team.coach_id = (select auth.uid())
      and event.event_type = 'game'
      and split_part(p_path, '/', 3) = (select auth.uid())::text
      and split_part(p_path, '/', 4) ~ '^[0-9a-f-]{36}\.(mp4|mov)$'
      and split_part(p_path, '/', 5) = ''
  );
$$;

drop policy if exists "Coaches upload team game footage" on storage.objects;
create policy "Coaches upload team game footage"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'team-game-footage'
    and (select public.can_upload_team_game_footage(name))
  );

drop policy if exists "Team members view shared game footage" on storage.objects;
create policy "Team members view shared game footage"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'team-game-footage'
    and (select public.can_read_team_game_footage(name))
  );

drop policy if exists "Coaches remove team game footage" on storage.objects;
create policy "Coaches remove team game footage"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'team-game-footage'
    and (select public.can_delete_team_game_footage(name))
  );

create or replace function public.attach_team_game_video(
  p_team_id uuid,
  p_event_id uuid,
  p_storage_path text,
  p_file_name text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_video_id uuid;
begin
  if not (select public.is_team_coach(p_team_id)) then
    raise exception 'Only this team’s coach can share game footage.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.team_events
    where id = p_event_id and team_id = p_team_id and event_type = 'game'
  ) then
    raise exception 'Choose a game from this team.' using errcode = '22023';
  end if;
  if char_length(coalesce(p_file_name, '')) not between 1 and 255
     or p_storage_path !~ (
       '^' || p_team_id::text || '/' || p_event_id::text || '/'
       || (select auth.uid())::text || '/[0-9a-f-]{36}\.(mp4|mov)$'
     ) then
    raise exception 'The uploaded video path is invalid.' using errcode = '22023';
  end if;
  if not exists (
    select 1 from storage.objects
    where bucket_id = 'team-game-footage' and name = p_storage_path
  ) then
    raise exception 'The uploaded game footage could not be found.' using errcode = 'P0002';
  end if;

  insert into public.team_game_videos(team_id, event_id, coach_id, storage_path, file_name)
  values (p_team_id, p_event_id, (select auth.uid()), p_storage_path, p_file_name)
  returning id into v_video_id;
  return v_video_id;
end;
$$;

create or replace function public.delete_team_game_video(p_video_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_storage_path text;
begin
  select video.storage_path into v_storage_path
  from public.team_game_videos as video
  join public.teams as team on team.id = video.team_id
  where video.id = p_video_id and team.coach_id = (select auth.uid());

  if v_storage_path is null then
    raise exception 'You can only remove footage shared by your own team.' using errcode = '42501';
  end if;

  if exists (
    select 1 from storage.objects
    where bucket_id = 'team-game-footage' and name = v_storage_path
  ) then
    raise exception 'Remove the stored video before detaching its feedback entry.' using errcode = '55000';
  end if;

  delete from public.team_game_videos where id = p_video_id;
  return v_storage_path;
end;
$$;

create or replace function public.get_coach_team_game_videos(p_team_id uuid)
returns table(video_id uuid, event_id uuid, video_path text, file_name text, created_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.is_team_coach(p_team_id)) then
    raise exception 'Only this team’s coach can view its shared game footage.' using errcode = '42501';
  end if;
  return query
  select video.id, video.event_id, video.storage_path, video.file_name, video.created_at
  from public.team_game_videos as video
  where video.team_id = p_team_id
  order by video.created_at desc;
end;
$$;

create or replace function public.get_player_game_videos()
returns table(
  video_id uuid,
  video_path text,
  file_name text,
  team_id uuid,
  team_name text,
  team_color text,
  coach_name text,
  event_id uuid,
  event_title text,
  event_starts_at timestamptz,
  created_at timestamptz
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
    raise exception 'Only players can view shared game footage.' using errcode = '42501';
  end if;

  return query
  select video.id, video.storage_path, video.file_name, team.id, team.name, team.color,
         coalesce(profile.name, coach_user.raw_user_meta_data ->> 'full_name', 'Your coach'),
         event.id, event.title, event.starts_at, video.created_at
  from public.team_game_videos as video
  join public.teams as team on team.id = video.team_id
  join public.team_events as event on event.id = video.event_id and event.event_type = 'game'
  join public.team_memberships as membership
    on membership.team_id = team.id and membership.user_id = (select auth.uid())
  join auth.users as coach_user on coach_user.id = video.coach_id
  left join public.player_profiles as profile on profile.user_id = video.coach_id
  order by video.created_at desc;
end;
$$;

create or replace function public.create_team_game_video_note(
  p_video_id uuid,
  p_timestamp_seconds numeric,
  p_note text,
  p_include_in_analysis boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note_id uuid;
  v_note text := btrim(coalesce(p_note, ''));
begin
  if not exists (
    select 1 from public.user_roles
    where user_id = (select auth.uid()) and role = 'player'
  ) then
    raise exception 'Only players can add notes to game footage.' using errcode = '42501';
  end if;
  if not exists (
    select 1
    from public.team_game_videos as video
    join public.team_memberships as membership on membership.team_id = video.team_id
    where video.id = p_video_id and membership.user_id = (select auth.uid())
  ) then
    raise exception 'Join the team to add notes to its game footage.' using errcode = '42501';
  end if;
  if p_timestamp_seconds is null or p_timestamp_seconds < 0 or p_timestamp_seconds > 21600
     or char_length(v_note) not between 1 and 1000 then
    raise exception 'Add a valid timestamp and a note of 1 to 1000 characters.' using errcode = '22023';
  end if;

  insert into public.team_game_video_notes(
    video_id, player_id, timestamp_seconds, note, include_in_analysis
  )
  values (
    p_video_id, (select auth.uid()), p_timestamp_seconds, v_note,
    coalesce(p_include_in_analysis, false)
  )
  returning id into v_note_id;
  return v_note_id;
end;
$$;

create or replace function public.get_team_game_video_notes(
  p_video_id uuid,
  p_player_id uuid
)
returns table(
  note_id uuid,
  timestamp_seconds numeric,
  note text,
  include_in_analysis boolean,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_team_id uuid;
begin
  select video.team_id into v_team_id
  from public.team_game_videos as video
  where video.id = p_video_id;
  if v_team_id is null or not exists (
    select 1 from public.team_memberships
    where team_id = v_team_id and user_id = p_player_id
  ) then
    raise exception 'This player cannot access the selected game footage.' using errcode = '42501';
  end if;
  if (select auth.uid()) <> p_player_id
     and not (select public.is_team_coach(v_team_id)) then
    raise exception 'You can only view your own video notes.' using errcode = '42501';
  end if;

  return query
  select note.id, note.timestamp_seconds, note.note, note.include_in_analysis, note.created_at
  from public.team_game_video_notes as note
  where note.video_id = p_video_id and note.player_id = p_player_id
  order by note.timestamp_seconds, note.created_at;
end;
$$;

create or replace function public.get_player_recent_game_video_notes()
returns table(
  note_id uuid,
  timestamp_seconds numeric,
  note text,
  event_title text,
  event_starts_at timestamptz,
  created_at timestamptz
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
    raise exception 'Only players can include their game notes in analysis.' using errcode = '42501';
  end if;

  return query
  select note.id, note.timestamp_seconds, note.note, event.title, event.starts_at, note.created_at
  from public.team_game_video_notes as note
  join public.team_game_videos as video on video.id = note.video_id
  join public.team_events as event on event.id = video.event_id
  join public.team_memberships as membership
    on membership.team_id = video.team_id and membership.user_id = (select auth.uid())
  where note.player_id = (select auth.uid())
    and note.include_in_analysis
    and note.analyzed_at is null
    and note.created_at >= now() - interval '14 days'
  order by note.created_at
  limit 100;
end;
$$;

create or replace function public.mark_player_game_video_notes_analyzed(p_note_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_note_ids is null or cardinality(p_note_ids) > 100 then
    raise exception 'The game-note selection is invalid.' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.user_roles
    where user_id = (select auth.uid()) and role = 'player'
  ) then
    raise exception 'Only players can mark game notes as analyzed.' using errcode = '42501';
  end if;
  update public.team_game_video_notes
  set analyzed_at = now()
  where id = any(p_note_ids)
    and player_id = (select auth.uid())
    and include_in_analysis
    and analyzed_at is null;
end;
$$;

drop function if exists public.get_coach_player_feedback(uuid, uuid);
create function public.get_coach_player_feedback(p_team_id uuid, p_player_id uuid)
returns table(
  feedback_id uuid,
  message text,
  audio_path text,
  created_at timestamptz,
  event_id uuid,
  event_title text,
  event_starts_at timestamptz,
  video_id uuid,
  video_path text,
  video_file_name text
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
         feedback.event_id, event.title, event.starts_at,
         null::uuid, null::text, null::text
  from public.team_feedback as feedback
  left join public.team_events as event on event.id = feedback.event_id
  where feedback.team_id = p_team_id and feedback.player_id = p_player_id
  union all
  select video.id, 'Game footage shared by your coach.', null::text, video.created_at,
         event.id, event.title, event.starts_at,
         video.id, video.storage_path, video.file_name
  from public.team_game_videos as video
  join public.team_events as event on event.id = video.event_id
  join public.team_memberships as membership on membership.team_id = video.team_id
  where video.team_id = p_team_id and membership.user_id = p_player_id
  order by 4;
end;
$$;

drop function if exists public.get_player_feedback();
create function public.get_player_feedback()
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
  event_starts_at timestamptz,
  video_id uuid,
  video_path text,
  video_file_name text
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
         feedback.event_id, event.title, event.starts_at,
         null::uuid, null::text, null::text
  from public.team_feedback as feedback
  join public.teams as team on team.id = feedback.team_id
  join public.team_memberships as membership
    on membership.team_id = feedback.team_id and membership.user_id = (select auth.uid())
  join auth.users as coach_user on coach_user.id = feedback.coach_id
  left join public.player_profiles as coach_profile on coach_profile.user_id = feedback.coach_id
  left join public.team_events as event on event.id = feedback.event_id
  where feedback.player_id = (select auth.uid())
  union all
  select video.id, team.id, team.name, team.color,
         coalesce(coach_profile.name, coach_user.raw_user_meta_data ->> 'full_name', 'Your coach'),
         'Game footage shared by your coach.', null::text, video.created_at,
         event.id, event.title, event.starts_at,
         video.id, video.storage_path, video.file_name
  from public.team_game_videos as video
  join public.teams as team on team.id = video.team_id
  join public.team_events as event on event.id = video.event_id
  join public.team_memberships as membership
    on membership.team_id = team.id and membership.user_id = (select auth.uid())
  join auth.users as coach_user on coach_user.id = video.coach_id
  left join public.player_profiles as coach_profile on coach_profile.user_id = video.coach_id
  order by 8;
end;
$$;

revoke all on function public.can_upload_team_game_footage(text) from public, anon;
revoke all on function public.can_read_team_game_footage(text) from public, anon;
revoke all on function public.can_delete_team_game_footage(text) from public, anon;
revoke all on function public.attach_team_game_video(uuid, uuid, text, text) from public, anon;
revoke all on function public.delete_team_game_video(uuid) from public, anon;
revoke all on function public.get_coach_team_game_videos(uuid) from public, anon;
revoke all on function public.get_player_game_videos() from public, anon;
revoke all on function public.create_team_game_video_note(uuid, numeric, text, boolean) from public, anon;
revoke all on function public.get_team_game_video_notes(uuid, uuid) from public, anon;
revoke all on function public.get_player_recent_game_video_notes() from public, anon;
revoke all on function public.mark_player_game_video_notes_analyzed(uuid[]) from public, anon;
revoke all on function public.get_coach_player_feedback(uuid, uuid) from public, anon;
revoke all on function public.get_player_feedback() from public, anon;

grant execute on function public.can_upload_team_game_footage(text) to authenticated;
grant execute on function public.can_read_team_game_footage(text) to authenticated;
grant execute on function public.can_delete_team_game_footage(text) to authenticated;
grant execute on function public.attach_team_game_video(uuid, uuid, text, text) to authenticated;
grant execute on function public.delete_team_game_video(uuid) to authenticated;
grant execute on function public.get_coach_team_game_videos(uuid) to authenticated;
grant execute on function public.get_player_game_videos() to authenticated;
grant execute on function public.create_team_game_video_note(uuid, numeric, text, boolean) to authenticated;
grant execute on function public.get_team_game_video_notes(uuid, uuid) to authenticated;
grant execute on function public.get_player_recent_game_video_notes() to authenticated;
grant execute on function public.mark_player_game_video_notes_analyzed(uuid[]) to authenticated;
grant execute on function public.get_coach_player_feedback(uuid, uuid) to authenticated;
grant execute on function public.get_player_feedback() to authenticated;
