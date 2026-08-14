import {
  type AnyPgColumn,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { customAlphabet } from "nanoid";

// Excludes 0/O/1/I/l — the id shows up in URLs sent to friends and family,
// so it needs to survive being read aloud or retyped without ambiguity.
const generatePostId = customAlphabet(
  "23456789abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ",
  8,
);

export const posts = pgTable("posts", {
  id: text("id").primaryKey().$defaultFn(generatePostId),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const photos = pgTable("photos", {
  id: uuid("id").primaryKey().defaultRandom(),
  postId: text("post_id")
    .notNull()
    .references(() => posts.id, { onDelete: "cascade" }),
  blobUrl: text("blob_url").notNull(),
  position: integer("position").notNull(),
});

export const comments = pgTable("comments", {
  id: uuid("id").primaryKey().defaultRandom(),
  postId: text("post_id")
    .notNull()
    .references(() => posts.id, { onDelete: "cascade" }),
  // Null = top-level comment. Set = a reply, and always points at a
  // top-level comment, never at another reply (005-threading/plan.md §2's
  // one-level-nesting invariant, enforced at write time in
  // lib/actions/comments.ts, not just by this column's shape).
  parentId: uuid("parent_id").references(
    (): AnyPgColumn => comments.id,
    { onDelete: "cascade" },
  ),
  authorName: text("author_name").notNull(),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  // Set instead of deleting the row when deleteComment is called on a
  // comment that still has replies — keeps those replies attached and
  // visible, per 005-threading/plan.md §1. Null means never deleted.
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});
