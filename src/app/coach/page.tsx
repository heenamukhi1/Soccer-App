import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import CoachDashboard, { type CoachTeam } from "./CoachDashboard";
import type { CalendarEvent } from "@/components/TeamCalendar";

type CoachTeamRow = {
  team_id: string;
  team_name: string;
  join_code: string;
  team_color: string;
  player_count: number;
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
  const { data: eventRows, error: eventsError } = await supabase.rpc("get_coach_calendar");
  if (eventsError) throw eventsError;

  const teams: CoachTeam[] = (teamRows ?? []).map((team: CoachTeamRow) => ({
    id: team.team_id,
    name: team.team_name,
    joinCode: team.join_code,
    color: team.team_color,
    playerCount: Number(team.player_count),
  }));
  const events: CalendarEvent[] = (eventRows ?? []).map((event: CalendarEvent) => event);

  return (
    <CoachDashboard
      initialTeams={teams}
      initialEvents={events}
      canSwitchToPlayer={account?.role === "player"}
    />
  );
}

export default function CoachPage() {
  return (
    <Suspense fallback={<main className="workspace auth-loading" role="status">Loading your coach dashboard...</main>}>
      <ProtectedCoachDashboard />
    </Suspense>
  );
}
