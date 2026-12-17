export interface RateLimitConsumeInput {
  ipAddress: string;
  email: string | null;
}

export interface RegistrationRateLimiter {
  /**
   * Consume un intento o lanza `RateLimitExceededError` si se supera el límite
   * de 5 intentos en 15 minutos por IP o por correo (ADR-0011).
   */
  consume(input: RateLimitConsumeInput): Promise<void>;
}
