import { z } from 'zod';
import { HIGHLIGHT_COLORS } from './annotation';

export const THEMES = ['light', 'sepia', 'dark'] as const;
/** Ajustar al ancho de la ventana, o que entre la página entera. */
export const ZOOM_MODES = ['width', 'page'] as const;

/** Ajustes de lectura del usuario. Valen para todos sus libros. */
export const settingsSchema = z.object({
  theme: z.enum(THEMES, 'El tema no es válido'),
  zoom: z.enum(ZOOM_MODES, 'El zoom no es válido'),
  /** El último color que se usó para subrayar: es el del atajo. */
  lastColor: z.enum(HIGHLIGHT_COLORS, 'El color no es válido'),
});

export type Settings = z.infer<typeof settingsSchema>;
export type Theme = Settings['theme'];
export type ZoomMode = Settings['zoom'];

/** Los de quien nunca los cambió. */
export const DEFAULT_SETTINGS: Settings = {
  theme: 'light',
  zoom: 'width',
  lastColor: 'important',
};
