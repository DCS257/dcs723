import { createHash } from "node:crypto";

import { Session } from "../../src/domain/aggregates/session.js";
import type { SessionRepository } from "../../src/domain/ports/session-repository.js";

export const CSRF_TOKEN = "C".repeat(43);
export const SESSION_TOKEN = "S".repeat(43);

export const tokenHashFor = (token: string): string =>
  createHash("sha256").update(token, "utf8").digest("hex");

export const validCsrfToken = (seed = "C"): string => seed.repeat(43);

export const anonymousSession = (
  token: string = SESSION_TOKEN,
  csrfToken: string = CSRF_TOKEN,
  now: Date = new Date("2026-12-18T10:00:00.000Z"),
): Session =>
  Session.createAnonymous({
    tokenHash: tokenHashFor(token),
    csrfToken,
    now,
  });

export const authenticatedSession = (
  userId: string,
  token: string = SESSION_TOKEN,
  csrfToken: string = CSRF_TOKEN,
  now: Date = new Date("2026-12-18T10:00:00.000Z"),
): Session =>
  Session.createAuthenticated({
    tokenHash: tokenHashFor(token),
    csrfToken,
    userId,
    now,
  });

export interface InMemorySessionRepository extends SessionRepository {
  readonly sessions: Map<string, Session>;
}

export const createInMemorySessionRepository = (
  initial: Session[] = [],
): InMemorySessionRepository => {
  const sessions = new Map<string, Session>();
  let sequence = 0;

  const assignId = (session: Session): Session => {
    if (session.id !== null) {
      return session;
    }
    sequence += 1;
    return Session.reconstitute({
      ...session.toSnapshot(),
      id: `session-id-${sequence}`,
    });
  };

  for (const session of initial) {
    const stored = assignId(session);
    sessions.set(stored.tokenHash, stored);
  }

  return {
    sessions,
    async create(session) {
      const stored = assignId(session);
      sessions.set(stored.tokenHash, stored);
      return stored;
    },
    async findByTokenHash(tokenHash) {
      return sessions.get(tokenHash) ?? null;
    },
    async deleteByTokenHash(tokenHash) {
      return sessions.delete(tokenHash);
    },
    async deleteById(id) {
      for (const [tokenHash, session] of sessions) {
        if (session.id === id) {
          sessions.delete(tokenHash);
          return true;
        }
      }
      return false;
    },
    async regenerate(previousTokenHash, authenticated) {
      sessions.delete(previousTokenHash);
      const stored = assignId(authenticated);
      sessions.set(stored.tokenHash, stored);
      return stored;
    },
    async deleteAnonymousOlderThan(cutoff) {
      let removed = 0;
      for (const [tokenHash, session] of sessions) {
        if (
          session.isAnonymous &&
          session.createdAt.getTime() < cutoff.getTime()
        ) {
          sessions.delete(tokenHash);
          removed += 1;
        }
      }
      return removed;
    },
  };
};
