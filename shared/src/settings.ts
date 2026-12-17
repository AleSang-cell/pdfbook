export const THEMES = ["light", "sepia", "dark"] as const;
export type Theme = (typeof THEMES)[number];

export const ZOOM_MODES = ["fit_width", "fit_page"] as const;
export type ZoomMode = (typeof ZOOM_MODES)[number];
