import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  integer,
  pgTable,
  real,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./users.js";

export const books = pgTable(
  "books",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`uuidv7()`),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    author: text("author"),
    // Relativas a UPLOADS_DIR ("<userId>/<bookId>.pdf"), nunca absolutas
    filePath: text("file_path").notNull(),
    coverPath: text("cover_path").notNull(),
    fileSize: bigint("file_size", { mode: "number" }).notNull(),
    pageCount: integer("page_count").notNull(),
    // SHA-256 en hex (minúsculas)
    fileHash: text("file_hash").notNull(),
    hasText: boolean("has_text").notNull(),
    lastPage: integer("last_page").notNull().default(1),
    // Fracción 0–1 dentro de last_page
    lastPosition: real("last_position").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastReadAt: timestamp("last_read_at", { withTimezone: true }),
  },
  (table) => [
    // Empieza por user_id: sirve también como índice para filtrar por usuario
    unique("books_user_id_file_hash_unique").on(table.userId, table.fileHash),
    check("books_page_count_positive", sql`${table.pageCount} >= 1`),
    check("books_file_size_positive", sql`${table.fileSize} > 0`),
    check("books_last_page_positive", sql`${table.lastPage} >= 1`),
    check(
      "books_last_position_range",
      sql`${table.lastPosition} >= 0 AND ${table.lastPosition} <= 1`,
    ),
    check("books_file_hash_format", sql`${table.fileHash} ~ '^[0-9a-f]{64}$'`),
  ],
);
