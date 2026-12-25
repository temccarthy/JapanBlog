// A save whose reply was lost is sent again by the same tab, and must not
// read as another device's change (specs/026-offline-editing/plan.md section 3).
import { asc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { save } from "@/lib/content-lifecycle";
import { db } from "@/lib/db";
import { postLocations, posts } from "@/lib/db/schema";
import { helpers, startClean } from "./helpers";

beforeEach(startClean);

const draft = () => helpers.createTestPost({ title: "Ferry", published: false });

function form(fields: Record<string, string>, places: string[] = []) {
  const data = new FormData();
  const all = { title: "Ferry", body: "Written at sea.", revision: "0", intent: "save", ...fields };
  for (const [name, value] of Object.entries(all)) data.set(name, value);
  places.forEach((name, i) => {
    data.append("locationId", String(i));
    data.append("latitude", "32.9");
    data.append("longitude", "130.3");
    data.append("locationLabel", name);
  });
  return data;
}

async function stored(id: string) {
  const [row] = await db.select().from(posts).where(eq(posts.id, id));
  return row;
}

const storedPlaces = async (id: string) =>
  (
    await db
      .select({ label: postLocations.locationLabel })
      .from(postLocations)
      .where(eq(postLocations.postId, id))
      .orderBy(asc(postLocations.position))
  ).map((row) => row.label);

describe("a save sent twice", () => {
  it("is taken as already stored, and raises nothing", async () => {
    const { id } = await draft();
    await save(id, form({}, ["Shimabara"]));

    const again = await save(id, form({}, ["Shimabara"]));

    expect(again.conflict).toBeUndefined();
    expect(again.savedRevision).toBe(1);
    expect(again.savedBody).toBe("Written at sea.");
    expect((await stored(id)).revision).toBe(1);
    expect(await storedPlaces(id)).toEqual(["Shimabara"]);
  });

  it("lets the tab carry on saving from the stored revision", async () => {
    const { id } = await draft();
    await save(id, form({}));
    const { savedRevision } = await save(id, form({}));

    const next = await save(id, form({ body: "Landed.", revision: String(savedRevision) }));

    expect(next.savedRevision).toBe(2);
    expect((await stored(id)).body).toBe("Landed.");
  });
});

describe("a save that is not a repeat is refused", () => {
  it.each([
    ["title", { title: "Another title" }],
    ["body", { body: "Something else." }],
    ["notification choice", { skipNotification: "1" }],
  ])("a different %s", async (_name, changed) => {
    const { id } = await draft();
    await save(id, form({}));

    expect((await save(id, form(changed))).conflict).toBe(true);
    expect(await stored(id)).toMatchObject({ title: "Ferry", body: "Written at sea.", revision: 1 });
  });

  it("the same text, but places changed on another device", async () => {
    const { id } = await draft();
    await save(id, form({}, ["Shimabara"]));

    expect((await save(id, form({}, ["Nagasaki"]))).conflict).toBe(true);
    expect((await save(id, form({}))).conflict).toBe(true);
    expect(await storedPlaces(id)).toEqual(["Shimabara"]);
  });

  it("the same text, but two revisions behind", async () => {
    const { id } = await draft();
    await save(id, form({}));
    await save(id, form({ revision: "1" }));

    expect((await save(id, form({}))).conflict).toBe(true);
    expect((await stored(id)).revision).toBe(2);
  });

  it("a publish, which must never be repeated as one", async () => {
    const { id } = await draft();
    await save(id, form({}));

    expect((await save(id, form({ intent: "publish" }))).conflict).toBe(true);
    expect((await stored(id)).publishedAt).toBeNull();
  });
});
