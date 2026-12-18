export interface CaptchaVerificationInput {
  token: string;
  remoteIp?: string;
}

export type CaptchaVerificationResult =
  | { isValid: true }
  | { isValid: false; errorCodes: string[] };

export interface CaptchaVerifier {
  verify(input: CaptchaVerificationInput): Promise<CaptchaVerificationResult>;
}
