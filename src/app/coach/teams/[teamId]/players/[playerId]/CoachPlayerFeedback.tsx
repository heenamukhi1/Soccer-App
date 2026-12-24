"use client";

import { Mic, MicOff, Send, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { CalendarEvent } from "@/components/TeamCalendar";
import FeedbackTimeline, { type FeedbackMessage } from "@/components/FeedbackTimeline";
import { createClient } from "@/lib/supabase/client";

function failureMessage(error: unknown, fallback: string) {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error && typeof error.message === "string") {
    return error.message;
  }
  return fallback;
}

function audioExtension(type: string) {
  const normalized = type.split(";")[0];
  if (normalized === "audio/mp4") return { mimeType: normalized, extension: "m4a" };
  if (normalized === "audio/ogg") return { mimeType: normalized, extension: "ogg" };
  if (normalized === "audio/mpeg") return { mimeType: normalized, extension: "mp3" };
  if (normalized === "audio/wav") return { mimeType: normalized, extension: "wav" };
  return { mimeType: "audio/webm", extension: "webm" };
}

export default function CoachPlayerFeedback({
  teamId,
  playerId,
  teamName,
  playerName,
  events,
  initialMessages,
}: {
  teamId: string;
  playerId: string;
  teamName: string;
  playerName: string;
  events: CalendarEvent[];
  initialMessages: FeedbackMessage[];
}) {
  const [messages, setMessages] = useState(initialMessages);
  const [message, setMessage] = useState("");
  const [eventId, setEventId] = useState("");
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioPreview, setAudioPreview] = useState("");
  const [recording, setRecording] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const discardRecordingRef = useRef(false);
  const previewUrlRef = useRef("");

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

  async function startRecording() {
    setError("");
    setNotice("");
    setAudioBlob(null);
    clearAudioPreview();
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Voice recording is not supported in this browser. You can type feedback instead.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const supportedTypes = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"];
      const mimeType = supportedTypes.find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      discardRecordingRef.current = false;
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        if (!discardRecordingRef.current) {
          const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
          if (blob.size > 15 * 1024 * 1024) {
            setError("Voice notes must be 15 MB or smaller. Please record a shorter note.");
          } else if (blob.size > 0) {
            setAudioBlob(blob);
            clearAudioPreview();
            const previewUrl = URL.createObjectURL(blob);
            previewUrlRef.current = previewUrl;
            setAudioPreview(previewUrl);
          }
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
      setError(failureMessage(recordingError, "Could not access the microphone. Check your browser permissions."));
    }
  }

  function stopRecording(discard = false) {
    if (discard) {
      discardRecordingRef.current = true;
      setAudioBlob(null);
      clearAudioPreview();
    }
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    else {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setRecording(false);
    }
  }

  async function sendFeedback(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedMessage = message.trim();
    if (!trimmedMessage && !audioBlob) {
      setError("Write a message or record a voice note first.");
      return;
    }
    setSending(true);
    setError("");
    setNotice("");
    let uploadedPath = "";
    try {
      const supabase = createClient();
      if (!supabase) throw new Error("Could not connect to the feedback service.");

      if (audioBlob) {
        const audio = audioExtension(audioBlob.type);
        uploadedPath = `${teamId}/${playerId}/${crypto.randomUUID()}.${audio.extension}`;
        const { error: uploadError } = await supabase.storage
          .from("team-feedback")
          .upload(uploadedPath, audioBlob, { contentType: audio.mimeType, upsert: false });
        if (uploadError) throw uploadError;
      }

      const { data, error: feedbackError } = await supabase.rpc("create_team_feedback", {
        p_team_id: teamId,
        p_player_id: playerId,
        p_message: trimmedMessage,
        p_event_id: eventId || null,
        p_audio_path: uploadedPath || null,
      });
      if (feedbackError) throw feedbackError;
      if (typeof data !== "string") throw new Error("Feedback was sent, but the message ID was missing.");

      const taggedEvent = events.find((item) => item.event_id === eventId);
      setMessages((current) => [...current, {
        feedback_id: data,
        message: trimmedMessage,
        audio_path: uploadedPath || null,
        created_at: new Date().toISOString(),
        event_id: taggedEvent?.event_id ?? null,
        event_title: taggedEvent?.title ?? null,
        event_starts_at: taggedEvent?.starts_at ?? null,
        team_name: teamName,
        team_color: events[0]?.team_color,
      }]);
      setMessage("");
      setEventId("");
      setAudioBlob(null);
      clearAudioPreview();
      setNotice(`Feedback sent to ${playerName}.`);
    } catch (sendError) {
      if (uploadedPath) {
        const supabase = createClient();
        const { error: cleanupError } = await supabase.storage.from("team-feedback").remove([uploadedPath]);
        if (cleanupError) {
          setError(`${failureMessage(sendError, "Could not send feedback.")} Audio cleanup also failed: ${cleanupError.message}`);
          setSending(false);
          return;
        }
      }
      setError(failureMessage(sendError, "Could not send feedback."));
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="player-feedback-panel" aria-labelledby="send-feedback-heading">
      <div className="player-feedback-panel-heading">
        <div>
          <span className="section-kicker">PRIVATE PLAYER CONVERSATION</span>
          <h2 id="send-feedback-heading">Feedback for {playerName}</h2>
        </div>
        <span className="feedback-team-chip">{teamName}</span>
      </div>

      <FeedbackTimeline
        messages={messages}
        emptyMessage={`Your feedback conversation with ${playerName} starts here.`}
        coachName="You"
        notesPlayerId={playerId}
        canAddGameNotes={false}
        canManageGameVideos
        onVideoRemoved={(videoId) => setMessages((current) => current.filter((item) => item.video_id !== videoId))}
      />

      <form className="feedback-composer" onSubmit={sendFeedback}>
        <label className="feedback-event-select">
          <span>Link to a game or practice (optional)</span>
          <select value={eventId} onChange={(event) => setEventId(event.target.value)}>
            <option value="">No event selected</option>
            {events.map((item) => (
              <option key={item.event_id} value={item.event_id}>
                {item.event_type === "game" ? "Game" : item.event_type === "other" ? "Other" : "Practice"} · {item.title} · {new Date(item.starts_at).toLocaleDateString()}
              </option>
            ))}
          </select>
        </label>
        <label className="feedback-message-input">
          <span>Your feedback</span>
          <textarea
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            maxLength={5000}
            rows={4}
            placeholder={`Share a helpful note with ${playerName}…`}
          />
        </label>
        {audioPreview && (
          <div className="feedback-audio-preview">
            <audio controls src={audioPreview}>Audio playback is not supported by your browser.</audio>
            <button type="button" onClick={() => { setAudioBlob(null); clearAudioPreview(); }} aria-label="Remove voice note"><Trash2 size={15} /> Remove</button>
          </div>
        )}
        <div className="feedback-composer-actions">
          <button
            className={`feedback-record-button${recording ? " is-recording" : ""}`}
            type="button"
            onClick={() => recording ? stopRecording() : void startRecording()}
            disabled={sending}
          >
            {recording ? <><MicOff size={16} /> Stop recording</> : <><Mic size={16} /> Record voice note</>}
          </button>
          <button className="feedback-send-button" type="submit" disabled={sending || recording || (!message.trim() && !audioBlob)}>
            <Send size={15} /> {sending ? "Sending..." : "Send feedback"}
          </button>
        </div>
        {error && <p className="profile-error" role="alert">{error}</p>}
        {notice && <p className="team-memberships-notice" role="status">{notice}</p>}
      </form>
    </section>
  );
}
