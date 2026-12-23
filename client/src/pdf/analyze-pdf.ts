import { pdfjs } from 'react-pdf';
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { RejectedFileError } from './rejected-file-error';
import { pickSamplePages, suggestAuthor, suggestTitle } from './suggestions';

// Este módulo es el único que usa PDF.js fuera del componente de renderizado. Usa el que trae
// react-pdf, para no tener dos versiones.
pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;

const ASSETS_URL = `${import.meta.env.BASE_URL}pdfjs/`;
const COVER_WIDTH = 600;
/** Evita un canvas enorme si la primera página es muy alargada. */
const COVER_MAX_HEIGHT = 1800;
const COVER_QUALITY = 0.85;

type PdfDocument = Awaited<ReturnType<typeof pdfjs.getDocument>['promise']>;

export interface PdfAnalysis {
  title: string;
  author: string;
  pageCount: number;
  hasText: boolean;
  cover: Blob;
}

/** Traduce los errores que dependen del archivo. Los demás son fallas nuestras y siguen igual. */
function toRejection(error: unknown) {
  const name = error instanceof Error ? error.name : '';
  if (name === 'PasswordException') {
    return new RejectedFileError(
      'El PDF está protegido con contraseña. Quitásela y volvé a intentarlo.',
    );
  }
  if (name === 'InvalidPDFException' || name === 'UnknownErrorException') {
    return new RejectedFileError('El archivo está dañado o no es un PDF.');
  }
  return error;
}

async function readInfo(document: PdfDocument): Promise<Record<string, unknown>> {
  try {
    return (await document.getMetadata()).info as Record<string, unknown>;
  } catch {
    // Son solo una propuesta: unos metadatos dañados no impiden subir el libro.
    return {};
  }
}

async function detectText(document: PdfDocument, signal: AbortSignal) {
  for (const pageNumber of pickSamplePages(document.numPages)) {
    signal.throwIfAborted();
    try {
      const page = await document.getPage(pageNumber);
      const { items } = await page.getTextContent();
      if (items.some((item) => 'str' in item && item.str.trim() !== '')) return true;
    } catch {
      // Una página dañada no dice nada sobre el resto: se prueba con la siguiente.
    }
  }
  return false;
}

async function renderCover(document: PdfDocument) {
  const page = await document.getPage(1);
  const { width, height } = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({
    scale: Math.min(COVER_WIDTH / width, COVER_MAX_HEIGHT / height),
  });

  const canvas = window.document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  await page.render({ canvas, viewport }).promise;

  const cover = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', COVER_QUALITY);
  });
  if (!cover) throw new Error('No se pudo generar la portada');
  return cover;
}

/** `data` queda inutilizable después: PDF.js se lo pasa a su worker sin copiarlo. */
export async function analyzePdf(
  data: ArrayBuffer,
  fileName: string,
  signal: AbortSignal,
): Promise<PdfAnalysis> {
  signal.throwIfAborted();
  const loadingTask = pdfjs.getDocument({
    data,
    cMapUrl: `${ASSETS_URL}cmaps/`,
    iccUrl: `${ASSETS_URL}iccs/`,
    standardFontDataUrl: `${ASSETS_URL}standard_fonts/`,
    wasmUrl: `${ASSETS_URL}wasm/`,
  });
  // Destruirlo corta cualquier paso que esté en curso.
  const destroy = () => void loadingTask.destroy();
  signal.addEventListener('abort', destroy);

  try {
    const document = await loadingTask.promise;
    const info = await readInfo(document);
    const cover = await renderCover(document);
    const hasText = await detectText(document, signal);
    signal.throwIfAborted();
    return {
      title: suggestTitle(info.Title, fileName),
      author: suggestAuthor(info.Author),
      pageCount: document.numPages,
      hasText,
      cover,
    };
  } catch (error) {
    signal.throwIfAborted();
    throw toRejection(error);
  } finally {
    signal.removeEventListener('abort', destroy);
    destroy();
  }
}
