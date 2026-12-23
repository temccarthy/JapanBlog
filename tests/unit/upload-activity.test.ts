import { describe, expect, it } from "vitest";
import { beginUpload, uploadsInFlight, whenUploadsIdle } from "@/lib/upload-activity";

describe("upload activity", () => {
  it("is idle with nothing running", async () => {
    expect(uploadsInFlight("idle0001")).toBe(false);
    await expect(whenUploadsIdle("idle0001")).resolves.toBeUndefined();
  });

  it("waits for every upload on the post, not just the first", async () => {
    const endA = beginUpload("post0001");
    const endB = beginUpload("post0001");
    let idle = false;
    const waiting = whenUploadsIdle("post0001").then(() => {
      idle = true;
    });

    endA();
    await Promise.resolve();
    expect(idle).toBe(false);
    expect(uploadsInFlight("post0001")).toBe(true);

    endB();
    await waiting;
    expect(idle).toBe(true);
    expect(uploadsInFlight("post0001")).toBe(false);
  });

  it("ignores a second end call for the same upload", () => {
    const endA = beginUpload("post0002");
    const endB = beginUpload("post0002");
    endA();
    endA();
    expect(uploadsInFlight("post0002")).toBe(true);
    endB();
    expect(uploadsInFlight("post0002")).toBe(false);
  });

  it("keeps posts separate", () => {
    const end = beginUpload("post0003");
    expect(uploadsInFlight("post0004")).toBe(false);
    end();
  });
});
