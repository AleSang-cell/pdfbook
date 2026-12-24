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
4. La sesión queda abierta para la próxima vez. Vence después de 30 días sin usar la app.

### 2. Subir un libro
1. Arrastrar el PDF o usar el botón "Subir". Se sube un libro por vez.
2. El navegador analiza el archivo antes de subirlo: propone título y autor (metadatos del PDF) y genera la portada con la primera página. Si no hay título en los metadatos, propone el nombre del archivo.
3. Formulario corto, con la portada al lado, para corregir título (obligatorio) y autor (opcional). También se le pueden poner etiquetas: `Enter` agrega una, y se sugieren las que ya existen. Las nuevas se crean recién al confirmar.
4. Al confirmar, recién ahí se sube el archivo, con una barra de progreso. Si se cancela antes, no se sube nada.
5. Al terminar, el libro aparece en la biblioteca.

Casos borde:
- **PDF sin texto:** se sube igual, con aviso de que no se va a poder subrayar.
- **Duplicado:** se avisa, antes de subirlo, que el archivo ya está en la biblioteca.
- **Archivo muy grande:** se rechaza si supera el máximo.
- **PDF dañado o con contraseña:** se rechaza con un mensaje claro.

### 3. Abrir un libro y leer
1. Biblioteca con tarjetas: portada, título, autor, etiquetas, barra de progreso (desde la etapa 3). Los libros más nuevos van primero. Arriba se puede filtrar por etiqueta, de a una y solo entre las que tiene algún libro.
   - El filtro se aplica en el navegador, que ya tiene todos los libros. Se conserva al ir al lector y volver, y se pierde al recargar. Si se sube un libro sin esa etiqueta, se quita.
   - "Administrar etiquetas" las muestra todas y permite borrarlas. Si alguna está en uso, pide confirmación y dice en cuántos libros. Los libros no se borran. Las etiquetas no se renombran.
2. Al abrir un libro, retoma en la página donde se dejó.
3. Pantalla de lectura: PDF centrado en una columna, barra superior mínima (título, página actual / total, botones). La barra se oculta sola tras unos segundos sin mover el mouse.
4. **Scroll continuo**, como un documento. La "página actual" es la que ocupa más espacio en pantalla.
5. Saltar a una página por número o por el índice del PDF (panel lateral).
6. `Ctrl+F` para buscar texto dentro del libro.
7. Ajustes de lectura **globales**: tema (claro / sepia / oscuro) y zoom (ajustar al ancho / a la página).
8. La posición se guarda sola al salir.

### 4. Subrayar y anotar
- **Subrayar:** seleccionar texto → menú flotante con los 5 colores, nota y copiar. Atajo `H` subraya con el último color usado.
- **Selección en dos páginas:** crea un subrayado por página, independientes entre sí.
- **Nota sobre texto:** seleccionar → "Nota" (o `N`); se subraya y se abre una cajita al lado. Se guarda con `Enter` (`Shift + Enter` hace otro renglón), y también sola al hacer clic afuera o con `Esc`. El texto queda en el margen, cortado a unas 4 líneas; si no hay lugar o se amontonan, queda un ícono. Un clic en cualquiera de los dos abre la nota. Si la selección abarca dos páginas, la nota va en el primer subrayado.
- **Nota suelta:** nota asociada a la página actual, con `N` sin texto seleccionado. También en libros sin texto. Queda en el margen, arriba de la página. Vacía no se guarda, y vaciar una que ya existe la borra, con "Deshacer".
- **Marcadores:** `B` marca o desmarca la página actual (cinta en la esquina).
- **Editar o borrar:** clic sobre un subrayado abre el mismo menú flotante con opciones de cambiar color, editar o borrar. Borrar es inmediato, con "Deshacer" durante unos 8 segundos.
- **Superpuestos:** se permiten, con el más corto arriba. Repetir la misma selección cambia el color en vez de duplicar.
- **Panel lateral:** se abre con `A` o con el botón de la barra, y **empuja la página hacia un costado**. Lista todas las anotaciones por página; clic para saltar. Filtros por tipo (subrayado / nota / marcador) y por color: "Notas" incluye las sueltas y los subrayados con nota, y elegir un color muestra solo subrayados. Tiene un botón para agregar una nota a la página actual.
- Cada subrayado se guarda con: página, texto seleccionado y posición relativa a la página (en porcentajes), para que se vea igual con cualquier zoom.

