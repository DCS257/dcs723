import type { User } from "../aggregates/user.js";

export interface UserRepository {
  /** Búsqueda por correo literal, sin normalizar (REQ-003). */
  findByEmail(email: string): Promise<User | null>;
  /** Búsqueda por identificador para revalidar el estado `activo` de la sesión. */
  findById(id: string): Promise<User | null>;
  findByConfirmationTokenHash(tokenHash: string): Promise<User | null>;
  /** Persiste el alta y devuelve el usuario con su `id` generado. */
  save(user: User): Promise<User>;
  /** Compensación: borra solo si sigue `pending` y el token no se usó. */
  deletePendingById(id: string): Promise<boolean>;
  /** Actualización condicional atómica; `true` si esta llamada activó la cuenta. */
  confirmById(id: string, confirmedAt: Date): Promise<boolean>;
}
