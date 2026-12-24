export const GUEST_ANALYSIS_LIMIT: 4;
export const GUEST_ANALYSIS_COOKIE: "nextlevel_guest_analysis";
export const GUEST_ANALYSIS_COOKIE_AGE: 34560000;

export function readGuestAnalysisCount(value: string | undefined): number;
export function createGuestAnalysisCookie(count: number): string;
