import { ANNOTATION_TYPES, HIGHLIGHT_COLORS, THEMES, ZOOM_MODES, type Rect } from '@pdfbook/shared';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    email: text('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('users_email_lower_unique').on(sql`lower(${table.email})`)],
);

export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('refresh_tokens_user_id_index').on(table.userId)],
);

/** Uno por usuario, desde que cambia algo. Hasta entonces valen los ajustes por defecto. */
export const userSettings = pgTable('user_settings', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  theme: text('theme', { enum: THEMES }).notNull(),
  zoom: text('zoom', { enum: ZOOM_MODES }).notNull(),
  lastColor: text('last_color', { enum: HIGHLIGHT_COLORS }).notNull().default('important'),
});

export const books = pgTable(
  'books',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    author: text('author'),
    // Rutas relativas a la carpeta de archivos.
    filePath: text('file_path').notNull(),
    coverPath: text('cover_path').notNull(),
    fileSize: integer('file_size').notNull(),
    pageCount: integer('page_count').notNull(),
    fileHash: text('file_hash').notNull(),
    hasText: boolean('has_text').notNull(),
    // Los tres son nulos hasta que se abre el libro.
    lastPage: integer('last_page'),
    lastPosition: doublePrecision('last_position'),
    lastReadAt: timestamp('last_read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique('books_user_id_file_hash_unique').on(table.userId, table.fileHash)],
);

export const tags = pgTable(
  'tags',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
  },
  // «Historia» e «historia» son la misma.
  (table) => [
    uniqueIndex('tags_user_id_name_lower_unique').on(table.userId, sql`lower(${table.name})`),
  ],
);

/** El libro y la etiqueta son del mismo usuario: lo comprueba el servidor al guardarlas. */
export const bookTags = pgTable(
  'book_tags',
  {
    bookId: uuid('book_id')
      .notNull()
      .references(() => books.id, { onDelete: 'cascade' }),
    tagId: uuid('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({ columns: [table.bookId, table.tagId] }),
    index('book_tags_tag_id_index').on(table.tagId),
  ],
);

/** Los tres tipos comparten la tabla: cada uno usa sus columnas y deja las demás nulas. */
export const annotations = pgTable(
  'annotations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bookId: uuid('book_id')
      .notNull()
      .references(() => books.id, { onDelete: 'cascade' }),
    page: integer('page').notNull(),
    type: text('type', { enum: ANNOTATION_TYPES }).notNull(),
    // Los tres son solo de los subrayados.
    color: text('color', { enum: HIGHLIGHT_COLORS }),
    text: text('text'),
    rects: jsonb('rects').$type<Rect[]>(),
    note: text('note'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('annotations_book_id_page_index').on(table.bookId, table.page),
    uniqueIndex('annotations_bookmark_unique')
      .on(table.bookId, table.page)
      .where(sql`${table.type} = 'bookmark'`),
    check(
      'annotations_required_fields_check',
      sql`(${table.type} <> 'highlight' or (${table.color} is not null and ${table.text} is not null and ${table.rects} is not null)) and (${table.type} <> 'page_note' or ${table.note} is not null)`,
    ),
  ],
);
