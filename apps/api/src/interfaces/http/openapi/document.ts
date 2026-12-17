/**
 * Documento OpenAPI 3.2 de la API.
 * Fuente de verdad de los contratos expuestos (constitución §6.2).
 * Debe mantenerse sincronizado con las rutas reales.
 */
export const openApiDocument = {
  openapi: "3.2.0",
  info: {
    title: "dcs723 API",
    version: "0.1.0",
    description:
      "Monorepo fullstack DCS 723",
  },
  servers: [
    {
      url: "/api/v1",
      description: "Servidor actual",
    },
  ],
  tags: [
    {
      name: "Salud",
      description: "Comprobación del estado del servicio.",
    },
  ],
  paths: {
    "/health": {
      get: {
        tags: ["Salud"],
        summary: "Comprobar el estado de la API",
        operationId: "getHealth",
        responses: {
          "200": {
            description: "La API está operativa.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    status: {
                      type: "string",
                      example: "ok",
                    },
                  },
                  required: ["status"],
                },
              },
            },
          },
        },
      },
    },
  },
};
