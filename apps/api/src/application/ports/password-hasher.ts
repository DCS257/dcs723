export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  verify(plain: string, stored: string): Promise<boolean>;
  /**
   * Verificación ficticia con los mismos parámetros para igualar tiempos cuando
   * la cuenta no existe o no está activa (ADR-0018). Opcional para no romper
   * dobles existentes; si falta se usa `verify` contra un hash ficticio.
   */
  verifyDummy?(plain: string): Promise<void>;
}
