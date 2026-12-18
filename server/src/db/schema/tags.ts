import { sql } from "drizzle-orm";
import { check, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { users } from "./users.js";

export const tags = pgTable(
  "tags",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`uuidv7()`),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // Nombre único por usuario sin distinguir mayúsculas ("Física" = "física")
    uniqueIndex("tags_user_id_name_unique").on(table.userId, sql`lower(${table.name})`),
    check(
      "tags_name_format",
      sql`char_length(${table.name}) BETWEEN 1 AND 40 AND ${table.name} !~ '^\\s|\\s$'`,
    ),
  ],
);
