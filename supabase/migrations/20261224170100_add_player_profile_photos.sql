alter table public.player_profiles
  add column if not exists avatar_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'player-avatars',
  'player-avatars',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.can_read_player_avatar(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    split_part(p_path, '/', 2) <> ''
    and split_part(p_path, '/', 3) = ''
    and exists (
      select 1
      from public.player_profiles as profile
      where profile.user_id::text = split_part(p_path, '/', 1)
        and profile.avatar_path = p_path
        and (
          profile.user_id = (select auth.uid())
          or exists (
            select 1
            from public.team_memberships as membership
            join public.teams as team on team.id = membership.team_id
            where membership.user_id = profile.user_id
              and team.coach_id = (select auth.uid())
          )
        )
    );
$$;

revoke all on function public.can_read_player_avatar(text) from public, anon;
grant execute on function public.can_read_player_avatar(text) to authenticated;

drop policy if exists "Players and their coaches can view profile photos" on storage.objects;
create policy "Players and their coaches can view profile photos"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'player-avatars'
    and (select public.can_read_player_avatar(name))
  );

drop policy if exists "Players can upload their profile photos" on storage.objects;
create policy "Players can upload their profile photos"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'player-avatars'
    and split_part(name, '/', 1) = (select auth.uid())::text
    and split_part(name, '/', 2) <> ''
    and split_part(name, '/', 3) = ''
  );

drop policy if exists "Players can replace their profile photos" on storage.objects;
create policy "Players can replace their profile photos"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'player-avatars'
    and split_part(name, '/', 1) = (select auth.uid())::text
    and split_part(name, '/', 2) <> ''
    and split_part(name, '/', 3) = ''
  )
  with check (
    bucket_id = 'player-avatars'
    and split_part(name, '/', 1) = (select auth.uid())::text
    and split_part(name, '/', 2) <> ''
    and split_part(name, '/', 3) = ''
  );

drop policy if exists "Players can remove their profile photos" on storage.objects;
create policy "Players can remove their profile photos"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'player-avatars'
    and split_part(name, '/', 1) = (select auth.uid())::text
    and split_part(name, '/', 2) <> ''
    and split_part(name, '/', 3) = ''
  );

drop function if exists public.get_coach_team_roster(uuid);
create function public.get_coach_team_roster(p_team_id uuid)
returns table(
  player_id uuid,
  player_name text,
  positions text[],
  avatar_path text,
  joined_at timestamptz
)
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
         profile.avatar_path,
         membership.joined_at
  from public.team_memberships as membership
  left join public.player_profiles as profile on profile.user_id = membership.user_id
  where membership.team_id = p_team_id
  order by membership.joined_at;
end;
$$;

revoke all on function public.get_coach_team_roster(uuid) from public, anon;
grant execute on function public.get_coach_team_roster(uuid) to authenticated;
