import { Pool } from "pg";

import { createApp } from "../app.js";
import type { Clock } from "../application/ports/clock.js";
import { ConfirmEmail } from "../application/use-cases/confirm-email.js";
import { RegisterUser } from "../application/use-cases/register-user.js";
import { GoogleRecaptchaVerifier } from "../infrastructure/captcha/google-recaptcha-verifier.js";
import { NodemailerEmailSender } from "../infrastructure/email/nodemailer-email-sender.js";
import {
  createWinstonLogger,
  toLoggerPort,
} from "../infrastructure/logging/logger.js";
import { PgRegistrationRateLimiter } from "../infrastructure/persistence/pg-registration-rate-limiter.js";
import { PgUserRepository } from "../infrastructure/persistence/pg-user-repository.js";
import { NodeConfirmationTokenGenerator } from "../infrastructure/security/node-confirmation-token-generator.js";
import { ScryptPasswordHasher } from "../infrastructure/security/scrypt-password-hasher.js";
import type { Env } from "./env.js";

const systemClock: Clock = {
  now: () => new Date(),
};

/**
 * Composition root: el único lugar que conoce todas las capas.
 * Construye las dependencias concretas y las entrega a la aplicación.
 */
export const createContainer = (config: Env) => {
  const logger = toLoggerPort(createWinstonLogger(config));
  const pool = new Pool({ connectionString: config.databaseUrl });

  const isProductionLike =
    config.nodeEnv === "staging" || config.nodeEnv === "production";
  const secure =
    config.smtpSecure === "true" || config.smtpSecure === "implicit";
  const requireTls =
    !secure && (config.smtpSecure === "starttls" || isProductionLike);

  const captchaVerifier = new GoogleRecaptchaVerifier({
    secretKey: config.recaptchaSecretKey ?? "",
    verifyUrl: config.recaptchaVerifyUrl,
    timeoutMs: config.recaptchaTimeoutMs,
    logger,
  });

  const emailSender = new NodemailerEmailSender({
    host: config.smtpHost ?? "",
    port: config.smtpPort,
    secure,
    requireTls,
    ...(config.smtpUser !== undefined
      ? { user: config.smtpUser }
      : {}),
    ...(config.smtpPassword !== undefined
      ? { password: config.smtpPassword }
      : {}),
    mailFrom: config.mailFrom ?? "no-reply@example.invalid",
    timeoutMs: config.mailTimeoutMs,
    logger,
  });

  const userRepository = new PgUserRepository(pool);
  const rateLimiter = new PgRegistrationRateLimiter({
    pool,
    clock: systemClock,
  });
  const confirmationTokenGenerator = new NodeConfirmationTokenGenerator();
  const passwordHasher = new ScryptPasswordHasher();

  const registerUser = new RegisterUser({
    userRepository,
    passwordHasher,
    captchaVerifier,
    emailSender,
    confirmationTokenGenerator,
    clock: systemClock,
    logger,
    appPublicUrl: config.appPublicUrl ?? "http://localhost:5173",
  });

  const confirmEmail = new ConfirmEmail({
    userRepository,
    confirmationTokenGenerator,
    clock: systemClock,
    logger,
  });

  const app = createApp({
    corsOrigin: config.corsOrigin,
    logger,
    nodeEnv: config.nodeEnv,
    trustProxy: config.trustProxy,
    registrations: {
      registerUser,
      confirmEmail,
      rateLimiter,
    },
  });

  return { app, logger };
};
