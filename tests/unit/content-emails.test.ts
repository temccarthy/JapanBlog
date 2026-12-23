import { describe, expect, it } from "vitest";
import {
  buildNewPostEmail,
  buildReplyDigest,
  buildReplyEmail,
  buildWeeklyDigest,
  countNewContent,
  manageUrl,
  publishSubject,
  summarizeContent,
} from "@/lib/content-emails";
import type { MediaItem } from "@/lib/media";

const ORIGIN = "https://site.test";
const reader = { email: "mom@example.com", managementToken: "tok" };
const postRow = { id: "p1", kind: "post", title: "Ramen", body: "# Day one\n\nIt was **good**." };
const galleryRow = { id: "g1", kind: "gallery", title: "Harbour", body: "Boats, *mostly*." };

const upload: MediaItem = {
  type: "photo",
  id: "m1",
  photoId: "ph1",
  blobUrl: "https://blob.test/full.jpg",
  thumbUrl: "https://blob.test/thumb.jpg",
  external: false,
  sourceUrl: null,
  position: 0,
};
const video: MediaItem = {
  type: "video",
  id: "m2",
  videoId: "v1",
  youtubeId: "dQw4w9WgXcQ",
  position: 0,
};

const post = summarizeContent(postRow, undefined, ORIGIN);
const gallery = summarizeContent(galleryRow, undefined, ORIGIN);

const reply = {
  content: { id: "g1", kind: "gallery", title: "Harbour" },
  authorName: "Mom",
  body: "Lovely",
  byAuthor: false,
};

// The element's props are what the template was asked to show.
function props(email: { react: unknown }): Record<string, unknown> {
  return (email.react as { props: Record<string, unknown> }).props;
}

describe("summarizeContent", () => {
  it("cuts a post's excerpt from its Markdown and links to /posts", () => {
    expect(post).toEqual({
      id: "p1",
      kind: "post",
      title: "Ramen",
      excerpt: "It was good.",
      url: "https://site.test/posts/p1",
      photoUrl: undefined,
    });
  });

  it("uses a gallery's description as it is and links to /galleries", () => {
    expect(gallery).toMatchObject({
      kind: "gallery",
      excerpt: "Boats, *mostly*.",
      url: "https://site.test/galleries/g1",
    });
  });

  it("picks a photo's thumbnail, a video's still, or nothing", () => {
    expect(summarizeContent(postRow, upload, ORIGIN).photoUrl).toBe("https://blob.test/thumb.jpg");
    expect(summarizeContent(postRow, video, ORIGIN).photoUrl).toBe(
      "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
    );
    expect(post.photoUrl).toBeUndefined();
  });
});

describe("countNewContent", () => {
  it("names only the kinds that have something new", () => {
    expect(countNewContent([post, post])).toBe("2 new posts");
    expect(countNewContent([gallery])).toBe("1 new gallery");
    expect(countNewContent([post])).toBe("1 new post");
    expect(countNewContent([gallery, gallery])).toBe("2 new galleries");
  });

  it("names both kinds, posts first", () => {
    expect(countNewContent([gallery, post, post])).toBe("2 new posts and 1 new gallery");
  });
});

describe("publishSubject", () => {
  it("prefixes [Test] only for a test", () => {
    expect(publishSubject(post)).toBe("Ramen — a new post from Tim goes to Japan");
    expect(publishSubject(post, true)).toBe("[Test] Ramen — a new post from Tim goes to Japan");
  });
});

describe("buildNewPostEmail", () => {
  it("addresses one subscriber, with their own manage link", () => {
    const email = buildNewPostEmail(gallery, reader, ORIGIN);
    expect(email.to).toBe("mom@example.com");
    expect(email.subject).toBe("Harbour — a new gallery from Tim goes to Japan");
    expect(email.manageUrl).toBe("https://site.test/subscriptions/manage?token=tok");
    expect(manageUrl(ORIGIN, "tok")).toBe(email.manageUrl);
    expect(props(email)).toMatchObject({
      kind: "gallery",
      postUrl: "https://site.test/galleries/g1",
      manageUrl: email.manageUrl,
    });
  });

  it("marks a test email", () => {
    expect(buildNewPostEmail(post, reader, ORIGIN, { test: true }).subject).toMatch(/^\[Test\] /);
  });
});

describe("buildWeeklyDigest", () => {
  it("counts both kinds in the subject and links each to its own page", () => {
    const email = buildWeeklyDigest([post, gallery, post], reader, ORIGIN);
    expect(email.subject).toBe(
      "2 new posts and 1 new gallery this week from Tim goes to Japan",
    );
    expect(email.manageUrl).toBe("https://site.test/subscriptions/manage?token=tok");
    expect(props(email).items).toMatchObject([
      { kind: "post", url: "https://site.test/posts/p1" },
      { kind: "gallery", url: "https://site.test/galleries/g1" },
      { kind: "post", url: "https://site.test/posts/p1" },
    ]);
  });

  it("reads as before for a week with only posts", () => {
    expect(buildWeeklyDigest([post], reader, ORIGIN).subject).toBe(
      "1 new post this week from Tim goes to Japan",
    );
  });
});

describe("buildReplyEmail", () => {
  it("links a gallery reply to the gallery", () => {
    const email = buildReplyEmail(reply, "tim@example.com", ORIGIN);
    expect(email).toMatchObject({
      to: "tim@example.com",
      subject: 'Mom commented on "Harbour"',
    });
    expect(props(email!)).toMatchObject({ commentUrl: "https://site.test/galleries/g1" });
  });

  it("is nothing for the author's own reply", () => {
    expect(buildReplyEmail({ ...reply, byAuthor: true }, "tim@example.com", ORIGIN)).toBeNull();
  });
});

describe("buildReplyDigest", () => {
  it("leaves out the author's own replies and counts the rest", () => {
    const email = buildReplyDigest(
      [reply, { ...reply, authorName: "Tim", byAuthor: true }],
      "tim@example.com",
      ORIGIN,
    );
    expect(email!.subject).toBe("1 new comment on Tim goes to Japan");
    expect(props(email!).comments).toEqual([
      {
        postTitle: "Harbour",
        authorName: "Mom",
        body: "Lovely",
        url: "https://site.test/galleries/g1",
      },
    ]);
  });

  it("is nothing when only the author replied", () => {
    expect(buildReplyDigest([{ ...reply, byAuthor: true }], "tim@example.com", ORIGIN)).toBeNull();
    expect(buildReplyDigest([], "tim@example.com", ORIGIN)).toBeNull();
  });
});
