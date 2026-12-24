"use client";

import { LoaderCircle, MessageCircleQuestion, Play, Send, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";

type VideoNote = {
  note_id: string;
  timestamp_seconds: number;
  note: string;
  include_in_analysis: boolean;
  created_at: string;
};

type CapturedFrame = { mimeType: "image/jpeg"; data: string; offsetSeconds: number };

function formatTime(seconds: number) {
  const wholeSeconds = Math.max(0, Math.floor(seconds));
  return `${Math.floor(wholeSeconds / 60)}:${String(wholeSeconds % 60).padStart(2, "0")}`;
}

function failureMessage(error: unknown, fallback: string) {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error && typeof error.message === "string") {
    return error.message;
  }
  return fallback;
}

function seekTo(video: HTMLVideoElement, time: number) {
  return new Promise<void>((resolve, reject) => {
    if (Math.abs(video.currentTime - time) < 0.05) {
      resolve();
      return;
    }
    const timeout = window.setTimeout(() => {
      video.removeEventListener("seeked", handleSeeked);
      reject(new Error("Could not inspect that part of the video. Try another moment."));
    }, 5000);
    function handleSeeked() {
      window.clearTimeout(timeout);
      resolve();
    }
    video.addEventListener("seeked", handleSeeked, { once: true });
    video.currentTime = time;
  });
}

async function readFrame(video: HTMLVideoElement, time: number, centerSeconds: number): Promise<CapturedFrame> {
  await seekTo(video, time);
  if (!video.videoWidth || !video.videoHeight) throw new Error("The video is not ready for frame analysis.");
  const scale = Math.min(1, 640 / video.videoWidth);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
  canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser could not prepare a frame for analysis.");
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  let dataUrl: string;
  try {
    dataUrl = canvas.toDataURL("image/jpeg", 0.62);
  } catch (error) {
    if (error instanceof DOMException && error.name === "SecurityError") {
      throw new Error("Your browser could not safely sample this private video. Try a different browser or contact your coach.");
    }
    throw error;
  }
  return {
    mimeType: "image/jpeg",
    data: dataUrl.slice(dataUrl.indexOf(",") + 1),
    offsetSeconds: Math.round((time - centerSeconds) * 10) / 10,
  };
}

async function captureMomentFrames(video: HTMLVideoElement, centerSeconds: number) {
  if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !Number.isFinite(video.duration)) {
    throw new Error("Wait until the video has loaded before asking about a moment.");
  }

  const duration = Math.min(video.duration, 21_600);
  const sampleTimes = Array.from({ length: 11 }, (_, index) =>
    Math.min(duration, Math.max(0, centerSeconds - 10 + index * 2)),
  );
  const distinctTimes = [...new Set(sampleTimes.map((time) => Math.round(time * 10) / 10))];
  const originalTime = video.currentTime;
  const wasPlaying = !video.paused;
  video.pause();

  try {
    const frames: CapturedFrame[] = [];
    for (const time of distinctTimes) frames.push(await readFrame(video, time, centerSeconds));
    return frames;
  } finally {
    await seekTo(video, originalTime).catch((restoreError: unknown) => {
      console.error("[game-video] Could not restore the player position after frame sampling", restoreError);
    });
    if (wasPlaying) await video.play().catch((playError: unknown) => {
      console.error("[game-video] Could not resume playback after frame sampling", playError);
    });
  }
}

