import type { TestProject } from "vitest/node";
import { startPostgres } from "../../scripts/test-db/postgres.mts";

declare module "vitest" {
  export interface ProvidedContext {
    postgres: { port: number; adapterUrl: string };
  }
}

// One throwaway Postgres for the whole run; each test file makes its own
// database in it (setup.ts), so files can run at the same time.
export default async function setup(project: TestProject) {
  const postgres = await startPostgres();
  project.provide("postgres", {
    port: postgres.port,
    adapterUrl: postgres.childEnv.TEST_DB_ADAPTER_URL,
  });
  return () => postgres.stop();
}
