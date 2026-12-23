"use client";

import { Activity, ArrowLeft, ArrowLeftRight, ArrowRight, Clipboard, Palette, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import TeamCalendar, { type CalendarEvent } from "@/components/TeamCalendar";
import { createClient } from "@/lib/supabase/client";
import SignOutButton from "@/app/sign-out-button";
import EventVoiceFeedback from "./EventVoiceFeedback";

export type CoachRosterPlayer = {
  player_id: string;
  player_name: string;
  positions: string[];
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
  const [eventType, setEventType] = useState<"practice" | "game">("practice");
  const [eventTitle, setEventTitle] = useState("");
  const [eventDateTime, setEventDateTime] = useState(localDateTimeValue);
  const [eventLocation, setEventLocation] = useState("");
  const [eventNotes, setEventNotes] = useState("");
  const [savingEvent, setSavingEvent] = useState(false);
  const [deletingEvent, setDeletingEvent] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);
  const [feedbackEvent, setFeedbackEvent] = useState<CalendarEvent | null>(null);

  const sortedEvents = [...initialEvents].sort((left, right) => left.starts_at.localeCompare(right.starts_at));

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

  async function deleteEvent(eventId: string) {
    if (!window.confirm("Remove this game or practice from the team calendar?")) return;
    setDeletingEvent(eventId);
    setError("");
    setNotice("");
    try {
      const supabase = createClient();
      const { error: deleteError } = await supabase.rpc("delete_team_event", {
        p_event_id: eventId,
      });
      if (deleteError) throw deleteError;
      router.refresh();
    } catch (deleteError) {
      setError(errorMessage(deleteError, "Could not remove the calendar event."));
    } finally {
      setDeletingEvent("");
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

      <section className="team-detail-code" aria-label="Team join code">
        <div><span>SHARE THIS CODE WITH PLAYERS</span><strong>{team.joinCode.match(/.{1,4}/g)?.join("-") ?? team.joinCode}</strong></div>
        <button type="button" onClick={() => void copyJoinCode()}><Clipboard size={15} />{copied ? "Copied" : "Copy code"}</button>
      </section>

      {error && <p className="profile-error team-detail-error" role="alert">{error}</p>}
      {notice && <p className="team-memberships-notice team-detail-notice" role="status">{notice}</p>}

      <div className="team-detail-grid">
        <section className="coach-teams-section team-roster-card" aria-labelledby="team-roster-title">
          <div className="coach-section-heading">
            <div><span className="section-kicker">YOUR SQUAD</span><h2 id="team-roster-title">Players &amp; positions</h2></div>
            <span className="coach-player-count">{players.length} {players.length === 1 ? "player" : "players"}</span>
          </div>
          {players.length ? (
            <ul className="team-detail-roster">
              {players.map((player) => (
                <li key={`${player.player_name}-${player.joined_at}`}>
                  <span className="roster-avatar" style={{ backgroundColor: color, color: "#24251f" }}>
                    {player.player_name.slice(0, 1).toUpperCase()}
                  </span>
                  <Link className="team-roster-player team-roster-player-link" href={`/coach/teams/${team.id}/players/${player.player_id}`}>
                    <strong>{player.player_name}</strong>
                    <small>{player.positions.length ? player.positions.join(" · ") : "Positions not added yet"}</small>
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
            <div><span className="section-kicker">TEAM CALENDAR</span><h2 id="add-event-title">Add a game or practice</h2></div>
          </div>
          <form className="team-event-form" onSubmit={addEvent}>
            <label>
              <span>Event type</span>
              <select value={eventType} onChange={(event) => setEventType(event.target.value as "practice" | "game")}>
                <option value="practice">Practice</option>
                <option value="game">Game</option>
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

      <section className="team-upcoming-section">
        <div className="coach-section-heading"><div><span className="section-kicker">THIS TEAM ONLY</span><h2>Scheduled events</h2></div></div>
        {sortedEvents.length ? (
          <ul className="team-upcoming-list">
            {sortedEvents.map((event) => (
              <li key={event.event_id}>
                <span className={`team-event-type ${event.event_type}`} style={{ backgroundColor: color }}>
                  {event.event_type === "game" ? "GAME" : "PRACTICE"}
                </span>
                <span className="team-upcoming-details">
                  <strong>{event.title}</strong>
                  <small>{new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(event.starts_at))}{event.location ? ` · ${event.location}` : ""}</small>
                </span>
                <button
                  className="team-event-delete"
                  type="button"
                  onClick={() => void deleteEvent(event.event_id)}
                  disabled={deletingEvent === event.event_id}
                  aria-label={`Remove ${event.title}`}
                >
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="coach-empty-copy">No games or practices yet. Add one above to share it with this team.</p>}
      </section>

      <footer className="page-footer"><span>NextLevel <span>COACH STUDIO</span></span><span>BETTER SESSIONS. BETTER PLAYERS.</span></footer>
    </main>
  );
}
