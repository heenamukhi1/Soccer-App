import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import ProfileForm from "./ProfileForm";
import type { PlayerTeam } from "./TeamMemberships";

async function ProtectedProfile() {
  await connection();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) redirect("/");

  const { data: account, error: roleError } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();
  if (roleError) throw roleError;
  if (account?.role !== "player") redirect(account?.role === "coach" ? "/coach" : "/account-type");

  const { data: profile, error: profileError } = await supabase
    .from("player_profiles")
    .select("name, position, positions, preferred_foot, age, avatar_path")
    .eq("user_id", user.id)
    .maybeSingle();
  if (profileError) throw profileError;

  let avatarUrl: string | null = null;
  if (profile?.avatar_path) {
    const { data, error: avatarError } = await supabase.storage
      .from("player-avatars")
      .createSignedUrl(profile.avatar_path, 3600);
    if (avatarError) throw avatarError;
    avatarUrl = data.signedUrl;
  }

  const { data: teamRows, error: teamsError } = await supabase.rpc("get_player_teams");
  if (teamsError) throw teamsError;
  const teams: PlayerTeam[] = (teamRows ?? []).map((team: { team_id: string; team_name: string }) => ({
    id: team.team_id,
    name: team.team_name,
  }));

  return <ProfileForm profile={profile ? { ...profile, avatar_url: avatarUrl } : null} teams={teams} />;
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<main className="workspace auth-loading" role="status">Loading your profile...</main>}>
      <ProtectedProfile />
    </Suspense>
  );
}
