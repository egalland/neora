import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
export const libraries = sqliteTable("libraries", {
  owner: text("owner").primaryKey(),
  revision: integer("revision").notNull(),
  settings: text("settings").notNull(),
});
export const snapshots = sqliteTable("snapshots", {
  id: text("id").primaryKey(),
  owner: text("owner").notNull(),
  site: text("site").notNull(),
  label: text("label").notNull(),
  created: integer("created").notNull(),
  bytes: integer("bytes").notNull(),
  counts: text("counts").notNull(),
});
export const receivers = sqliteTable("sync_states", {
  key: text("key").primaryKey(),
  owner: text("owner").notNull(),
  site: text("site").notNull(),
  snapshot: text("snapshot").notNull(),
  digest: text("digest").notNull(),
  checked: integer("checked").notNull(),
  changed: integer("changed").notNull(),
  total: integer("total").notNull(),
});
