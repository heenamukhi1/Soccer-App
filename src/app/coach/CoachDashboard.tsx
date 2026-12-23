"use client";

import { Activity, ArrowLeftRight, ArrowRight, Clipboard, Plus, Shield } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import SignOutButton from "../sign-out-button";
import { createClient } from "@/lib/supabase/client";

export type CoachTeam = {
  id: string;
  name: string;
  joinCode: string;
  players: { name: string; joinedAt: string }[];
};

type CreatedTeamRow = {
  team_id: string;
  team_name: string;
  join_code: string;
};

function getCreatedTeam(value: unknown): CreatedTeamRow | null {
  const row = Array.isArray(value) ? value[0] : value;
  if (
    typeof row !== "object" ||
    row === null ||
    !("team_id" in row) ||
    typeof row.team_id !== "string" ||
    !("team_name" in row) ||
    typeof row.team_name !== "string" ||
    !("join_code" in row) ||
    typeof row.join_code !== "string"
  ) {
    return null;
  }
  return {
    team_id: row.team_id,
    team_name: row.team_name,
    join_code: row.join_code,
  };
}

function formatJoinCode(code: string) {
  return code.match(/.{1,4}/g)?.join("-") ?? code;
}

function getFailureMessage(error: unknown, fallback: string) {
  const record = typeof error === "object" && error !== null ? error : null;
  const message = error instanceof Error
    ? error.message
    : typeof error === "string"
      ? error
      : record && "message" in record && typeof record.message === "string"
        ? record.message
        : "";
  if (!message) return fallback;

  const metadata = (["code", "details", "hint"] as const).flatMap((key) => {
    if (!record || !(key in record)) return [];
    const value: unknown = Reflect.get(record, key);
    return typeof value === "string" && value ? [`${key}: ${value}`] : [];
  });
  return [message, ...metadata].join(" — ");
}

export default function CoachDashboard({
  initialTeams,
  canSwitchToPlayer,
}: {
  initialTeams: CoachTeam[];
  canSwitchToPlayer: boolean;
}) {
  const router = useRouter();
  const [createdTeams, setCreatedTeams] = useState<CoachTeam[]>([]);
  const teams = [
    ...createdTeams.filter((created) => !initialTeams.some((initial) => initial.id === created.id)),
    ...initialTeams,
  ];
  const [teamName, setTeamName] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [copiedTeamId, setCopiedTeamId] = useState("");

  async function createTeam(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreating(true);
    setError("");

    try {
      const supabase = createClient();
      const { data, error: createError } = await supabase.rpc("create_coach_team", {
        p_team_name: teamName.trim(),
      });
      if (createError) throw createError;

      const created = getCreatedTeam(data);
      if (!created) throw new Error("The team was created, but its join code could not be loaded.");

      setCreatedTeams((current) => [
        {
          id: created.team_id,
          name: created.team_name,
          joinCode: created.join_code,
          players: [],
        },
        ...current,
      ]);
      setTeamName("");
      router.refresh();
    } catch (createError) {
      setError(getFailureMessage(createError, "Could not create the team."));
    } finally {
      setCreating(false);
    }
  }

  async function copyCode(team: CoachTeam) {
    setError("");
    try {
      await navigator.clipboard.writeText(formatJoinCode(team.joinCode));
      setCopiedTeamId(team.id);
      window.setTimeout(() => setCopiedTeamId(""), 2000);
    } catch (copyError) {
      setError(getFailureMessage(copyError, "Could not copy the join code."));
    }
  }

  return (
    <main className="workspace coach-page">
      <header className="topbar">
        <Link className="brand" href="/" aria-label="NextLevel home">
          <span className="brand-mark" aria-hidden="true"><Activity size={20} strokeWidth={2.6} /></span>
          <span className="brand-name">Next<span>Level</span></span>
          <span className="brand-divider" aria-hidden="true" />
          <span className="brand-tagline">COACH STUDIO</span>
        </Link>
        <div className="topbar-right">
          {canSwitchToPlayer && (
            <Link className="coach-switch-button" href="/session-builder">
              <ArrowLeftRight size={15} aria-hidden="true" />
              Switch to player view
            </Link>
          )}
          <SignOutButton />
        </div>
      </header>

      <section className="coach-heading">
        <div>
          <div className="eyebrow"><span className="live-dot" /> COACH DASHBOARD</div>
          <h1>Build your <span>team.</span></h1>
          <p>Create a team and share its private join code with your players.</p>
        </div>
      </section>

      <section className="coach-create-card" aria-labelledby="create-team-heading">
        <div className="coach-section-heading">
          <span className="section-index">01</span>
          <div><span className="section-kicker">START YOUR ROSTER</span><h2 id="create-team-heading">Create a team</h2></div>
        </div>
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
        </form>
        <p className="coach-form-note">A random join code will be generated for each team.</p>
        {error && <p className="profile-error" role="alert">{error}</p>}
      </section>

      <section className="coach-teams-section" aria-labelledby="your-teams-heading">
        <div className="coach-section-heading">
          <span className="section-index">02</span>
          <div><span className="section-kicker">INVITE AND MANAGE</span><h2 id="your-teams-heading">Your teams</h2></div>
          <button className="coach-refresh-button" type="button" onClick={() => router.refresh()}>
            Refresh roster
          </button>
        </div>
        {teams.length ? (
          <div className="coach-team-list">
            {teams.map((team) => (
              <article className="coach-team-card" key={team.id}>
                <div className="coach-team-title">
                  <div><span className="section-kicker">TEAM</span><h3>{team.name}</h3></div>
                  <span className="coach-player-count">{team.players.length} {team.players.length === 1 ? "player" : "players"}</span>
                </div>
                <div className="coach-join-code">
                  <div><span>TEAM JOIN CODE</span><strong>{formatJoinCode(team.joinCode)}</strong></div>
                  <button type="button" onClick={() => void copyCode(team)} aria-label={`Copy join code for ${team.name}`}>
                    <Clipboard size={15} aria-hidden="true" />
                    {copiedTeamId === team.id ? "Copied" : "Copy code"}
                  </button>
                </div>
                <div className="coach-roster">
                  <h4>Player roster</h4>
                  {team.players.length ? (
                    <ul>
                      {team.players.map((player, index) => (
                        <li key={`${team.id}-${player.joinedAt}-${index}`}>
                          <span className="roster-avatar">{player.name.slice(0, 1).toUpperCase()}</span>
                          <span>{player.name}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>No players yet. Share the join code to invite players.</p>
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="coach-empty-state">
            <Shield size={22} aria-hidden="true" />
            <h3>Your team roster starts here</h3>
            <p>Create a team above to get a unique join code to share with players.</p>
            <a href="#create-team-heading">Create your first team <ArrowRight size={14} /></a>
          </div>
        )}
      </section>
      <footer className="page-footer"><span>NextLevel <span>COACH STUDIO</span></span><span>BETTER SESSIONS. BETTER PLAYERS.</span></footer>
    </main>
  );
}
