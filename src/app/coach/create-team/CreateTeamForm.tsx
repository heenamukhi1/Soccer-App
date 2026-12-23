"use client";

import { Activity, ArrowLeft, ArrowRight, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import SignOutButton from "@/app/sign-out-button";
import { createClient } from "@/lib/supabase/client";

function failureMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error && typeof error.message === "string") {
    return error.message;
  }
  return "Could not create the team.";
}

export default function CreateTeamForm() {
  const router = useRouter();
  const [teamName, setTeamName] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  async function createTeam(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreating(true);
    setError("");

    try {
      const supabase = createClient();
      const { error: createError } = await supabase.rpc("create_coach_team", {
        p_team_name: teamName.trim(),
      });
      if (createError) throw createError;
      router.replace("/coach");
      router.refresh();
    } catch (createError) {
      setError(failureMessage(createError));
      setCreating(false);
    }
  }

  return (
    <main className="workspace coach-page">
      <header className="topbar">
        <Link className="brand" href="/coach" aria-label="Coach dashboard">
          <span className="brand-mark" aria-hidden="true"><Activity size={20} strokeWidth={2.6} /></span>
          <span className="brand-name">Next<span>Level</span></span>
          <span className="brand-divider" aria-hidden="true" />
          <span className="brand-tagline">COACH STUDIO</span>
        </Link>
        <div className="topbar-right"><SignOutButton /></div>
      </header>

      <section className="coach-create-page-card">
        <Link className="coach-back-link" href="/coach/manage"><ArrowLeft size={15} /> Manage your teams</Link>
        <div className="eyebrow"><span className="live-dot" /> TEAM SETUP</div>
        <h1>Create your <span>team.</span></h1>
        <p>Give your team a name. We’ll create a private join code and choose a soft team color automatically.</p>
        <form className="coach-create-form" onSubmit={createTeam}>
          <label>
            <span>Team name</span>
            <input
              value={teamName}
              onChange={(event) => setTeamName(event.target.value)}
              placeholder="e.g. Northside U16"
              maxLength={80}
              required
            />
          </label>
          <button className="profile-save-button" type="submit" disabled={creating}>
            <Plus size={16} aria-hidden="true" />
            {creating ? "Creating team..." : "Create team"}
          </button>
          {error && <p className="profile-error" role="alert">{error}</p>}
        </form>
        <div className="coach-create-page-footer">
          <span>You can create a team later, too.</span>
          <Link className="coach-continue-button" href="/coach">
            Continue to coach dashboard <ArrowRight size={15} />
          </Link>
        </div>
      </section>
      <footer className="page-footer"><span>NextLevel <span>COACH STUDIO</span></span><span>BETTER SESSIONS. BETTER PLAYERS.</span></footer>
    </main>
  );
}
