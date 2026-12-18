import { ConfirmationTokenAlreadyUsedError } from "../errors/registration-errors.js";
import { ConfirmationToken } from "../value-objects/confirmation-token.js";
import { Email } from "../value-objects/email.js";
import { PasswordHash } from "../value-objects/password-hash.js";
import { isUserStatus, type UserStatus } from "../value-objects/user-status.js";
import { isUserType, type UserType } from "../value-objects/user-type.js";

export interface UserSnapshot {
  id: string | null;
  email: string;
  passwordHash: string;
  userType: UserType;
  status: UserStatus;
  confirmationTokenHash: string;
  confirmationTokenUsedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface RegisterUserProps {
  email: Email;
  passwordHash: PasswordHash;
  confirmationTokenHash: ConfirmationToken;
  now: Date;
}

/**
 * Agregado `User`. Invariantes:
 * - toda alta pública nace `pending`, tipo `trader`, con token sin usar;
 * - la única transición es `pending -> active`, de un solo uso;
 * - un `active` tiene `confirmation_token_used_at`; un `pending`, `null`.
 */
export class User {
  private readonly userId: string | null;
  private readonly userEmail: string;
  private readonly userPasswordHash: string;
  private readonly type: UserType;
  private currentStatus: UserStatus;
  private readonly tokenHash: string;
  private usedAt: Date | null;
  private readonly createdTime: Date;
  private updatedTime: Date;

  private constructor(snapshot: UserSnapshot) {
    this.userId = snapshot.id;
    this.userEmail = snapshot.email;
    this.userPasswordHash = snapshot.passwordHash;
    this.type = snapshot.userType;
    this.currentStatus = snapshot.status;
    this.tokenHash = snapshot.confirmationTokenHash;
    this.usedAt = snapshot.confirmationTokenUsedAt;
    this.createdTime = snapshot.createdAt;
    this.updatedTime = snapshot.updatedAt;
  }

  static register(props: RegisterUserProps): User {
    return new User({
      id: null,
      email: props.email.value,
      passwordHash: props.passwordHash.value,
      userType: "trader",
      status: "pending",
      confirmationTokenHash: props.confirmationTokenHash.hash,
      confirmationTokenUsedAt: null,
      createdAt: props.now,
      updatedAt: props.now,
    });
  }

  static reconstitute(snapshot: UserSnapshot): User {
    // Valida los valores almacenados y las invariantes del agregado.
    Email.from(snapshot.email);
    PasswordHash.fromStored(snapshot.passwordHash);
    ConfirmationToken.fromHash(snapshot.confirmationTokenHash);

    if (!isUserType(snapshot.userType)) {
      throw new Error("Tipo de usuario no válido");
    }
    if (!isUserStatus(snapshot.status)) {
      throw new Error("Estado de usuario no válido");
    }
    if (snapshot.status === "pending" && snapshot.confirmationTokenUsedAt !== null) {
      throw new Error("Una cuenta pendiente no puede tener el token usado");
    }
    if (snapshot.status === "active" && snapshot.confirmationTokenUsedAt === null) {
      throw new Error("Una cuenta activa debe tener el token usado");
    }

    return new User(snapshot);
  }

  get id(): string | null {
    return this.userId;
  }

  get email(): string {
    return this.userEmail;
  }

  get passwordHash(): string {
    return this.userPasswordHash;
  }

  get userType(): UserType {
    return this.type;
  }

  get status(): UserStatus {
    return this.currentStatus;
  }

  get confirmationTokenHash(): string {
    return this.tokenHash;
  }

  get confirmationTokenUsedAt(): Date | null {
    return this.usedAt;
  }

  get createdAt(): Date {
    return this.createdTime;
  }

  get updatedAt(): Date {
    return this.updatedTime;
  }

  /** Activa la cuenta `pending` y marca el token como usado una sola vez. */
  activate(now: Date): void {
    if (this.currentStatus !== "pending" || this.usedAt !== null) {
      throw new ConfirmationTokenAlreadyUsedError();
    }
    this.currentStatus = "active";
    this.usedAt = now;
    this.updatedTime = now;
  }

  toSnapshot(): UserSnapshot {
    return {
      id: this.userId,
      email: this.userEmail,
      passwordHash: this.userPasswordHash,
      userType: this.type,
      status: this.currentStatus,
      confirmationTokenHash: this.tokenHash,
      confirmationTokenUsedAt: this.usedAt,
      createdAt: this.createdTime,
      updatedAt: this.updatedTime,
    };
  }
}
