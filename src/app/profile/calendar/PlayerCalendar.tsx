"use client";

import { Activity, ArrowLeftRight } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import type { CalendarEvent } from "@/components/TeamCalendar";
import TeamCalendar from "@/components/TeamCalendar";
import PlayerToolsNav from "@/components/PlayerToolsNav";
import SignOutButton from "@/app/sign-out-button";

export default function PlayerCalendar({
  events,
  canSwitchToCoach,
}: {
  events: CalendarEvent[];
  canSwitchToCoach: boolean;
}) {
  async function saveRsvp(eventId: string, response: "yes" | "no" | null) {
    const supabase = createClient();
    const { error } = await supabase.rpc("rsvp_team_event", {
      p_event_id: eventId,
      p_response: response,
    });
    if (error) throw error;
  }

  return (
    <main className="workspace profile-page">
      <header className="topbar">
        <Link className="brand" href="/" aria-label="NextLevel home">
          <span className="brand-mark" aria-hidden="true"><Activity size={20} strokeWidth={2.6} /></span>
          <span className="brand-name">Next<span>Level</span></span>
          <span className="brand-divider" aria-hidden="true" />
          <span className="brand-tagline">PLAYER STUDIO</span>
        </Link>
        <div className="topbar-right">
          {canSwitchToCoach && <Link className="coach-switch-button" href="/coach"><ArrowLeftRight size={15} /> Coach view</Link>}
          <SignOutButton />
        </div>
      </header>
      <PlayerToolsNav activeTool="calendar" />
      <section className="player-calendar-heading">
        <div className="eyebrow"><span className="live-dot" /> YOUR TEAM SCHEDULE</div>
        <h1>Your <span>calendar.</span></h1>
        <p>Only games and practices for teams you’ve joined appear here.</p>
      </section>
      <TeamCalendar events={events} title="My teams" onRsvp={saveRsvp} />
    </main>
  );
}
