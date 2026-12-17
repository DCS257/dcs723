import { createContainer } from "./composition/container.js";
import { env } from "./composition/env.js";

const { app, logger } = createContainer(env);

const server = app.listen(env.port, () => {
  logger.info("API escuchando", {
    port: env.port,
    nodeEnv: env.nodeEnv,
  });
});

let shuttingDown = false;

const shutdown = (signal: NodeJS.Signals): void => {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;

  logger.info("Cerrando la API", { signal });

  const forceExit = setTimeout(() => {
    logger.error("Cierre forzado por timeout");
    process.exit(1);
  }, 10_000);
  forceExit.unref();

  server.close(() => {
    logger.flush().then(() => {
      clearTimeout(forceExit);
      process.exit(0);
    });
  });
};

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
