"use client";

import { ArrowRight, Users } from "lucide-react";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export type PlayerTeam = {
  id: string;
  name: string;
};

type JoinedTeamRow = {
  team_id: string;
  team_name: string;
};

function getJoinedTeam(value: unknown): JoinedTeamRow | null {
  const row = Array.isArray(value) ? value[0] : value;
  if (
    typeof row !== "object" ||
    row === null ||
    !("team_id" in row) ||
    typeof row.team_id !== "string" ||
    !("team_name" in row) ||
    typeof row.team_name !== "string"
  ) {
    return null;
  }
  return { team_id: row.team_id, team_name: row.team_name };
}

export default function TeamMemberships({ initialTeams }: { initialTeams: PlayerTeam[] }) {
  const [teams, setTeams] = useState(initialTeams);
  const [joinCode, setJoinCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function joinTeam(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setJoining(true);
    setError("");
    setNotice("");

    try {
      const supabase = createClient();
      const { data, error: joinError } = await supabase.rpc("join_team_with_code", {
        p_join_code: joinCode,
      });
      if (joinError) throw joinError;

      const joinedTeam = getJoinedTeam(data);
      if (!joinedTeam) throw new Error("The team was joined, but its details could not be loaded.");

      setTeams((current) => current.some((team) => team.id === joinedTeam.team_id)
        ? current
        : [...current, { id: joinedTeam.team_id, name: joinedTeam.team_name }]);
      setJoinCode("");
      setNotice(`You joined ${joinedTeam.team_name}.`);
    } catch (joinError) {
      setError(joinError instanceof Error ? joinError.message : "Could not join the team.");
    } finally {
      setJoining(false);
    }
  }

  return (
    <section className="team-memberships" aria-labelledby="team-memberships-heading">
      <div className="team-memberships-heading">
        <span className="team-memberships-icon"><Users size={17} aria-hidden="true" /></span>
        <div>
          <span>PLAYER TEAMS</span>
          <h2 id="team-memberships-heading">Your teams</h2>
        </div>
      </div>
      {teams.length ? (
        <ul className="player-team-list">
          {teams.map((team) => <li key={team.id}>{team.name}</li>)}
        </ul>
      ) : (
        <p className="team-memberships-empty">You haven&apos;t joined a team yet.</p>
      )}
      <form className="team-join-form" onSubmit={joinTeam}>
        <label htmlFor="team-join-code">Join a team with a code</label>
        <div className="team-join-controls">
          <input
            id="team-join-code"
            value={joinCode}
            onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
            placeholder="ABCD-1234-EF56"
            maxLength={14}
            autoComplete="off"
            required
          />
          <button className="team-join-button" type="submit" disabled={joining}>
            {joining ? "Joining..." : "Join team"} <ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>
      </form>
      {error && <p className="profile-error" role="alert">{error}</p>}
      {notice && <p className="team-memberships-notice" role="status">{notice}</p>}
    </section>
  );
}
