# PDFBOOK!

App web de escritorio para leer y estudiar PDFs, con biblioteca personal y anotaciones.

La definición completa está en [`docs/idea-pdfbook.md`](docs/idea-pdfbook.md).

## Requisitos

- Node.js 22.22 o posterior

## Levantar el proyecto

```bash
npm install
cp .env.example .env
npm run dev
```

La app queda en <http://localhost:5173>. Vite redirige `/api/*` a Express y le saca el prefijo: `/api/health` llega al servidor como `/health`.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Levanta el cliente y el servidor |
| `npm run typecheck` | Revisa los tipos de los tres workspaces |
| `npm run lint` | Corre ESLint |
| `npm test` | Corre los tests |

## Estructura

- `client/`: React y Vite
- `server/`: Express
- `shared/`: validaciones y tipos que usan ambos
