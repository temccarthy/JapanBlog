// The database the browser tests use. resetDb() deletes everything in it, so
// only a launcher chooses it (scripts/e2e.mts, scripts/dev-scratch.mts):
// nothing here reads a settings file.
export function testDatabaseUrl(): string {
  const url = process.env.E2E_DATABASE_URL;
  if (!url) {
    throw new Error(
      "E2E_DATABASE_URL is not set. Run the browser tests with " +
        "`npm run test:e2e`, which starts a throwaway database for them.",
    );
  }
  // Only the Neon check (`npm run test:e2e:neon`) may use a database that
  // isn't the local throwaway one.
  if (!new URL(url).hostname.endsWith(".test.invalid") && process.env.E2E_NEON_CHECK !== "1") {
    throw new Error(
      "E2E_DATABASE_URL isn't a local test database. Run `npm run test:e2e`, " +
        "or `npm run test:e2e:neon` for the Neon check.",
    );
  }
  return url;
}
