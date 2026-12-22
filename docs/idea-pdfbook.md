# PDFBOOK! — Definición de la idea

## Qué es
Una app web para leer y estudiar PDFs en la compu, con una biblioteca personal donde quedan guardados los libros y sus anotaciones.

**Diferencial:** anotar rápido y cómodo, y leer sin distracciones. No es un visor de PDF: es una herramienta de lectura y estudio.

**Para quién:** al principio para uso propio (lectura y estudio). También es proyecto de portfolio.

## Decisiones
- App web, pensada solo para escritorio (sin celular por ahora)
- PDFs guardados en el servidor como archivos; en la base de datos van la ruta y los datos del libro (por ahora, base de datos local)
- Cuentas de usuario con email y contraseña; cada usuario ve solo lo suyo
- Pensada para PDFs con texto; los escaneados se aceptan con aviso
- Tamaño máximo por archivo: ~100 MB

## Fuera del alcance por ahora
- Versión para celular
- Sesiones de lectura y estadísticas (posible a futuro)
- Login con Google
- OCR para PDFs escaneados
- Vista de dos páginas

## Colores de subrayado (con significado)
| Color | Significado |
|---|---|
| Amarillo | Importante |
| Verde | Definición / concepto |
| Azul | Ejemplo |
| Rojo | Duda / no entiendo |
| Violeta | Para repasar |

## Flujos

### 1. Registrarse y entrar
1. Pantalla de bienvenida con "Entrar" y "Crear cuenta".
2. Registro con nombre, email y contraseña.
3. Entra directo a la biblioteca vacía, con el mensaje "Subí tu primer libro".
4. La sesión queda abierta para la próxima vez.

### 2. Subir un libro
1. Arrastrar el PDF o usar el botón "Subir"; se muestra una barra de progreso.
2. La app propone título y autor (metadatos del PDF) y genera la portada con la primera página.
3. Formulario corto para corregir título y autor y agregar etiquetas.
4. Al confirmar, el libro aparece en la biblioteca.

Casos borde:
- **PDF sin texto:** se sube igual, con aviso de que no se va a poder subrayar.
- **Duplicado:** se avisa que el archivo ya está en la biblioteca.
- **Archivo muy grande:** se rechaza si supera el máximo.

### 3. Abrir un libro y leer
1. Biblioteca con tarjetas: portada, título, autor, barra de progreso.
2. Al abrir un libro, retoma en la página donde se dejó.
3. Pantalla de lectura: PDF centrado en una columna, barra superior mínima (título, página actual / total, botones). La barra se oculta sola tras unos segundos sin mover el mouse.
4. **Scroll continuo**, como un documento. La "página actual" es la que ocupa más espacio en pantalla.
5. Saltar a una página por número o por el índice del PDF (panel lateral).
6. `Ctrl+F` para buscar texto dentro del libro.
7. Ajustes de lectura **globales**: tema (claro / sepia / oscuro) y zoom (ajustar al ancho / a la página).
8. La posición se guarda sola al salir.

### 4. Subrayar y anotar
- **Subrayar:** seleccionar texto → menú flotante con los 5 colores, nota y copiar. Atajo `H` subraya con el último color usado.
- **Nota sobre texto:** seleccionar → "Nota" (o `N`); se subraya y se abre una cajita al lado. Se guarda sola al hacer clic afuera o con `Esc`. Queda un ícono en el margen.
- **Nota suelta:** nota asociada a la página actual, sin texto seleccionado.
- **Marcadores:** `B` marca o desmarca la página actual (cinta en la esquina).
- **Editar o borrar:** clic sobre un subrayado abre el mismo menú flotante con opciones de cambiar color, editar o borrar.
- **Panel lateral:** se abre con una tecla y **empuja la página hacia un costado**. Lista todas las anotaciones por página; clic para saltar. Filtros por tipo (subrayado / nota / marcador) y por color.
- Cada subrayado se guarda con: página, texto seleccionado y posición relativa a la página (en porcentajes), para que se vea igual con cualquier zoom.

### 5. Repasar las notas
1. Cada libro en la biblioteca tiene dos acciones: **Leer** y **Notas**.
2. "Notas" abre una vista sin el PDF con todas las anotaciones ordenadas por página.
3. Filtros por color y por tipo.
4. Clic en una anotación abre el lector en ese lugar.
5. Se pueden editar o borrar notas desde ahí.

## Extras para después
- Exportar las notas de un libro a Markdown
- Buscar entre todas las notas de todos los libros
- Colecciones

## Stack
- **Frontend:** React 19 + TypeScript
- **Renderizado de PDF:** PDF.js a través de react-pdf. Se usa su capa de texto para seleccionar y se dibuja una capa propia de subrayados encima. Páginas virtualizadas (solo se renderizan las visibles). El renderizado queda detrás de un componente propio para poder cambiarlo por otro motor (por ejemplo EmbedPDF/PDFium) si hiciera falta.
- **Backend:** Node + TypeScript con Express
- **Base de datos:** PostgreSQL (local por ahora) con Drizzle como ORM
- **Validaciones:** Zod, con los esquemas en `shared/`; los tipos de TypeScript se derivan de ellos.
- **Archivos:** los PDFs y las portadas se guardan como archivos en disco; en la base solo van las rutas.

