import { resetDb } from "./db-helpers";

export default async function globalSetup() {
  await resetDb();
}
