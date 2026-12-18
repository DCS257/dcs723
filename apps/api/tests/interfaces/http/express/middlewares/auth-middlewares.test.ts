import express, { type Request, type Response } from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import { CSRF_HEADER_NAME } from "@dcs723/contracts/registration-validation";

import { User } from "../../../../../src/domain/aggregates/user.js";
import type { SessionRepository } from "../../../../../src/domain/ports/session-repository.js";
import type { UserRepository } from "../../../../../src/domain/ports/user-repository.js";
import { createRequestLogger } from "../../../../../src/interfaces/http/express/middlewares/request-logger.js";
import {
  createRequireCsrf,
  createRequireSession,
} from "../../../../../src/interfaces/http/express/middlewares/auth-middlewares.js";
import { createErrorHandler } from "../../../../../src/interfaces/http/express/middlewares/error-handler.js";
import { notFound } from "../../../../../src/interfaces/http/express/middlewares/not-found.js";
import { createCapturingLogger } from "../../../../doubles/capturing-logger.js";
import {
  CSRF_TOKEN,
  SESSION_TOKEN,
  authenticatedSession,
  createInMemorySessionRepository,
  tokenHashFor,
} from "../../../../doubles/auth-fakes.js";

const NOW = new Date("2026-12-18T10:00:00.000Z");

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

const createMiddlewareApp = (options: {
  status?: "pending" | "active" | null;
  sessions?: ReturnType<typeof createInMemorySessionRepository>;
  withSessionMiddleware?: boolean;
}) => {
  const captured = createCapturingLogger();
  const sessionRepository =
    options.sessions ??
    createInMemorySessionRepository([
      authenticatedSession("user-1", SESSION_TOKEN, CSRF_TOKEN, NOW),
    ]);
  const userRepository = {
    findById: vi.fn(async (id: string) =>
      options.status === null ? null : userWithStatus(id, options.status ?? "active"),
    ),
    findByEmail: vi.fn(),
    findByConfirmationTokenHash: vi.fn(),
    save: vi.fn(),
    deletePendingById: vi.fn(),
    confirmById: vi.fn(),
  };
  const deps = {
    sessionRepository: sessionRepository as unknown as SessionRepository,
    userRepository: userRepository as unknown as UserRepository,
    sessionTokenGenerator: {
      hashToken: (token: string) => tokenHashFor(token),
    },
    cookieOptions: { secure: true },
  };
  const app = express();
  app.use(createRequestLogger(captured.logger));
  if (options.withSessionMiddleware !== false) {
    app.use(createRequireSession(deps));
  }
  app.use(createRequireCsrf(deps));
  const handler = (req: Request, res: Response): void => {
    res.json({ auth: req.auth });
  };
  app.get("/protected", handler);
  app.post("/protected", handler);
  app.put("/protected", handler);
  app.patch("/protected", handler);
  app.delete("/protected", handler);
  app.use(notFound);
  app.use(createErrorHandler(captured.logger));
  return { app, captured };
};

describe("requireSession (TASK-012)", () => {
  it("rechaza sin cookie, con cookie inválida o con sesión borrada", async () => {
    const { app } = createMiddlewareApp({});

    const missing = await request(app).get("/protected");
    expect(missing.status).toBe(401);
    expect(missing.body.error.code).toBe("UNAUTHENTICATED");

    const unknown = await request(app)
      .get("/protected")
      .set("Cookie", `dcs_session=${"Z".repeat(43)}`);
    expect(unknown.status).toBe(401);
  });

  it("rechaza una sesión de cuenta pending o inexistente", async () => {
    for (const status of ["pending", null] as const) {
      const { app } = createMiddlewareApp({ status });
      const response = await request(app)
        .get("/protected")
        .set("Cookie", `dcs_session=${SESSION_TOKEN}`);
      expect(response.status).toBe(401);
    }
  });

  it("acepta una sesión válida de cuenta activo y expone solo userId y sessionId", async () => {
    const { app } = createMiddlewareApp({ status: "active" });

    const response = await request(app)
      .get("/protected")
      .set("Cookie", `dcs_session=${SESSION_TOKEN}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      auth: { userId: "user-1", sessionId: "session-id-1" },
    });
    expect(JSON.stringify(response.body)).not.toContain(SESSION_TOKEN);
    expect(JSON.stringify(response.body)).not.toContain(CSRF_TOKEN);
  });
});

describe("requireCsrf (TASK-012)", () => {
  it("rechaza POST/PUT/PATCH/DELETE sin token o con token incorrecto con 403 CSRF_INVALID", async () => {
    for (const method of ["post", "put", "patch", "delete"] as const) {
      const { app, captured } = createMiddlewareApp({
        status: "active",
      });

      const send = (csrf?: string) => {
        const agent = request(app);
        const base =
          method === "post"
            ? agent.post("/protected")
            : method === "put"
              ? agent.put("/protected")
              : method === "patch"
                ? agent.patch("/protected")
                : agent.delete("/protected");
        const withCookie = base.set(
          "Cookie",
          `dcs_session=${SESSION_TOKEN}`,
        );
        return csrf === undefined
          ? withCookie
          : withCookie.set(CSRF_HEADER_NAME, csrf);
      };

      const missing = await send();
      expect(missing.status, method).toBe(403);
      expect(missing.body.error.code).toBe("CSRF_INVALID");

      const wrong = await send("incorrecto");
      expect(wrong.status, method).toBe(403);

      expect(captured.entries).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            level: "warn",
            message: "auth_csrf_rejected",
          }),
        ]),
      );
    }
  });

  it("permite la operación con X-CSRF-Token válido", async () => {
    const { app } = createMiddlewareApp({ status: "active" });

    const response = await request(app)
      .post("/protected")
      .set("Cookie", `dcs_session=${SESSION_TOKEN}`)
      .set(CSRF_HEADER_NAME, CSRF_TOKEN);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      auth: { userId: "user-1", sessionId: "session-id-1" },
    });
  });

  it("GET no exige CSRF", async () => {
    const { app } = createMiddlewareApp({ status: "active" });

    const response = await request(app)
      .get("/protected")
      .set("Cookie", `dcs_session=${SESSION_TOKEN}`);

    expect(response.status).toBe(200);
  });
});
