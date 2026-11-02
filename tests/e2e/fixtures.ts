// Throwaway credentials for the E2E test run only — not real secrets, safe
// to commit. The hashes are bcrypt (cost 11) of the plaintext passwords
// below, generated with scripts/hash-password.ts.
export const READER_PASSWORD = "e2e-test-reader-password";
export const AUTHOR_PASSWORD = "e2e-test-author-password";
export const READER_PASSWORD_HASH =
  "$2b$11$IZAiCVKakFDuvQzYMnVBGOuMs9a4VZWLuzxQ/e2q.aNHV7yLUGrfa";
export const AUTHOR_PASSWORD_HASH =
  "$2b$11$LI1eGJTwVHMN8B/sRBUbCORThGx0VXANlqv5yrBJK6agY5YagBgG.";
export const SESSION_SECRET =
  "e2e-test-session-secret-not-real-just-a-fixture-32ch";

export const SCHEDULED_PUBLISH_SECRET = "e2e-test-scheduled-publish-secret";

export const PORT = 3100;
export const BASE_URL = `http://localhost:${PORT}`;
