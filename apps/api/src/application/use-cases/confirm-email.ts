import type { Clock } from "../ports/clock.js";
import type { ConfirmationTokenGenerator } from "../ports/confirmation-token-generator.js";
import type { Logger } from "../ports/logger.js";
import {
  ConfirmationTokenAlreadyUsedError,
  ConfirmationTokenInvalidError,
} from "../../domain/errors/registration-errors.js";
import type { UserRepository } from "../../domain/ports/user-repository.js";

export interface ConfirmEmailInput {
  token: unknown;
  requestId: string;
}

export interface ConfirmEmailOutput {
  status: "active";
}

export interface ConfirmEmailDependencies {
  userRepository: UserRepository;
  confirmationTokenGenerator: ConfirmationTokenGenerator;
  clock: Clock;
  logger: Logger;
}

export class ConfirmEmail {
  private readonly deps: ConfirmEmailDependencies;

  constructor(deps: ConfirmEmailDependencies) {
    this.deps = deps;
  }

  async execute(input: ConfirmEmailInput): Promise<ConfirmEmailOutput> {
    const { userRepository, confirmationTokenGenerator, clock, logger } =
      this.deps;
    const requestId = input.requestId;

    if (typeof input.token !== "string" || input.token.length === 0) {
      logger.warn("registration_rejected", {
        requestId,
        reason: "confirmation_token_invalid",
      });
      throw new ConfirmationTokenInvalidError();
    }

    const tokenHash = confirmationTokenGenerator.hashToken(input.token);
    const user = await userRepository.findByConfirmationTokenHash(tokenHash);

    if (user === null) {
      logger.warn("registration_rejected", {
        requestId,
        reason: "confirmation_token_invalid",
      });
      throw new ConfirmationTokenInvalidError();
    }

    if (
      user.status === "active" ||
      user.confirmationTokenUsedAt !== null ||
      user.id === null
    ) {
      logger.warn("confirmation_token_reused", {
        requestId,
        id: user.id,
      });
      throw new ConfirmationTokenAlreadyUsedError();
    }

    const now = clock.now();
    const isActivated = await userRepository.confirmById(user.id, now);

    if (!isActivated) {
      logger.warn("confirmation_token_reused", {
        requestId,
        id: user.id,
      });
      throw new ConfirmationTokenAlreadyUsedError();
    }

    logger.info("email_confirmed", {
      requestId,
      id: user.id,
    });

    return { status: "active" };
  }
}
