export { loginSchema, registerSchema } from "./auth.js";
export type { AuthResponse, LoginInput, PublicUser, RegisterInput } from "./auth.js";
export {
  AUTHOR_MAX,
  bookUpdateSchema,
  bookUploadMetaSchema,
  COVER_MAX_BYTES,
  COVER_MIME_TYPE,
  MAX_UPLOAD_BYTES,
  PDF_MIME_TYPE,
  TITLE_MAX,
} from "./books.js";
export type { Book, BookUpdate, BookUploadMeta, DuplicateBookDetails } from "./books.js";
export { API_ERROR_CODES } from "./errors.js";
export type { ApiError, ApiErrorCode, ValidationErrorDetails } from "./errors.js";
export type { HealthResponse } from "./health.js";
export { THEMES, ZOOM_MODES } from "./settings.js";
export type { Theme, ZoomMode } from "./settings.js";
export { createTagSchema, TAG_NAME_MAX, tagNameSchema } from "./tags.js";
export type { CreateTagInput, Tag } from "./tags.js";
