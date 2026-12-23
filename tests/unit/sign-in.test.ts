import { describe, expect, it } from "vitest";
import {
  checkSignIn,
  needsRenewal,
  passwordFingerprint,
} from "@/lib/sign-in";

const fingerprints = { reader: "reader-fp", author: "author-fp" };
const legacyCutoff = Date.UTC(2027, 0, 22);
const beforeCutoff = Date.UTC(2027, 0, 1);

describe("checkSignIn", () => {
  it("accepts a sign-in whose fingerprint matches its role's password", () => {
    expect(
      checkSignIn(
        { role: "reader", pw: "reader-fp" },
        { now: beforeCutoff, fingerprints, legacyCutoff },
      ),
    ).toBe("valid");
  });

  it("rejects a sign-in made under a password that has since changed", () => {
    expect(
      checkSignIn(
        { role: "reader", pw: "old-reader-fp" },
        { now: beforeCutoff, fingerprints, legacyCutoff },
      ),
    ).toBe("invalid");
  });

  it("rejects a reader fingerprint on an author sign-in", () => {
    expect(
      checkSignIn(
        { role: "author", pw: "reader-fp" },
        { now: beforeCutoff, fingerprints, legacyCutoff },
      ),
    ).toBe("invalid");
  });

  it("treats a pre-release sign-in (no fingerprint) as legacy before the cutoff", () => {
    expect(
      checkSignIn(
        { role: "reader" },
        { now: beforeCutoff, fingerprints, legacyCutoff },
      ),
    ).toBe("legacy");
  });

  it("rejects a pre-release sign-in once the cutoff has passed", () => {
    expect(
      checkSignIn(
        { role: "reader" },
        { now: Date.UTC(2027, 0, 23), fingerprints, legacyCutoff },
      ),
    ).toBe("invalid");
  });

  it("rejects a session with no role", () => {
    expect(
      checkSignIn({}, { now: beforeCutoff, fingerprints, legacyCutoff }),
    ).toBe("invalid");
  });
});

describe("needsRenewal", () => {
  const hour = 60 * 60 * 1000;
  const now = Date.UTC(2027, 0, 10, 12);

  it("renews a sign-in that has never been renewed", () => {
    expect(needsRenewal({ role: "reader" }, now)).toBe(true);
  });

  it("doesn't renew a sign-in renewed just now", () => {
    expect(needsRenewal({ role: "reader", renewedAt: now }, now)).toBe(false);
  });

  it("doesn't renew a sign-in renewed 23 hours ago", () => {
    expect(
      needsRenewal({ role: "reader", renewedAt: now - 23 * hour }, now),
    ).toBe(false);
  });

  it("renews a sign-in renewed 25 hours ago", () => {
    expect(
      needsRenewal({ role: "reader", renewedAt: now - 25 * hour }, now),
    ).toBe(true);
  });
});

describe("passwordFingerprint", () => {
  const hashA = "$2a$10$abcdefghijklmnopqrstuuAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
  const hashB = "$2a$10$abcdefghijklmnopqrstuuBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB";
  const secret = "a-session-secret-at-least-32-characters-long";

  it("is the same every time for the same password hash", async () => {
    expect(await passwordFingerprint(hashA, secret)).toBe(
      await passwordFingerprint(hashA, secret),
    );
  });

  it("changes when the password hash changes", async () => {
    expect(await passwordFingerprint(hashA, secret)).not.toBe(
      await passwordFingerprint(hashB, secret),
    );
  });

  it("changes when the session secret changes", async () => {
    expect(await passwordFingerprint(hashA, secret)).not.toBe(
      await passwordFingerprint(hashA, secret + "-rotated"),
    );
  });

  it("is short and cookie-safe, and doesn't contain the hash", async () => {
    const fp = await passwordFingerprint(hashA, secret);
    expect(fp).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(hashA).not.toContain(fp);
  });
});
