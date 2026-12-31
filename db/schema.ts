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
