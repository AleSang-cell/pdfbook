// Único lugar donde se configura PDF.js. Se usa la copia que re-exporta react-pdf, así el
// análisis de la subida y el lector (etapa 3) comparten la misma versión y el mismo worker.
// El resto de la app no importa pdfjs-dist ni react-pdf: pasa por client/src/lib/pdf/.
import type { DocumentInitParameters } from "pdfjs-dist/types/src/display/api";
import { pdfjs } from "react-pdf";

// react-pdf pone su propio workerSrc al cargarse; como este módulo lo importa, la asignación
// de acá siempre corre después y es la que queda. Vite empaqueta el worker como asset.
pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

/**
 * Carpeta con los archivos de datos que copia vite.config.ts (cmaps, standard_fonts, wasm, iccs).
 * Tiene que ser absoluta: el worker hace los fetch desde su propia URL.
 */
const assetsUrl = new URL(`${import.meta.env.BASE_URL}pdfjs/`, document.baseURI).href;

/** Opciones de getDocument que usa toda la app */
export const documentOptions = {
  // Sin los CMaps, las fuentes CID (CJK y muchos PDFs de Word) no dan texto
  cMapUrl: `${assetsUrl}cmaps/`,
  cMapPacked: true,
  // Las 14 fuentes estándar de PDF cuando el archivo no las incrusta
  standardFontDataUrl: `${assetsUrl}standard_fonts/`,
  // Decodificadores JPEG 2000 y JBIG2: sin ellos, la portada de muchos escaneados sale vacía
  wasmUrl: `${assetsUrl}wasm/`,
  iccUrl: `${assetsUrl}iccs/`,
} satisfies DocumentInitParameters;

/** Empieza a cargar un PDF desde memoria. PDF.js se queda con `data` (lo transfiere al worker) */
export function loadPdf(data: Uint8Array) {
  return pdfjs.getDocument({ ...documentOptions, data });
}
