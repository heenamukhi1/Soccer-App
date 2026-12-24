import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";
import { getCoachSetupSteps, getPlayerSetupSteps, validatePlayerPhoto } from "../src/lib/getting-started.mjs";

test("player setup keeps team joining optional and points to a first training plan", () => {
  const steps = getPlayerSetupSteps({ hasProfile: true, hasTeam: false, hasAnalysis: false });

  assert.equal(steps.find((step) => step.id === "team")?.status, "optional");
  assert.equal(steps.find((step) => step.id === "plan")?.href, "/session-builder#input-heading");
  assert.equal(
    getPlayerSetupSteps({ hasProfile: true, hasTeam: true, hasAnalysis: true }).every((step) => step.status === "complete"),
    true,
  );
});

test("coach setup links to team actions without claiming an invite was shared", () => {
  const steps = getCoachSetupSteps({
    teamCount: 1,
    eventCount: 0,
    firstTeamHref: "/coach/teams/team-1",
  });

  assert.equal(steps.find((step) => step.id === "team")?.status, "complete");
  assert.equal(steps.find((step) => step.id === "invite")?.status, "next");
  assert.equal(steps.find((step) => step.id === "invite")?.href, "/coach/teams/team-1#team-detail-code");
  assert.equal(steps.find((step) => step.id === "event")?.href, "/coach/teams/team-1#add-event-title");
  assert.equal(
    getCoachSetupSteps({ teamCount: 0, eventCount: 0 }).find((step) => step.id === "invite")?.status,
    "optional",
  );
});

test("player photo validation accepts supported images under 5 MB", () => {
  assert.equal(validatePlayerPhoto("image/webp", 5 * 1024 * 1024), null);
  assert.equal(validatePlayerPhoto("image/svg+xml", 10), "Choose a JPG, PNG, or WebP image.");
  assert.equal(validatePlayerPhoto("image/jpeg", 5 * 1024 * 1024 + 1), "Choose an image that is 5 MB or smaller.");
});

test("README lists every local migration in timestamp order and explains remote status", async () => {
  const migrations = (await readdir(new URL("../supabase/migrations/", import.meta.url)))
    .filter((file) => file.endsWith(".sql"))
    .sort();
  const readme = await readFile(new URL("../README.md", import.meta.url), "utf8");

  let previousIndex = -1;
  for (const migration of migrations) {
    const index = readme.indexOf(migration);
    assert.notEqual(index, -1, `README is missing ${migration}`);
    assert.ok(index > previousIndex, `${migration} is not listed in timestamp order`);
    previousIndex = index;
  }
  assert.match(readme, /Local migration files do not prove that they have been applied remotely/i);
});
