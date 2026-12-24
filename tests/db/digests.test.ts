import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { comments, posts } from "@/lib/db/schema";
import { runReaderDigestIfDue, runReplyDigestIfDue } from "@/lib/send-content-emails";
import { mail, outbox, textOf } from "./fakes";
import { DAY_MS, daysAgo, helpers, setSettings, startClean } from "./helpers";

beforeEach(startClean);

async function insertPost(title: string, values: Partial<typeof posts.$inferInsert> = {}) {
  const [post] = await db
    .insert(posts)
    .values({ title, publishedAt: daysAgo(1), ...values })
    .returning();
  return post;
}

describe("the weekly digest", () => {
  // Due today, and last sent a week ago.
  const dueNow = (lastReaderDigestSentAt: Date | null = daysAgo(7)) =>
    setSettings({ readerDigestDay: new Date().getUTCDay(), lastReaderDigestSentAt });

  const weekly = (email: string, confirmed = true) =>
    helpers.createTestSubscription({ email, frequency: "weekly", confirmed });

  it("goes only to confirmed weekly subscribers", async () => {
    await dueNow();
    await insertPost("News");
    await weekly("weekly@example.test");
    await weekly("unconfirmed@example.test", false);
    await helpers.createTestSubscription({
      email: "immediate@example.test",
      frequency: "immediate",
    });

    await runReaderDigestIfDue(new Date());

    expect(outbox.map((email) => email.to)).toEqual(["weekly@example.test"]);
  });

  it("lists only what is new since the last one", async () => {
    await dueNow();
    await weekly("weekly@example.test");
    await insertPost("Fresh story");
    await insertPost("Unfinished draft", { publishedAt: null });
    await insertPost("Quietly published", { skipNotification: true });
    await insertPost("Last month's story", { publishedAt: daysAgo(30) });
    await insertPost("Republished favourite", { originalPublishedAt: daysAgo(30) });

    await runReaderDigestIfDue(new Date());

    expect(outbox).toHaveLength(1);
    const text = await textOf(outbox[0]);
    expect(text).toContain("Fresh story");
    for (const title of [
      "Unfinished draft",
      "Quietly published",
      "Last month",
      "Republished favourite",
    ]) {
      expect(text).not.toContain(title);
    }
  });

  it("sends nothing on its first ever run", async () => {
    await dueNow(null);
    await weekly("weekly@example.test");
    await insertPost("Old news");

    await runReaderDigestIfDue(new Date());

    expect(outbox).toEqual([]);
  });

  it("goes out the next week if sending failed", async () => {
    await dueNow();
    await weekly("weekly@example.test");
    await insertPost("Held up in the post");
    mail.failing = true;
    await expect(runReaderDigestIfDue(new Date())).rejects.toThrow("Failed to send");

    mail.failing = false;
    await runReaderDigestIfDue(new Date(Date.now() + 7 * DAY_MS));

    expect(outbox).toHaveLength(1);
    expect(await textOf(outbox[0])).toContain("Held up in the post");
  });

  it("is sent once by runs at the same moment", async () => {
    await dueNow();
    await weekly("weekly@example.test");
    await insertPost("News");
    const now = new Date();

    await Promise.all([1, 2, 3].map(() => runReaderDigestIfDue(now)));

    expect(outbox).toHaveLength(1);
  });
});

describe("the reply digest", () => {
  const daily = () =>
    setSettings({ commentFrequency: "daily", lastCommentDigestSentAt: daysAgo(1) });

  async function replies() {
    const post = await insertPost("A post with replies");
    const reply = (body: string, byAuthor = false) =>
      helpers.createTestComment({ postId: post.id, body, byAuthor });
    return { reply };
  }

  it("goes to the author once", async () => {
    await daily();
    const { reply } = await replies();
    await reply("Lovely photos");

    const now = new Date();
    await runReplyDigestIfDue(now);
    await runReplyDigestIfDue(now);

    expect(outbox.map((email) => email.to)).toEqual(["author@example.test"]);
    expect(await textOf(outbox[0])).toContain("Lovely photos");
  });

  it("goes out the next day if sending failed", async () => {
    await daily();
    const { reply } = await replies();
    const missed = await reply("Do not lose me");
    // Well before the failed run, so only its window can take it in.
    await db.update(comments).set({ createdAt: daysAgo(0.05) }).where(eq(comments.id, missed.id));
    mail.failing = true;
    await expect(runReplyDigestIfDue(new Date())).rejects.toThrow("Failed to send");

    mail.failing = false;
    await runReplyDigestIfDue(new Date(Date.now() + DAY_MS));

    expect(outbox).toHaveLength(1);
    expect(await textOf(outbox[0])).toContain("Do not lose me");
  });

  it("leaves out the author's own replies and deleted ones", async () => {
    await daily();
    const { reply } = await replies();
    await reply("From a reader");
    await reply("The author answering", true);
    const deleted = await reply("Since removed");
    await db.update(comments).set({ deletedAt: new Date() }).where(eq(comments.id, deleted.id));

    await runReplyDigestIfDue(new Date());

    const text = await textOf(outbox[0]);
    expect(text).toContain("From a reader");
    expect(text).not.toContain("The author answering");
    expect(text).not.toContain("Since removed");
  });

  it("sends nothing when alerts are instant", async () => {
    await setSettings({ commentFrequency: "instant", lastCommentDigestSentAt: daysAgo(1) });
    const { reply } = await replies();
    await reply("Already emailed");

    await runReplyDigestIfDue(new Date());

    expect(outbox).toEqual([]);
  });
});
