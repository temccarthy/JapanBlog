import { connection } from "next/server";

// Test-only: always throws, so tests/e2e/error-page.spec.ts can prove the
// error boundaries show the friendly error page. The `.e2e.tsx` extension
// means Next only compiles this when E2E_ENABLE_THROW_PAGE=1 (see
// next.config.ts pageExtensions), so it isn't part of dev or prod builds.
export default async function E2EThrowPage() {
  await connection();
  throw new Error("e2e: deliberate render failure");
}
