import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import type { CalendarEvent } from "@/components/TeamCalendar";
import type { FeedbackMessage } from "@/components/FeedbackTimeline";
import { createClient } from "@/lib/supabase/server";
import CoachPlayerFeedback from "./CoachPlayerFeedback";
import PlayerTeamProfile from "./PlayerTeamProfile";

type CoachTeamRow = {
  team_id: string;
  team_name: string;
  team_color: string;
};
type CoachRosterRow = {
  player_id: string;
  player_name: string;
  positions: string[];
  avatar_path: string | null;
  joined_at: string;
};

async function ProtectedCoachPlayer({
  params,
}: {
  params: Promise<{ teamId: string; playerId: string }>;
}) {
  await connection();
  const { teamId, playerId } = await params;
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

  const { data: teamRows, error: teamError } = await supabase.rpc("get_coach_teams");
  if (teamError) throw teamError;
  const team = (teamRows ?? []).find((item: CoachTeamRow) => item.team_id === teamId) as CoachTeamRow | undefined;
  if (!team) notFound();

  const [
    { data: rosterRows, error: rosterError },
    { data: eventRows, error: eventError },
    { data: feedbackRows, error: feedbackError },
  ] = await Promise.all([
    supabase.rpc("get_coach_team_roster", { p_team_id: teamId }),
    supabase.rpc("get_team_calendar", { p_team_id: teamId }),
    supabase.rpc("get_coach_player_feedback", { p_team_id: teamId, p_player_id: playerId }),
  ]);
  if (rosterError) throw rosterError;
  if (eventError) throw eventError;
  if (feedbackError) throw feedbackError;

  const player = (rosterRows ?? []).find((item: CoachRosterRow) => item.player_id === playerId) as CoachRosterRow | undefined;
  if (!player) notFound();

  let avatar_url: string | null = null;
  if (player.avatar_path) {
    const { data, error: avatarError } = await supabase.storage
      .from("player-avatars")
      .createSignedUrl(player.avatar_path, 3600);
    if (avatarError) throw avatarError;
    avatar_url = data.signedUrl;
  }

  const events: CalendarEvent[] = (eventRows ?? []).map((event: CalendarEvent) => event);
  const messages: FeedbackMessage[] = (feedbackRows ?? []).map((item: FeedbackMessage) => ({
    ...item,
    team_id: teamId,
    team_name: team.team_name,
    team_color: team.team_color,
  }));

  return (
    <PlayerTeamProfile
      teamId={teamId}
      teamName={team.team_name}
      teamColor={team.team_color}
      player={{ ...player, avatar_url }}
      canSwitchToPlayer={account?.role === "player"}
    >
      <CoachPlayerFeedback
        teamId={teamId}
        playerId={playerId}
        teamName={team.team_name}
        playerName={player.player_name}
        events={events}
        initialMessages={messages}
      />
    </PlayerTeamProfile>
  );
}

export default async function CoachPlayerPage({
  params,
}: {
  params: Promise<{ teamId: string; playerId: string }>;
}) {
  return (
    <Suspense fallback={<main className="workspace auth-loading" role="status">Loading player profile...</main>}>
      <ProtectedCoachPlayer params={params} />
    </Suspense>
  );
}
