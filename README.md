# PDFBOOK!

[![CI](https://github.com/AleSang-cell/pdfbook/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/AleSang-cell/pdfbook/actions/workflows/ci.yml)

App web de escritorio para leer y estudiar PDFs, con biblioteca personal y anotaciones.

La definición completa está en [`docs/idea-pdfbook.md`](docs/idea-pdfbook.md).

## Requisitos

- Node.js 22.22 o posterior
- Docker con Docker Compose, para PostgreSQL

## Levantar el proyecto

1. Instalá las dependencias y creá el `.env`:

   ```bash
   npm install
   cp .env.example .env
   ```

2. Completá el `.env`. Cada variable está explicada en el archivo. Para generar la contraseña de PostgreSQL sirve `openssl rand -hex 16`, y para `JWT_SECRET`, `openssl rand -hex 32`.

3. Levantá PostgreSQL. La primera vez también crea `pdfbook`, la base de desarrollo:

   ```bash
   docker compose up -d --wait
   ```

4. Creá `pdfbook_test`, la base de prueba (una sola vez):

   ```bash
   docker compose exec db sh -c 'createdb -U "$POSTGRES_USER" pdfbook_test'
   ```

5. Aplicá las migraciones en la base de desarrollo y levantá la app:

   ```bash
   npm run db:migrate
   npm run dev
   ```

La app queda en <http://localhost:5173>. Vite redirige `/api/*` a Express y le saca el prefijo: `/api/health` llega al servidor como `/health`.

Después de traer cambios, corré `npm install` y `npm run db:migrate` por si hay dependencias o migraciones nuevas.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Levanta el cliente y el servidor |
| `npm run typecheck` | Revisa los tipos de todo el proyecto |
| `npm run lint` | Corre ESLint |
| `npm test` | Corre los tests del cliente y del servidor (usa la base de prueba) |
| `npm run test:e2e` | Prueba la app en un navegador (usa la base de prueba) |
| `npm run db:generate` | Genera una migración a partir de `server/src/db/schema.ts` |
| `npm run db:migrate` | Aplica las migraciones pendientes en la base de desarrollo |

Los tests en un navegador usan Playwright, que necesita su propio Chromium. Se descarga una sola vez con `npx playwright install chromium`. No los corras a la vez que `npm test`: comparten la base.

Cada pull request corre `typecheck`, `lint` y todos los tests en GitHub Actions, con su propia base de prueba.

## Base de datos

- Los tests aplican solos las migraciones en `pdfbook_test` y vacían sus tablas. Si `TEST_DATABASE_URL` y `DATABASE_URL` usan el mismo nombre de base, no arrancan.
- `docker compose stop` detiene PostgreSQL y conserva los datos.
- `POSTGRES_USER` y `POSTGRES_PASSWORD` se aplican solo al crear la base por primera vez. Si los cambiás después en el `.env`, PostgreSQL sigue usando los anteriores.

## Archivos subidos

Los PDFs y las portadas se guardan en `uploads/`, que se crea sola al levantar el servidor y no se commitea. La base guarda solo las rutas: si borrás la carpeta, los libros siguen en la biblioteca pero sin sus archivos.

## Estructura

- `client/`: React y Vite
- `server/`: Express, Drizzle y PostgreSQL
- `shared/`: validaciones y tipos que usan ambos
- `e2e/`: tests de la app en un navegador
