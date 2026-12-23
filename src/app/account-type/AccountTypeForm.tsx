"use client";

import { ArrowRight, Shield, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

type AccountRole = "player" | "coach";

export default function AccountTypeForm() {
  const router = useRouter();
  const [savingRole, setSavingRole] = useState<AccountRole | null>(null);
  const [error, setError] = useState("");

  async function chooseRole(role: AccountRole) {
    let destinationRole = role;
    setSavingRole(role);
    setError("");

    try {
      const supabase = createClient();
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user) throw new Error("Please sign in again.");

      const { error: roleError } = await supabase
        .from("user_roles")
        .insert({ user_id: user.id, role });

      if (roleError) {
        if (roleError.code !== "23505") throw roleError;

        const { data: existingRole, error: lookupError } = await supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", user.id)
          .maybeSingle();
        if (lookupError) throw lookupError;
        if (existingRole?.role !== "player" && existingRole?.role !== "coach") {
          throw roleError;
        }
        destinationRole = existingRole.role;
      }

      router.replace(destinationRole === "coach" ? "/coach/create-team" : "/profile");
      router.refresh();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save your account type.");
      setSavingRole(null);
    }
  }

  return (
    <section className="account-type-card">
      <div className="eyebrow"><span className="live-dot" /> WELCOME TO NEXTLEVEL</div>
      <h1>How will you use NextLevel?</h1>
      <p>Choose the experience that fits you. You can join a team as a player or create one as a coach.</p>
      <div className="account-type-options">
        <button
          className="account-type-option"
          type="button"
          disabled={savingRole !== null}
          onClick={() => void chooseRole("player")}
        >
          <span className="account-type-icon"><UserRound size={21} /></span>
          <span className="account-type-copy">
            <strong>{savingRole === "player" ? "Setting up player..." : "I’m a player"}</strong>
            <small>Create your player profile and training plan.</small>
          </span>
          <ArrowRight size={17} aria-hidden="true" />
        </button>
        <button
          className="account-type-option"
          type="button"
          disabled={savingRole !== null}
          onClick={() => void chooseRole("coach")}
        >
          <span className="account-type-icon account-type-coach-icon"><Shield size={21} /></span>
          <span className="account-type-copy">
            <strong>{savingRole === "coach" ? "Setting up coach..." : "I’m a coach"}</strong>
            <small>Create a team and invite players with a join code.</small>
          </span>
          <ArrowRight size={17} aria-hidden="true" />
        </button>
      </div>
      {error && <p className="profile-error" role="alert">{error}</p>}
      <p className="account-type-note">Your choice is saved to your account.</p>
    </section>
  );
}
