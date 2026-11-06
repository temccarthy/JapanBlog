import { timingSafeEqual } from "node:crypto";

// Constant-time check of an Authorization header against `Bearer <secret>`,
// so a cron route's secret can't be probed byte by byte through response
// timing. timingSafeEqual throws on unequal lengths, hence the length check
// first (which only reveals the secret's length).
export function isValidBearer(header: string | null, secret: string): boolean {
  if (header === null) return false;
  const given = Buffer.from(header);
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
