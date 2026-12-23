import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { CoachTeam } from "../CoachDashboard";
import TeamManager from "./TeamManager";

type CoachTeamRow = {
  team_id: string;
  team_name: string;
  join_code: string;
  team_color: string;
  player_count: number;
};

async function ProtectedTeamManager() {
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
  if (account?.role !== "coach" && account?.coach_enabled !== true) {
    redirect(account?.role === "player" ? "/session-builder" : "/account-type");
  }

  const { data, error } = await supabase.rpc("get_coach_teams");
  if (error) throw error;
  const teams: CoachTeam[] = (data ?? []).map((team: CoachTeamRow) => ({
    id: team.team_id,
    name: team.team_name,
    joinCode: team.join_code,
    color: team.team_color,
    playerCount: Number(team.player_count),
  }));

  return <TeamManager initialTeams={teams} />;
}

export default function ManageTeamsPage() {
  return (
    <Suspense fallback={<main className="workspace auth-loading" role="status">Loading your teams...</main>}>
      <ProtectedTeamManager />
    </Suspense>
  );
}
