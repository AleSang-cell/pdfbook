import { THEMES, ZOOM_MODES } from "@pdfbook/shared";
import { pgEnum, pgTable, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "./users.js";

export const themeEnum = pgEnum("theme", THEMES);
export const zoomModeEnum = pgEnum("zoom_mode", ZOOM_MODES);

export const userSettings = pgTable("user_settings", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  theme: themeEnum("theme").notNull().default("light"),
  zoomMode: zoomModeEnum("zoom_mode").notNull().default("fit_width"),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});
