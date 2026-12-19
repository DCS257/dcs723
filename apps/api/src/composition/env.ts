import { z } from "zod";

import { SESSION_COOKIE_NAME } from "@dcs723/contracts/registration-validation";

import { projectSlug } from "./project.js";

/**
 * Configuración del backend validada al arranque con Zod.
 * Falla rápido si falta una variable obligatoria o tiene un formato inválido
 * (constitución §9).
 */

/**
 * Lee un booleano de entorno de forma estricta.
 * No se usa z.coerce.boolean() porque convertiría la cadena "false" en true.
 */
const booleanFromEnv = (defaultValue: "true" | "false") =>
  z
    .enum(["true", "false", "1", "0"])
    .default(defaultValue)
    .transform((value) => value === "true" || value === "1");

const emptyStringToUndefined = (value: unknown): unknown =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optionalNonEmptyString = z.preprocess(
  emptyStringToUndefined,
  z.string().min(1).optional(),
);

const postgresUrlSchema = z
  .string()
  .url()
  .refine((value) => /^postgres(ql)?:\/\//.test(value), {
    message: "debe ser una URL de PostgreSQL",
  });

const optionalPostgresUrl = z.preprocess(
  emptyStringToUndefined,
  postgresUrlSchema.optional(),
);

const httpUrlSchema = z
  .string()
  .url()
  .refine((value) => /^https?:\/\//.test(value), {
    message: "debe ser una URL HTTP(S)",
  });

const smtpSecureSchema = z
  .enum(["true", "false", "starttls", "implicit"])
  .default("false");

const trustProxySchema = z.string().default("false");

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "staging", "production"])
      .default("development"),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    POSTGRES_IP: optionalNonEmptyString,
    POSTGRES_PORT: z.coerce.number().int().min(1).max(65535).default(5432),
    POSTGRES_USER: optionalNonEmptyString,
    POSTGRES_PASSWORD: optionalNonEmptyString,
    POSTGRES_DB: optionalNonEmptyString,
    DATABASE_URL: optionalPostgresUrl,
    CORS_ORIGIN: z.string().min(1).default("http://localhost:5173"),

    SESSION_COOKIE_NAME: z
      .string()
      .min(1)
      .default(SESSION_COOKIE_NAME),
    COOKIE_SECURE: booleanFromEnv("true"),

    RECAPTCHA_SECRET_KEY: optionalNonEmptyString,
    RECAPTCHA_VERIFY_URL: httpUrlSchema.default(
      "https://www.google.com/recaptcha/api/siteverify",
    ),
    RECAPTCHA_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
    VITE_RECAPTCHA_SITE_KEY: optionalNonEmptyString,

    SMTP_HOST: optionalNonEmptyString,
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
    SMTP_SECURE: smtpSecureSchema,
    SMTP_USER: optionalNonEmptyString,
    SMTP_PASSWORD: optionalNonEmptyString,
    MAIL_FROM: optionalNonEmptyString,
    MAIL_TIMEOUT_MS: z.coerce.number().int().positive().default(10000),
    APP_PUBLIC_URL: z.preprocess(emptyStringToUndefined, httpUrlSchema.optional()),
    TRUST_PROXY: trustProxySchema,

    LOG_LEVEL: z
      .enum([
        "error",
        "warn",
        "info",
        "http",
        "verbose",
        "debug",
        "silly",
        "silent",
      ])
      .default("info"),
    LOG_SERVICE_NAME: z.string().min(1).default(projectSlug),
    LOG_DIR: z.string().min(1).default("logs"),
    LOG_TO_FILE: booleanFromEnv("true"),
    LOG_FILE_RETENTION_DAYS: z.coerce.number().int().positive().default(30),
    LOG_FILE_COMPRESS: booleanFromEnv("false"),
    LOG_FILE_UTC: booleanFromEnv("true"),

    GRAYLOG_ENABLED: booleanFromEnv("false"),
    GRAYLOG_HOST: z.string().min(1).default("localhost"),
    GRAYLOG_PORT: z.coerce.number().int().min(1).max(65535).default(12201),
    GRAYLOG_PROTOCOL: z.enum(["http", "https"]).default("http"),
    GRAYLOG_PATH: z.string().startsWith("/").default("/gelf"),
    GRAYLOG_TIMEOUT_MS: z.coerce.number().int().positive().default(3000),
  })
  .superRefine((data, ctx) => {
    if (data.POSTGRES_IP !== undefined) {
      for (const field of [
        "POSTGRES_USER",
        "POSTGRES_PASSWORD",
        "POSTGRES_DB",
      ] as const) {
        if (data[field] === undefined) {
          ctx.addIssue({
            code: "custom",
            path: [field],
            message: `${field} es obligatoria cuando POSTGRES_IP está definida`,
          });
        }
      }
    } else if (data.DATABASE_URL === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["DATABASE_URL"],
        message: "DATABASE_URL es obligatoria si POSTGRES_IP no está definida",
      });
    }

    if (data.NODE_ENV !== "test") {
      const required = [
        "RECAPTCHA_SECRET_KEY",
        "VITE_RECAPTCHA_SITE_KEY",
        "SMTP_HOST",
        "SMTP_USER",
        "SMTP_PASSWORD",
        "MAIL_FROM",
        "APP_PUBLIC_URL",
      ] as const;
      for (const field of required) {
        if (data[field] === undefined) {
          ctx.addIssue({
            code: "custom",
            path: [field],
            message: `${field} es obligatoria fuera de test`,
          });
        }
      }
    }

    if (data.NODE_ENV === "staging" || data.NODE_ENV === "production") {
      if (data.CORS_ORIGIN === "*") {
        ctx.addIssue({
          code: "custom",
          path: ["CORS_ORIGIN"],
          message: "CORS_ORIGIN no puede ser * fuera de local",
        });
      }
      if (data.SMTP_SECURE === "false") {
        ctx.addIssue({
          code: "custom",
          path: ["SMTP_SECURE"],
          message: "SMTP_SECURE debe habilitar TLS fuera de local",
        });
      }
      if (data.COOKIE_SECURE !== true) {
        ctx.addIssue({
          code: "custom",
          path: ["COOKIE_SECURE"],
          message:
            "COOKIE_SECURE debe ser true fuera de local/test (la cookie de sesión exige Secure)",
        });
      }
    }

    const trustProxy = data.TRUST_PROXY.trim().toLowerCase();
    if (trustProxy === "true" || trustProxy === "*") {
      ctx.addIssue({
        code: "custom",
        path: ["TRUST_PROXY"],
        message:
          "TRUST_PROXY no puede confiar en todos los proxies; indica false, un número de saltos o proxies concretos",
      });
    }
  });

