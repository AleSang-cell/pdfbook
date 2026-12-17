import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

const rootDir = fileURLToPath(new URL("..", import.meta.url));

export default defineConfig(({ mode }) => {
  // Solo se usa acá para saber a qué puerto apuntar; no llega al navegador
  const { PORT } = loadEnv(mode, rootDir, "PORT");

  return {
    plugins: [react()],
    server: {
      proxy: {
        // /api/auth/login → http://localhost:3000/auth/login
        "/api": {
          target: `http://localhost:${PORT || "3000"}`,
          rewrite: (path) => path.replace(/^\/api(?=\/|$)/, ""),
        },
      },
    },
  };
});
