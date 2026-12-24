"use client";

import { Activity, ArrowLeftRight, ArrowRight, Plus, Settings2, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import SignOutButton from "../sign-out-button";
import TeamCalendar, { type CalendarEvent } from "@/components/TeamCalendar";
import { GettingStartedCard } from "@/components/GettingStartedCard";
import { getCoachSetupSteps } from "@/lib/getting-started.mjs";
import EventVoiceFeedback from "./teams/[teamId]/EventVoiceFeedback";
import GameFootageUpload from "./teams/[teamId]/GameFootageUpload";

export type CoachTeam = {
  id: string;
  name: string;
  joinCode: string;
  color: string;
  playerCount: number;
};

export default function CoachDashboard({
  initialTeams,
  initialEvents,
  canSwitchToPlayer,
}: {
  initialTeams: CoachTeam[];
  initialEvents: CalendarEvent[];
  canSwitchToPlayer: boolean;
}) {
  const router = useRouter();
  const [feedbackEvent, setFeedbackEvent] = useState<CalendarEvent | null>(null);
  const [footageEvent, setFootageEvent] = useState<CalendarEvent | null>(null);
  const feedbackTeam = initialTeams.find((team) => team.id === feedbackEvent?.team_id);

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

      <section className="coach-heading coach-dashboard-heading">
        <div>
          <div className="eyebrow"><span className="live-dot" /> COACH DASHBOARD</div>
          <h1>Your <span>coaching hub.</span></h1>
          <p>Your teams, rosters, schedules, and player feedback in one place.</p>
        </div>
        <div className="coach-heading-actions">
          <Link className="coach-manage-button" href="/coach/manage"><Settings2 size={15} /> Manage your teams</Link>
          <Link className="coach-add-team-button" href="/coach/create-team"><Plus size={15} /> Create a team</Link>
        </div>
      </section>

      <GettingStartedCard
        title="Get your team started"
        description="A few quick steps will get your players connected and your calendar ready."
        steps={getCoachSetupSteps({
          teamCount: initialTeams.length,
          eventCount: initialEvents.length,
          firstTeamHref: initialTeams[0] ? `/coach/teams/${initialTeams[0].id}` : undefined,
        })}
        storageKey="nextlevel-coach-getting-started"
      />

      <section className="coach-teams-section" aria-labelledby="your-teams-heading" id="teams">
        <div className="coach-section-heading">
          <div><span className="section-kicker">YOUR CLUBS &amp; SQUADS</span><h2 id="your-teams-heading">Your teams</h2></div>
          <span className="coach-team-total">{initialTeams.length} {initialTeams.length === 1 ? "team" : "teams"}</span>
        </div>
        {initialTeams.length ? (
          <div className="coach-team-list team-button-grid">
            {initialTeams.map((team) => (
              <Link
                className="coach-team-button"
                href={`/coach/teams/${team.id}`}
                key={team.id}
                style={{ backgroundColor: team.color, borderColor: team.color }}
              >
                <span className="coach-team-button-topline"><span>TEAM</span><ArrowRight size={17} /></span>
                <strong>{team.name}</strong>
                <span className="coach-team-button-bottom"><Users size={14} /> {team.playerCount} {team.playerCount === 1 ? "player" : "players"}</span>
              </Link>
            ))}
          </div>
        ) : (
          <div className="coach-empty-state">
            <Users size={23} aria-hidden="true" />
            <h3>No teams yet</h3>
            <p>You can continue using the coach dashboard and create a team whenever you’re ready.</p>
            <Link href="/coach/create-team">Create your first team <ArrowRight size={14} /></Link>
          </div>
        )}
      </section>

      <TeamCalendar
        events={initialEvents}
        title="All your teams"
        onEventFeedback={setFeedbackEvent}
        onShareGameVideo={setFootageEvent}
      />
      {feedbackEvent && feedbackTeam && (
        <EventVoiceFeedback
          teamId={feedbackTeam.id}
          teamName={feedbackTeam.name}
          event={feedbackEvent}
          onClose={() => setFeedbackEvent(null)}
          onSent={() => router.refresh()}
        />
      )}
      {footageEvent && initialTeams.some((team) => team.id === footageEvent.team_id) && (
        <GameFootageUpload
          teamId={footageEvent.team_id}
          teamName={footageEvent.team_name}
          event={footageEvent}
          onClose={() => setFootageEvent(null)}
          onShared={() => {
            setFootageEvent(null);
            router.refresh();
          }}
        />
      )}
      <footer className="page-footer"><span>NextLevel <span>COACH STUDIO</span></span><span>BETTER SESSIONS. BETTER PLAYERS.</span></footer>
    </main>
  );
}