export type Env = {
  nodeEnv: z.infer<typeof envSchema>["NODE_ENV"];
  port: number;
  databaseUrl: string;
  corsOrigin: string;
  sessionCookieName: string;
  cookieSecure: boolean;
  recaptchaSecretKey: string | undefined;
  recaptchaVerifyUrl: string;
  recaptchaTimeoutMs: number;
  recaptchaSiteKey: string | undefined;
  smtpHost: string | undefined;
  smtpPort: number;
  smtpSecure: z.infer<typeof envSchema>["SMTP_SECURE"];
  smtpUser: string | undefined;
  smtpPassword: string | undefined;
  mailFrom: string | undefined;
  mailTimeoutMs: number;
  appPublicUrl: string | undefined;
  trustProxy: boolean | number | string;
  logLevel: z.infer<typeof envSchema>["LOG_LEVEL"];
  logServiceName: string;
  logDir: string;
  logToFile: boolean;
  logFileRetentionDays: number;
  logFileCompress: boolean;
  logFileUtc: boolean;
  graylogEnabled: boolean;
  graylogHost: string;
  graylogPort: number;
  graylogProtocol: "http" | "https";
  graylogPath: string;
  graylogTimeoutMs: number;
};

const buildDatabaseUrl = (data: z.infer<typeof envSchema>): string => {
  if (data.POSTGRES_IP !== undefined) {
    const user = encodeURIComponent(data.POSTGRES_USER ?? "");
    const password = encodeURIComponent(data.POSTGRES_PASSWORD ?? "");
    return `postgresql://${user}:${password}@${data.POSTGRES_IP}:${data.POSTGRES_PORT}/${data.POSTGRES_DB ?? ""}`;
  }
  return data.DATABASE_URL ?? "";
};

const parseTrustProxy = (
  value: string,
): boolean | number | string => {
  const trimmed = value.trim();
  const lowered = trimmed.toLowerCase();
  if (lowered === "" || lowered === "false") {
    return false;
  }
  if (/^\d+$/.test(trimmed)) {
    return Number(trimmed);
  }
  return trimmed;
};

/**
 * Valida y normaliza las variables de entorno.
 * Se exporta para poder probar el esquema sin depender del entorno global.
 */
export const parseEnv = (source: NodeJS.ProcessEnv = process.env): Env => {
  const parsed = envSchema.safeParse(source);

  if (!parsed.success) {
    throw new Error(`Configuración inválida:\n${z.prettifyError(parsed.error)}`);
  }

  const data = parsed.data;

  return {
    nodeEnv: data.NODE_ENV,
    port: data.API_PORT,
    databaseUrl: buildDatabaseUrl(data),
    corsOrigin: data.CORS_ORIGIN,
    sessionCookieName: data.SESSION_COOKIE_NAME,
    cookieSecure: data.COOKIE_SECURE,
    recaptchaSecretKey: data.RECAPTCHA_SECRET_KEY,
    recaptchaVerifyUrl: data.RECAPTCHA_VERIFY_URL,
    recaptchaTimeoutMs: data.RECAPTCHA_TIMEOUT_MS,
    recaptchaSiteKey: data.VITE_RECAPTCHA_SITE_KEY,
    smtpHost: data.SMTP_HOST,
    smtpPort: data.SMTP_PORT,
    smtpSecure: data.SMTP_SECURE,
    smtpUser: data.SMTP_USER,
    smtpPassword: data.SMTP_PASSWORD,
    mailFrom: data.MAIL_FROM,
    mailTimeoutMs: data.MAIL_TIMEOUT_MS,
    appPublicUrl:
      data.APP_PUBLIC_URL === undefined
        ? undefined
        : data.APP_PUBLIC_URL.replace(/\/+$/, ""),
    trustProxy: parseTrustProxy(data.TRUST_PROXY),
    logLevel: data.LOG_LEVEL,
    logServiceName: data.LOG_SERVICE_NAME,
    logDir: data.LOG_DIR,
    logToFile: data.LOG_TO_FILE,
    logFileRetentionDays: data.LOG_FILE_RETENTION_DAYS,
    logFileCompress: data.LOG_FILE_COMPRESS,
    logFileUtc: data.LOG_FILE_UTC,
    graylogEnabled: data.GRAYLOG_ENABLED,
    graylogHost: data.GRAYLOG_HOST,
    graylogPort: data.GRAYLOG_PORT,
    graylogProtocol: data.GRAYLOG_PROTOCOL,
    graylogPath: data.GRAYLOG_PATH,
    graylogTimeoutMs: data.GRAYLOG_TIMEOUT_MS,
  };
};

export const env = parseEnv();
