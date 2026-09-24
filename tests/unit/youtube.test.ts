import { describe, expect, it } from "vitest";
import { parseYouTubeId } from "@/lib/youtube";

describe("parseYouTubeId", () => {
  it("accepts a watch URL", () => {
    expect(parseYouTubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe(
      "dQw4w9WgXcQ",
    );
  });

  it("accepts a youtu.be short link", () => {
    expect(parseYouTubeId("https://youtu.be/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
  });

  it("accepts a /shorts/ link", () => {
    expect(parseYouTubeId("https://youtube.com/shorts/dQw4w9WgXcQ")).toBe(
      "dQw4w9WgXcQ",
    );
  });

  it("accepts a /embed/ link", () => {
    expect(parseYouTubeId("https://www.youtube.com/embed/dQw4w9WgXcQ")).toBe(
      "dQw4w9WgXcQ",
    );
  });

  it("tolerates surrounding whitespace", () => {
    expect(parseYouTubeId("  https://youtu.be/dQw4w9WgXcQ  ")).toBe(
      "dQw4w9WgXcQ",
    );
  });

  it("ignores extra query parameters", () => {
    expect(
      parseYouTubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s&list=abc"),
    ).toBe("dQw4w9WgXcQ");
  });

  it("accepts the m. host", () => {
    expect(parseYouTubeId("https://m.youtube.com/watch?v=dQw4w9WgXcQ")).toBe(
      "dQw4w9WgXcQ",
    );
  });

  it("accepts the nocookie host", () => {
    expect(
      parseYouTubeId("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"),
    ).toBe("dQw4w9WgXcQ");
  });

  it("rejects a Google Photos share link", () => {
    expect(
      parseYouTubeId("https://photos.app.goo.gl/aBcDeFgHiJkLmNoP"),
    ).toBeNull();
  });

  it("rejects a watch URL with no v=", () => {
    expect(parseYouTubeId("https://www.youtube.com/watch?list=abc")).toBeNull();
  });

  it("rejects a playlist-only URL", () => {
    expect(
      parseYouTubeId("https://www.youtube.com/playlist?list=PLabcdefg"),
    ).toBeNull();
  });

  it("rejects a bare 11-character string", () => {
    expect(parseYouTubeId("dQw4w9WgXcQ")).toBeNull();
  });

  it("rejects an id with an out-of-alphabet character", () => {
    expect(parseYouTubeId("https://youtu.be/dQw4w9WgXc$")).toBeNull();
  });

  it("rejects empty input", () => {
    expect(parseYouTubeId("")).toBeNull();
    expect(parseYouTubeId("   ")).toBeNull();
  });
});
