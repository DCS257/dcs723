import { describe, expect, it, vi } from "vitest";

import {
  ANONYMOUS_SESSION_RETENTION_MS,
  GetOrCreateAuthSession,
  type GetOrCreateAuthSessionDependencies,
} from "../../../src/application/use-cases/get-or-create-auth-session.js";
import { User } from "../../../src/domain/aggregates/user.js";
import type { UserRepository } from "../../../src/domain/ports/user-repository.js";
import { createCapturingLogger } from "../../doubles/capturing-logger.js";
import {
  CSRF_TOKEN,
  SESSION_TOKEN,
  anonymousSession,
  authenticatedSession,
  createInMemorySessionRepository,
  tokenHashFor,
} from "../../doubles/auth-fakes.js";

const NOW = new Date("2026-12-18T10:00:00.000Z");
const NEW_TOKEN = "N".repeat(43);
const NEW_HASH = tokenHashFor(NEW_TOKEN);
const NEW_CSRF = "X".repeat(43);

const userWithStatus = (id: string, status: "pending" | "active"): User =>
  User.reconstitute({
    id,
    email: "usuario@example.com",
    passwordHash: "$scrypt$N=32768,r=8,p=3$sal$hash",
    userType: "trader",
    status,
    confirmationTokenHash: "a".repeat(64),
    confirmationTokenUsedAt: status === "active" ? NOW : null,
    createdAt: NOW,
    updatedAt: NOW,
  });

const createHarness = (
  options: {
    user?: User | null;
    sessionRepository?: ReturnType<typeof createInMemorySessionRepository>;
  } = {},
) => {
  const captured = createCapturingLogger();
  const sessionRepository =
    options.sessionRepository ?? createInMemorySessionRepository();
  const userRepository = {
    findByEmail: vi.fn(),
    findById: vi.fn().mockResolvedValue(options.user ?? null),
    findByConfirmationTokenHash: vi.fn(),
    save: vi.fn(),
    deletePendingById: vi.fn(),
    confirmById: vi.fn(),
  };
  const deps: GetOrCreateAuthSessionDependencies = {
    sessionRepository,
    userRepository: userRepository as unknown as UserRepository,
    sessionTokenGenerator: {
      generate: vi.fn().mockReturnValue({
        token: NEW_TOKEN,
        tokenHash: NEW_HASH,
      }),
      hashToken: vi.fn((token: string) => tokenHashFor(token)),
    },
    csrfTokenGenerator: { generate: vi.fn().mockReturnValue(NEW_CSRF) },
    clock: { now: () => NOW },
    logger: captured.logger,
  };
  return { useCase: new GetOrCreateAuthSession(deps), sessionRepository, userRepository, captured };
};

describe("GetOrCreateAuthSession (TASK-005)", () => {
  it("sin cookie crea una sesión anónima y devuelve token y CSRF", async () => {
    const harness = createHarness();

    const result = await harness.useCase.execute({
      sessionToken: null,
      requestId: "req-1",
    });

    expect(result).toEqual({
      authenticated: false,
      csrfToken: NEW_CSRF,
      sessionToken: NEW_TOKEN,
    });
    const stored = harness.sessionRepository.sessions.get(NEW_HASH);
    expect(stored?.isAnonymous).toBe(true);
    expect(stored?.csrfToken).toBe(NEW_CSRF);
  });

  it("con cookie desconocida crea una sesión anónima nueva", async () => {
    const harness = createHarness();

    const result = await harness.useCase.execute({
      sessionToken: "Z".repeat(43),
      requestId: "req-1",
    });

    expect(result.sessionToken).toBe(NEW_TOKEN);
    expect(result.authenticated).toBe(false);
  });

  it("con sesión anónima válida devuelve el mismo CSRF sin crear otra", async () => {
    const initial = anonymousSession(SESSION_TOKEN, CSRF_TOKEN, NOW);
    const sessionRepository = createInMemorySessionRepository([initial]);
    const harness = createHarness({ sessionRepository });

    const result = await harness.useCase.execute({
      sessionToken: SESSION_TOKEN,
      requestId: "req-1",
    });

    expect(result).toEqual({
      authenticated: false,
      csrfToken: CSRF_TOKEN,
      sessionToken: null,
    });
    expect(sessionRepository.sessions.size).toBe(1);
  });

  it("con sesión autenticada de cuenta activo devuelve authenticated true", async () => {
    const initial = authenticatedSession("user-1", SESSION_TOKEN, CSRF_TOKEN, NOW);
    const sessionRepository = createInMemorySessionRepository([initial]);
    const harness = createHarness({
      sessionRepository,
      user: userWithStatus("user-1", "active"),
    });

    const result = await harness.useCase.execute({
      sessionToken: SESSION_TOKEN,
      requestId: "req-1",
    });

    expect(result).toEqual({
      authenticated: true,
      csrfToken: CSRF_TOKEN,
      sessionToken: null,
    });
    expect(harness.userRepository.findById).toHaveBeenCalledWith("user-1");
  });

  it("con sesión autenticada de cuenta pending la borra y crea anónima", async () => {
    const initial = authenticatedSession("user-1", SESSION_TOKEN, CSRF_TOKEN, NOW);
    const sessionRepository = createInMemorySessionRepository([initial]);
    const harness = createHarness({
      sessionRepository,
      user: userWithStatus("user-1", "pending"),
    });

    const result = await harness.useCase.execute({
      sessionToken: SESSION_TOKEN,
      requestId: "req-1",
    });

    expect(result.authenticated).toBe(false);
    expect(result.sessionToken).toBe(NEW_TOKEN);
    expect(sessionRepository.sessions.has(tokenHashFor(SESSION_TOKEN))).toBe(false);
    expect(sessionRepository.sessions.has(NEW_HASH)).toBe(true);
  });

  it("limpia sesiones anónimas mayores de 24 h sin fallar si la limpieza falla", async () => {
    const oldAnonymous = anonymousSession(
      "O".repeat(43),
      "O".repeat(43),
      new Date(NOW.getTime() - ANONYMOUS_SESSION_RETENTION_MS - 1000),
    );
    const sessionRepository = createInMemorySessionRepository([oldAnonymous]);
    const harness = createHarness({ sessionRepository });

    await harness.useCase.execute({ sessionToken: null, requestId: "req-1" });

    expect(sessionRepository.sessions.has(oldAnonymous.tokenHash)).toBe(false);
  });

  it("si la limpieza falla registra un aviso y sigue respondiendo", async () => {
    const harness = createHarness();
    vi.spyOn(harness.sessionRepository, "deleteAnonymousOlderThan").mockRejectedValue(
      new Error("db caída"),
    );

    const result = await harness.useCase.execute({
      sessionToken: null,
      requestId: "req-1",
    });

    expect(result.sessionToken).toBe(NEW_TOKEN);
    expect(harness.captured.entries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          level: "warn",
          message: "auth_anonymous_session_cleanup_failed",
        }),
      ]),
    );
  });
});
