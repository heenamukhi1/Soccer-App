"use client";

import { LoaderCircle, Mic, MicOff, Plus, Send, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { CalendarEvent } from "@/components/TeamCalendar";
import type { CoachRosterPlayer } from "./CoachTeamDetail";
import { createClient } from "@/lib/supabase/client";
import { DismissibleHint } from "@/components/GettingStartedCard";

type DraftFeedback = {
  playerId: string;
  message: string;
};

type DraftResult = {
  transcript: string;
  feedback: DraftFeedback[];
  unassignedFeedback: string;
};

function messageFor(error: unknown, fallback: string) {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error && typeof error.message === "string") {
    return error.message;
  }
  return fallback;
}

export default function EventVoiceFeedback({
  teamId,
  teamName,
  event,
  onClose,
  onSent,
}: {
  teamId: string;
  teamName: string;
  event: CalendarEvent;
  onClose: () => void;
  onSent: () => void;
}) {
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState<DraftResult | null>(null);
  const [selectedPlayerId, setSelectedPlayerId] = useState("");
  const [roster, setRoster] = useState<CoachRosterPlayer[]>([]);
  const [loadingRoster, setLoadingRoster] = useState(true);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const previewUrlRef = useRef("");
  const [audioPreview, setAudioPreview] = useState("");

  function clearAudioPreview() {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = "";
    setAudioPreview("");
  }

  useEffect(() => () => {
    recorderRef.current?.stop();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
  }, []);

  useEffect(() => {
    let active = true;
    async function loadRoster() {
      try {
        const supabase = createClient();
        const { data, error: rosterError } = await supabase.rpc("get_coach_team_roster", {
          p_team_id: teamId,
        });
        if (rosterError) throw rosterError;
        if (!active) return;
        const nextRoster = (data ?? []) as CoachRosterPlayer[];
        setRoster(nextRoster);
        setSelectedPlayerId(nextRoster[0]?.player_id ?? "");
      } catch (rosterError) {
        if (active) setError(messageFor(rosterError, "Could not load this team's players."));
      } finally {
        if (active) setLoadingRoster(false);
      }
    }
    void loadRoster();
    return () => { active = false; };
  }, [teamId]);

  async function startRecording() {
    setError("");
    setNotice("");
    setDraft(null);
    setAudioBlob(null);
    clearAudioPreview();
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Voice recording is not supported in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const types = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"];
      const mimeType = types.find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (blob.size > 15 * 1024 * 1024) {
          setError("Recordings must be 15 MB or smaller. Please record a shorter note.");
        } else if (blob.size) {
          setAudioBlob(blob);
          const url = URL.createObjectURL(blob);
          previewUrlRef.current = url;
          setAudioPreview(url);
        }
        setRecording(false);
        recorderRef.current = null;
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch (recordingError) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setError(messageFor(recordingError, "Could not access your microphone. Check browser permissions."));
    }
  }

  function stopRecording() {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }

  async function prepareDrafts() {
    if (!audioBlob) return;
    setProcessing(true);
    setError("");
    setNotice("");
    try {
      const formData = new FormData();
      formData.set("audio", audioBlob, "event-feedback.webm");
      formData.set("teamId", teamId);
      formData.set("eventId", event.event_id);
      const response = await fetch("/api/coach/event-feedback/draft", {
        method: "POST",
        body: formData,
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const detail = typeof result === "object" && result !== null && "error" in result
          ? (result as { error?: unknown }).error
          : null;
        throw new Error(typeof detail === "string" ? detail : "Could not prepare feedback.");
      }
      if (typeof result !== "object" || result === null || !("feedback" in result) || !("transcript" in result)) {
        throw new Error("The recording was processed but its drafts could not be read.");
      }
      setDraft(result as DraftResult);
      setAudioBlob(null);
      clearAudioPreview();
      setNotice("Review each draft and confirm the player before sending.");
    } catch (prepareError) {
      setError(messageFor(prepareError, "Could not prepare feedback."));
    } finally {
      setProcessing(false);
    }
  }

  function updateDraft(playerId: string, message: string) {
    setDraft((current) => current
      ? { ...current, feedback: current.feedback.map((item) => item.playerId === playerId ? { ...item, message } : item) }
      : current);
  }

  function removeDraft(playerId: string) {
    setDraft((current) => current
      ? { ...current, feedback: current.feedback.filter((item) => item.playerId !== playerId) }
      : current);
  }

  function assignUnmatchedFeedback() {
    if (!draft?.unassignedFeedback.trim() || !selectedPlayerId) return;
    setDraft((current) => {
      if (!current) return current;
      const existing = current.feedback.find((item) => item.playerId === selectedPlayerId);
      return {
        ...current,
        feedback: existing
          ? current.feedback.map((item) => item.playerId === selectedPlayerId
            ? { ...item, message: `${item.message.trim()}\n\n${current.unassignedFeedback.trim()}` }
            : item)
          : [...current.feedback, { playerId: selectedPlayerId, message: current.unassignedFeedback.trim() }],
        unassignedFeedback: "",
      };
    });
  }

  async function sendDrafts() {
    if (!draft || sent) return;
    const feedback = draft.feedback
      .map(({ playerId, message }) => ({ player_id: playerId, message: message.trim() }))
      .filter(({ message }) => message.length > 0);
    if (!feedback.length) {
      setError("Add at least one player draft before sending.");
      return;
    }
    if (draft.unassignedFeedback.trim()) {
      setError("Assign or remove the unmatched feedback before sending.");
      return;
    }
    setSending(true);
    setError("");
    try {
      const supabase = createClient();
      const { error: saveError } = await supabase.rpc("create_team_event_feedback_batch", {
        p_team_id: teamId,
        p_event_id: event.event_id,
        p_feedback: feedback,
      });
      if (saveError) throw saveError;
      setSent(true);
      setNotice(`Feedback sent to ${feedback.length} ${feedback.length === 1 ? "player" : "players"}.`);
      onSent();
    } catch (sendError) {
      setError(messageFor(sendError, "Could not send the feedback."));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="calendar-event-backdrop event-feedback-backdrop" role="presentation" onMouseDown={(mouseEvent) => {
      if (mouseEvent.target === mouseEvent.currentTarget && !recording && !processing && !sending) onClose();
    }}>
      <section className="calendar-event-dialog event-feedback-dialog" role="dialog" aria-modal="true" aria-labelledby="event-feedback-title">
        <button className="calendar-event-close" type="button" onClick={onClose} disabled={recording || processing || sending} aria-label="Close event feedback">×</button>
        <span className={`calendar-detail-type ${event.event_type}`} style={{ backgroundColor: event.team_color }}>
          {event.event_type === "game" ? "GAME FEEDBACK" : event.event_type === "other" ? "EVENT FEEDBACK" : "PRACTICE FEEDBACK"}
        </span>
        <h2 id="event-feedback-title">{event.title}</h2>
        <p className="event-feedback-context">{teamName} · {new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(event.starts_at))}</p>

        {!draft && (
          <>
            <p className="event-feedback-privacy">
              Google Gemini receives the recording, event details, and this team&apos;s player names to transcribe and organize player-specific drafts. Review and edit every draft before sending. NextLevel does not save the recording; only the feedback you approve is stored.
            </p>
            <DismissibleHint storageKey="nextlevel-voice-feedback-hint">
              Mention players by name as you speak. You can review, edit, and reassign every draft before sending.
            </DismissibleHint>
            {audioPreview && <audio className="event-feedback-audio-preview" controls src={audioPreview}>Audio playback is not supported.</audio>}
            <div className="feedback-composer-actions event-feedback-actions">
              <button className={`feedback-record-button${recording ? " is-recording" : ""}`} type="button" onClick={() => recording ? stopRecording() : void startRecording()} disabled={loadingRoster || !roster.length || processing || sending}>
                {recording ? <><MicOff size={16} /> Stop recording</> : <><Mic size={16} /> Start recording</>}
              </button>
              <button className="feedback-send-button" type="button" onClick={() => void prepareDrafts()} disabled={!audioBlob || recording || processing || sending}>
                {processing ? <><LoaderCircle className="event-feedback-spinner" size={15} /> Organizing…</> : <>Organize feedback <Send size={15} /></>}
              </button>
            </div>
            {loadingRoster && <p className="event-feedback-roster-loading">Loading team players…</p>}
            {!loadingRoster && !roster.length && <p className="profile-error" role="alert">This team has no players to receive feedback yet.</p>}
          </>
        )}

        {draft && (
          <div className="event-feedback-drafts">
            <details className="event-feedback-transcript">
              <summary>View transcript</summary>
              <p>{draft.transcript}</p>
            </details>
            {draft.feedback.map((item) => {
              const player = roster.find((person) => person.player_id === item.playerId);
              if (!player) return null;
              return (
                <section className="event-feedback-draft" key={item.playerId}>
                  <div className="event-feedback-draft-heading">
                    <label htmlFor={`event-feedback-${item.playerId}`}>Feedback for <strong>{player.player_name}</strong></label>
                    <button type="button" onClick={() => removeDraft(item.playerId)} aria-label={`Remove draft for ${player.player_name}`}><Trash2 size={14} /></button>
                  </div>
                  <textarea id={`event-feedback-${item.playerId}`} value={item.message} maxLength={5000} rows={6} onChange={(changeEvent) => updateDraft(item.playerId, changeEvent.target.value)} />
                </section>
              );
            })}
            {!draft.feedback.length && !draft.unassignedFeedback.trim() && (
              <p className="event-feedback-roster-loading">No player-specific feedback was detected. Try recording again and say each player&apos;s name clearly.</p>
            )}
            {draft.unassignedFeedback.trim() && (
              <section className="event-feedback-draft event-feedback-unassigned">
                <div className="event-feedback-draft-heading"><label htmlFor="event-feedback-unassigned">Needs a player assignment</label></div>
                <textarea id="event-feedback-unassigned" value={draft.unassignedFeedback} maxLength={5000} rows={4} onChange={(changeEvent) => setDraft((current) => current ? { ...current, unassignedFeedback: changeEvent.target.value } : current)} />
                <div className="event-feedback-assign-row">
                  <select value={selectedPlayerId} onChange={(changeEvent) => setSelectedPlayerId(changeEvent.target.value)} aria-label="Assign unmatched feedback to a player">
                    {roster.map((player) => <option key={player.player_id} value={player.player_id}>{player.player_name}</option>)}
                  </select>
                  <button type="button" onClick={assignUnmatchedFeedback} disabled={!selectedPlayerId}><Plus size={14} /> Assign</button>
                </div>
              </section>
            )}
            <div className="feedback-composer-actions event-feedback-actions">
              <button className="feedback-record-button" type="button" onClick={() => setDraft(null)} disabled={sending || sent}><Mic size={15} /> Record again</button>
              <button className="feedback-send-button" type="button" onClick={() => void sendDrafts()} disabled={sending || sent || draft.feedback.every((item) => !item.message.trim()) || !!draft.unassignedFeedback.trim()}>
                <Send size={15} /> {sent ? "Feedback sent" : sending ? "Sending…" : "Send reviewed feedback"}
              </button>
            </div>
          </div>
        )}

        {error && <p className="profile-error" role="alert">{error}</p>}
        {notice && <p className="team-memberships-notice" role="status">{notice}</p>}
        <button className="event-feedback-cancel" type="button" onClick={onClose} disabled={recording || processing || sending}><X size={14} /> Close</button>
      </section>
    </div>
  );
}
