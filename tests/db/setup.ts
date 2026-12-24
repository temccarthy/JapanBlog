// Runs before each test file: its own database, made-up settings, and
// stand-ins for the services outside this machine (fakes.ts).
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { inject, vi } from "vitest";
import { createDatabase } from "../../scripts/test-db/postgres.mts";

vi.mock("resend", async () => ({ Resend: (await import("./fakes")).FakeResend }));
vi.mock("@vercel/blob", async () => (await import("./fakes")).fakeBlob);
vi.mock("next/headers", async () => (await import("./fakes")).fakeHeaders);
vi.mock("next/cache", async () => (await import("./fakes")).fakeCache);

const { port, adapterUrl } = inject("postgres");
process.env.TEST_DB_ADAPTER_URL = adapterUrl;
createRequire(import.meta.url)("../../scripts/test-db/redirect-neon.cjs");
// lib/db reads this on import, so it is set before any test file imports it.
process.env.DATABASE_URL = await createDatabase(port, `db_${randomUUID()}`);

Object.assign(process.env, {
  RESEND_API_KEY: "re_test_not_real",
  RESEND_FROM_EMAIL: "news@example.test",
  AUTHOR_EMAIL: "author@example.test",
  CRON_SECRET: "test-cron-secret",
  RESEND_WEBHOOK_SECRET: `whsec_${Buffer.from("test-webhook-secret-not-real").toString("base64")}`,
});
// Set on Vercel only; email links then come from the (fake) request.
delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
delete process.env.VERCEL_URL;
delete process.env.VERCEL_ENV;
