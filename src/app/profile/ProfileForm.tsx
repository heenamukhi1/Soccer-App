"use client";

import { Activity, ArrowRight, ImagePlus, Save, UserRound } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import PlayerToolsNav from "@/components/PlayerToolsNav";
import { createClient } from "@/lib/supabase/client";
import TeamMemberships, { type PlayerTeam } from "./TeamMemberships";

export type PlayerProfile = {
  name: string;
  position: string | string[] | null;
  positions?: string[] | null;
  preferred_foot: string;
  age: number;
  avatar_path?: string | null;
  avatar_url?: string | null;
};

const PITCH_POSITIONS = [
  { label: "11", left: 15, top: 34 },
  { label: "9", left: 50, top: 27 },
  { label: "7", left: 85, top: 34 },
  { label: "8", left: 31, top: 56 },
  { label: "10", left: 69, top: 56 },
  { label: "6", left: 50, top: 67 },
  { label: "3", left: 15, top: 79 },
  { label: "4", left: 38, top: 79 },
  { label: "5", left: 62, top: 79 },
  { label: "2", left: 85, top: 79 },
  { label: "GK", left: 50, top: 88 },
];

export default function ProfileForm({
  profile,
  teams,
}: {
  profile: PlayerProfile | null;
  teams: PlayerTeam[];
}) {
  const router = useRouter();
  const validPositionLabels = new Set(PITCH_POSITIONS.map(({ label }) => label));
  const rawInitialPositions = profile?.positions?.length
    ? profile.positions
    : Array.isArray(profile?.position)
      ? profile.position
      : typeof profile?.position === "string" && profile.position.trim()
        ? profile.position.split(/\s*,\s*/)
        : [];
  const initialPositions = rawInitialPositions.filter((position) => validPositionLabels.has(position));
  const [form, setForm] = useState<PlayerProfile>({
    name: profile?.name ?? "",
    position: initialPositions,
    preferred_foot: profile?.preferred_foot ?? "",
    age: profile?.age ?? 0,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState(profile?.avatar_url ?? "");
  const avatarObjectUrl = useRef<string | null>(null);

  useEffect(() => () => {
    if (avatarObjectUrl.current) URL.revokeObjectURL(avatarObjectUrl.current);
  }, []);

  function update(field: keyof PlayerProfile, value: string | number | string[]) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function togglePosition(position: string) {
    setForm((current) => {
      const positions = Array.isArray(current.position) ? current.position : [];
      return {
        ...current,
        position: positions.includes(position)
          ? positions.filter((item) => item !== position)
          : [...positions, position],
      };
    });
  }

  function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0] ?? null;
    setError("");
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Choose a JPG, PNG, or WebP image.");
      event.currentTarget.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Choose an image smaller than 5 MB.");
      event.currentTarget.value = "";
      return;
    }

    if (avatarObjectUrl.current) URL.revokeObjectURL(avatarObjectUrl.current);
    avatarObjectUrl.current = URL.createObjectURL(file);
    setAvatarPreviewUrl(avatarObjectUrl.current);
    setAvatarFile(file);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");

    try {
      const supabase = createClient();
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) throw new Error("Please sign in again.");

      const positions = Array.isArray(form.position) ? form.position : [];
      const cleaned = {
        user_id: user.id,
        name: form.name.trim(),
        position: positions.join(", "),
        positions,
        preferred_foot: form.preferred_foot,
        age: Number(form.age),
        avatar_path: profile?.avatar_path ?? null,
      };

      if (!cleaned.name || !cleaned.positions.length || !cleaned.preferred_foot || cleaned.age < 5 || cleaned.age > 100) {
        throw new Error("Complete every box with a valid age.");
      }

      let avatarPath = profile?.avatar_path ?? null;
      let uploadedAvatarPath: string | null = null;
      if (avatarFile) {
        const extension = avatarFile.type === "image/jpeg" ? "jpg" : avatarFile.type === "image/png" ? "png" : "webp";
        uploadedAvatarPath = `${user.id}/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage
          .from("player-avatars")
          .upload(uploadedAvatarPath, avatarFile, { contentType: avatarFile.type, upsert: false });
        if (uploadError) throw uploadError;
        avatarPath = uploadedAvatarPath;
      }

      const { error: saveError } = await supabase
        .from("player_profiles")
        .upsert({ ...cleaned, avatar_path: avatarPath }, { onConflict: "user_id" });
      if (saveError) {
        if (uploadedAvatarPath) {
          const { error: cleanupError } = await supabase.storage.from("player-avatars").remove([uploadedAvatarPath]);
          if (cleanupError) console.error("[profile] Could not remove an unlinked profile photo", cleanupError);
        }
        throw saveError;
      }

      if (uploadedAvatarPath && profile?.avatar_path) {
        const { error: cleanupError } = await supabase.storage.from("player-avatars").remove([profile.avatar_path]);
        if (cleanupError) console.error("[profile] Could not remove the replaced profile photo", cleanupError);
      }

      router.replace("/session-builder");
      router.refresh();
    } catch (saveError) {
      const message = typeof saveError === "object" && saveError !== null && "message" in saveError && typeof saveError.message === "string"
        ? saveError.message
        : "Could not save your profile.";
      setError(message);
      setSaving(false);
    }
  }

  const selectedPositions = Array.isArray(form.position) ? form.position : [];

  return (
    <main className="workspace profile-page">
      <header className="topbar">
        <Link className="brand" href="/" aria-label="NextLevel home">
          <span className="brand-mark" aria-hidden="true"><Activity size={20} strokeWidth={2.6} /></span>
          <span className="brand-name">Next<span>Level</span></span>
          <span className="brand-divider" aria-hidden="true" />
          <span className="brand-tagline">PERFORMANCE STUDIO</span>
        </Link>
      </header>

      <PlayerToolsNav activeTool="profile" />
      <section className="profile-shell">
        <div className="profile-heading">
          <div className="eyebrow"><span className="live-dot" /> {profile ? "PLAYER PROFILE" : "WELCOME TO NEXTLEVEL"}</div>
          <h1>{profile ? "Edit your profile." : "Tell us about you."}</h1>
          <p>{profile ? "Keep your player details up to date." : "Set up your player profile so your training feedback starts with you."}</p>
        </div>

        <form className="profile-form" onSubmit={handleSubmit}>
          <div className="profile-photo-field">
            <div className="profile-photo-preview" aria-hidden="true">
              {avatarPreviewUrl ? (
                <Image src={avatarPreviewUrl} alt="" width={80} height={80} unoptimized />
              ) : (
                <UserRound size={28} />
              )}
            </div>
            <div className="profile-photo-copy">
              <label className="profile-photo-label" htmlFor="player-profile-photo">
                <ImagePlus size={15} aria-hidden="true" />
                {avatarFile ? "Change photo" : profile?.avatar_path ? "Change profile photo" : "Add profile photo"}
              </label>
              <input
                id="player-profile-photo"
                className="profile-photo-input"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleAvatarChange}
              />
              <p>JPG, PNG, or WebP · Max 5 MB</p>
            </div>
          </div>
          <label>
            <span>Full name</span>
            <input value={form.name} onChange={(event) => update("name", event.target.value)} placeholder="Your name" required />
          </label>
          <fieldset className="position-selector">
            <legend>Positions</legend>
            <div className="position-pitch" aria-label="Select all positions you play">
              <span className="pitch-halfway" aria-hidden="true" />
              <span className="pitch-circle" aria-hidden="true" />
              <span className="pitch-box pitch-box-top" aria-hidden="true" />
              <span className="pitch-box pitch-box-bottom" aria-hidden="true" />
              {PITCH_POSITIONS.map((position) => {
                const selected = selectedPositions.includes(position.label);
                return (
                  <button
                    key={position.label}
                    type="button"
                    className={`position-marker${selected ? " selected" : ""}`}
                    style={{ left: `${position.left}%`, top: `${position.top}%` }}
                    aria-pressed={selected}
                    aria-label={`${position.label} position`}
                    onClick={() => togglePosition(position.label)}
                  >
                    <span className="position-marker-label">{position.label}</span>
                  </button>
                );
              })}
            </div>
            <p className="position-selection">Tap every player icon where you play</p>
          </fieldset>
          <label>
            <span>Preferred foot</span>
            <select value={form.preferred_foot} onChange={(event) => update("preferred_foot", event.target.value)} required>
              <option value="" disabled>Select preferred foot</option>
              <option value="Right">Right</option>
              <option value="Left">Left</option>
              <option value="Both">Both</option>
            </select>
          </label>
          <label>
            <span>Age</span>
            <input type="number" min="5" max="100" value={form.age || ""} onChange={(event) => update("age", Number(event.target.value))} placeholder="Your age" required />
          </label>
          {error && <p className="profile-error" role="alert">{error}</p>}
          <button className="profile-save-button" type="submit" disabled={saving}>
            {saving ? "Saving..." : profile ? <><Save size={16} /> Save changes</> : <>Save profile <ArrowRight size={16} /></>}
          </button>
        </form>
      </section>
      <TeamMemberships initialTeams={teams} />
    </main>
  );
}
