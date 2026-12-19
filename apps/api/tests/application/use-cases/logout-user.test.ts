import { describe, expect, it, vi } from "vitest";

import { CsrfTokenInvalidError } from "../../../src/domain/errors/auth-errors.js";
import {
  LogoutUser,
  type LogoutUserDependencies,
  type LogoutUserInput,
} from "../../../src/application/use-cases/logout-user.js";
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
const OTHER_TOKEN = "O".repeat(43);
const OTHER_CSRF = "O".repeat(43);

const validInput = (overrides: Partial<LogoutUserInput> = {}): LogoutUserInput => ({
  sessionToken: SESSION_TOKEN,
  csrfToken: CSRF_TOKEN,
  ipAddress: "192.0.2.10",
  requestId: "req-1",
  ...overrides,
});

const createHarness = (
  sessions = [
    authenticatedSession("user-1", SESSION_TOKEN, CSRF_TOKEN, NOW),
    authenticatedSession("user-1", OTHER_TOKEN, OTHER_CSRF, NOW),
  ],
) => {
  const captured = createCapturingLogger();
  const sessionRepository = createInMemorySessionRepository(sessions);
  const deps: LogoutUserDependencies = {
    sessionRepository,
    sessionTokenGenerator: {
      hashToken: vi.fn((token: string) => tokenHashFor(token)),
    },
    logger: captured.logger,
  };
  return {
    useCase: new LogoutUser(deps),
    sessionRepository,
    loggerEntries: captured.entries,
  };
};

describe("LogoutUser (TASK-007)", () => {
  it("con sesión autenticada y CSRF válido borra solo esa sesión y registra el evento", async () => {
    const harness = createHarness();

    const result = await harness.useCase.execute(validInput());

    expect(result).toEqual({ cookieCleared: true });
    expect(
      harness.sessionRepository.sessions.has(tokenHashFor(SESSION_TOKEN)),
    ).toBe(false);
    // Otra sesión del mismo usuario permanece (P-3, CA-9).
    expect(
      harness.sessionRepository.sessions.has(tokenHashFor(OTHER_TOKEN)),
    ).toBe(true);
    expect(harness.loggerEntries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          level: "info",
          message: "auth_logout_succeeded",
          meta: expect.objectContaining({
            userId: "user-1",
            requestId: "req-1",
          }),
        }),
      ]),
    );
  });

  it("sin CSRF o con CSRF incorrecto rechaza y no borra la sesión", async () => {
    for (const csrfToken of [null, "Y".repeat(43)]) {
      const harness = createHarness();

      await expect(
        harness.useCase.execute(validInput({ csrfToken })),
      ).rejects.toBeInstanceOf(CsrfTokenInvalidError);

      expect(
        harness.sessionRepository.sessions.has(tokenHashFor(SESSION_TOKEN)),
      ).toBe(true);
      expect(harness.loggerEntries).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            level: "warn",
            message: "auth_csrf_rejected",
            meta: expect.objectContaining({ userId: "user-1" }),
          }),
        ]),
      );
    }
  });

  it("sin cookie o con cookie desconocida responde idempotente sin error", async () => {
    const harness = createHarness();

    await expect(
      harness.useCase.execute(validInput({ sessionToken: null })),
    ).resolves.toEqual({ cookieCleared: true });
    await expect(
      harness.useCase.execute(validInput({ sessionToken: "Z".repeat(43) })),
    ).resolves.toEqual({ cookieCleared: true });
    expect(harness.loggerEntries).toEqual([]);
  });

  it("con sesión anónima la borra sin exigir CSRF y sin evento de logout autenticado", async () => {
    const harness = createHarness([
      anonymousSession(SESSION_TOKEN, CSRF_TOKEN, NOW),
    ]);

    await expect(
      harness.useCase.execute(validInput({ csrfToken: null })),
    ).resolves.toEqual({ cookieCleared: true });

    expect(
      harness.sessionRepository.sessions.has(tokenHashFor(SESSION_TOKEN)),
    ).toBe(false);
    expect(harness.loggerEntries).toEqual([]);
  });

  it("la cookie anterior ya no resuelve sesión tras el logout", async () => {
    const harness = createHarness();

    await harness.useCase.execute(validInput());

    await expect(
      harness.sessionRepository.findByTokenHash(tokenHashFor(SESSION_TOKEN)),
    ).resolves.toBeNull();
  });
});
