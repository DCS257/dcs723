import { randomBytes } from "node:crypto";

import type { CsrfTokenGenerator } from "../../application/ports/csrf-token-generator.js";

const TOKEN_BYTES = 32;

/** Token CSRF de sincronización: 32 bytes aleatorios en base64url. */
export class NodeCsrfTokenGenerator implements CsrfTokenGenerator {
  generate(): string {
    return randomBytes(TOKEN_BYTES).toString("base64url");
  }
}
