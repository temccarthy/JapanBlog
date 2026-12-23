import { cookies } from "next/headers";
import { getIronSession, type SessionOptions } from "iron-session";
import {
  checkSignIn,
  LEGACY_SIGN_IN_CUTOFF,
  passwordFingerprint,
  type Role,
  type SignInData,
  type SignInStatus,
} from "@/lib/sign-in";

export type { Role };

export type SessionData = SignInData;

if (!process.env.SESSION_SECRET) {
  throw new Error("SESSION_SECRET is not set — see .env.example.");
}
const SESSION_SECRET = process.env.SESSION_SECRET;

const THIRTY_DAYS_IN_SECONDS = 30 * 24 * 60 * 60;

export const sessionOptions: SessionOptions = {
  cookieName: "japan_blog_session",
  password: SESSION_SECRET,
  // Both the sealed data and the cookie expire 30 days after the last
  // save (iron-session sets the cookie's maxAge to ttl minus a minute of
  // clock skew). proxy.ts re-saves at most once a day, so this is a
  // sliding window: anyone visiting at least monthly stays signed in.
  // Don't set cookieOptions.maxAge — iron-session treats an explicit
  // `maxAge: undefined` as "session cookie, never expires", which is what
  // made phones sign people out whenever they dropped the tab.
  ttl: THIRTY_DAYS_IN_SECONDS,
  cookieOptions: {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
  },
};

export function passwordHash(role: Role): string {
  const hash =
    role === "author"
      ? process.env.AUTHOR_PASSWORD_HASH
      : process.env.READER_PASSWORD_HASH;
  if (!hash) {
    throw new Error(
      "AUTHOR_PASSWORD_HASH / READER_PASSWORD_HASH not set — see .env.example.",
    );
  }
  return hash;
}

// Keyed by hash: fingerprints depend only on env values, but one page can
// call getSession() several times (layout, page, content-title).
const fingerprintCache = new Map<string, Promise<string>>();

/** The fingerprint of `role`'s current password (see lib/sign-in.ts). */
export function currentFingerprint(role: Role): Promise<string> {
  const hash = passwordHash(role);
  let fingerprint = fingerprintCache.get(hash);
  if (!fingerprint) {
    fingerprint = passwordFingerprint(hash, SESSION_SECRET);
    fingerprintCache.set(hash, fingerprint);
  }
  return fingerprint;
}

/** Whether a session's sign-in still holds (role + password unchanged). */
export async function signInStatus(
  session: SessionData,
  now = Date.now(),
): Promise<SignInStatus> {
  const [reader, author] = await Promise.all([
    currentFingerprint("reader"),
    currentFingerprint("author"),
  ]);
  return checkSignIn(session, {
    now,
    fingerprints: { reader, author },
    legacyCutoff: LEGACY_SIGN_IN_CUTOFF,
  });
}

/**
 * Marks `session` as signed in as `role` under its current password, and
 * as renewed now. The caller saves it.
 */
export async function stampSignIn(
  session: SessionData,
  role: Role,
  now = Date.now(),
) {
  session.role = role;
  session.pw = await currentFingerprint(role);
  session.renewedAt = now;
}

/**
 * For use in Server Components, Server Actions, and Route Handlers.
 *
 * Re-checks the sign-in itself rather than trusting proxy.ts to have done
 * it (defense in depth, see lib/require-author.ts), and drops `role` from a
 * sign-in that no longer holds so every `session.role` reader sees signed
 * out. It never renews: a Server Component can't set cookies, so renewal
 * happens only in proxy.ts.
 */
export async function getSession() {
  const session = await getIronSession<SessionData>(
    await cookies(),
    sessionOptions,
  );
  if ((await signInStatus(session)) === "invalid") {
    delete session.role;
  }
  return session;
}
