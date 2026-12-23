import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import CoachDashboard, { type CoachTeam } from "./CoachDashboard";

type CoachTeamRow = {
  team_id: string;
  team_name: string;
  join_code: string;
};
type CoachRosterRow = {
  player_name: string;
  joined_at: string;
};

async function ProtectedCoachDashboard() {
  await connection();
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
  const canCoach = account?.role === "coach" || account?.coach_enabled === true;
  if (!canCoach) redirect(account?.role === "player" ? "/session-builder" : "/account-type");

  const { data: teamRows, error: teamsError } = await supabase.rpc("get_coach_teams");
  if (teamsError) throw teamsError;

  const teams: CoachTeam[] = await Promise.all((teamRows ?? []).map(async (team: CoachTeamRow) => {
    const { data: rosterRows, error: rosterError } = await supabase.rpc(
      "get_coach_team_roster",
      { p_team_id: team.team_id },
    );
    if (rosterError) {
      console.error("[coach] Could not load team roster", { teamId: team.team_id, error: rosterError });
      throw new Error("Could not load your team roster.");
    }

    return {
      id: team.team_id,
      name: team.team_name,
      joinCode: team.join_code,
      players: (rosterRows ?? []).map((player: CoachRosterRow) => ({
        name: player.player_name,
        joinedAt: player.joined_at,
      })),
    };
  }));

  return <CoachDashboard initialTeams={teams} canSwitchToPlayer={account?.role === "player"} />;
}

export default function CoachPage() {
  return (
    <Suspense fallback={<main className="workspace auth-loading" role="status">Loading your coach dashboard...</main>}>
      <ProtectedCoachDashboard />
    </Suspense>
  );
}
