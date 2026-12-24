import { createHmac, timingSafeEqual } from "node:crypto";

export const GUEST_ANALYSIS_LIMIT = 4;
export const GUEST_ANALYSIS_COOKIE = "nextlevel_guest_analysis";
export const GUEST_ANALYSIS_COOKIE_AGE = 400 * 24 * 60 * 60;

function quotaKey() {
  const secret = process.env.GUEST_QUOTA_SECRET
    || process.env.GOOGLE_API_KEY
    || process.env.GEMINI_API_KEY;
  if (!secret) throw new Error("Guest analysis requires a server-side signing secret.");
  return createHmac("sha256", secret)
    .update("nextlevel:guest-analysis-quota:v1")
    .digest();
}

function signature(count) {
  return createHmac("sha256", quotaKey())
    .update(`v1:${count}`)
    .digest("hex");
}

export function readGuestAnalysisCount(value) {
  if (!value) return 0;
  const match = /^v1\.(\d+)\.([a-f0-9]{64})$/.exec(value);
  if (!match) return 0;
  const count = Number(match[1]);
  if (!Number.isSafeInteger(count) || count < 0 || count > GUEST_ANALYSIS_LIMIT) return 0;
  const expected = Buffer.from(signature(count), "hex");
  const supplied = Buffer.from(match[2], "hex");
  return timingSafeEqual(expected, supplied) ? count : 0;
}

export function createGuestAnalysisCookie(count) {
  if (!Number.isSafeInteger(count) || count < 0 || count > GUEST_ANALYSIS_LIMIT) {
    throw new Error("Guest analysis count is outside the allowed range.");
  }
  return `v1.${count}.${signature(count)}`;
}
