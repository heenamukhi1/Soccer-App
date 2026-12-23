"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export type FeedbackMessage = {
  feedback_id: string;
  message: string;
  audio_path: string | null;
  created_at: string;
  event_id: string | null;
  event_title: string | null;
  event_starts_at: string | null;
  team_id?: string;
  team_name?: string;
  team_color?: string;
  coach_name?: string;
};

function formatTimestamp(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function VoiceNote({ path }: { path: string }) {
  const [audioUrl, setAudioUrl] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const supabase = createClient();
    void supabase.storage.from("team-feedback").createSignedUrl(path, 3600).then(({ data, error: signedUrlError }) => {
      if (!active) return;
      if (signedUrlError) {
        setError(signedUrlError.message);
        return;
      }
      if (!data?.signedUrl) {
        setError("Could not load this voice note.");
        return;
      }
      setAudioUrl(data.signedUrl);
    }).catch((signedUrlError: unknown) => {
      if (active) {
        setError(signedUrlError instanceof Error ? signedUrlError.message : "Could not load this voice note.");
      }
    });
    return () => {
      active = false;
    };
  }, [path]);

  if (error) return <p className="feedback-audio-error" role="alert">{error}</p>;
  return audioUrl
    ? <audio className="feedback-audio" controls preload="metadata" src={audioUrl}>Audio playback is not supported by your browser.</audio>
    : <span className="feedback-audio-loading">Loading voice note…</span>;
}

export default function FeedbackTimeline({
  messages,
  emptyMessage,
  coachName,
}: {
  messages: FeedbackMessage[];
  emptyMessage: string;
  coachName?: string;
}) {
  if (!messages.length) {
    return <div className="feedback-empty-state">{emptyMessage}</div>;
  }

  return (
    <ol className="feedback-timeline">
      {messages.map((message) => (
        <li className="feedback-message-item" key={message.feedback_id}>
          <span
            className="feedback-avatar"
            style={message.team_color ? { backgroundColor: message.team_color, color: "#24251f" } : undefined}
            aria-hidden="true"
          >
            {(message.coach_name ?? coachName ?? "C").slice(0, 1).toUpperCase()}
          </span>
          <article className="feedback-bubble">
            <header>
              <strong>{message.coach_name ?? coachName ?? "Coach"}</strong>
              <time dateTime={message.created_at}>{formatTimestamp(message.created_at)}</time>
            </header>
            {message.team_name && <span className="feedback-team-label">{message.team_name}</span>}
            {message.event_id && message.event_title && (
              <span className="feedback-event-tag">
                <span aria-hidden="true">EVENT</span>
                {message.event_title}
                {message.event_starts_at ? ` · ${formatTimestamp(message.event_starts_at)}` : ""}
              </span>
            )}
            {message.message && <p>{message.message}</p>}
            {message.audio_path && <VoiceNote path={message.audio_path} />}
          </article>
        </li>
      ))}
    </ol>
  );
}
