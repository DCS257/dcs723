/**
 * Error tipado de la aplicación.
 * Permite distinguir errores operativos (visibles al cliente) de fallos
 * internos que nunca deben exponer detalles (constitución §11).
 */
export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details: unknown[];
  readonly expose: boolean;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details: unknown[] = [],
    expose?: boolean,
  ) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.expose = expose ?? statusCode < 500;
  }
}
