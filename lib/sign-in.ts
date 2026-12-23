export type Role = "reader" | "author";

export interface SignInData {
  role?: Role;
  pw?: string;
  renewedAt?: number;
}

export type SignInStatus = "invalid" | "legacy" | "valid";

/**
 * Sign-ins made before 023-stay-signed-in shipped (2026-12-23) carry no
 * password fingerprint. Until this date (release + 30 days, the longest
 * such a sign-in could still be live once upgraded) they're upgraded on
 * their next visit; after it they're rejected. Once it has passed, the
 * legacy branch below can be deleted (specs/023-stay-signed-in T010).
 */
export const LEGACY_SIGN_IN_CUTOFF = Date.UTC(2027, 0, 22);

/**
 * A short tag for one role's current password, stored in the cookie so a
 * password change (a new bcrypt hash, since bcrypt salts are random)
 * invalidates every sign-in made under the old one. HMAC'd with the session
 * secret so the cookie carries nothing derived from the hash alone. Web
 * Crypto so it runs in proxy.ts as well as in Server Components.
 */
export async function passwordFingerprint(
  passwordHash: string,
  sessionSecret: string,
): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(sessionSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, encoder.encode(passwordHash));
  const bytes = new Uint8Array(mac, 0, 16);
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

const RENEW_AFTER_MS = 24 * 60 * 60 * 1000;

/**
 * Whether to re-issue the cookie (resetting its 30-day expiry) on this
 * visit. Capped at once a day so a device doesn't get a Set-Cookie on
 * every request.
 */
export function needsRenewal(session: SignInData, now: number): boolean {
  return session.renewedAt === undefined || now - session.renewedAt > RENEW_AFTER_MS;
}

export function checkSignIn(
  session: SignInData,
  opts: {
    now: number;
    fingerprints: Record<Role, string>;
    legacyCutoff: number;
  },
): SignInStatus {
  if (session.role !== "reader" && session.role !== "author") return "invalid";
  if (session.pw === undefined) {
    return opts.now < opts.legacyCutoff ? "legacy" : "invalid";
  }
  if (session.pw === opts.fingerprints[session.role]) return "valid";
  return "invalid";
}
