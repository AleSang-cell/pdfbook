import { describe, expect, it } from "vitest";
import { COVER_MAX_HEIGHT, COVER_WIDTH, coverSize } from "./cover";

// renderCover no se testea acá: necesita canvas y los tests corren en Node.
// Se prueba a mano en la parte 2.4. Acá solo el cálculo del tamaño.

describe("coverSize", () => {
  it("lleva una página A4 a 400 px de ancho", () => {
    expect(coverSize(595, 842)).toEqual({ scale: COVER_WIDTH / 595, width: 400, height: 566 });
  });

  it("una página apaisada también queda en 400 de ancho", () => {
    const { width, height } = coverSize(842, 595);
    expect(width).toBe(400);
    expect(height).toBe(283);
  });

  it("si la página es muy alta, limita el alto a 800 y respeta la proporción", () => {
    const { width, height } = coverSize(200, 1000);
    expect(height).toBe(COVER_MAX_HEIGHT);
    expect(width).toBe(160);
  });
});
