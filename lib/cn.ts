// Joins conditional Tailwind classes, dropping falsy entries so an empty
// string never leaves a stray double space in the class list (a bare
// `.join(" ")` does, whenever the conditional string is "").
export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}
