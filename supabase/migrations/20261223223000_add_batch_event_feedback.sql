create or replace function public.create_team_event_feedback_batch(
  p_team_id uuid,
  p_event_id uuid,
  p_feedback jsonb
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inserted_count integer;
begin
  if not (select public.is_team_coach(p_team_id)) then
    raise exception 'Only this team’s coach can send event feedback.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.team_events
    where id = p_event_id and team_id = p_team_id
  ) then
    raise exception 'Choose an event from this team.' using errcode = '22023';
  end if;
  if p_feedback is null or jsonb_typeof(p_feedback) <> 'array' then
    raise exception 'Add between 1 and 100 player feedback drafts.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_feedback) not between 1 and 100 then
    raise exception 'Add between 1 and 100 player feedback drafts.' using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_feedback) as draft(player_id uuid, message text)
    where draft.player_id is null
       or draft.message is null
       or char_length(btrim(draft.message)) not between 1 and 5000
  ) then
    raise exception 'Each player draft must contain 1 to 5000 characters.' using errcode = '22023';
  end if;

  if exists (
    select draft.player_id
    from jsonb_to_recordset(p_feedback) as draft(player_id uuid, message text)
    group by draft.player_id
    having count(*) > 1
  ) then
    raise exception 'Only one feedback draft per player is allowed.' using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_feedback) as draft(player_id uuid, message text)
    where not exists (
      select 1 from public.team_memberships as membership
      where membership.team_id = p_team_id and membership.user_id = draft.player_id
    )
  ) then
    raise exception 'Every selected player must belong to this team.' using errcode = '42501';
  end if;

  insert into public.team_feedback (
    team_id, player_id, coach_id, event_id, message
  )
  select p_team_id, draft.player_id, (select auth.uid()), p_event_id, btrim(draft.message)
  from jsonb_to_recordset(p_feedback) as draft(player_id uuid, message text);

  get diagnostics v_inserted_count = row_count;
  return v_inserted_count;
end;
$$;

revoke all on function public.create_team_event_feedback_batch(uuid, uuid, jsonb) from public, anon;
grant execute on function public.create_team_event_feedback_batch(uuid, uuid, jsonb) to authenticated;
