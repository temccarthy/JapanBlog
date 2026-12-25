import { redirect } from "next/navigation";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createSaveSender } from "@/app/(authenticated)/admin/posts/[id]/edit/save-sender";
import type { SaveContentState } from "@/lib/content-kind";

function form(fields: Record<string, string>) {
  const data = new FormData();
  const all = { title: "Ferry", body: "One", revision: "3", intent: "save", ...fields };
  for (const [name, value] of Object.entries(all)) data.set(name, value);
  return data;
}

const savedAt = (revision: number): SaveContentState => ({
  savedTitle: "Ferry",
  savedRevision: revision,
});
const lost = () => {
  throw new TypeError("Failed to fetch");
};

// Answers each save in turn, and records what was sent.
function site(...answers: (() => SaveContentState)[]) {
  const sent: Record<string, FormDataEntryValue>[] = [];
  const send = createSaveSender(async (formData) => {
    sent.push(Object.fromEntries(formData));
    return answers[sent.length - 1]();
  });
  return { send, sent };
}

afterEach(() => void vi.useRealTimers());

describe("a save that got no reply", () => {
  it("goes again before the newer text, which follows from its revision", async () => {
    const { send, sent } = site(lost, () => savedAt(4), () => savedAt(5));
    expect((await send(form({}))).unreachable).toBe(true);

    const result = await send(form({ body: "Two" }));

    expect(result.savedRevision).toBe(5);
    expect(sent.slice(1)).toMatchObject([
      { body: "One", revision: "3" },
      { body: "Two", revision: "4" },
    ]);
  });

  it("goes again only once when nothing was typed since", async () => {
    const { send, sent } = site(lost, () => savedAt(4));
    await send(form({}));
    expect((await send(form({}))).savedRevision).toBe(4);
    expect(sent).toHaveLength(2);
  });

  it("stays the one to repeat while it keeps failing", async () => {
    const { send, sent } = site(lost, lost, () => savedAt(4), () => savedAt(5));
    await send(form({}));
    await send(form({ body: "Two" }));
    await send(form({ body: "Three" }));
    expect(sent.map((save) => save.body)).toEqual(["One", "One", "One", "Three"]);
  });

  it("reports what it stored when the newer text then fails", async () => {
    const { send } = site(lost, () => savedAt(4), lost);
    await send(form({}));
    expect(await send(form({ body: "Two" }))).toMatchObject({
      savedRevision: 4,
      unreachable: true,
    });
  });

  it("sends nothing newer once it is refused", async () => {
    const { send, sent } = site(lost, () => ({ conflict: true }));
    await send(form({}));
    expect((await send(form({ body: "Two" }))).conflict).toBe(true);
    expect(sent).toHaveLength(2);
  });
});

describe("a Publish or Schedule that got no reply", () => {
  it.each(["publish", "schedule"])("a %s says so, and is only repeated as a save", async (intent) => {
    const { send, sent } = site(lost, () => savedAt(4));
    const result = await send(form({ intent, scheduledAt: "2027-01-01T00:00:00Z" }));
    expect(result.error).toContain("Couldn't reach the site");

    await send(form({}));
    expect(sent[1].intent).toBe("save");
    expect(sent[1].scheduledAt).toBeUndefined();
  });

  it("doesn't go out late, behind an earlier save that was slow to get through", async () => {
    vi.useFakeTimers();
    const { send, sent } = site(lost, () => {
      vi.advanceTimersByTime(60_000);
      return savedAt(4);
    });
    await send(form({}));

    const result = await send(form({ body: "Two", intent: "publish" }));

    expect(sent.map((save) => save.intent)).toEqual(["save", "save"]);
    expect(result.savedRevision).toBe(4);
    expect(result.error).toContain("Couldn't reach the site");
  });

  it("says so when an earlier save is what failed, and is dropped", async () => {
    const { send, sent } = site(lost, lost, () => savedAt(4));
    await send(form({}));
    const result = await send(form({ intent: "publish" }));
    expect(result.error).toContain("Couldn't reach the site");
    await send(form({}));
    expect(sent.map((save) => save.intent)).toEqual(["save", "save", "save"]);
  });
});

it("lets a redirect through to Next", async () => {
  const { send } = site(() => redirect("/posts/abc"));
  await expect(send(form({ intent: "publish" }))).rejects.toThrow("NEXT_REDIRECT");
});
