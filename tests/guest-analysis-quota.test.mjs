import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import {
  GUEST_ANALYSIS_LIMIT,
  createGuestAnalysisCookie,
  readGuestAnalysisCount,
} from "../src/lib/guest-analysis-quota.mjs";

const previousSecret = process.env.GUEST_QUOTA_SECRET;

before(() => {
  process.env.GUEST_QUOTA_SECRET = "test-only-guest-quota-secret";
});

after(() => {
  if (previousSecret === undefined) delete process.env.GUEST_QUOTA_SECRET;
  else process.env.GUEST_QUOTA_SECRET = previousSecret;
});

describe("guest analysis quota cookies", () => {
  it("starts at zero and round-trips each allowed usage count", () => {
    assert.equal(readGuestAnalysisCount(undefined), 0);
    for (let used = 0; used <= GUEST_ANALYSIS_LIMIT; used += 1) {
      assert.equal(readGuestAnalysisCount(createGuestAnalysisCookie(used)), used);
    }
  });

  it("rejects tampered, malformed, and out-of-range cookies", () => {
    const valid = createGuestAnalysisCookie(2);
    const tampered = `${valid.slice(0, -1)}${valid.endsWith("0") ? "1" : "0"}`;
    assert.equal(readGuestAnalysisCount(tampered), 0);
    assert.equal(readGuestAnalysisCount("v1.invalid.signature"), 0);
    assert.equal(readGuestAnalysisCount("v1.5." + "a".repeat(64)), 0);
    assert.throws(() => createGuestAnalysisCookie(GUEST_ANALYSIS_LIMIT + 1));
  });

  it("does not accept a cookie signed with a different secret", () => {
    const cookie = createGuestAnalysisCookie(3);
    process.env.GUEST_QUOTA_SECRET = "different-test-secret";
    assert.equal(readGuestAnalysisCount(cookie), 0);
    process.env.GUEST_QUOTA_SECRET = "test-only-guest-quota-secret";
  });
});
