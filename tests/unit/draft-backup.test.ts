import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearDraftBackup,
  keepDraftBackup,
  recoverableDraft,
} from "@/lib/draft-backup";

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

const blank = { title: "", body: "" };

describe("draft backup", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", memoryStorage());
  });

  it("offers back writing the server never got", () => {
    keepDraftBackup(
      "post1",
      { title: "Onsen", body: "We went to Unzen." },
      { title: "Onsen", body: "" },
    );

    expect(recoverableDraft("post1", { title: "Onsen", body: "" })).toEqual({
      title: "Onsen",
      body: "We went to Unzen.",
      outdated: false,
    });
  });

  it("says when the post has been saved since the writing was kept", () => {
    keepDraftBackup("post1", { title: "Onsen", body: "Mine" }, { title: "Onsen", body: "Old" });

    expect(recoverableDraft("post1", { title: "Onsen", body: "Old" })?.outdated).toBe(false);
    expect(recoverableDraft("post1", { title: "Onsen", body: "Newer" })?.outdated).toBe(true);
  });

  it("keeps each post's writing apart", () => {
    keepDraftBackup("post1", { title: "", body: "For the first post" }, blank);

    expect(recoverableDraft("post2", { title: "", body: "" })).toBeNull();
  });

  it("forgets writing the server already has", () => {
    keepDraftBackup("post1", { title: "Onsen ", body: "Line one\nLine two" }, blank);

    // The server trims titles, and may hold CRLF line endings.
    expect(
      recoverableDraft("post1", { title: "Onsen", body: "Line one\r\nLine two" }),
    ).toBeNull();
    // Gone for good, not just hidden this time.
    expect(recoverableDraft("post1", { title: "", body: "" })).toBeNull();
  });

  it("offers nothing once cleared", () => {
    keepDraftBackup("post1", { title: "Onsen", body: "Text" }, blank);
    clearDraftBackup("post1");

    expect(recoverableDraft("post1", { title: "", body: "" })).toBeNull();
  });

  it("ignores a stored value it can't read", () => {
    localStorage.setItem("draft-backup:post1", "{not json");

    expect(recoverableDraft("post1", { title: "", body: "" })).toBeNull();
  });

  it("does not break the editor when the browser refuses storage", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: () => {
        throw new Error("SecurityError");
      },
    });

    expect(() => keepDraftBackup("post1", { title: "a", body: "b" }, blank)).not.toThrow();
    expect(() => clearDraftBackup("post1")).not.toThrow();
    expect(recoverableDraft("post1", { title: "", body: "" })).toBeNull();
  });
});
