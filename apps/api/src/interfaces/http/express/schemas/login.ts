import { z } from "zod";

/**
 * Esquema mínimo del cuerpo de login. Deliberadamente no rechaza campos
 * ausentes ni valores con formato inválido con un 422: cualquier ausencia o
 * valor inválido debe producir el mismo `401 LOGIN_FAILED` genérico (ADR-0018,
 * CA-19). Los valores se conservan tal cual se recibieron, sin `trim` ni
 * `toLowerCase` (RT-9).
 */
export const loginRequestSchema = z
  .object({
    email: z.unknown().optional(),
    password: z.unknown().optional(),
    captchaToken: z.unknown().optional(),
  })
  .passthrough();

export interface LoginRequestData {
  email: unknown;
  password: unknown;
  captchaToken: unknown;
}

export const parseLoginRequestBody = (body: unknown): LoginRequestData => {
  const parsed = loginRequestSchema.safeParse(body);
  if (!parsed.success) {
    return { email: undefined, password: undefined, captchaToken: undefined };
  }
  return {
    email: parsed.data.email,
    password: parsed.data.password,
    captchaToken: parsed.data.captchaToken,
  };
};
