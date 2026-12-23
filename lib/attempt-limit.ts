import { lt } from "drizzle-orm";
import { headers } from "next/headers";
import { db, rawSql } from "@/lib/db";
import { asNeonDbError } from "@/lib/db-error";
import { commentAttempts, subscriptionAttempts } from "@/lib/db/schema";
import { ATTEMPT_POLICIES, type AttemptKind } from "@/lib/attempt-policies";

// First entry of x-forwarded-for: NextRequest.ip no longer exists as of
// Next 15 (001-japan-blog-mvp/plan.md §3).
async function getRequestIp(): Promise<string> {
  const forwardedFor = (await headers()).get("x-forwarded-for");
  return forwardedFor?.split(",")[0]?.trim() || "unknown";
}

// A table name can't be a query parameter, so each kind brings its own
// statement and table.
const STORES = {
  reply: {
    table: commentAttempts,
    insert: (ip: string, cutoff: Date, max: number) => rawSql`
      INSERT INTO comment_attempts (ip)
      SELECT ${ip}
      WHERE (
        SELECT count(*) FROM comment_attempts
        WHERE ip = ${ip} AND created_at > ${cutoff}
      ) < ${max}
      RETURNING id
    `,
  },
  subscribe: {
    table: subscriptionAttempts,
    insert: (ip: string, cutoff: Date, max: number) => rawSql`
      INSERT INTO subscription_attempts (ip)
      SELECT ${ip}
      WHERE (
        SELECT count(*) FROM subscription_attempts
        WHERE ip = ${ip} AND created_at > ${cutoff}
      ) < ${max}
      RETURNING id
    `,
  },
};

// Counts one try from this request's internet connection, and says whether
// it's within the limit (lib/attempt-policies.ts). Call it before any other
// work: fail cheap, before spending compute a flood doesn't deserve.
//
// This has to run as a genuinely SERIALIZABLE transaction, not just one
// statement. A plain `INSERT ... WHERE (SELECT count(*) ...) < N` still
// races under Postgres's default READ COMMITTED isolation: two concurrent
// requests each evaluate the subquery against the same pre-existing
// committed rows, both see count < N, and both insert — closing the
// *network round-trip* gap between a separate SELECT and INSERT doesn't
// close *this* gap, which lives inside Postgres's own concurrency control.
// Confirmed empirically: a 13-way concurrent burst against the
// single-statement version let 9 through against a threshold of 8.
// SERIALIZABLE makes Postgres detect the conflict and abort one of the two
// transactions with a `40001` (serialization_failure) instead of silently
// letting both commit. neon-http can't hold an interactive multi-statement
// transaction open (Drizzle's own `db.transaction()` throws for this
// driver — see lib/db/index.ts), but the raw client's
// `sql.transaction([...queries])` runs a *fixed* batch of queries as one
// real transaction in a single HTTP round trip, which is enough here since
// there's only one query.
export async function allowAttempt(kind: AttemptKind): Promise<boolean> {
  const { max, windowMs } = ATTEMPT_POLICIES[kind];
  const { table, insert } = STORES[kind];
  const ip = await getRequestIp();
  const cutoff = new Date(Date.now() - windowMs);

  try {
    const [rows] = await rawSql.transaction([insert(ip, cutoff, max)], {
      isolationLevel: "Serializable",
    });
    if (rows.length === 0) return false;
  } catch (error) {
    // A concurrent request from this IP raced this one and Postgres aborted
    // this transaction rather than let both through — the same as being
    // over the limit (fail closed, not open).
    if (asNeonDbError(error)?.code === "40001") return false;
    throw error;
  }

  // Prune old rows so the table can't grow unbounded — housekeeping, not
  // part of the atomic gate above.
  await db.delete(table).where(lt(table.createdAt, cutoff));
  return true;
}