## Modelo de datos (borrador)

**users**: id, nombre, email (único), hash de la contraseña, fecha de creación.

**user_settings**: user_id, tema (claro / sepia / oscuro), modo de zoom (ancho / página). Uno por usuario; los ajustes son globales.

**books**
- id, user_id, título, autor
- ruta del archivo, ruta de la portada, tamaño, cantidad de páginas
- `file_hash`: huella del archivo, única por usuario (detecta duplicados)
- `has_text`: si el PDF tiene texto (para el aviso de "no se puede subrayar")
- `last_page`, `last_position`: para retomar donde se dejó
- fecha de creación, fecha de última lectura

**tags**: id, user_id, nombre.
**book_tags**: book_id, tag_id (muchos a muchos).

**annotations** (una sola tabla para los tres tipos)
- id, book_id, page
- tipo: `highlight` / `page_note` / `bookmark`
- color: `important` / `definition` / `example` / `doubt` / `review` (solo subrayados)
- texto seleccionado (solo subrayados)
- `rects`: posiciones relativas a la página en porcentajes, como JSON (solo subrayados)
- `note`: texto de la nota (opcional en subrayados, obligatorio en notas sueltas)
- fecha de creación, fecha de edición

Un subrayado con nota es un `highlight` con `note` completo, no un tipo aparte.

## Arquitectura (propuesta)

### Estructura: monorepo
```
pdfbook/
├── client/   → React + TypeScript (Vite)
├── server/   → Express + TypeScript + Drizzle
├── shared/   → tipos y validaciones compartidas (ej. Annotation, colores)
└── package.json  → workspaces
```

### Autenticación: JWT
- **Access token**: vida corta (~15 min). Se guarda en memoria en el frontend (no en localStorage) y se manda en el header `Authorization: Bearer`.
- **Refresh token**: vida larga (30 días), en una cookie `httpOnly`. Sirve para pedir un access token nuevo sin volver a loguearse ("la sesión queda abierta").
- Contraseñas hasheadas con argon2id.
- Al cerrar sesión se invalida el refresh token. Requiere guardar los refresh tokens (o su hash) en una tabla `refresh_tokens`.
- Ojo: un `<img>` o un enlace directo no mandan el header. El PDF se pide con `fetch` / la opción de headers de react-pdf, y las portadas también se piden con `fetch` (o se sirven con una URL firmada de corta duración).

### Endpoints de la API
**Auth**
- `POST /auth/register`
- `POST /auth/login`
- `POST /auth/refresh`
- `POST /auth/logout`
- `GET /auth/me`

**Libros**
- `GET /books` (con filtro por etiqueta)
- `POST /books` (subida del PDF)
- `GET /books/:id`
- `PATCH /books/:id` (título, autor, etiquetas)
- `DELETE /books/:id`
- `GET /books/:id/file` (el PDF, con soporte de rangos)
- `GET /books/:id/cover`
- `PUT /books/:id/progress` (última página y posición)

**Anotaciones**
- `GET /books/:id/annotations` (filtros por tipo y color)
- `POST /books/:id/annotations`
- `PATCH /annotations/:id`
- `DELETE /annotations/:id`

**Etiquetas**
- `GET /tags`, `POST /tags`, `DELETE /tags/:id`

**Ajustes**
- `GET /settings`, `PUT /settings`

Regla en todos: el servidor verifica que el recurso pertenezca al usuario del token.

### Manejo de archivos
1. **Antes de subir (en el navegador):** con PDF.js se leen título, autor y cantidad de páginas, se detecta si tiene texto y se genera la portada como imagen de la página 1. Así el servidor no necesita librerías nativas para renderizar.
2. **Subida:** `multipart/form-data` con el PDF y la portada (multer), límite de 100 MB, solo `application/pdf`.
3. **En el servidor:** se calcula el hash SHA-256; si ya existe para ese usuario, se responde que es duplicado.
4. **Guardado:** `uploads/<userId>/<bookId>.pdf` y `uploads/<userId>/<bookId>.webp`, con nombres generados (nunca el nombre original).
5. **Servir el PDF:** con soporte de rangos (HTTP Range), así PDF.js va pidiendo partes y el libro abre rápido aunque pese mucho.

## Orden de construcción (aprobado)
1. Monorepo, base de datos y autenticación
2. Subir libros y mostrar la biblioteca
3. El lector (scroll continuo, retomar, temas)
4. Subrayados y notas
5. Vista de Notas y etiquetas

## Próximo paso
Empezar la etapa 1.
