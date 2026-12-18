import type { CaptchaVerifier } from "../ports/captcha-verifier.js";
import type { Clock } from "../ports/clock.js";
import type { ConfirmationTokenGenerator } from "../ports/confirmation-token-generator.js";
import type { EmailSender } from "../ports/email-sender.js";
import type { Logger } from "../ports/logger.js";
import type { PasswordHasher } from "../ports/password-hasher.js";
import {
  CaptchaProviderUnavailableError,
  CaptchaVerificationFailedError,
  EmailDeliveryFailedError,
} from "../errors/registration-errors.js";
import { User } from "../../domain/aggregates/user.js";
import { EmailAlreadyRegisteredError } from "../../domain/errors/registration-errors.js";
import { ConfirmationToken } from "../../domain/value-objects/confirmation-token.js";
import { Email } from "../../domain/value-objects/email.js";
import { Language } from "../../domain/value-objects/language.js";
import { PasswordHash } from "../../domain/value-objects/password-hash.js";
import { PasswordPolicy } from "../../domain/value-objects/password-policy.js";
import type { UserRepository } from "../../domain/ports/user-repository.js";

export interface RegisterUserInput {
  email: unknown;
  password: unknown;
  passwordConfirmation: unknown;
  language: unknown;
  captchaToken: unknown;
  ipAddress: string;
  requestId: string;
}

export interface RegisterUserOutput {
  status: "pending";
}

export interface RegisterUserDependencies {
  userRepository: UserRepository;
  passwordHasher: PasswordHasher;
  captchaVerifier: CaptchaVerifier;
  emailSender: EmailSender;
  confirmationTokenGenerator: ConfirmationTokenGenerator;
  clock: Clock;
  logger: Logger;
  appPublicUrl: string;
}

export const buildConfirmationUrl = (
  appPublicUrl: string,
  token: string,
): string => {
  const base = appPublicUrl.replace(/\/+$/, "");
  return `${base}/confirm-email?token=${encodeURIComponent(token)}`;
};

export class RegisterUser {
  private readonly deps: RegisterUserDependencies;

  constructor(deps: RegisterUserDependencies) {
    this.deps = deps;
  }

  async execute(input: RegisterUserInput): Promise<RegisterUserOutput> {
    const {
      userRepository,
      passwordHasher,
      captchaVerifier,
      emailSender,
      confirmationTokenGenerator,
      clock,
      logger,
    } = this.deps;
    const requestId = input.requestId;

    const language = Language.from(input.language);
    const email = Email.from(input.email);
    PasswordPolicy.assertValid(input.password);
    PasswordPolicy.assertConfirmationMatches(
      input.password,
      input.passwordConfirmation,
    );

    if (typeof input.captchaToken !== "string" || input.captchaToken.length === 0) {
      logger.warn("registration_rejected", {
        requestId,
        reason: "captcha_missing",
      });
      throw new CaptchaVerificationFailedError();
    }

    let captchaResult;
    try {
      captchaResult = await captchaVerifier.verify({
        token: input.captchaToken,
        remoteIp: input.ipAddress,
      });
    } catch (error) {
      if (error instanceof CaptchaProviderUnavailableError) {
        logger.error("registration_captcha_unavailable", { requestId });
        throw error;
      }
      throw error;
    }

    if (!captchaResult.isValid) {
      logger.warn("registration_rejected", {
        requestId,
        reason: "captcha_invalid",
      });
      throw new CaptchaVerificationFailedError();
    }

    const existing = await userRepository.findByEmail(email.value);
    if (existing !== null) {
      logger.warn("registration_rejected", {
        requestId,
        reason: "email_unavailable",
      });
      throw new EmailAlreadyRegisteredError();
    }

    const passwordHash = await passwordHasher.hash(input.password);
    const generatedToken = confirmationTokenGenerator.generate();
    const now = clock.now();

    const user = User.register({
      email,
      passwordHash: PasswordHash.fromStored(passwordHash),
      confirmationTokenHash: ConfirmationToken.fromHash(
        generatedToken.tokenHash,
      ),
      now,
    });

    let savedUser: User;
    try {
      savedUser = await userRepository.save(user);
    } catch (error) {
      if (error instanceof EmailAlreadyRegisteredError) {
        logger.warn("registration_rejected", {
          requestId,
          reason: "email_unavailable",
        });
      }
      throw error;
    }

    const confirmationUrl = buildConfirmationUrl(
      this.deps.appPublicUrl,
      generatedToken.token,
    );

    try {
      await emailSender.sendConfirmationEmail({
        to: email.value,
        confirmationUrl,
        language: language.value,
      });
    } catch (error) {
      const errorName = error instanceof Error ? error.name : "UnknownError";
      if (savedUser.id !== null) {
        try {
          await userRepository.deletePendingById(savedUser.id);
        } catch (compensationError) {
          logger.error("registration_compensation_failed", {
            requestId,
            id: savedUser.id,
            errorName:
              compensationError instanceof Error
                ? compensationError.name
                : "UnknownError",
          });
        }
      }
      logger.error("registration_email_failed", {
        requestId,
        id: savedUser.id,
        errorName,
      });
      throw new EmailDeliveryFailedError();
    }

    logger.info("registration_created", {
      requestId,
      id: savedUser.id,
    });

    return { status: "pending" };
  }
}
