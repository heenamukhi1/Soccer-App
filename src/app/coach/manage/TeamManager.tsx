"use client";

import { Activity, ArrowLeft, ArrowRight, Clipboard, ExternalLink, Plus, Save, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import SignOutButton from "@/app/sign-out-button";
import type { CoachTeam } from "../CoachDashboard";
import { createClient } from "@/lib/supabase/client";

function failureMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error && typeof error.message === "string") {
    return error.message;
  }
  return "Could not save the team name.";
}

export default function TeamManager({ initialTeams }: { initialTeams: CoachTeam[] }) {
  const [teams, setTeams] = useState(initialTeams);
  const [drafts, setDrafts] = useState(() => new Map(initialTeams.map((team) => [team.id, team.name])));
  const [savingTeamId, setSavingTeamId] = useState("");
  const [copiedTeamId, setCopiedTeamId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function saveTeamName(team: CoachTeam) {
    const name = drafts.get(team.id)?.trim() ?? "";
    setError("");
    setNotice("");
    setSavingTeamId(team.id);
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.rpc("update_team_name", {
        p_team_id: team.id,
        p_team_name: name,
      });
      if (updateError) throw updateError;
      setTeams((current) => current.map((item) => item.id === team.id ? { ...item, name } : item));
      setNotice(`Updated ${name}.`);
    } catch (updateError) {
      setError(failureMessage(updateError));
    } finally {
      setSavingTeamId("");
    }
  }

  async function copyCode(team: CoachTeam) {
    setError("");
    try {
      await navigator.clipboard.writeText(team.joinCode.match(/.{1,4}/g)?.join("-") ?? team.joinCode);
      setCopiedTeamId(team.id);
      window.setTimeout(() => setCopiedTeamId(""), 1800);
    } catch (copyError) {
      setError(failureMessage(copyError));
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

      <div className="team-detail-back-row">
        <Link className="coach-back-link" href="/coach"><ArrowLeft size={15} /> Coach dashboard</Link>
      </div>
      <section className="coach-heading coach-manager-heading">
        <div>
          <div className="eyebrow"><span className="live-dot" /> TEAM MANAGEMENT</div>
          <h1>Manage your <span>teams.</span></h1>
          <p>Edit team names, share join codes, and open each team’s roster and calendar.</p>
        </div>
        <Link className="coach-add-team-button" href="/coach/create-team"><Plus size={15} /> Add a team</Link>
      </section>

      {error && <p className="profile-error manager-message" role="alert">{error}</p>}
      {notice && <p className="team-memberships-notice manager-message" role="status">{notice}</p>}

      {teams.length ? (
        <section className="team-manager-list" aria-label="Your teams">
          {teams.map((team) => (
            <article className="team-manager-card" key={team.id} style={{ borderLeftColor: team.color }}>
              <div className="team-manager-card-heading">
                <div className="team-manager-title">
                  <span className="section-kicker">TEAM</span>
                  <h2>{team.name}</h2>
                </div>
                <span className="coach-player-count"><Users size={13} /> {team.playerCount} {team.playerCount === 1 ? "player" : "players"}</span>
              </div>

              <label className="team-manager-name-field">
                <span>Team name</span>
                <div>
                  <input
                    value={drafts.get(team.id) ?? ""}
                    maxLength={80}
                    onChange={(event) => setDrafts((current) => new Map(current).set(team.id, event.target.value))}
                    aria-label={`Team name for ${team.name}`}
                  />
                  <button
                    type="button"
                    className="team-manager-save"
                    onClick={() => void saveTeamName(team)}
                    disabled={savingTeamId === team.id || !(drafts.get(team.id)?.trim()) || drafts.get(team.id)?.trim() === team.name}
                  >
                    <Save size={14} /> {savingTeamId === team.id ? "Saving..." : "Save name"}
                  </button>
                </div>
              </label>

              <div className="team-manager-code">
                <div><span>PLAYER JOIN CODE</span><strong>{team.joinCode.match(/.{1,4}/g)?.join("-") ?? team.joinCode}</strong></div>
                <button type="button" onClick={() => void copyCode(team)}>
                  <Clipboard size={14} /> {copiedTeamId === team.id ? "Copied" : "Copy code"}
                </button>
              </div>

              <Link className="team-manager-open" href={`/coach/teams/${team.id}`}>
                Open roster and calendar <ExternalLink size={14} />
                <ArrowRight size={15} />
              </Link>
            </article>
          ))}
        </section>
      ) : (
        <section className="coach-empty-state team-manager-empty">
          <Users size={23} aria-hidden="true" />
          <h2>No teams yet</h2>
          <p>Create your first team to get a private join code to share with players.</p>
          <Link href="/coach/create-team">Add your first team <ArrowRight size={14} /></Link>
        </section>
      )}

      <footer className="page-footer"><span>NextLevel <span>COACH STUDIO</span></span><span>BETTER SESSIONS. BETTER PLAYERS.</span></footer>
    </main>
  );
}
