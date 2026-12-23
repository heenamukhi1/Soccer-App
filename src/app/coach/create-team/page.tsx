import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import CreateTeamForm from "./CreateTeamForm";

async function ProtectedCreateTeamPage() {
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

  return <CreateTeamForm />;
}

export default function CreateTeamPage() {
  return (
    <Suspense fallback={<main className="workspace auth-loading" role="status">Loading team setup...</main>}>
      <ProtectedCreateTeamPage />
    </Suspense>
  );
}