export default function GameVideoFeedback({
  videoId,
  videoPath,
  fileName,
  eventTitle,
  notesPlayerId,
  canAddNotes,
  canManage,
  showTour,
  onVideoRemoved,
}: {
  videoId: string;
  videoPath: string;
  fileName: string;
  eventTitle: string | null;
  notesPlayerId?: string;
  canAddNotes: boolean;
  canManage: boolean;
  showTour: boolean;
  onVideoRemoved?: (videoId: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoUrl, setVideoUrl] = useState("");
  const [notes, setNotes] = useState<VideoNote[]>([]);
  const [activeTime, setActiveTime] = useState(0);
  const [noteText, setNoteText] = useState("");
  const [includeInAnalysis, setIncludeInAnalysis] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState("");
  const [tourOpen, setTourOpen] = useState(false);
  const [tourPreferenceKey, setTourPreferenceKey] = useState("");

  useEffect(() => {
    let active = true;
    const supabase = createClient();
    void Promise.all([
      supabase.auth.getUser(),
      supabase.storage.from("team-game-footage").createSignedUrl(videoPath, 3600),
    ]).then(async ([{ data: { user }, error: userError }, { data: signedData, error: signedError }]) => {
      if (!active) return;
      if (userError) throw userError;
      if (!user) throw new Error("Sign in again to view this game footage.");
      if (signedError) throw signedError;
      if (!signedData?.signedUrl) throw new Error("Could not load this game footage.");
      const targetPlayerId = notesPlayerId ?? user.id;
      setVideoUrl(signedData.signedUrl);
      const preferenceKey = `nextlevel-game-video-tour-seen:${targetPlayerId}`;
      setTourPreferenceKey(preferenceKey);

      const { data, error: notesError } = await supabase.rpc("get_team_game_video_notes", {
        p_video_id: videoId,
        p_player_id: targetPlayerId,
      });
      if (!active) return;
      if (notesError) throw notesError;
      setNotes((data ?? []) as VideoNote[]);

      if (canAddNotes && showTour) {
        try {
          if (!window.localStorage.getItem(preferenceKey)) setTourOpen(true);
        } catch (storageError) {
          console.error("[game-video] Could not read the video-tour preference", storageError);
        }
      }
    }).catch((loadError: unknown) => {
      if (active) setError(failureMessage(loadError, "Could not load this game footage."));
    });
    return () => { active = false; };
  }, [videoId, videoPath, notesPlayerId, canAddNotes, showTour]);

  function dismissTour() {
    setTourOpen(false);
    try {
      if (tourPreferenceKey) window.localStorage.setItem(tourPreferenceKey, "true");
    } catch (storageError) {
      console.error("[game-video] Could not save the video-tour preference", storageError);
    }
  }

  function openQuestion() {
    setActiveTime(videoRef.current?.currentTime ?? activeTime);
    setComposerOpen(false);
    setAsking(true);
    setAnswer("");
    setError("");
  }

  async function saveNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = noteText.trim();
    if (!trimmed || trimmed.length > 1000 || busy) return;
    setBusy(true);
    setError("");
    try {
      const supabase = createClient();
      const { data, error: createError } = await supabase.rpc("create_team_game_video_note", {
        p_video_id: videoId,
        p_timestamp_seconds: activeTime,
        p_note: trimmed,
        p_include_in_analysis: includeInAnalysis,
      });
      if (createError) throw createError;
      if (typeof data !== "string") throw new Error("The note was saved, but its ID was missing.");
      const createdAt = new Date().toISOString();
      setNotes((current) => [...current, {
        note_id: data,
        timestamp_seconds: activeTime,
        note: trimmed,
        include_in_analysis: includeInAnalysis,
        created_at: createdAt,
      }].sort((left, right) => left.timestamp_seconds - right.timestamp_seconds));
      setNoteText("");
      setIncludeInAnalysis(false);
      setComposerOpen(false);
    } catch (saveError) {
      setError(failureMessage(saveError, "Could not save your video note."));
    } finally {
      setBusy(false);
    }
  }

  async function askQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = question.trim();
    const video = videoRef.current;
    if (!video || !trimmed || busy) return;
    setBusy(true);
    setError("");
    setAnswer("");
    try {
      const selectedTime = video.currentTime;
      const frames = await captureMomentFrames(video, selectedTime);
      const response = await fetch("/api/game-video-question", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId,
          timestampSeconds: selectedTime,
          question: trimmed,
          frames,
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = typeof result === "object" && result !== null && "error" in result
          ? String(result.error)
          : "Could not answer that question.";
        throw new Error(message);
      }
      if (typeof result !== "object" || result === null || !("answer" in result) || typeof result.answer !== "string") {
        throw new Error("The response could not be displayed.");
      }
      setAnswer(result.answer);
    } catch (askError) {
      setError(failureMessage(askError, "Could not answer that question."));
    } finally {
      setBusy(false);
    }
  }

  async function removeVideo() {
    if (!canManage || removing || !window.confirm("Remove this game footage for everyone on the team?")) return;
    setRemoving(true);
    setError("");
    try {
      const supabase = createClient();
      const { error: storageError } = await supabase.storage.from("team-game-footage").remove([videoPath]);
      if (storageError) throw storageError;
      const { error: detachError } = await supabase.rpc("delete_team_game_video", { p_video_id: videoId });
      if (detachError) throw detachError;
      onVideoRemoved?.(videoId);
    } catch (removeError) {
      setError(failureMessage(removeError, "Could not remove this game footage."));
    } finally {
      setRemoving(false);
    }
  }

  return (
    <section className="game-video-feedback" aria-label={`Game footage${eventTitle ? ` from ${eventTitle}` : ""}`}>
      {error && <p className="game-video-error" role="alert">{error}</p>}
      {videoUrl ? (
        <>
          {tourOpen && (
            <aside className="game-video-tour" aria-label="Game footage tour">
              <div><strong>Your game, one moment at a time.</strong><p>Pause or seek to a moment, add a timestamped note, or ask a soccer question about the play. Your notes can optionally inform your next analysis.</p></div>
              <button type="button" onClick={dismissTour}>Got it <X size={14} /></button>
            </aside>
          )}
          <video
            ref={videoRef}
            className="game-video-player"
            controls
            preload="metadata"
            crossOrigin="anonymous"
            src={videoUrl}
            aria-label={fileName}
            onTimeUpdate={(event) => setActiveTime(event.currentTarget.currentTime)}
            onSeeking={(event) => setActiveTime(event.currentTarget.currentTime)}
            onError={() => setError("Could not play this video in your browser. Try downloading an MP4/MOV-compatible player or ask your coach to share another export.")}
          >
            Your browser does not support video playback.
          </video>
          <div className="game-video-tools">
            <span className="game-video-current-time"><Play size={12} /> {formatTime(activeTime)}</span>
            {canAddNotes && (
              <div className="game-video-actions">
                <button type="button" className="game-video-action" onClick={() => {
                  setActiveTime(videoRef.current?.currentTime ?? activeTime);
                  setAsking(false);
                  setComposerOpen(true);
                  setError("");
                }}>
                  Add a note
                </button>
                <button type="button" className="game-video-action ask" onClick={() => {
                  openQuestion();
                }}>
                  <MessageCircleQuestion size={14} /> Ask a question
                </button>
              </div>
            )}
            {canManage && (
              <button className="game-video-remove" type="button" onClick={() => void removeVideo()} disabled={removing}>
                <Trash2 size={13} /> {removing ? "Removing…" : "Remove footage"}
              </button>
            )}
          </div>

          {composerOpen && canAddNotes && (
            <form className="game-video-composer" onSubmit={saveNote}>
              <div className="game-video-composer-heading">
                <strong>Note at {formatTime(activeTime)}</strong>
                <span className="game-video-composer-header-actions">
                  <button className="game-video-inline-question" type="button" onClick={openQuestion}><MessageCircleQuestion size={12} /> Ask a question</button>
                  <button type="button" onClick={() => setComposerOpen(false)} aria-label="Close note composer"><X size={15} /></button>
                </span>
              </div>
              <label>
                <span>What would you like to remember?</span>
                <textarea value={noteText} maxLength={1000} required onChange={(event) => setNoteText(event.target.value)} placeholder="e.g. Work on my first touch when receiving under pressure." />
              </label>
              <label className="game-video-opt-in">
                <input type="checkbox" checked={includeInAnalysis} onChange={(event) => setIncludeInAnalysis(event.target.checked)} />
                <span>Offer this note to my next player analysis (available for 14 days)</span>
              </label>
              <button className="game-video-submit" type="submit" disabled={busy || !noteText.trim()}>
                {busy ? <LoaderCircle className="event-feedback-spinner" size={15} /> : <Send size={14} />} Save note
              </button>
            </form>
          )}

          {asking && canAddNotes && (
            <form className="game-video-composer game-video-question" onSubmit={askQuestion}>
              <div className="game-video-composer-heading"><strong>Ask about {formatTime(activeTime)}</strong><button type="button" onClick={() => setAsking(false)} aria-label="Close question composer"><X size={15} /></button></div>
              <p className="game-video-privacy">Only sampled frames from about 10 seconds before and after this moment, plus your question, are sent to Google Gemini. Questions are limited to soccer and this play.</p>
              <label>
                <span>Your soccer question</span>
                <textarea value={question} maxLength={1000} required onChange={(event) => setQuestion(event.target.value)} placeholder="What could I have done better here?" />
              </label>
              <button className="game-video-submit" type="submit" disabled={busy || !question.trim()}>
                {busy ? <LoaderCircle className="event-feedback-spinner" size={15} /> : <Send size={14} />} Ask Gemini
              </button>
              {answer && <div className="game-video-answer" role="status"><strong>Game insight</strong><p>{answer}</p></div>}
            </form>
          )}

          {notes.length > 0 && (
            <div className="game-video-notes">
              <div className="game-video-notes-heading"><strong>Player notes</strong></div>
              <ul>
                {notes.map((note) => (
                  <li key={note.note_id}>
                    <button type="button" className="game-video-note-time" onClick={() => {
                      const video = videoRef.current;
                      if (video) {
                        video.pause();
                        video.currentTime = note.timestamp_seconds;
                        setActiveTime(note.timestamp_seconds);
                      }
                    }}>{formatTime(note.timestamp_seconds)}</button>
                    <p>{note.note}</p>
                    {note.include_in_analysis && <span className="game-video-note-opt-in">OPTED IN FOR ANALYSIS</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      ) : (
        <div className="game-video-loading" role="status">{error ? "Game footage unavailable." : "Loading game footage…"}</div>
      )}
    </section>
  );
}
