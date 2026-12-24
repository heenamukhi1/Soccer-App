alter table public.team_events
  drop constraint if exists team_events_event_type_check;

alter table public.team_events
  add constraint team_events_event_type_check
  check (event_type in ('practice', 'game', 'other'));

drop function if exists public.create_team_event(uuid, text, text, timestamptz, text, text);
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

  if p_event_type is null or p_event_type not in ('practice', 'game', 'other') then
    raise exception 'Choose practice, game, or other.' using errcode = '22023';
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

revoke all on function public.create_team_event(uuid, text, text, timestamptz, text, text) from public, anon;
grant execute on function public.create_team_event(uuid, text, text, timestamptz, text, text) to authenticated;
