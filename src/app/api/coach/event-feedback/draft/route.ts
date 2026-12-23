import { GoogleGenAI } from "@google/genai";
import { createClient } from "@/lib/supabase/server";

const MODEL = "gemini-3.8-flash";
const MAX_AUDIO_SIZE = 15 * 1024 * 1024;
const MAX_ROSTER_SIZE = 100;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MIME_TYPES = new Set(["audio/webm", "audio/mp4", "audio/ogg", "audio/wav", "audio/mpeg"]);

type CoachTeam = { team_id: string };
type RosterPlayer = { player_id: string; player_name: string };
type DraftFeedback = { playerKey: string; message: string };

function respond(error: string, status: number) {
  return Response.json({ error }, { status });
}

function normalizedMimeType(value: string) {
  return value.split(";")[0].trim().toLowerCase();
}

function isDraftResult(value: unknown, playerKeys: Set<string>): value is {
  transcript: string;
  feedback: DraftFeedback[];
  unassignedFeedback: string;
} {
  if (!value || typeof value !== "object") return false;
  const result = value as Record<string, unknown>;
  return (
    typeof result.transcript === "string" &&
    result.transcript.trim().length > 0 &&
    result.transcript.length <= 20_000 &&
    Array.isArray(result.feedback) &&
    result.feedback.length <= MAX_ROSTER_SIZE &&
    result.feedback.every((item): item is DraftFeedback => {
      if (!item || typeof item !== "object") return false;
      const draft = item as Record<string, unknown>;
      return (
        typeof draft.playerKey === "string" &&
        playerKeys.has(draft.playerKey) &&
        typeof draft.message === "string" &&
        draft.message.trim().length > 0 &&
        draft.message.length <= 5000
      );
    }) &&
    new Set((result.feedback as DraftFeedback[]).map((item) => item.playerKey)).size ===
      (result.feedback as DraftFeedback[]).length &&
    typeof result.unassignedFeedback === "string" &&
    result.unassignedFeedback.length <= 5000
  );
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) {
    console.error("[api/coach/event-feedback/draft] Could not verify coach session", authError);
    return respond("Could not verify your session. Please sign in again.", 401);
  }
  if (!user) return respond("Sign in to prepare event feedback.", 401);

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_AUDIO_SIZE + 100_000) {
    return respond("Recordings must be 15 MB or smaller.", 413);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return respond("The recording could not be read. Please record it again.", 400);
  }

  const teamId = formData.get("teamId");
  const eventId = formData.get("eventId");
  const audio = formData.get("audio");
  if (typeof teamId !== "string" || !UUID_PATTERN.test(teamId)) {
    return respond("Choose a valid team.", 400);
  }
  if (typeof eventId !== "string" || !UUID_PATTERN.test(eventId)) {
    return respond("Choose a valid game or practice.", 400);
  }
  if (!(audio instanceof File) || audio.size === 0 || audio.size > MAX_AUDIO_SIZE) {
    return respond("Add a recording that is 15 MB or smaller.", 400);
  }

  const mimeType = normalizedMimeType(audio.type || "audio/webm");
  if (!MIME_TYPES.has(mimeType)) {
    return respond("This recording format is not supported. Please record it again.", 415);
  }

  const { data: teams, error: teamsError } = await supabase.rpc("get_coach_teams");
  if (teamsError) {
    console.error("[api/coach/event-feedback/draft] Could not verify team access", teamsError);
    return respond("Could not verify access to this team.", 500);
  }
  if (!(teams ?? []).some((team: CoachTeam) => team.team_id === teamId)) {
    return respond("You can only prepare feedback for your own team.", 403);
  }

  const [{ data: rosterRows, error: rosterError }, { data: eventRows, error: eventError }] =
    await Promise.all([
      supabase.rpc("get_coach_team_roster", { p_team_id: teamId }),
      supabase.rpc("get_team_calendar", { p_team_id: teamId }),
    ]);
  if (rosterError || eventError) {
    console.error("[api/coach/event-feedback/draft] Could not load team context", {
      rosterError,
      eventError,
    });
    return respond("Could not load this team's players and event.", 500);
  }

  const roster = (rosterRows ?? []) as RosterPlayer[];
  if (roster.length > MAX_ROSTER_SIZE) {
    return respond("This team has too many players to safely match one recording. Contact support.", 400);
  }
  const selectedEvent = (eventRows ?? []).find((event: {
    event_id: string;
    event_type: string;
    title: string;
    starts_at: string;
  }) => event.event_id === eventId);
  if (!selectedEvent) {
    return respond("Choose a game or practice from this team.", 400);
  }
  const playerKeyToId = new Map<string, string>();
  const rosterForModel = roster.map((player) => {
    const playerKey = crypto.randomUUID();
    playerKeyToId.set(playerKey, player.player_id);
    return { playerKey, name: player.player_name };
  });

  const apiKey = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("[api/coach/event-feedback/draft] Gemini API key is missing");
    return respond("Voice feedback drafting is not configured. Add GOOGLE_API_KEY to .env.local.", 503);
  }

  const bytes = Buffer.from(await audio.arrayBuffer());
  const prompt = [
    "Transcribe the coach's spoken post-event feedback and prepare coach-review drafts for this team's players.",
    "Remove filler words and false starts. Preserve the coach's actual observations and meaning; never invent details.",
    "Split the feedback by the player each observation is about, even if the coach switches between players and returns to a player later. Combine each player's separate observations into one coherent, concise, detailed message.",
    "Use an encouraging, clear, professional coaching voice. Organize each player's message with short sections such as What went well, Focus for improvement, and Next step when supported by the recording. Omit unsupported sections rather than inventing content.",
    "Assign a player only when the coach clearly names them or their reference is unambiguous from the immediate context. Match names only against the supplied roster and return that player's exact temporary playerKey. Do not guess between similar names or assign feedback merely because it is a team-wide observation.",
    "Put team-wide observations, ambiguous player references, and anything that cannot be confidently matched in unassignedFeedback so the coach can assign it manually. Never silently drop meaningful feedback.",
    "Return one draft per player at most, with no empty messages. The coach will review and edit all drafts before sending.",
    `Team roster (temporary player keys and names): ${JSON.stringify(rosterForModel)}`,
    `Event: ${JSON.stringify({
      type: selectedEvent.event_type,
      title: selectedEvent.title,
      startsAt: selectedEvent.starts_at,
    })}`,
    "Return only JSON with this shape: {\"transcript\":\"verbatim transcript\",\"feedback\":[{\"playerKey\":\"temporary roster key\",\"message\":\"organized draft\"}],\"unassignedFeedback\":\"unmatched observations or empty string\"}.",
  ].join("\n\n");

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { retryOptions: { attempts: 1 } },
    });
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: [
        {
          inlineData: {
            mimeType,
            data: bytes.toString("base64"),
          },
        },
        { text: prompt },
      ],
      config: {
        responseMimeType: "application/json",
      },
    });

    if (!response.text) {
      return respond("Could not understand the recording. Please try again or write the feedback.", 502);
    }

    let result: unknown;
    try {
      result = JSON.parse(response.text);
    } catch {
      console.error("[api/coach/event-feedback/draft] Gemini returned invalid JSON");
      return respond("The recording could not be organized. Please try again.", 502);
    }

    const playerKeys = new Set(playerKeyToId.keys());
    if (!isDraftResult(result, playerKeys)) {
      console.error("[api/coach/event-feedback/draft] Gemini response failed validation");
      return respond("The recording could not be safely matched to players. Please try again.", 502);
    }

    const feedback: Array<{ playerId: string; message: string }> = [];
    for (const item of result.feedback) {
      const playerId = playerKeyToId.get(item.playerKey);
      if (!playerId) {
        console.error("[api/coach/event-feedback/draft] Gemini returned an unknown player key");
        return respond("The recording could not be safely matched to players. Please try again.", 502);
      }
      feedback.push({ playerId, message: item.message });
    }

    return Response.json({
      transcript: result.transcript,
      feedback,
      unassignedFeedback: result.unassignedFeedback,
    });
  } catch (error) {
    console.error("[api/coach/event-feedback/draft] Gemini request failed", error);
    return respond("Could not process the recording right now. Please try again.", 502);
  }
}
