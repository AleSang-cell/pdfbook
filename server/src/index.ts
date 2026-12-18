import { app } from "./app.js";
import { env } from "./config/env.js";
import { clearUploadTmpDir } from "./services/storage.js";

// Restos de subidas que se cortaron (ej. el server se cayó a mitad de una)
await clearUploadTmpDir();

app.listen(env.PORT, (error) => {
  if (error) throw error;
  console.log(`Server escuchando en http://localhost:${env.PORT}`);
});
