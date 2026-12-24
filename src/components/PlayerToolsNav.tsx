"use client";

import { Activity, CalendarDays, Library, MessageSquareText, TrendingUp, UserRound } from "lucide-react";
import Link from "next/link";

type PlayerTool = "session" | "library" | "schedule" | "progress" | "calendar" | "feedback" | "profile";

export default function PlayerToolsNav({
  activeTool,
  savedDrillCount,
  onViewChange,
}: {
  activeTool: PlayerTool;
  savedDrillCount?: number;
  onViewChange?: (view: "session" | "library") => void;
}) {
  const sessionTool = onViewChange ? (
    <button
      className={`player-tool-button${activeTool === "session" ? " active" : ""}`}
      type="button"
      aria-pressed={activeTool === "session"}
      onClick={() => onViewChange("session")}
    >
      <Activity size={14} aria-hidden="true" />
      Session builder
    </button>
  ) : (
    <Link className="player-tool-link" href="/session-builder?view=session" aria-current={activeTool === "session" ? "page" : undefined}>
      <Activity size={14} aria-hidden="true" />
      Session builder
    </Link>
  );

  const libraryTool = onViewChange ? (
    <button
      className={`player-tool-button${activeTool === "library" ? " active" : ""}`}
      type="button"
      aria-pressed={activeTool === "library"}
      onClick={() => onViewChange("library")}
    >
      <Library size={14} aria-hidden="true" />
      Saved drills
      {savedDrillCount !== undefined && <span className="player-tool-count">{savedDrillCount}</span>}
    </button>
  ) : (
    <Link className="player-tool-link" href="/session-builder?view=library" aria-current={activeTool === "library" ? "page" : undefined}>
      <Library size={14} aria-hidden="true" />
      Saved drills
    </Link>
  );

  return (
    <nav className="player-tools-nav" aria-label="Player tools">
      {sessionTool}
      {libraryTool}
      <Link
        className={`player-tool-link${activeTool === "schedule" ? " active" : ""}`}
        href="/training-schedule"
        aria-current={activeTool === "schedule" ? "page" : undefined}
      >
        <CalendarDays size={14} aria-hidden="true" />
        Training schedule
      </Link>
      <Link
        className={`player-tool-link${activeTool === "progress" ? " active" : ""}`}
        href="/progress"
        aria-current={activeTool === "progress" ? "page" : undefined}
      >
        <TrendingUp size={14} aria-hidden="true" />
        Progress
      </Link>
      <Link
        className={`player-tool-link${activeTool === "calendar" ? " active" : ""}`}
        href="/profile/calendar"
        aria-current={activeTool === "calendar" ? "page" : undefined}
      >
        <CalendarDays size={14} aria-hidden="true" />
        Team calendar
      </Link>
      <Link
        className={`player-tool-link${activeTool === "feedback" ? " active" : ""}`}
        href="/profile/feedback"
        aria-current={activeTool === "feedback" ? "page" : undefined}
      >
        <MessageSquareText size={14} aria-hidden="true" />
        Feedback
      </Link>
      <Link className={`player-tool-link${activeTool === "profile" ? " active" : ""}`} href="/profile" aria-current={activeTool === "profile" ? "page" : undefined}>
        <UserRound size={14} aria-hidden="true" />
        Profile
      </Link>
    </nav>
  );
}
