export type SetupStep = {
  id: string;
  title: string;
  description: string;
  status: "complete" | "next" | "optional";
  href?: string;
  actionLabel?: string;
};

export function getPlayerSetupSteps(input: {
  hasProfile: boolean;
  hasTeam: boolean;
  hasAnalysis: boolean;
}): SetupStep[];

export function getCoachSetupSteps(input: {
  teamCount: number;
  eventCount: number;
  firstTeamHref?: string;
}): SetupStep[];

export function validatePlayerPhoto(type: string, size: number): string | null;
