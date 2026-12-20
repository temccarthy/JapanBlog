// Subject of a new-post/gallery email. A test email
// (021-test-emails/plan.md §1) gets a "[Test] " prefix so the subscriber
// can tell it from the real one.
export function publishSubject(
  content: { title: string; kind: "post" | "gallery" },
  test = false,
): string {
  return `${test ? "[Test] " : ""}${content.title} — a new ${content.kind} from Tim goes to Japan`;
}
