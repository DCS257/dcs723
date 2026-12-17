import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],

  resolve: {
    alias: {
      "@dcs723/contracts/registration-validation": fileURLToPath(
        new URL("../../packages/contracts/src/registration-validation.ts", import.meta.url),
      ),
    },
  },

  // Carga el .env de la raíz del monorepo, no solo el de apps/web.
  envDir: "../../",

  server: {
    port: 5173,
    host: true,
  },

  build: {
    outDir: "dist",
    sourcemap: true,
  },
});
