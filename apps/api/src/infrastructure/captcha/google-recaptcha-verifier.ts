import type {
  CaptchaVerificationInput,
  CaptchaVerificationResult,
  CaptchaVerifier,
} from "../../application/ports/captcha-verifier.js";
import { CaptchaProviderUnavailableError } from "../../application/errors/registration-errors.js";
import type { Logger } from "../../application/ports/logger.js";

export interface GoogleRecaptchaVerifierOptions {
  secretKey: string;
  verifyUrl: string;
  timeoutMs: number;
  logger?: Logger;
  fetchImpl?: typeof fetch;
}

interface SiteVerifyResponse {
  success?: boolean;
  "error-codes"?: string[];
}

/** Verifica tokens contra Google reCAPTCHA `siteverify` (ADR-0007), fail-closed. */
export class GoogleRecaptchaVerifier implements CaptchaVerifier {
  private readonly options: GoogleRecaptchaVerifierOptions;

  constructor(options: GoogleRecaptchaVerifierOptions) {
    this.options = options;
  }

  async verify(
    input: CaptchaVerificationInput,
  ): Promise<CaptchaVerificationResult> {
    if (input.token.length === 0) {
      return { isValid: false, errorCodes: ["missing-input-response"] };
    }

    const { secretKey, verifyUrl, timeoutMs, logger } = this.options;
    if (secretKey.length === 0) {
      throw new CaptchaProviderUnavailableError();
    }

    const fetchImpl = this.options.fetchImpl ?? fetch;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    timer.unref?.();

    const form = new URLSearchParams({
      secret: secretKey,
      response: input.token,
    });
    if (input.remoteIp !== undefined && input.remoteIp.length > 0) {
      form.set("remoteip", input.remoteIp);
    }

    try {
      const response = await fetchImpl(verifyUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: form.toString(),
        signal: controller.signal,
      });

      if (!response.ok) {
        logger?.warn("captcha_provider_unavailable", {
          statusCode: response.status,
        });
        throw new CaptchaProviderUnavailableError();
      }

      const data = (await response.json()) as SiteVerifyResponse;
      if (data.success === true) {
        return { isValid: true };
      }

      const errorCodes = Array.isArray(data["error-codes"])
        ? data["error-codes"].filter(
            (code): code is string => typeof code === "string",
          )
        : [];
      logger?.warn("captcha_rejected", { errorCodes });
      return { isValid: false, errorCodes };
    } catch (error) {
      if (error instanceof CaptchaProviderUnavailableError) {
        throw error;
      }
      logger?.error("captcha_provider_unavailable", {
        reason: error instanceof Error ? error.name : "UnknownError",
      });
      throw new CaptchaProviderUnavailableError();
    } finally {
      clearTimeout(timer);
    }
  }
}
