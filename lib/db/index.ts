import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is not set — see .env.example.");
}

const sql = neon(process.env.DATABASE_URL);

export const db = drizzle(sql, { schema });

// The raw client, not just the Drizzle wrapper — Drizzle's own
// `db.transaction()` throws "No transactions support in neon-http driver"
// for this driver (it's genuinely stateless-per-HTTP-call, so an
// interactive multi-step transaction can't work), but the underlying
// client still supports a non-interactive `sql.transaction([...queries])`
// that runs a fixed batch of queries as one real Postgres transaction —
// including a real isolation level — in a single HTTP round trip. Needed
// by lib/actions/comments.ts's rate limiter, which requires a genuinely
// serializable check-and-insert (see that file for why).
export const rawSql = sql;
