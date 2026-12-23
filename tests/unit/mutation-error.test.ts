import { redirect } from "next/navigation";
import { describe, expect, it } from "vitest";
import { describeMutationError } from "@/lib/mutation-error";

function catchRedirectError(): unknown {
  try {
    redirect("/login");
  } catch (error) {
    return error;
  }
  throw new Error("redirect() did not throw");
}

describe("describeMutationError", () => {
  it("rethrows redirect() errors instead of describing them", () => {
    // Regression test for the minified React error #441 crash: requireAuthor()
    // calls redirect("/login") on a stale session, which throws a special
    // NEXT_REDIRECT error. MediaManager's mutation .catch() handlers used to
    // swallow that as an ordinary failure instead of letting it reach Next's
    // own boundary, which broke the redirect and crashed the client.
    const redirectError = catchRedirectError();
    expect(() => describeMutationError(redirectError, "Delete failed.")).toThrow(
      redirectError as Error,
    );
  });

  it("returns the message of an ordinary Error", () => {
    const message = describeMutationError(new Error("Blob not found"), "Delete failed.");
    expect(message).toBe("Blob not found");
  });

  it("falls back to the provided message for non-Error rejections", () => {
    const message = describeMutationError("boom", "Delete failed.");
    expect(message).toBe("Delete failed.");
  });

  it("hides a database error behind the fallback", () => {
    const driverError = new Error('duplicate key value violates "subscriptions_email_unique"');
    driverError.name = "NeonDbError";
    expect(describeMutationError(driverError, "Couldn't save.")).toBe("Couldn't save.");
  });

  it("hides Drizzle's wrapped query error, which quotes the SQL", () => {
    const wrapped = new Error('Failed query: update "subscriptions" set "email" = $1');
    expect(describeMutationError(wrapped, "Couldn't save.")).toBe("Couldn't save.");
  });
});
