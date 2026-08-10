import { cookies } from "next/headers";
import { getIronSession, type SessionOptions } from "iron-session";

export type Role = "reader" | "author";

export interface SessionData {
  role?: Role;
}

if (!process.env.SESSION_SECRET) {
  throw new Error("SESSION_SECRET is not set — see .env.example.");
}

const THIRTY_DAYS_IN_SECONDS = 30 * 24 * 60 * 60;

export const sessionOptions: SessionOptions = {
  cookieName: "japan_blog_session",
  password: process.env.SESSION_SECRET,
  ttl: THIRTY_DAYS_IN_SECONDS,
  cookieOptions: {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    // Unset so the cookie behaves as a true browser-session cookie (gone on
    // close); `ttl` above is a hard backstop, not the primary expiry.
    maxAge: undefined,
  },
};

/** For use in Server Components, Server Actions, and Route Handlers. */
export async function getSession() {
  return getIronSession<SessionData>(await cookies(), sessionOptions);
}
