import { describe, expect, it } from "vitest";
import { firstLink } from "@/lib/first-link";

describe("firstLink", () => {
  it("returns a bare link unchanged", () => {
    expect(firstLink("https://youtu.be/dQw4w9WgXcQ")).toBe("https://youtu.be/dQw4w9WgXcQ");
  });

  it("pulls a link out of surrounding text", () => {
    expect(firstLink("look at this!! https://youtu.be/dQw4w9WgXcQ?si=abc so good")).toBe(
      "https://youtu.be/dQw4w9WgXcQ?si=abc",
    );
  });

  it("takes the first of several links", () => {
    expect(firstLink("https://a.example/1.jpg and https://b.example/2.jpg")).toBe(
      "https://a.example/1.jpg",
    );
  });

  it("drops sentence punctuation stuck to the end", () => {
    expect(firstLink("watch https://youtu.be/dQw4w9WgXcQ.")).toBe("https://youtu.be/dQw4w9WgXcQ");
    expect(firstLink("(https://youtu.be/dQw4w9WgXcQ)")).toBe("https://youtu.be/dQw4w9WgXcQ");
    expect(firstLink('"https://youtu.be/dQw4w9WgXcQ"!')).toBe("https://youtu.be/dQw4w9WgXcQ");
  });

  it("keeps a closing bracket the link itself opened", () => {
    expect(firstLink("see https://en.wikipedia.org/wiki/Nagasaki_(city) ok")).toBe(
      "https://en.wikipedia.org/wiki/Nagasaki_(city)",
    );
  });

  it("finds a link on a later line", () => {
    expect(firstLink("Shared from YouTube\nhttps://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe(
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    );
  });

  it("returns null when there's no http(s) link", () => {
    expect(firstLink("just some words")).toBeNull();
    expect(firstLink("ftp://example.com/file")).toBeNull();
    expect(firstLink("")).toBeNull();
  });
});