### 5. Repasar las notas
1. Cada libro en la biblioteca tiene dos acciones: **Leer** y **Notas**.
2. "Notas" abre una vista sin el PDF (`/books/:id/notes`) con todas las anotaciones ordenadas por página y los textos enteros. Se ve siempre en claro: los temas son del lector.
3. Filtros por color y por tipo, los mismos que en el panel del lector.
4. Clic en una anotación abre el lector en ese lugar, con su menú (subrayado) o su nota (nota suelta), como desde el panel. Mirarla no cambia por dónde iba la lectura: la posición se guarda recién al moverse por el libro. La flecha del lector vuelve a Notas, con el mismo filtro y en la misma anotación.
5. Se pueden editar o borrar desde ahí los subrayados y las notas sueltas; los marcadores, no:
   - **Editar** abre la nota en su lugar de la lista, con las mismas teclas que en el lector, y con los colores si es un subrayado. A uno sin nota se le puede agregar. Cambiar el color no cambia el que usa `H`.
   - **Borrar** es inmediato, con "Deshacer". En un subrayado borra también su nota; para sacar solo la nota, se vacía.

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

**user_settings**: user_id, tema (claro / sepia / oscuro), modo de zoom (ancho / página), último color usado para subrayar (empieza en `important`). Uno por usuario; los ajustes son globales.

**books**
- id, user_id, título, autor (opcional)
- ruta del archivo, ruta de la portada, tamaño, cantidad de páginas
- `file_hash`: huella del archivo, única por usuario (detecta duplicados)
- `has_text`: si el PDF tiene texto (para el aviso de "no se puede subrayar")
- fecha de creación
- `last_page`, `last_position` y fecha de última lectura: para retomar donde se dejó (se agregan en la etapa 3)

**tags**: id, user_id, nombre (hasta 40 caracteres; único por usuario, sin distinguir mayúsculas; los acentos sí distinguen).
**book_tags**: book_id, tag_id (muchos a muchos, hasta 20 por libro). Los dos son del mismo usuario.

**annotations** (una sola tabla para los tres tipos)
- id (lo genera el navegador, para que repetir un guardado no duplique), book_id, page
- un solo marcador por página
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
- **Refresh token**: vida larga (30 días, que vuelven a contar con cada refresh), en una cookie `httpOnly`. Sirve para pedir un access token nuevo sin volver a loguearse ("la sesión queda abierta").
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
- `GET /books` (incluye las etiquetas de cada uno, y `file_hash` para detectar duplicados antes de subir)
- `POST /books` (subida del PDF, con las etiquetas en `tagIds`)
- `GET /books/:id`
- `PATCH /books/:id` (título, autor y etiquetas; `tagIds` reemplaza a las que tenía)
- `DELETE /books/:id` (borra también el PDF y la portada; la interfaz pide confirmación)
- `GET /books/:id/file` (el PDF, con soporte de rangos)
- `GET /books/:id/cover`
- `PUT /books/:id/progress` (última página y posición)

**Anotaciones**
- `GET /books/:id/annotations` (filtros por tipo y color)
- `POST /books/:id/annotations` (si ya estaba guardada, devuelve la que hay)
- `PATCH /annotations/:id` (color y nota de un subrayado, o el texto de una nota suelta)
- `DELETE /annotations/:id`

**Etiquetas**
- `GET /tags`
- `POST /tags` (si ya existe, devuelve la que hay)
- `DELETE /tags/:id` (los libros que la tenían quedan sin ella)

**Ajustes**
- `GET /settings`, `PUT /settings`

Regla en todos: el servidor verifica que el recurso pertenezca al usuario del token.

### Manejo de archivos
1. **Antes de subir (en el navegador):** con PDF.js se leen título, autor y cantidad de páginas, se detecta si tiene texto (en hasta 10 páginas repartidas por el libro), se calcula el hash SHA-256 y se genera la portada con la página 1, como JPEG de unos 600 px de ancho. Si el hash ya está en la biblioteca, no se sube. Así el servidor no necesita librerías nativas para renderizar.
2. **Subida:** `multipart/form-data` con el PDF y la portada (multer), límite de 100 MB, solo `application/pdf`. Si se supera el límite, se responde 413.
3. **En el servidor:** el archivo va primero a una carpeta temporal. Se valida que sea un PDF y se vuelve a calcular el hash; si ya existe para ese usuario, se responde que es duplicado. Si algo falla, se borra todo lo subido.
4. **Guardado:** `uploads/<userId>/<bookId>.pdf` y `uploads/<userId>/<bookId>.jpg`, con nombres generados (nunca el nombre original).
5. **Servir el PDF:** con soporte de rangos (HTTP Range), así PDF.js va pidiendo partes y el libro abre rápido aunque pese mucho.

## Orden de construcción (aprobado)
1. Monorepo, base de datos y autenticación
2. Subir libros, mostrar la biblioteca, corregir título y autor, y borrar
3. El lector (scroll continuo, retomar, temas)
4. Subrayados y notas
5. Vista de Notas y etiquetas

Las acciones "Leer" y "Notas" de cada libro aparecen recién cuando funcionan (etapas 3 y 5).
