export interface GeneratedSessionToken {
  token: string;
  tokenHash: string;
}

export interface SessionTokenGenerator {
  generate(): GeneratedSessionToken;
  hashToken(token: string): string;
}
