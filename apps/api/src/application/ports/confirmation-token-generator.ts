export interface GeneratedConfirmationToken {
  token: string;
  tokenHash: string;
}

export interface ConfirmationTokenGenerator {
  generate(): GeneratedConfirmationToken;
  hashToken(token: string): string;
}
