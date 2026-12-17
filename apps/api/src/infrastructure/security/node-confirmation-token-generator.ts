import { createHash, randomBytes } from "node:crypto";

import type {
  ConfirmationTokenGenerator,
  GeneratedConfirmationToken,
} from "../../application/ports/confirmation-token-generator.js";

const TOKEN_BYTES = 32;

/** Token aleatorio base64url (43 caracteres) y su hash SHA-256 hexadecimal. */
export class NodeConfirmationTokenGenerator implements ConfirmationTokenGenerator {
  generate(): GeneratedConfirmationToken {
    const token = randomBytes(TOKEN_BYTES).toString("base64url");
    return { token, tokenHash: this.hashToken(token) };
  }

  hashToken(token: string): string {
    return createHash("sha256").update(token, "utf8").digest("hex");
  }
}
