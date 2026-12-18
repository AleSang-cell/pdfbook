// Solo para tests: abre los fixtures con el build legacy de PDF.js, que corre en Node.
// La app usa el build normal a través de pdfjs.ts.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getDocument, VerbosityLevel } from "pdfjs-dist/legacy/build/pdf.mjs";

const fixturesDir = fileURLToPath(new URL("./__fixtures__/", import.meta.url));
const pdfjsDistDir = path.dirname(
  createRequire(import.meta.url).resolve("pdfjs-dist/package.json"),
);

export const readFixture = (name: string) =>
  new Uint8Array(readFileSync(path.join(fixturesDir, name)));

/** Loading task de un fixture. En Node las URLs de datos son rutas del disco */
export const openFixture = (name: string) =>
  getDocument({
    data: readFixture(name),
    standardFontDataUrl: `${path.join(pdfjsDistDir, "standard_fonts")}/`,
    cMapUrl: `${path.join(pdfjsDistDir, "cmaps")}/`,
    verbosity: VerbosityLevel.ERRORS,
  });
