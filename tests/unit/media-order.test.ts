import { describe, expect, it } from "vitest";
import { reconcileMediaOrder } from "@/lib/media";

describe("reconcileMediaOrder", () => {
  it("passes an exact permutation through", () => {
    expect(reconcileMediaOrder(["a", "b", "c"], ["c", "a", "b"])).toEqual(["c", "a", "b"]);
  });

  it("drops ids that aren't attached", () => {
    expect(reconcileMediaOrder(["a", "b"], ["x", "b", "a"])).toEqual(["b", "a"]);
  });

  it("appends missing ids in stored order", () => {
    expect(reconcileMediaOrder(["a", "b", "c", "d"], ["c"])).toEqual(["c", "a", "b", "d"]);
  });

  it("collapses a repeated id to its first place", () => {
    expect(reconcileMediaOrder(["a", "b", "c"], ["b", "a", "b", "c"])).toEqual(["b", "a", "c"]);
  });

  it("returns the stored order for an empty request", () => {
    expect(reconcileMediaOrder(["a", "b"], [])).toEqual(["a", "b"]);
  });
});
