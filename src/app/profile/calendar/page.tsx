import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { CalendarEvent } from "@/components/TeamCalendar";
import { createClient } from "@/lib/supabase/server";
import PlayerCalendar from "./PlayerCalendar";

async function ProtectedPlayerCalendar() {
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
  if (account?.role !== "player") redirect(account?.role === "coach" ? "/coach" : "/account-type");

  const { data, error } = await supabase.rpc("get_player_calendar");
  if (error) throw error;
  const events: CalendarEvent[] = (data ?? []).map((event: CalendarEvent) => event);

  return <PlayerCalendar events={events} canSwitchToCoach={account.coach_enabled === true} />;
}

export default function PlayerCalendarPage() {
  return (
    <Suspense fallback={<main className="workspace auth-loading" role="status">Loading your team calendar...</main>}>
      <ProtectedPlayerCalendar />
    </Suspense>
  );
}
