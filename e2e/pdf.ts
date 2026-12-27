interface PdfOptions {
  title: string;
  author?: string;
  /** Los renglones de cada página. */
  pages: string[][];
}

const toPdfString = (text: string) => `(${text.replace(/[\\()]/g, '\\$&')})`;

/** Arma un PDF mínimo con texto, para no guardar libros en el repo. Acepta tildes y ñ. */
export function createPdf({ title, author = '', pages }: PdfOptions) {
  const pageId = (index: number) => 5 + index * 2;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, index) => `${pageId(index)} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    `<< /Title ${toPdfString(title)} /Author ${toPdfString(author)} >>`,
    ...pages.flatMap((lines, index) => {
      const text = lines.map((line) => `${toPdfString(line)} Tj T*`).join('\n');
      const content = `BT /F1 18 Tf 30 TL 72 700 Td\n${text}\nET`;
      return [
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${pageId(index) + 1} 0 R >>`,
        `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
      ];
    }),
  ];

  let pdf = '%PDF-1.7\n';
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = pdf.length;
  const size = objects.length + 1;
  pdf += `xref\n0 ${size}\n0000000000 65535 f \n`;
  pdf += offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${size} /Root 1 0 R /Info 4 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  // Un byte por carácter: así los offsets de arriba son correctos.
  return Buffer.from(pdf, 'latin1');
}
