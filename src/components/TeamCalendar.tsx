"use client";

import { ChevronLeft, ChevronRight, Film, Mic, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { DismissibleHint } from "@/components/GettingStartedCard";

export type CalendarEvent = {
  event_id: string;
  team_id: string;
  team_name: string;
  team_color: string;
  event_type: "practice" | "game" | "other";
  title: string;
  starts_at: string;
  location: string;
  notes?: string;
  rsvp_status?: "yes" | "no" | null;
  yes_count?: number;
  no_count?: number;
  yes_players?: string[] | null;
  no_players?: string[] | null;
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function eventTime(value: string) {
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

function eventDate(value: string) {
  return dateKey(new Date(value));
}

function eventTypeLabel(type: CalendarEvent["event_type"]) {
  if (type === "game") return "Game";
  if (type === "other") return "Other";
  return "Practice";
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "full",
    timeStyle: "short",
  }).format(new Date(value));
}

export default function TeamCalendar({
  events,
  title = "Calendar",
  onRsvp,
  onEventFeedback,
  onDeleteEvent,
  onShareGameVideo,
}: {
  events: CalendarEvent[];
  title?: string;
  onRsvp?: (eventId: string, response: "yes" | "no" | null) => Promise<void>;
  onEventFeedback?: (event: CalendarEvent) => void;
  onDeleteEvent?: (event: CalendarEvent) => Promise<boolean>;
  onShareGameVideo?: (event: CalendarEvent) => void;
}) {
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDay, setSelectedDay] = useState(() => dateKey(new Date()));
  const [selectedEventId, setSelectedEventId] = useState("");
  const [rsvpOverrides, setRsvpOverrides] = useState<Record<string, "yes" | "no" | null>>({});
  const [savingRsvpId, setSavingRsvpId] = useState("");
  const [rsvpError, setRsvpError] = useState("");
  const [eventActionError, setEventActionError] = useState("");
  const [deletingEventId, setDeletingEventId] = useState("");

  const calendarDays = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const mondayOffset = (first.getDay() + 6) % 7;
    const start = new Date(first);
    start.setDate(first.getDate() - mondayOffset);
    return Array.from({ length: 42 }, (_, index) => {
      const day = new Date(start);
      day.setDate(start.getDate() + index);
      return day;
    });
  }, [month]);

  const eventsByDay = useMemo(() => {
    const result = new Map<string, CalendarEvent[]>();
    for (const event of events) {
      const key = eventDate(event.starts_at);
      result.set(key, [...(result.get(key) ?? []), event]);
    }
    for (const dayEvents of result.values()) {
      dayEvents.sort((left, right) => left.starts_at.localeCompare(right.starts_at));
    }
    return result;
  }, [events]);
  const selectedEvents = eventsByDay.get(selectedDay) ?? [];
  const selectedEvent = events.find((event) => event.event_id === selectedEventId) ?? null;

  useEffect(() => {
    if (!selectedEventId) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setSelectedEventId("");
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [selectedEventId]);

  async function saveRsvp(event: CalendarEvent, response: "yes" | "no" | null) {
    if (!onRsvp) return;
    setSavingRsvpId(event.event_id);
    setRsvpError("");
    try {
      await onRsvp(event.event_id, response);
      setRsvpOverrides((current) => ({ ...current, [event.event_id]: response }));
    } catch (error) {
      setRsvpError(error instanceof Error ? error.message : "Could not save your RSVP.");
    } finally {
      setSavingRsvpId("");
    }
  }

  async function deleteEvent(event: CalendarEvent) {
    if (!onDeleteEvent || !window.confirm(`Remove “${event.title}” from this team calendar?`)) return;
    setDeletingEventId(event.event_id);
    setEventActionError("");
    try {
      const deleted = await onDeleteEvent(event);
      if (deleted) setSelectedEventId("");
    } catch (error) {
      setEventActionError(error instanceof Error ? error.message : "Could not remove this event.");
    } finally {
      setDeletingEventId("");
    }
  }

  function getRsvp(event: CalendarEvent) {
    return Object.hasOwn(rsvpOverrides, event.event_id)
      ? rsvpOverrides[event.event_id]
      : event.rsvp_status ?? null;
  }

  function moveMonth(direction: number) {
    setMonth((current) => new Date(current.getFullYear(), current.getMonth() + direction, 1));
    const nextMonth = new Date(month.getFullYear(), month.getMonth() + direction, 1);
    setSelectedDay(dateKey(nextMonth));
  }

  return (
    <section className="team-calendar" aria-label={title}>
      <div className="team-calendar-heading">
        <div>
          <span className="section-kicker">TEAM EVENTS</span>
          <h2>{title}</h2>
        </div>
        <div className="calendar-month-controls">
          <button type="button" aria-label="Previous month" onClick={() => moveMonth(-1)}>
            <ChevronLeft size={17} />
          </button>
          <strong>{new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(month)}</strong>
          <button type="button" aria-label="Next month" onClick={() => moveMonth(1)}>
            <ChevronRight size={17} />
          </button>
        </div>
      </div>
      <DismissibleHint storageKey="nextlevel-calendar-event-hint">
        Select an event to view its details, RSVP, or open the available actions.
      </DismissibleHint>

      <div className="team-calendar-grid" role="group" aria-label="Monthly calendar">
        {WEEKDAYS.map((weekday) => <span className="calendar-weekday" key={weekday}>{weekday}</span>)}
        {calendarDays.map((day) => {
          const key = dateKey(day);
          const dayEvents = eventsByDay.get(key) ?? [];
          const inMonth = day.getMonth() === month.getMonth();
          return (
            <div
              className={`calendar-day${inMonth ? "" : " outside-month"}${selectedDay === key ? " selected-day" : ""}`}
              key={key}
            >
              <button
                className="calendar-day-select"
                type="button"
                aria-label={`${new Intl.DateTimeFormat(undefined, { dateStyle: "full" }).format(day)}${dayEvents.length ? `, ${dayEvents.length} events` : ""}`}
                aria-pressed={selectedDay === key}
                onClick={() => setSelectedDay(key)}
              >
                <span className="calendar-day-number">{day.getDate()}</span>
              </button>
              <span className="calendar-event-markers">
                {dayEvents.slice(0, 2).map((event) => (
                  <button
                    className={`calendar-event-marker ${event.event_type}`}
                    type="button"
                    key={event.event_id}
                    aria-label={`Open ${eventTypeLabel(event.event_type)}: ${event.title}`}
                    style={{ backgroundColor: event.team_color }}
                    title={`${event.team_name}: ${event.title}`}
                    onClick={() => {
                      setSelectedDay(key);
                      setSelectedEventId(event.event_id);
                      setRsvpError("");
                      setEventActionError("");
                    }}
                  >
                    {eventTypeLabel(event.event_type)}
                  </button>
                ))}
                {dayEvents.length > 2 && (
                  <button className="calendar-more" type="button" onClick={() => setSelectedDay(key)}>
                    +{dayEvents.length - 2}
                  </button>
                )}
              </span>
            </div>
          );
        })}
      </div>

      <div className="calendar-selected-events">
        <h3>{new Intl.DateTimeFormat(undefined, { dateStyle: "full" }).format(
          new Date(`${selectedDay}T12:00:00`),
        )}</h3>
        {selectedEvents.length ? (
          <ul>
            {selectedEvents.map((event) => (
              <li key={event.event_id}>
                <button
                  className="calendar-event-row calendar-event-open"
                  type="button"
                  onClick={() => {
                    setSelectedEventId(event.event_id);
                    setRsvpError("");
                    setEventActionError("");
                  }}
                  aria-label={`View details for ${event.title}`}
                >
                <span className="calendar-event-color" style={{ backgroundColor: event.team_color }} />
                <span className="calendar-event-time">{eventTime(event.starts_at)}</span>
                <span className="calendar-event-details">
                  <strong>{event.title}</strong>
                  <small>{eventTypeLabel(event.event_type)}{event.location ? ` · ${event.location}` : ""}</small>
                </span>
                {events.some((item) => item.team_id !== event.team_id) && (
                  <span className="calendar-event-team">{event.team_name}</span>
                )}
                <ChevronRight className="calendar-event-chevron" size={15} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="calendar-no-events">No events scheduled.</p>
        )}
      </div>
      {selectedEvent && (
        <div
          className="calendar-event-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedEventId("");
          }}
        >
          <section
            className="calendar-event-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="calendar-event-title"
          >
            <button className="calendar-event-close" type="button" onClick={() => setSelectedEventId("")} aria-label="Close event details">×</button>
            <span className={`calendar-detail-type ${selectedEvent.event_type}`} style={{ backgroundColor: selectedEvent.team_color }}>
              {eventTypeLabel(selectedEvent.event_type).toUpperCase()}
            </span>
            <h2 id="calendar-event-title">{selectedEvent.title}</h2>
            {events.some((event) => event.team_id !== selectedEvent.team_id) && (
              <p className="calendar-detail-team" style={{ color: selectedEvent.team_color }}>{selectedEvent.team_name}</p>
            )}
            <dl className="calendar-event-facts">
              <div><dt>Date &amp; time</dt><dd>{formatDateTime(selectedEvent.starts_at)}</dd></div>
              <div><dt>Location</dt><dd>{selectedEvent.location || "No location added"}</dd></div>
            </dl>
            {selectedEvent.notes?.trim() && (
              <div className="calendar-event-notes">
                <h3>Notes from your coach</h3>
                <p>{selectedEvent.notes}</p>
              </div>
            )}
            {(onEventFeedback || onDeleteEvent || (onShareGameVideo && selectedEvent.event_type === "game")) && (
              <div className="calendar-event-coach-actions">
                {onShareGameVideo && selectedEvent.event_type === "game" && (
                  <button
                    className="event-feedback-open-button"
                    type="button"
                    onClick={() => {
                      onShareGameVideo(selectedEvent);
                      setSelectedEventId("");
                    }}
                  >
                    <Film size={15} /> Share game footage
                  </button>
                )}
                {onEventFeedback && (
                  <button
                    className="event-feedback-open-button"
                    type="button"
                    onClick={() => {
                      onEventFeedback(selectedEvent);
                      setSelectedEventId("");
                    }}
                  >
                    <Mic size={15} /> Give feedback
                  </button>
                )}
                {onDeleteEvent && (
                  <button
                    className="event-delete-button"
                    type="button"
                    onClick={() => void deleteEvent(selectedEvent)}
                    disabled={deletingEventId === selectedEvent.event_id}
                  >
                    <Trash2 size={14} /> {deletingEventId === selectedEvent.event_id ? "Removing…" : "Remove event"}
                  </button>
                )}
              </div>
            )}
            {onRsvp ? (
              <div className="event-rsvp">
                <div className="event-rsvp-heading">
                  <span>Your RSVP</span>
                  <strong>
                    {getRsvp(selectedEvent) === "yes" ? "You’re going" : getRsvp(selectedEvent) === "no" ? "Can’t make it" : "No RSVP"}
                  </strong>
                </div>
                <div className="event-rsvp-actions">
                  <button
                    className={`event-rsvp-choice attending${getRsvp(selectedEvent) === "yes" ? " chosen" : ""}`}
                    type="button"
                    disabled={savingRsvpId === selectedEvent.event_id}
                    aria-pressed={getRsvp(selectedEvent) === "yes"}
                    onClick={() => void saveRsvp(selectedEvent, getRsvp(selectedEvent) === "yes" ? null : "yes")}
                  >
                    <span aria-hidden="true">✓</span> I’m coming
                  </button>
                  <button
                    className={`event-rsvp-choice unavailable${getRsvp(selectedEvent) === "no" ? " chosen" : ""}`}
                    type="button"
                    disabled={savingRsvpId === selectedEvent.event_id}
                    aria-pressed={getRsvp(selectedEvent) === "no"}
                    onClick={() => void saveRsvp(selectedEvent, getRsvp(selectedEvent) === "no" ? null : "no")}
                  >
                    <span aria-hidden="true">×</span> Can’t make it
                  </button>
                </div>
                {getRsvp(selectedEvent) && (
                  <button
                    className="event-rsvp-clear"
                    type="button"
                    disabled={savingRsvpId === selectedEvent.event_id}
                    onClick={() => void saveRsvp(selectedEvent, null)}
                  >
                    Clear my RSVP
                  </button>
                )}
              </div>
            ) : Array.isArray(selectedEvent.yes_players) && Array.isArray(selectedEvent.no_players) ? (
              <div className="event-rsvp-attendance">
                <h3>Player responses</h3>
                <div className="event-rsvp-attendance-groups">
                  {([
                    { label: "Coming", names: selectedEvent.yes_players, tone: "attending" },
                    { label: "Can’t make it", names: selectedEvent.no_players, tone: "unavailable" },
                  ] as const).map(({ label, names, tone }) => (
                    <section className={`event-rsvp-attendance-group ${tone}`} key={label}>
                      <h4>{label} <span>{names.length}</span></h4>
                      {names.length ? (
                        <ul>
                          {names.map((name, index) => <li key={`${name}-${index}`}>{name}</li>)}
                        </ul>
                      ) : (
                        <p>No players yet</p>
                      )}
                    </section>
                  ))}
                </div>
              </div>
            ) : (
              <div className="event-rsvp-summary">
                <span>{selectedEvent.yes_count ?? 0} coming</span>
                <span>{selectedEvent.no_count ?? 0} can’t make it</span>
              </div>
            )}
            {rsvpError && <p className="profile-error" role="alert">{rsvpError}</p>}
            {eventActionError && <p className="profile-error" role="alert">{eventActionError}</p>}
          </section>
        </div>
      )}
    </section>
  );
}
