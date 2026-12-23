/** El texto de un PDF puede traer caracteres de control, y PostgreSQL no acepta el nulo. */
export function removeControlCharacters(value: string) {
  return value.replace(/\p{Cc}+/gu, ' ');
}
