import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { FeedbackMessage } from "@/components/FeedbackTimeline";
import { createClient } from "@/lib/supabase/server";
import PlayerFeedback from "./PlayerFeedback";

async function ProtectedPlayerFeedback() {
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

  const { data, error } = await supabase.rpc("get_player_feedback");
  if (error) throw error;
  const messages: FeedbackMessage[] = (data ?? []).map((item: FeedbackMessage) => item);

  return <PlayerFeedback messages={messages} canSwitchToCoach={account.coach_enabled === true} />;
}

export default function PlayerFeedbackPage() {
  return (
    <Suspense fallback={<main className="workspace auth-loading" role="status">Loading your feedback...</main>}>
      <ProtectedPlayerFeedback />
    </Suspense>
  );
}
