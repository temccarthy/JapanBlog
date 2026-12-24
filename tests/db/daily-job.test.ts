import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it } from "vitest";
import { GET } from "@/app/api/cron/digests/route";
import { db } from "@/lib/db";
import { posts } from "@/lib/db/schema";
import { outbox, store, textOf } from "./fakes";
import { daysAgo, helpers, setSettings, startClean } from "./helpers";

beforeEach(startClean);

const run = (authorization?: string) =>
  GET(
    new NextRequest("https://site.example.test/api/cron/digests", {
      headers: authorization ? { authorization } : {},
    }),
  );
const runAsCron = () => run("Bearer test-cron-secret");

// A scheduled post whose time has passed, and a weekly reader owed a digest.
async function duePost() {
  await setSettings({
    readerDigestDay: new Date().getUTCDay(),
    lastReaderDigestSentAt: daysAgo(7),
  });
  await helpers.createTestSubscription({ email: "weekly@example.test", frequency: "weekly" });
  return helpers.createTestPost({
    title: "Scheduled for this morning",
    published: false,
    scheduledAt: daysAgo(0.1),
  });
}

const publishedAt = async (id: string) =>
  (await db.select().from(posts).where(eq(posts.id, id)))[0].publishedAt;

describe("the daily job", () => {
  it.each([undefined, "Bearer wrong-secret"])(
    "turns away a caller with %s, changing nothing",
    async (authorization) => {
      const post = await duePost();

      const response = await run(authorization);

      expect(response.status).toBe(401);
      expect(await publishedAt(post.id)).toBeNull();
      expect(outbox).toEqual([]);
    },
  );

  it("publishes a due post before sending the digest, so it is in it", async () => {
    const post = await duePost();

    const response = await runAsCron();

    expect(await response.json()).toMatchObject({ publishDue: "ok", reader: "ok" });
    expect(await publishedAt(post.id)).not.toBeNull();
    expect(outbox.map((email) => email.to)).toEqual(["weekly@example.test"]);
    expect(await textOf(outbox[0])).toContain("Scheduled for this morning");
  });

  it("reports photo storage failing and still sends the digest", async () => {
    await duePost();
    store.failing = true;

    const response = await runAsCron();

    expect(await response.json()).toMatchObject({ reader: "ok", orphanBlobs: "error" });
    expect(outbox).toHaveLength(1);
  });
});
