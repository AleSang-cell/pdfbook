import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig([
  globalIgnores(["**/dist/", "docs/", "CLAUDE.md", "uploads/", "uploads_test/"]),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    rules: {
      // Permite parámetros obligatorios que no se usan, ej. el _next del manejador de errores
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
    },
  },
  {
    files: ["server/**/*.ts", "*.js", "client/vite.config.ts"],
    languageOptions: { globals: globals.node },
  },
  {
    files: ["client/src/**/*.{ts,tsx}"],
    extends: [reactHooks.configs.flat.recommended, reactRefresh.configs.vite],
    languageOptions: { globals: globals.browser },
  },
  // Siempre al final: apaga las reglas de estilo que maneja Prettier
  prettier,
]);
