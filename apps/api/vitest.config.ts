import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@dcs723/contracts/registration-validation": fileURLToPath(
        new URL("../../packages/contracts/src/registration-validation.ts", import.meta.url),
      ),
    },
  },
  test: {
    environment: "node",
    // Las pruebas de integración comparten PostgreSQL real y mediciones de
    // presupuestos; ejecutarlas en serie evita interferencias y resultados de
    // latencia falsamente inflados. Los umbrales no cambian.
    fileParallelism: false,
    include: ["tests/**/*.test.ts"],
    coverage: {
      // La cobertura solo se calcula con `test:coverage` / `test:ci`.
      enabled: false,
      provider: "v8",
      reporter: ["text", "lcov"],
      reportsDirectory: "./coverage",
      include: ["src/**/*.ts"],
      exclude: [
        "tests/**",
        "src/**/*.test.ts",
        // Punto de entrada: arranca el servidor y no se importa en pruebas.
        "src/index.ts",
        "src/**/*.d.ts",
      ],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 70,
        statements: 80,
      },
    },
    env: {
      DATABASE_URL: "postgresql://test:test@localhost:5432/test",
      NODE_ENV: "test",
      API_PORT: "3001",
      LOG_LEVEL: "silent",
      LOG_TO_FILE: "false",
      GRAYLOG_ENABLED: "false",
    },
  },
});
