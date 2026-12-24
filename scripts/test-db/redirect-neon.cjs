// Loaded into each test process (NODE_OPTIONS=--require). Sends the Neon
// driver's requests for a made-up test database to the local adapter
// (neon-adapter.mts), and refuses any request to Neon itself, so a wrong
// connection string fails instead of reaching a real database.
const originalFetch = globalThis.fetch;

globalThis.fetch = function (input, init) {
  let host = "";
  try {
    host = new URL(input instanceof Request ? input.url : String(input)).hostname;
  } catch {
    // A relative address: not a database, let fetch deal with it.
  }
  if (host === "neon.tech" || host.endsWith(".neon.tech")) {
    return Promise.reject(
      new Error(`Refused: a test tried to reach a real Neon database (${host}).`),
    );
  }
  // The driver swaps the first label of db.test.invalid for "api".
  if (host.endsWith(".test.invalid")) {
    return originalFetch(process.env.TEST_DB_ADAPTER_URL, init);
  }
  return originalFetch(input, init);
};
