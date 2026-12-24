import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import CoachTeamDetail, { type CoachRosterPlayer } from "./CoachTeamDetail";
import type { CalendarEvent } from "@/components/TeamCalendar";
import { createClient } from "@/lib/supabase/server";

type CoachTeamRow = {
  team_id: string;
  team_name: string;
  join_code: string;
  team_color: string;
  player_count: number;
};

type CoachRosterRow = {
  player_id: string;
  player_name: string;
  positions: string[];
  avatar_path: string | null;
  joined_at: string;
};

async function ProtectedCoachTeam({
  params,
}: {
  params: Promise<{ teamId: string }>;
}) {
  await connection();
  const { teamId } = await params;
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!user) redirect("/");

  const { data: account, error: roleError } = await supabase
    .from("user_roles")
    .select("role, coach_enabled")
    .eq("user_id", user.id)
    .maybeSingle();
  if (roleError) throw roleError;
  if (account?.role !== "coach" && account?.coach_enabled !== true) {
    redirect(account?.role === "player" ? "/session-builder" : "/account-type");
  }

  const { data: teamRows, error: teamsError } = await supabase.rpc("get_coach_teams");
  if (teamsError) throw teamsError;
  const team = (teamRows ?? []).find((item: CoachTeamRow) => item.team_id === teamId) as CoachTeamRow | undefined;
  if (!team) notFound();

  const [{ data: rosterRows, error: rosterError }, { data: eventRows, error: eventsError }] = await Promise.all([
    supabase.rpc("get_coach_team_roster", { p_team_id: teamId }),
    supabase.rpc("get_team_calendar", { p_team_id: teamId }),
  ]);
  if (rosterError) throw rosterError;
  if (eventsError) throw eventsError;

  const players: CoachRosterPlayer[] = await Promise.all((rosterRows ?? []).map(async (player: CoachRosterRow) => {
    let avatar_url: string | null = null;
    if (player.avatar_path) {
      const { data, error: avatarError } = await supabase.storage
        .from("player-avatars")
        .createSignedUrl(player.avatar_path, 3600);
      if (avatarError) throw avatarError;
      avatar_url = data.signedUrl;
    }
    return {
      player_id: player.player_id,
      player_name: player.player_name,
      positions: player.positions,
      avatar_url,
      joined_at: player.joined_at,
    };
  }));
  const events: CalendarEvent[] = (eventRows ?? []).map((event: CalendarEvent) => event);

  return (
    <CoachTeamDetail
      team={{
        id: team.team_id,
        name: team.team_name,
        joinCode: team.join_code,
        color: team.team_color,
        playerCount: team.player_count,
      }}
      players={players}
      initialEvents={events}
      canSwitchToPlayer={account?.role === "player"}
    />
  );
}

export default async function CoachTeamPage({
  params,
}: {
  params: Promise<{ teamId: string }>;
}) {
  return (
    <Suspense fallback={<main className="workspace auth-loading" role="status">Loading your team...</main>}>
      <ProtectedCoachTeam params={params} />
    </Suspense>
  );
}
