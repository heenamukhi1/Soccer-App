export function getPlayerSetupSteps({
  hasProfile,
  hasTeam,
  hasAnalysis,
}) {
  return [
    {
      id: "profile",
      title: "Set up your player profile",
      description: "Your details help personalize training recommendations.",
      status: hasProfile ? "complete" : "next",
      href: hasProfile ? undefined : "/profile",
      actionLabel: "Complete profile",
    },
    {
      id: "team",
      title: "Join a team",
      description: "Joining is optional. It adds your team calendar and coach feedback.",
      status: hasTeam ? "complete" : "optional",
      href: "/profile#team-memberships-heading",
      actionLabel: "Join a team",
    },
    {
      id: "plan",
      title: "Create your first training plan",
      description: "Add match feedback to get a focused plan for your next sessions.",
      status: hasAnalysis ? "complete" : "next",
      href: hasAnalysis ? undefined : "/session-builder#input-heading",
      actionLabel: "Build a plan",
    },
  ];
}

export function getCoachSetupSteps({
  teamCount,
  eventCount,
  firstTeamHref,
}) {
  const hasTeam = teamCount > 0;
  return [
    {
      id: "team",
      title: "Create your first team",
      description: "Set up a team space for your players, calendar, and feedback.",
      status: hasTeam ? "complete" : "next",
      href: hasTeam ? undefined : "/coach/create-team",
      actionLabel: "Create a team",
    },
    {
      id: "invite",
      title: "Invite your players",
      description: hasTeam
        ? "Share your team code so players can join."
        : "Once you create a team, you can share its join code with players.",
      status: hasTeam ? "next" : "optional",
      href: hasTeam && firstTeamHref ? `${firstTeamHref}#team-detail-code` : undefined,
      actionLabel: "View team code",
    },
    {
      id: "event",
      title: "Schedule your first event",
      description: hasTeam
        ? "Add a practice, game, or other event to your team calendar."
        : "Create a team first, then add a practice, game, or other event.",
      status: eventCount > 0 ? "complete" : hasTeam ? "next" : "optional",
      href: hasTeam && eventCount === 0 && firstTeamHref ? `${firstTeamHref}#add-event-title` : undefined,
      actionLabel: "Add an event",
    },
  ];
}

export function validatePlayerPhoto(type, size) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(type.toLowerCase())) {
    return "Choose a JPG, PNG, or WebP image.";
  }
  if (size > 5 * 1024 * 1024) {
    return "Choose an image that is 5 MB or smaller.";
  }
  return null;
}
