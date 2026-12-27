import type { Annotation, Book } from '@pdfbook/shared';
import { getAnnotationLabel } from './annotation-list';

/** Con la extensión, entra en los 255 bytes que admiten los sistemas de archivos. */
const FILE_NAME_MAX_LENGTH = 80;

/** Para que un texto que no es Markdown se vea tal cual. Queda en un solo renglón. */
function escapeMarkdown(text: string) {
  return (
    text
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/[\\`*_[\]<>#~$]|&(?=#?\w+;)/g, '\\$&')
      // Al principio del renglón, arman una lista o una línea.
      .replace(/^(\d*)([-+.)])/, '$1\\$2')
  );
}

/** Es de la persona, así que puede tener Markdown. Sin los dos espacios, los renglones se unirían. */
function keepLineBreaks(note: string) {
  return note.replace(/(\S)[ \t]*\n(?=[ \t]*\S)/g, '$1  \n');
}

function getBlocks(annotation: Annotation) {
  const blocks = [`**${getAnnotationLabel(annotation)}**`];
  if (annotation.type === 'highlight') blocks.push(`> ${escapeMarkdown(annotation.text)}`);
  if (annotation.type !== 'bookmark' && annotation.note) {
    blocks.push(keepLineBreaks(annotation.note));
  }
  return blocks;
}

/** Las anotaciones tienen que venir en el orden del libro. */
export function toMarkdown(
  { title, author }: Pick<Book, 'title' | 'author'>,
  annotations: readonly Annotation[],
) {
  const blocks = [`# ${escapeMarkdown(title)}`];
  if (author) blocks.push(escapeMarkdown(author));
  let page: number | null = null;
  for (const annotation of annotations) {
    if (annotation.page !== page) {
      page = annotation.page;
      blocks.push(`## Página ${page}`);
    }
    blocks.push(...getBlocks(annotation));
  }
  return `${blocks.join('\n\n')}\n`;
}

/** El título, sin lo que algún sistema no acepta en el nombre de un archivo. */
export function getExportFileName(title: string) {
  const clean = title.replace(/[<>:"/\\|?*\p{Cc}\s]+/gu, ' ').replace(/^[ .]+/, '');
  const name = [...clean].slice(0, FILE_NAME_MAX_LENGTH).join('').replace(/[ .]+$/, '');
  return `${name || 'anotaciones'}.md`;
}
