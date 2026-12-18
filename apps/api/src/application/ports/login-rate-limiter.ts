export type RateLimitDimension = "ip" | "email" | "both";

export interface LoginRateLimitInput {
  ipAddress: string;
  email: string | null;
}

export interface LoginRateLimitCheckResult {
  isLimited: boolean;
  retryAfterSeconds: number;
  dimension: RateLimitDimension | null;
}

/**
 * Ventana deslizante de 15 minutos con 5 fallos máximos por IP y por correo
 * literal, dimensiones independientes (ADR-0015, P-4, OQ-1).
 */
export interface LoginRateLimiter {
  check(input: LoginRateLimitInput): Promise<LoginRateLimitCheckResult>;
  recordFailure(input: LoginRateLimitInput): Promise<void>;
}
