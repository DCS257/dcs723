import { describe, expect, it } from "vitest";

import { createContainer } from "../../src/composition/container.js";
import { parseEnv } from "../../src/composition/env.js";

describe("createContainer", () => {
  it("construye la aplicación y el logger con la configuración del entorno", async () => {
    const env = parseEnv({
      DATABASE_URL: "postgresql://test:test@localhost:5432/test",
      NODE_ENV: "test",
      LOG_LEVEL: "silent",
      LOG_TO_FILE: "false",
      GRAYLOG_ENABLED: "false",
    });

    const { app, logger } = createContainer(env);

    expect(typeof app.listen).toBe("function");
    expect(typeof logger.child).toBe("function");
    await expect(logger.flush()).resolves.toBeUndefined();
  });
});
