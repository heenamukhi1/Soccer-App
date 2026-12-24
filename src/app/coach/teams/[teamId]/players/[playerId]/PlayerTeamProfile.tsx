import { Activity, ArrowLeft, ArrowLeftRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import SignOutButton from "@/app/sign-out-button";
import type { CoachRosterPlayer } from "../../CoachTeamDetail";

export default function PlayerTeamProfile({
  teamId,
  teamName,
  teamColor,
  player,
  canSwitchToPlayer,
  children,
}: {
  teamId: string;
  teamName: string;
  teamColor: string;
  player: CoachRosterPlayer;
  canSwitchToPlayer: boolean;
  children: React.ReactNode;
}) {
  return (
    <main className="workspace coach-page">
      <header className="topbar">
        <Link className="brand" href="/coach" aria-label="Coach dashboard">
          <span className="brand-mark" aria-hidden="true"><Activity size={20} strokeWidth={2.6} /></span>
          <span className="brand-name">Next<span>Level</span></span>
          <span className="brand-divider" aria-hidden="true" />
          <span className="brand-tagline">COACH STUDIO</span>
        </Link>
        <div className="topbar-right">
          {canSwitchToPlayer && <Link className="coach-switch-button" href="/session-builder"><ArrowLeftRight size={15} /> Player view</Link>}
          <SignOutButton />
        </div>
      </header>

      <div className="team-detail-back-row">
        <Link className="coach-back-link" href={`/coach/teams/${teamId}`}><ArrowLeft size={15} /> Back to {teamName}</Link>
      </div>
      <section className="player-team-profile-heading" style={{ borderLeftColor: teamColor }}>
        <span className="section-kicker">{teamName.toUpperCase()} · PLAYER PROFILE</span>
        <div className="player-team-profile-main">
          <span className="player-team-profile-avatar" style={{ backgroundColor: teamColor, color: "#24251f" }} aria-hidden="true">
            {player.avatar_url ? (
              <Image src={player.avatar_url} alt="" width={72} height={72} unoptimized />
            ) : (
              player.player_name.slice(0, 1).toUpperCase()
            )}
          </span>
          <div>
            <h1>{player.player_name}</h1>
            <p><strong className="player-position-label">Positions</strong>{player.positions.length ? player.positions.join(" · ") : "No positions added yet"}</p>
          </div>
        </div>
      </section>
      {children}
      <footer className="page-footer"><span>NextLevel <span>COACH STUDIO</span></span><span>BETTER SESSIONS. BETTER PLAYERS.</span></footer>
    </main>
  );
}
