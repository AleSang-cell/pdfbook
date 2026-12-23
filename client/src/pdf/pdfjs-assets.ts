import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

const ASSETS_URL = `${import.meta.env.BASE_URL}pdfjs/`;

export const PDFJS_WORKER_URL = workerUrl;

/** De dónde baja PDF.js lo que algunos PDFs necesitan (ver `vite.config.ts`). */
export const PDFJS_ASSET_OPTIONS = {
  cMapUrl: `${ASSETS_URL}cmaps/`,
  iccUrl: `${ASSETS_URL}iccs/`,
  standardFontDataUrl: `${ASSETS_URL}standard_fonts/`,
  wasmUrl: `${ASSETS_URL}wasm/`,
};
