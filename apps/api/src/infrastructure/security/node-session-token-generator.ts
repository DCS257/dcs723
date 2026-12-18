import { createHash, randomBytes } from "node:crypto";

import type {
  GeneratedSessionToken,
  SessionTokenGenerator,
} from "../../application/ports/session-token-generator.js";

const TOKEN_BYTES = 32;

/** Token de sesión opaco (43 caracteres base64url) y su hash SHA-256. */
export class NodeSessionTokenGenerator implements SessionTokenGenerator {
  generate(): GeneratedSessionToken {
    const token = randomBytes(TOKEN_BYTES).toString("base64url");
    return { token, tokenHash: this.hashToken(token) };
  }

  hashToken(token: string): string {
    return createHash("sha256").update(token, "utf8").digest("hex");
  }
}
