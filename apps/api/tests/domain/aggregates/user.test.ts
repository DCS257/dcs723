import { describe, expect, it } from "vitest";

import { User } from "../../../src/domain/aggregates/user.js";
import { ConfirmationTokenAlreadyUsedError } from "../../../src/domain/errors/registration-errors.js";
import { ConfirmationToken } from "../../../src/domain/value-objects/confirmation-token.js";
import { Email } from "../../../src/domain/value-objects/email.js";
import { PasswordHash } from "../../../src/domain/value-objects/password-hash.js";

const tokenHash = "a".repeat(64);
const now = new Date("2026-12-17T10:00:00.000Z");

const createPendingUser = (): User =>
  User.register({
    email: Email.from("usuario@example.com"),
    passwordHash: PasswordHash.fromStored("$scrypt$hash"),
    confirmationTokenHash: ConfirmationToken.fromHash(tokenHash),
    now,
  });

describe("User", () => {
  it("nace pending, trader, sin token usado y con timestamps", () => {
    const user = createPendingUser();

    expect(user.id).toBeNull();
    expect(user.email).toBe("usuario@example.com");
    expect(user.passwordHash).toBe("$scrypt$hash");
    expect(user.userType).toBe("trader");
    expect(user.status).toBe("pending");
    expect(user.confirmationTokenHash).toBe(tokenHash);
    expect(user.confirmationTokenUsedAt).toBeNull();
    expect(user.createdAt).toEqual(now);
    expect(user.updatedAt).toEqual(now);
  });

  it("transita solo pending -> active y fija confirmationTokenUsedAt", () => {
    const user = createPendingUser();
    const confirmedAt = new Date("2026-12-18T12:00:00.000Z");

    user.activate(confirmedAt);

    expect(user.status).toBe("active");
    expect(user.confirmationTokenUsedAt).toEqual(confirmedAt);
    expect(user.updatedAt).toEqual(confirmedAt);
    expect(user.createdAt).toEqual(now);
  });

  it("no permite activar dos veces la misma cuenta", () => {
    const user = createPendingUser();
    user.activate(new Date("2026-12-18T12:00:00.000Z"));

    expect(() => user.activate(new Date("2026-12-19T12:00:00.000Z"))).toThrow(
      ConfirmationTokenAlreadyUsedError,
    );
    expect(user.status).toBe("active");
  });

  it("reconstituye y conserva el correo literal sin normalizar", () => {
    const user = User.reconstitute({
      id: "00000000-0000-4000-8000-000000000001",
      email: "Usuario@Example.com",
      passwordHash: "$scrypt$hash",
      userType: "trader",
      status: "active",
      confirmationTokenHash: tokenHash,
      confirmationTokenUsedAt: now,
      createdAt: now,
      updatedAt: now,
    });

    expect(user.email).toBe("Usuario@Example.com");
    expect(user.status).toBe("active");
  });

  it("rechaza estados incoherentes al reconstituir", () => {
    expect(() =>
      User.reconstitute({
        id: "id",
        email: "usuario@example.com",
        passwordHash: "$scrypt$hash",
        userType: "trader",
        status: "pending",
        confirmationTokenHash: tokenHash,
        confirmationTokenUsedAt: now,
        createdAt: now,
        updatedAt: now,
      }),
    ).toThrow();

    expect(() =>
      User.reconstitute({
        id: "id",
        email: "usuario@example.com",
        passwordHash: "$scrypt$hash",
        userType: "trader",
        status: "active",
        confirmationTokenHash: tokenHash,
        confirmationTokenUsedAt: null,
        createdAt: now,
        updatedAt: now,
      }),
    ).toThrow();
  });
});
