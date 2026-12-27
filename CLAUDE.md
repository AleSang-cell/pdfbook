# PDFBOOK!

App web de escritorio para leer y estudiar PDFs, con biblioteca personal y anotaciones. Prioridades: anotar rápido y leer sin distracciones.

La especificación completa (flujos, modelo de datos, endpoints) está en `docs/idea-pdfbook.md`. Leé la sección correspondiente antes de implementar una funcionalidad.

## Estado

Etapas 1 a 5 terminadas.

1. Monorepo, base de datos y autenticación
2. Subir libros, mostrar la biblioteca, corregir título y autor, y borrar
3. Lector (scroll continuo, retomar, temas)
4. Subrayados y notas
5. Etiquetas (la vista de Notas se sacó: las anotaciones se ven solo en el lector)

Lo nuevo se acuerda antes de empezar.

## Stack y estructura

Monorepo con npm workspaces, todo en TypeScript:

- `client/`: React 19 + Vite, react-pdf (PDF.js)
- `server/`: Express, Drizzle, PostgreSQL local
- `shared/`: tipos y validaciones que usan ambos (ej. `Annotation`, colores)
- `e2e/`: tests de la app en un navegador

## Comandos

Desde la raíz. Mantené esta lista al día:

- `docker compose up -d --wait`: PostgreSQL (lo necesitan `dev`, `test` y `db:migrate`)
- `npm run dev`: cliente y servidor
- `npm run typecheck`
- `npm run lint`
- `npm test`: cliente y servidor; usa la base de `TEST_DATABASE_URL` y vacía sus tablas
- `npm run test:e2e`: la app en Chromium con Playwright (`npx playwright install chromium` la primera vez); usa la misma base que `npm test`, así que no van a la vez
- `npm run db:generate` / `npm run db:migrate`: migraciones de Drizzle

## Convenciones

- Código, tablas y columnas en inglés; textos de la interfaz en español rioplatense (voseo).
- Los tipos y validaciones compartidos se definen en `shared/`, no se duplican.

## Reglas de arquitectura

**Seguridad**
- Todo endpoint con datos de usuario verifica que el recurso pertenezca al usuario del token.
- El access token vive en memoria, nunca en localStorage. El refresh token va en una cookie `httpOnly` y su hash se guarda en la base.
- `<img>` y los enlaces directos no mandan el header `Authorization`: pedí portadas y PDFs con `fetch` o con las opciones de headers de react-pdf.

**Archivos**
- PDFs y portadas van a disco en `uploads/<userId>/<bookId>.{pdf,jpg}`; en la base, solo las rutas. Nunca uses el nombre original del archivo.
- Metadatos, detección de texto, hash y portada (JPEG) se generan en el navegador antes de subir. El servidor recalcula el hash y decide si es un duplicado. No agregues librerías de renderizado de PDF al servidor.
- El PDF se sirve con soporte de HTTP Range.
- `uploads/` y `.env` no se commitean.

**Lector y anotaciones**
- react-pdf se usa solo dentro del componente propio de renderizado, para poder cambiar de motor. La única excepción es `client/src/pdf/analyze-pdf.ts`, que analiza el archivo antes de subirlo con el PDF.js que trae react-pdf.
- Las páginas se virtualizan: solo se renderizan las visibles.
- Las posiciones de los subrayados (`rects`) se guardan en porcentajes relativos a la página, nunca en píxeles.
- Un subrayado con nota es un `highlight` con `note`, no un tipo aparte.
- Los colores se guardan por significado (`important`, `definition`, `example`, `doubt`, `review`), no por nombre de color.

## Git

- `main` siempre funciona. Nunca commitees directo ahí.
- Una rama corta por cambio, desde `main` actualizada: `feat/...`, `fix/...`, `chore/...`, `docs/...`.
- Commits chicos con Conventional Commits.
- Cada rama se integra con un pull request. No hagas push ni merge salvo pedido explícito.

## Fuera de alcance

Celular, estadísticas de lectura, login con Google, OCR y vista de dos páginas. No los implementes salvo pedido explícito.

## Antes de dar algo por terminado

Corré `typecheck`, `lint` y los tests relacionados con el cambio.
