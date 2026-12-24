"use client";

import { Activity, ArrowLeft, ArrowLeftRight, ArrowRight, Clipboard, Palette, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Image from "next/image";
import TeamCalendar, { type CalendarEvent } from "@/components/TeamCalendar";
import { createClient } from "@/lib/supabase/client";
import SignOutButton from "@/app/sign-out-button";
import EventVoiceFeedback from "./EventVoiceFeedback";
import GameFootageUpload from "./GameFootageUpload";

export type CoachRosterPlayer = {
  player_id: string;
  player_name: string;
  positions: string[];
  avatar_url: string | null;
  joined_at: string;
};

type TeamInfo = {
  id: string;
  name: string;
  joinCode: string;
  color: string;
  playerCount: number;
};

const TEAM_COLORS = [
  "#F3C6C6", "#C6D9F2", "#C9E6D2", "#F2E2B8",
  "#DCCCF0", "#F4D0B5", "#BFE3DF", "#E5D2B5",
];

function localDateTimeValue() {
  const now = new Date();
  now.setMinutes(Math.ceil(now.getMinutes() / 15) * 15, 0, 0);
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error && typeof error.message === "string") {
    return error.message;
  }
  return fallback;
}

export default function CoachTeamDetail({
  team,
  players,
  initialEvents,
  canSwitchToPlayer,
}: {
  team: TeamInfo;
  players: CoachRosterPlayer[];
  initialEvents: CalendarEvent[];
  canSwitchToPlayer: boolean;
}) {
  const router = useRouter();
  const [color, setColor] = useState(team.color);
  const [showColors, setShowColors] = useState(false);
  const [savingColor, setSavingColor] = useState(false);
  const [eventType, setEventType] = useState<"practice" | "game" | "other">("practice");
  const [eventTitle, setEventTitle] = useState("");
  const [eventDateTime, setEventDateTime] = useState(localDateTimeValue);
  const [eventLocation, setEventLocation] = useState("");
  const [eventNotes, setEventNotes] = useState("");
  const [savingEvent, setSavingEvent] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);
  const [feedbackEvent, setFeedbackEvent] = useState<CalendarEvent | null>(null);
  const [footageEvent, setFootageEvent] = useState<CalendarEvent | null>(null);

  async function copyJoinCode() {
    setError("");
    try {
      await navigator.clipboard.writeText(team.joinCode.match(/.{1,4}/g)?.join("-") ?? team.joinCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch (copyError) {
      setError(errorMessage(copyError, "Could not copy the join code."));
    }
  }

  async function changeColor(nextColor: string) {
    setSavingColor(true);
    setError("");
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.rpc("update_team_color", {
        p_team_id: team.id,
        p_color: nextColor,
      });
      if (updateError) throw updateError;
      setColor(nextColor);
      setShowColors(false);
      router.refresh();
    } catch (colorError) {
      setError(errorMessage(colorError, "Could not update team color."));
    } finally {
      setSavingColor(false);
    }
  }

  async function addEvent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingEvent(true);
    setError("");
    setNotice("");
    try {
      const startsAt = new Date(eventDateTime);
      if (Number.isNaN(startsAt.getTime())) throw new Error("Choose a valid date and time.");
      const supabase = createClient();
      const { error: createError } = await supabase.rpc("create_team_event", {
        p_team_id: team.id,
        p_event_type: eventType,
        p_title: eventTitle.trim(),
        p_starts_at: startsAt.toISOString(),
        p_location: eventLocation.trim(),
        p_notes: eventNotes.trim(),
      });
      if (createError) throw createError;
      setEventTitle("");
      setEventLocation("");
      setEventNotes("");
      setNotice("Added to this team’s shared calendar.");
      router.refresh();
    } catch (createError) {
      setError(errorMessage(createError, "Could not add the calendar event."));
    } finally {
      setSavingEvent(false);
    }
  }

  async function deleteEvent(event: CalendarEvent) {
    try {
      const supabase = createClient();
      const { data: videos, error: videosError } = await supabase.rpc("get_coach_team_game_videos", {
        p_team_id: team.id,
      });
      if (videosError) throw videosError;
      const video = (videos ?? []).find((item: { event_id: string }) => item.event_id === event.event_id);
      if (video && typeof video.video_id === "string" && typeof video.video_path === "string") {
        const { error: removeError } = await supabase.storage.from("team-game-footage").remove([video.video_path]);
        if (removeError) throw removeError;
        const { error: detachError } = await supabase.rpc("delete_team_game_video", {
          p_video_id: video.video_id,
        });
        if (detachError) throw detachError;
      }
      const { error: deleteError } = await supabase.rpc("delete_team_event", {
        p_event_id: event.event_id,
      });
      if (deleteError) throw deleteError;
      router.refresh();
      return true;
    } catch (deleteError) {
      throw new Error(errorMessage(deleteError, "Could not remove the calendar event."));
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
        <div className="topbar-right">
          {canSwitchToPlayer && <Link className="coach-switch-button" href="/session-builder"><ArrowLeftRight size={15} /> Player view</Link>}
          <SignOutButton />
        </div>
      </header>

      <div className="team-detail-back-row">
        <Link className="coach-back-link" href="/coach"><ArrowLeft size={15} /> All teams</Link>
      </div>
      <section className="team-detail-heading" style={{ borderColor: color }}>
        <div>
          <span className="section-kicker">TEAM HOME</span>
          <h1>{team.name}</h1>
          <p>{players.length} {players.length === 1 ? "player" : "players"} · Team-only calendar</p>
        </div>
        <div className="team-color-control">
          <button
            className="team-color-button"
            type="button"
            aria-expanded={showColors}
            onClick={() => setShowColors((current) => !current)}
            disabled={savingColor}
            title="Change team color"
          >
            <Palette size={15} /> Color
          </button>
          {showColors && (
            <div className="team-color-palette" aria-label="Choose team color">
              {TEAM_COLORS.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-label={`Choose ${option} team color`}
                  aria-pressed={color === option}
                  style={{ backgroundColor: option }}
                  onClick={() => void changeColor(option)}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="team-detail-code" id="team-detail-code" aria-label="Team join code">
        <div><span>SHARE THIS CODE WITH PLAYERS</span><strong>{team.joinCode.match(/.{1,4}/g)?.join("-") ?? team.joinCode}</strong></div>
        <button type="button" onClick={() => void copyJoinCode()}><Clipboard size={15} />{copied ? "Copied" : "Copy code"}</button>
      </section>

      {error && <p className="profile-error team-detail-error" role="alert">{error}</p>}
      {notice && <p className="team-memberships-notice team-detail-notice" role="status">{notice}</p>}

      <div className="team-detail-grid">
        <section className="coach-teams-section team-roster-card" aria-labelledby="team-roster-title">
          <div className="coach-section-heading">
            <div><span className="section-kicker">YOUR SQUAD</span><h2 id="team-roster-title">Players</h2></div>
            <span className="coach-player-count">{players.length} {players.length === 1 ? "player" : "players"}</span>
          </div>
          {players.length ? (
            <ul className="team-detail-roster">
              {players.map((player) => (
                <li key={`${player.player_name}-${player.joined_at}`}>
                  <span className="roster-avatar" style={{ backgroundColor: color, color: "#24251f" }} aria-hidden="true">
                    {player.avatar_url ? (
                      <Image src={player.avatar_url} alt="" width={48} height={48} unoptimized />
                    ) : (
                      player.player_name.slice(0, 1).toUpperCase()
                    )}
                  </span>
                  <Link className="team-roster-player team-roster-player-link" href={`/coach/teams/${team.id}/players/${player.player_id}`}>
                    <strong>{player.player_name}</strong>
                  </Link>
                  <ArrowRight className="team-roster-open-icon" size={15} aria-hidden="true" />
                </li>
              ))}
            </ul>
          ) : (
            <p className="coach-empty-copy">Share the join code above to invite players to this team.</p>
          )}
        </section>

        <section className="coach-teams-section team-event-form-card" aria-labelledby="add-event-title">
          <div className="coach-section-heading">
            <div><span className="section-kicker">TEAM CALENDAR</span><h2 id="add-event-title">Add a team event</h2></div>
          </div>
          <form className="team-event-form" onSubmit={addEvent}>
            <label>
              <span>Event type</span>
              <select value={eventType} onChange={(event) => setEventType(event.target.value as "practice" | "game" | "other")}>
                <option value="practice">Practice</option>
                <option value="game">Game</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label>
              <span>Name</span>
              <input value={eventTitle} onChange={(event) => setEventTitle(event.target.value)} maxLength={120} placeholder="e.g. Team practice" required />
            </label>
            <label>
              <span>Date and time</span>
              <input type="datetime-local" value={eventDateTime} onChange={(event) => setEventDateTime(event.target.value)} required />
            </label>
            <label>
              <span>Location (optional)</span>
              <input value={eventLocation} onChange={(event) => setEventLocation(event.target.value)} maxLength={200} placeholder="Field or venue" />
            </label>
            <label>
              <span>Notes for players (optional)</span>
              <textarea value={eventNotes} onChange={(event) => setEventNotes(event.target.value)} maxLength={2000} placeholder="What should players know?" rows={3} />
            </label>
            <button className="profile-save-button" type="submit" disabled={savingEvent}>
              <Plus size={15} /> {savingEvent ? "Adding..." : "Add to team calendar"}
            </button>
          </form>
        </section>
      </div>

      <TeamCalendar
        events={initialEvents}
        title={`${team.name} calendar`}
        onEventFeedback={setFeedbackEvent}
        onDeleteEvent={deleteEvent}
        onShareGameVideo={setFootageEvent}
      />
      {feedbackEvent && (
        <EventVoiceFeedback
          teamId={team.id}
          teamName={team.name}
          event={feedbackEvent}
          onClose={() => setFeedbackEvent(null)}
          onSent={() => router.refresh()}
        />
      )}
      {footageEvent && (
        <GameFootageUpload
          teamId={team.id}
          teamName={team.name}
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
