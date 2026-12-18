import { index, pgTable, primaryKey, uuid } from "drizzle-orm/pg-core";
import { books } from "./books.js";
import { tags } from "./tags.js";

export const bookTags = pgTable(
  "book_tags",
  {
    bookId: uuid("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    tagId: uuid("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
  },
  (table) => [
    // La PK (book_id, tag_id) ya sirve para buscar por libro; este, para filtrar por etiqueta
    primaryKey({ columns: [table.bookId, table.tagId] }),
    index("book_tags_tag_id_idx").on(table.tagId),
  ],
);
