/** `null` si no es el número de una página del libro. */
export function parsePageNumber(text: string, pageCount: number) {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const page = Number(trimmed);
  return page >= 1 && page <= pageCount ? page : null;
}
