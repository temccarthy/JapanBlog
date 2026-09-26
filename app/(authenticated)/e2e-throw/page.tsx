import { notFound } from "next/navigation";
import { connection } from "next/server";

// Test-only: always throws, so tests/e2e/error-page.spec.ts can prove the
// app-root error boundary (app/error.tsx) shows the maintenance page. It
// 404s unless E2E_ENABLE_THROW_PAGE is set, which only playwright.config.ts
// does, so it does nothing in dev or prod.
export default async function E2EThrowPage() {
  if (process.env.E2E_ENABLE_THROW_PAGE !== "1") notFound();
  await connection();
  throw new Error("e2e: deliberate render failure");
}
