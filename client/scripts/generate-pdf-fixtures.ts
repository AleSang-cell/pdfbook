// Genera los PDFs chicos que usan los tests de src/lib/pdf/. Se commitean: correr de nuevo
// solo si cambian los casos. Uso: npm run fixtures:pdf -w @pdfbook/client
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";
import { PDFDocument, PDFName, StandardFonts, type PDFPage } from "pdf-lib";

const outDir = fileURLToPath(new URL("../src/lib/pdf/__fixtures__/", import.meta.url));
// Fechas fijas: si no, cada corrida cambia los bytes de los archivos
const FIXED_DATE = new Date("2026-01-01T00:00:00Z");

const PARAGRAPH =
  "La programación es el arte de explicarle a una computadora lo que queremos que haga. " +
  "En este capítulo vemos variables, condiciones y ciclos con ejemplos cortos.";

/** PNG en escala de grises de `size`×`size` con un degradé (una "foto" de página escaneada) */
function grayPng(size: number): Uint8Array {
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bits por canal
  header[9] = 0; // escala de grises
  const rows = Buffer.alloc(size * (size + 1));
  for (let y = 0; y < size; y++) {
    rows[y * (size + 1)] = 0; // filtro "none"
    for (let x = 0; x < size; x++) rows[y * (size + 1) + 1 + x] = (x * 4 + y * 2) % 256;
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

async function addImagePage(pdf: PDFDocument): Promise<PDFPage> {
  const image = await pdf.embedPng(grayPng(64));
  const page = pdf.addPage([420, 595]);
  page.drawImage(image, { x: 0, y: 0, width: 420, height: 595 });
  return page;
}

async function addTextPages(pdf: PDFDocument, count: number) {
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= count; i++) {
    const page = pdf.addPage([420, 595]);
    page.drawText(`Capítulo ${i}`, { x: 40, y: 540, size: 18, font });
    page.drawText(PARAGRAPH, { x: 40, y: 500, size: 10, font, maxWidth: 340, lineHeight: 14 });
  }
}

/** Libro con tapa escaneada (página 1) y texto en el resto, con título y autor en Info */
async function withTextAndMetadata() {
  const pdf = await PDFDocument.create();
  pdf.setTitle("Introducción a la programación");
  pdf.setAuthor("Ada Lovelace");
  pdf.setCreationDate(FIXED_DATE);
  pdf.setModificationDate(FIXED_DATE);
  await addImagePage(pdf);
  await addTextPages(pdf, 5);
  return pdf.save();
}

/** Con texto y sin diccionario Info: el título tiene que salir del nombre del archivo */
async function withTextNoMetadata() {
  const pdf = await PDFDocument.create({ updateMetadata: false });
  await addTextPages(pdf, 2);
  return pdf.save();
}

/** Sin Info, con título y autores solo en el XMP (dc:title / dc:creator) */
async function withXmpOnly() {
  const pdf = await PDFDocument.create({ updateMetadata: false });
  await addTextPages(pdf, 1);
  const xmp = `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
    <rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">
      <dc:title><rdf:Alt><rdf:li xml:lang="x-default">Microsoft Word - Informe anual.docx</rdf:li></rdf:Alt></dc:title>
      <dc:creator><rdf:Seq><rdf:li>Grace Hopper</rdf:li><rdf:li>Alan Turing</rdf:li></rdf:Seq></dc:creator>
    </rdf:Description>
  </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;
  // En UTF-8: pdf-lib escribe los strings byte por byte y rompería el BOM
  const stream = pdf.context.stream(new TextEncoder().encode(xmp), {
    Type: "Metadata",
    Subtype: "XML",
  });
  pdf.catalog.set(PDFName.of("Metadata"), pdf.context.register(stream));
  return pdf.save();
}

/** Escaneado sin OCR: solo imágenes */
async function imageOnly() {
  const pdf = await PDFDocument.create({ updateMetadata: false });
  for (let i = 0; i < 4; i++) await addImagePage(pdf);
  return pdf.save();
}

/** Tiene la firma "%PDF-", pero el resto es basura */
function corrupt() {
  const garbage = Buffer.alloc(2048);
  let seed = 42;
  for (let i = 0; i < garbage.length; i++) {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    garbage[i] = seed % 256;
  }
  return Buffer.concat([Buffer.from("%PDF-1.7\n", "latin1"), garbage]);
}

const fixtures: Record<string, Uint8Array> = {
  "text-with-metadata.pdf": await withTextAndMetadata(),
  "text-no-metadata.pdf": await withTextNoMetadata(),
  "text-xmp-only.pdf": await withXmpOnly(),
  "image-only.pdf": await imageOnly(),
  "corrupt.pdf": corrupt(),
};

mkdirSync(outDir, { recursive: true });
for (const [name, bytes] of Object.entries(fixtures)) {
  writeFileSync(path.join(outDir, name), bytes);
  console.log(`${name}: ${bytes.length} bytes`);
}
