import { describe, expect, it, vi } from "vitest";

import {
  ConfirmEmail,
  type ConfirmEmailDependencies,
} from "../../../src/application/use-cases/confirm-email.js";
import { User } from "../../../src/domain/aggregates/user.js";
import {
  ConfirmationTokenAlreadyUsedError,
  ConfirmationTokenInvalidError,
} from "../../../src/domain/errors/registration-errors.js";
import type { UserRepository } from "../../../src/domain/ports/user-repository.js";
import { createCapturingLogger } from "../../doubles/capturing-logger.js";

const NOW = new Date("2026-12-17T10:00:00.000Z");
const TOKEN = "token-de-confirmacion";
const TOKEN_HASH = "abcdef0123456789".repeat(4);

const pendingUser = (): User =>
  User.reconstitute({
    id: "user-id-1",
    email: "usuario@example.com",
    passwordHash: "$scrypt$hash",
    userType: "trader",
    status: "pending",
    confirmationTokenHash: TOKEN_HASH,
    confirmationTokenUsedAt: null,
    createdAt: NOW,
    updatedAt: NOW,
  });

const activeUser = (): User =>
  User.reconstitute({
    id: "user-id-1",
    email: "usuario@example.com",
    passwordHash: "$scrypt$hash",
    userType: "trader",
    status: "active",
    confirmationTokenHash: TOKEN_HASH,
    confirmationTokenUsedAt: NOW,
    createdAt: NOW,
    updatedAt: NOW,
  });

const createHarness = (options: { user?: User | null; confirmResult?: boolean } = {}) => {
  const captured = createCapturingLogger();
  const repository = {
    findByEmail: vi.fn(),
    findByConfirmationTokenHash: vi
      .fn()
      .mockResolvedValue(options.user === undefined ? pendingUser() : options.user),
    save: vi.fn(),
    deletePendingById: vi.fn(),
    confirmById: vi.fn().mockResolvedValue(options.confirmResult ?? true),
  };
  const tokenGenerator = {
    generate: vi.fn(),
    hashToken: vi.fn().mockReturnValue(TOKEN_HASH),
  };
  const deps: ConfirmEmailDependencies = {
    userRepository: repository as unknown as UserRepository,
    confirmationTokenGenerator: tokenGenerator,
    clock: { now: () => NOW },
    logger: captured.logger,
  };
  return { deps, repository, tokenGenerator, logs: captured.entries };
};

describe("ConfirmEmail", () => {
  it("activa una cuenta pending, fija usedAt y no crea sesión", async () => {
    const harness = createHarness();
    const useCase = new ConfirmEmail(harness.deps);

    const result = await useCase.execute({
      token: TOKEN,
      requestId: "req-confirm",
    });

    expect(result).toEqual({ status: "active" });
    expect(Object.keys(result)).toEqual(["status"]);
    expect(harness.tokenGenerator.hashToken).toHaveBeenCalledWith(TOKEN);
    expect(harness.repository.findByConfirmationTokenHash).toHaveBeenCalledWith(
      TOKEN_HASH,
    );
    expect(harness.repository.confirmById).toHaveBeenCalledWith(
      "user-id-1",
      NOW,
    );
    expect(harness.logs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          level: "info",
          message: "email_confirmed",
          meta: expect.objectContaining({
            requestId: "req-confirm",
            id: "user-id-1",
          }),
        }),
      ]),
    );
    expect(JSON.stringify(harness.logs)).not.toContain(TOKEN);
  });

  it("rechaza un token que no corresponde a ninguna cuenta", async () => {
    const harness = createHarness({ user: null });
    const useCase = new ConfirmEmail(harness.deps);

    await expect(
      useCase.execute({ token: TOKEN, requestId: "req-1" }),
    ).rejects.toBeInstanceOf(ConfirmationTokenInvalidError);
    expect(harness.repository.confirmById).not.toHaveBeenCalled();
  });

  it("rechaza un token ya usado sin cambiar de estado", async () => {
    const harness = createHarness({ user: activeUser() });
    const useCase = new ConfirmEmail(harness.deps);

    await expect(
      useCase.execute({ token: TOKEN, requestId: "req-1" }),
    ).rejects.toBeInstanceOf(ConfirmationTokenAlreadyUsedError);
    expect(harness.repository.confirmById).not.toHaveBeenCalled();
    expect(harness.logs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          level: "warn",
          message: "confirmation_token_reused",
        }),
      ]),
    );
  });

  it("si otra petición ganó la carrera devuelve ya utilizado", async () => {
    const harness = createHarness({ confirmResult: false });
    const useCase = new ConfirmEmail(harness.deps);

    await expect(
      useCase.execute({ token: TOKEN, requestId: "req-1" }),
    ).rejects.toBeInstanceOf(ConfirmationTokenAlreadyUsedError);
  });

  it("acepta un token emitido hace mucho tiempo (sin caducidad)", async () => {
    const oldUser = User.reconstitute({
      ...pendingUser().toSnapshot(),
      createdAt: new Date("2020-01-01T00:00:00.000Z"),
      updatedAt: new Date("2020-01-01T00:00:00.000Z"),
    });
    const harness = createHarness({ user: oldUser });
    const useCase = new ConfirmEmail(harness.deps);

    await expect(
      useCase.execute({ token: TOKEN, requestId: "req-old" }),
    ).resolves.toEqual({ status: "active" });
    expect(harness.repository.confirmById).toHaveBeenCalledWith(
      "user-id-1",
      NOW,
    );
  });

  it("dos confirmaciones concurrentes solo activan una vez", async () => {
    let isUsed = false;
    const harness = createHarness();
    const pending = pendingUser();
    harness.repository.findByConfirmationTokenHash.mockImplementation(async () =>
      isUsed ? activeUser() : pending,
    );
    harness.repository.confirmById.mockImplementation(async () => {
      if (isUsed) {
        return false;
      }
      isUsed = true;
      return true;
    });
    const useCase = new ConfirmEmail(harness.deps);

    const results = await Promise.allSettled([
      useCase.execute({ token: TOKEN, requestId: "req-a" }),
      useCase.execute({ token: TOKEN, requestId: "req-b" }),
    ]);

    const fulfilled = results.filter((result) => result.status === "fulfilled");
    const rejected = results.filter((result) => result.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(
      ConfirmationTokenAlreadyUsedError,
    );
    expect(harness.repository.confirmById).toHaveBeenCalledTimes(2);
  });

  it("rechaza token vacío como no válido", async () => {
    const harness = createHarness();
    const useCase = new ConfirmEmail(harness.deps);

    await expect(
      useCase.execute({ token: "", requestId: "req-1" }),
    ).rejects.toBeInstanceOf(ConfirmationTokenInvalidError);
    expect(harness.repository.findByConfirmationTokenHash).not.toHaveBeenCalled();
  });
});
