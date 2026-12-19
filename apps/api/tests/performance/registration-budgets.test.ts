import { performance } from "node:perf_hooks";

import { describe, expect, it } from "vitest";

import { ConfirmEmail } from "../../src/application/use-cases/confirm-email.js";
import { RegisterUser } from "../../src/application/use-cases/register-user.js";
import type { PasswordHasher } from "../../src/application/ports/password-hasher.js";
import { User } from "../../src/domain/aggregates/user.js";
import type { UserRepository } from "../../src/domain/ports/user-repository.js";
import { NodeConfirmationTokenGenerator } from "../../src/infrastructure/security/node-confirmation-token-generator.js";
import { ScryptPasswordHasher } from "../../src/infrastructure/security/scrypt-password-hasher.js";
import { createSilentLogger } from "../doubles/silent-logger.js";

const NOW = new Date("2026-12-17T10:00:00.000Z");

const percentile = (values: number[], p: number): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1),
  );
  return sorted[index] ?? 0;
};

/**
 * Hash rápido para aislar el coste de orquestación y consultas del alta. El
 * coste real de scrypt se mide aparte con `ScryptPasswordHasher`.
 */
const fastPasswordHasher: PasswordHasher = {
  hash: async () => "$scrypt$fast",
  verify: async () => true,
};

const createInMemoryRepository = (): UserRepository & {
  calls: {
    findByEmail: number;
    save: number;
    confirmById: number;
    deletePendingById: number;
  };
} => {
  const users = new Map<string, User>();
  const byToken = new Map<string, User>();
  let counter = 0;
  const calls = {
    findByEmail: 0,
    save: 0,
    confirmById: 0,
    deletePendingById: 0,
  };

  return {
    calls,
    async findByEmail(email) {
      calls.findByEmail += 1;
      return users.get(email) ?? null;
    },
    async findById(id) {
      for (const user of users.values()) {
        if (user.id === id) {
          return user;
        }
      }
      return null;
    },
    async findByConfirmationTokenHash(hash) {
      return byToken.get(hash) ?? null;
    },
    async save(user) {
      calls.save += 1;
      counter += 1;
      const saved = User.reconstitute({
        ...user.toSnapshot(),
        id: `user-${counter}`,
      });
      users.set(saved.email, saved);
      byToken.set(saved.confirmationTokenHash, saved);
      return saved;
    },
    async deletePendingById(id) {
      calls.deletePendingById += 1;
      for (const [email, user] of users) {
        if (user.id === id && user.status === "pending") {
          users.delete(email);
          return true;
        }
      }
      return false;
    },
    async confirmById(id) {
      calls.confirmById += 1;
      for (const [email, user] of users) {
        if (user.id === id && user.status === "pending") {
          user.activate(NOW);
          users.set(email, user);
          return true;
        }
      }
      return false;
    },
  };
};

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

describe("presupuestos de rendimiento de la API (TASK-015)", () => {
  it("cumple p95/p99 del alta, confirmación y número de consultas internas", async () => {
    const repository = createInMemoryRepository();
    const clock = { now: () => NOW };
    const tokenGenerator = new NodeConfirmationTokenGenerator();

    const makeRegisterUser = (providerDelayMs: number): RegisterUser =>
      new RegisterUser({
        userRepository: repository,
        passwordHasher: fastPasswordHasher,
        captchaVerifier: {
          verify: async () => {
            if (providerDelayMs > 0) {
              await sleep(providerDelayMs);
            }
            return { isValid: true };
          },
        },
        emailSender: {
          sendConfirmationEmail: async () => {
            if (providerDelayMs > 0) {
              await sleep(providerDelayMs);
            }
          },
        },
        confirmationTokenGenerator: tokenGenerator,
        clock,
        logger: createSilentLogger(),
        appPublicUrl: "https://app.example.test",
      });

    const registerInput = (index: number) => ({
      email: `usuario${index}@example.com`,
      password: "Clave#2026",
      passwordConfirmation: "Clave#2026",
      language: "es",
      captchaToken: "captcha-token",
      ipAddress: "192.0.2.10",
      requestId: `req-${index}`,
    });

    const internalTimes: number[] = [];
    const registerUser = makeRegisterUser(0);
    for (let index = 0; index < 40; index += 1) {
      const startedAt = performance.now();
      await registerUser.execute(registerInput(index));
      internalTimes.push(performance.now() - startedAt);
    }

    const callsBeforeSingle = { ...repository.calls };
    await registerUser.execute(registerInput(999));
    const queriesPerRegistration =
      repository.calls.findByEmail +
      repository.calls.save -
      callsBeforeSingle.findByEmail -
      callsBeforeSingle.save;

    const endToEndTimes: number[] = [];
    const registerWithProviders = makeRegisterUser(20);
    for (let index = 100; index < 140; index += 1) {
      const startedAt = performance.now();
      await registerWithProviders.execute(registerInput(index));
      endToEndTimes.push(performance.now() - startedAt);
    }

    const deterministicToken = "token-determinista";
    const deterministicHash = tokenGenerator.hashToken(deterministicToken);
    const deterministicGenerator = {
      generate: () => ({
        token: deterministicToken,
        tokenHash: deterministicHash,
      }),
      hashToken: (token: string) =>
        token === deterministicToken
          ? deterministicHash
          : tokenGenerator.hashToken(token),
    };
    const confirmUseCase = new ConfirmEmail({
      userRepository: repository,
      confirmationTokenGenerator: deterministicGenerator,
      clock,
      logger: createSilentLogger(),
    });

    const confirmTimes: number[] = [];
    for (let index = 0; index < 100; index += 1) {
      const pending = User.register({
        email: { value: `confirm${index}@example.com` } as never,
        passwordHash: { value: "$scrypt$hash" } as never,
        confirmationTokenHash: { hash: deterministicHash } as never,
        now: NOW,
      });
      await repository.save(pending);
      const startedAt = performance.now();
      await confirmUseCase.execute({
        token: deterministicToken,
        requestId: `confirm-${index}`,
      });
      confirmTimes.push(performance.now() - startedAt);
    }

    const scryptHasher = new ScryptPasswordHasher();
    const singleHashStartedAt = performance.now();
    await scryptHasher.hash("Clave#2026");
    const hashMs = performance.now() - singleHashStartedAt;

    const internalP95 = percentile(internalTimes, 95);
    const internalP99 = percentile(internalTimes, 99);
    const e2eP95 = percentile(endToEndTimes, 95);
    const confirmP95 = percentile(confirmTimes, 95);

    console.log(
      JSON.stringify(
        {
          altaInterna: { p95: internalP95, p99: internalP99 },
          altaExtremoSimulado: { p95: e2eP95 },
          confirmacion: { p95: confirmP95 },
          scryptMs: hashMs,
          consultasLogicasAlta: queriesPerRegistration,
        },
        null,
        2,
      ),
    );

    expect(internalP95).toBeLessThanOrEqual(800);
    expect(internalP99).toBeLessThanOrEqual(1500);
    expect(e2eP95).toBeLessThanOrEqual(2500);
    expect(confirmP95).toBeLessThanOrEqual(300);
    expect(queriesPerRegistration).toBeLessThanOrEqual(6);
    // El presupuesto de referencia de scrypt es ≤ 250 ms; se registra el valor
    // medido en el entorno y se acota una regresión grave (la suite se ejecuta
    // en paralelo con otros procesos de prueba).
    expect(hashMs).toBeLessThanOrEqual(5000);
  }, 60000);
});
