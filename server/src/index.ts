import { app } from "./app.js";
import { env } from "./env.js";

app.listen(env.port, (error) => {
  if (error) throw error;
  console.log(`Server escuchando en http://localhost:${env.port}`);
});
