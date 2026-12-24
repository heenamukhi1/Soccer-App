"use client";

import { Film, LoaderCircle, Upload, X } from "lucide-react";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import type { CalendarEvent } from "@/components/TeamCalendar";
import { createClient } from "@/lib/supabase/client";

const MAX_VIDEO_SIZE = 250 * 1024 * 1024;

function videoType(file: File) {
  const extension = file.name.split(".").pop()?.toLowerCase();
  const mimeType = file.type.toLowerCase();
  if (extension === "mp4" && (!mimeType || mimeType === "video/mp4")) {
    return { extension: "mp4", mimeType: "video/mp4" };
  }
  if (extension === "mov" && (!mimeType || mimeType === "video/quicktime")) {
    return { extension: "mov", mimeType: "video/quicktime" };
  }
  return null;
}

function messageFor(error: unknown, fallback: string) {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error && typeof error.message === "string") {
    return error.message;
  }
  return fallback;
}

export default function GameFootageUpload({
  teamId,
  teamName,
  event,
  onClose,
  onShared,
}: {
  teamId: string;
  teamName: string;
  event: CalendarEvent;
  onClose: () => void;
  onShared: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function chooseFile(change: ChangeEvent<HTMLInputElement>) {
    const selected = change.currentTarget.files?.[0] ?? null;
    setError("");
    setNotice("");
    if (!selected) return;
    if (!videoType(selected)) {
      setError("Choose an MP4 or MOV video.");
      change.currentTarget.value = "";
      return;
    }
    if (selected.size === 0) {
      setError("Choose a video file that is not empty.");
      change.currentTarget.value = "";
      return;
    }
    if (selected.size > MAX_VIDEO_SIZE) {
      setError("Choose a video that is 250 MB or smaller.");
      change.currentTarget.value = "";
      return;
    }
    setFile(selected);
  }

  async function shareVideo(submitEvent: FormEvent<HTMLFormElement>) {
    submitEvent.preventDefault();
    if (!file || uploading) return;
    setUploading(true);
    setError("");
    setNotice("");
    let uploadedPath = "";
    let uploadCompleted = false;
    const supabase = createClient();

    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user) throw new Error("Sign in again to share game footage.");

      const video = videoType(file);
      if (!video) throw new Error("Choose an MP4 or MOV video.");
      uploadedPath = `${teamId}/${event.event_id}/${user.id}/${crypto.randomUUID()}.${video.extension}`;
      const { error: uploadError } = await supabase.storage
        .from("team-game-footage")
        .upload(uploadedPath, file, { contentType: video.mimeType, upsert: false });
      if (uploadError) throw uploadError;
      uploadCompleted = true;

      const { error: attachError } = await supabase.rpc("attach_team_game_video", {
        p_team_id: teamId,
        p_event_id: event.event_id,
        p_storage_path: uploadedPath,
        p_file_name: file.name.slice(-255),
      });
      if (attachError) throw attachError;

      setNotice("Game footage is now available in each player’s feedback conversation.");
      onShared();
    } catch (uploadError) {
      if (uploadedPath && uploadCompleted) {
        const { error: cleanupError } = await supabase.storage
          .from("team-game-footage")
          .remove([uploadedPath]);
        if (cleanupError) {
          console.error("[game-footage] Could not clean up an unattached upload", cleanupError);
          setError(`${messageFor(uploadError, "Could not share the video.")} The uploaded file also could not be removed.`);
          setUploading(false);
          return;
        }
      }
      setError(messageFor(uploadError, "Could not share the video."));
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="calendar-event-backdrop" role="presentation" onMouseDown={(mouseEvent) => {
      if (mouseEvent.target === mouseEvent.currentTarget && !uploading) onClose();
    }}>
      <section className="calendar-event-dialog game-video-upload-dialog" role="dialog" aria-modal="true" aria-labelledby="game-video-upload-title">
        <button className="calendar-event-close" type="button" onClick={onClose} disabled={uploading} aria-label="Close game footage upload"><X size={17} /></button>
        <span className="section-kicker">SHARE WITH YOUR TEAM</span>
        <h2 id="game-video-upload-title">Game footage</h2>
        <p className="event-feedback-context">{teamName} · {event.title}</p>
        <p className="event-feedback-privacy">
          The video is private to this team. Players can add timestamped notes in their feedback conversation. If they ask a question, only the 20-second frame sample around that moment is sent to Google Gemini.
        </p>
        <form onSubmit={shareVideo}>
          <input
            ref={inputRef}
            className="game-video-file-input"
            type="file"
            accept="video/mp4,video/quicktime,.mp4,.mov"
            onChange={chooseFile}
            aria-label="Choose an MP4 or MOV game video"
          />
          <button className="game-video-file-picker" type="button" onClick={() => inputRef.current?.click()} disabled={uploading}>
            <Film size={18} />
            <span><strong>{file?.name ?? "Choose game footage"}</strong><small>MP4 or MOV · up to 250 MB</small></span>
            <Upload size={16} />
          </button>
          {error && <p className="profile-error" role="alert">{error}</p>}
          {notice && <p className="team-memberships-notice" role="status">{notice}</p>}
          <button className="profile-save-button game-video-share-submit" type="submit" disabled={!file || uploading}>
            {uploading ? <><LoaderCircle className="event-feedback-spinner" size={16} /> Sharing…</> : <>Share footage with team <Upload size={15} /></>}
          </button>
        </form>
      </section>
    </div>
  );
}
