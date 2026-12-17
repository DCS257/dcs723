import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";

import {
  isValidEmail,
  isValidLanguage,
  isValidPassword,
  type RegistrationLanguage,
} from "@dcs723/contracts/registration-validation";

import { PublicLayout } from "../../../components/PublicLayout";
import { useI18n } from "../../../i18n/LanguageContext";
import type { MessageKey } from "../../../i18n/messages";
import {
  createRegistrationService,
  RegistrationRequestError,
  type RegistrationService,
} from "../../../services/registration-service";
import {
  translateRegistrationError,
  type RegistrationFieldName,
} from "../errors/translate-registration-error";
import { CaptchaWidget } from "../components/CaptchaWidget";
import type { RecaptchaRuntime } from "../captcha/recaptcha-runtime";

export interface RegisterPageProps {
  service?: RegistrationService;
  captchaRuntime?: RecaptchaRuntime;
  siteKey?: string;
}

type FocusTarget =
  | RegistrationFieldName
  | "general"
  | "success";

const FIELD_ORDER: RegistrationFieldName[] = [
  "email",
  "password",
  "passwordConfirmation",
  "language",
  "captchaToken",
];

const FIELD_IDS: Record<RegistrationFieldName, string> = {
  email: "email",
  password: "password",
  passwordConfirmation: "password-confirmation",
  language: "language",
  captchaToken: "captcha",
};

const validateEmail = (email: string): MessageKey | null => {
  if (email.length === 0) {
    return "err-email-required";
  }
  return isValidEmail(email) ? null : "err-email-invalid";
};

const validatePassword = (password: string): MessageKey | null => {
  if (password.length === 0) {
    return "err-password-required";
  }
  return isValidPassword(password) ? null : "err-password-policy";
};

const validateConfirmation = (
  password: string,
  confirmation: string,
): MessageKey | null => {
  if (confirmation.length === 0) {
    return "err-password-confirm-required";
  }
  return password === confirmation ? null : "err-password-mismatch";
};

const validateLanguage = (language: string): MessageKey | null =>
  isValidLanguage(language) ? null : "err-language-invalid";

const validateCaptcha = (captchaToken: string | null): MessageKey | null =>
  captchaToken !== null && captchaToken.length > 0
    ? null
    : "reg-captcha-missing";

const validateAll = (values: {
  email: string;
  password: string;
  passwordConfirmation: string;
  language: string;
  captchaToken: string | null;
}): Partial<Record<RegistrationFieldName, MessageKey>> => {
  const errors: Partial<Record<RegistrationFieldName, MessageKey>> = {};
  const email = validateEmail(values.email);
  if (email !== null) {
    errors.email = email;
  }
  const password = validatePassword(values.password);
  if (password !== null) {
    errors.password = password;
  }
  const confirmation = validateConfirmation(
    values.password,
    values.passwordConfirmation,
  );
  if (confirmation !== null) {
    errors.passwordConfirmation = confirmation;
  }
  const language = validateLanguage(values.language);
  if (language !== null) {
    errors.language = language;
  }
  const captcha = validateCaptcha(values.captchaToken);
  if (captcha !== null) {
    errors.captchaToken = captcha;
  }
  return errors;
};

const ErrorText = ({ messageKey }: { messageKey: MessageKey }) => {
  const { t } = useI18n();
  return (
    <>
      <span className="err-icon" aria-hidden="true">
        !
      </span>
      <span>{t(messageKey)}</span>
    </>
  );
};

export const RegisterPage = ({
  service,
  captchaRuntime,
  siteKey,
}: RegisterPageProps) => {
  const { language, t } = useI18n();
  const registrationService = service ?? createRegistrationService();
  const resolvedSiteKey =
    siteKey ?? import.meta.env.VITE_RECAPTCHA_SITE_KEY ?? "";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [formLanguage, setFormLanguage] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaResetKey, setCaptchaResetKey] = useState(0);
  const [captchaUnavailable, setCaptchaUnavailable] = useState(false);
  const [isCaptchaAvailable, setIsCaptchaAvailable] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<RegistrationFieldName, MessageKey>>
  >({});
  const [generalError, setGeneralError] = useState<MessageKey | null>(null);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [focusRequest, setFocusRequest] = useState<{
    id: number;
    target: FocusTarget;
  } | null>(null);

  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const successHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const emailRef = useRef<HTMLInputElement | null>(null);
  const passwordRef = useRef<HTMLInputElement | null>(null);
  const confirmationRef = useRef<HTMLInputElement | null>(null);
  const languageRef = useRef<HTMLSelectElement | null>(null);
  const generalAlertRef = useRef<HTMLDivElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    document.title = t("page-title-register");
  }, [t]);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  useEffect(
    () => () => {
      abortControllerRef.current?.abort();
    },
    [],
  );

  const requestFocus = (target: FocusTarget): void => {
    setFocusRequest((previous) => ({
      id: (previous?.id ?? 0) + 1,
      target,
    }));
  };

  useEffect(() => {
    if (focusRequest === null) {
      return;
    }
    const target = focusRequest.target;
    if (target === "success") {
      successHeadingRef.current?.focus();
      return;
    }
    if (target === "general") {
      generalAlertRef.current?.focus();
      return;
    }
    if (target === "email") {
      emailRef.current?.focus();
      return;
    }
    if (target === "password") {
      passwordRef.current?.focus();
      return;
    }
    if (target === "passwordConfirmation") {
      confirmationRef.current?.focus();
      return;
    }
    if (target === "language") {
      languageRef.current?.focus();
      return;
    }
    document.getElementById("captcha")?.focus();
  }, [focusRequest]);

  const clearFieldError = (field: RegistrationFieldName): void => {
    setFieldErrors((previous) => {
      if (!(field in previous)) {
        return previous;
      }
      const next = { ...previous };
      delete next[field];
      return next;
    });
  };

  const setFieldError = (
    field: RegistrationFieldName,
    error: MessageKey | null,
  ): void => {
    setFieldErrors((previous) => {
      const next = { ...previous };
      if (error === null) {
        delete next[field];
      } else {
        next[field] = error;
      }
      return next;
    });
  };

  const focusFirstInvalid = (
    errors: Partial<Record<RegistrationFieldName, MessageKey>>,
  ): void => {
    const first = FIELD_ORDER.find((field) => errors[field] !== undefined);
    if (first !== undefined) {
      requestFocus(first);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (loading) {
      return;
    }

    const errors = validateAll({
      email,
      password,
      passwordConfirmation,
      language: formLanguage,
      captchaToken,
    });
    setFieldErrors(errors);
    setGeneralError(null);
    setCaptchaUnavailable(false);

    if (Object.keys(errors).length > 0) {
      focusFirstInvalid(errors);
      return;
    }

    setLoading(true);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      await registrationService.register(
        {
          email,
          password,
          passwordConfirmation,
          language: formLanguage as RegistrationLanguage,
          captchaToken: captchaToken ?? "",
        },
        { signal: controller.signal },
      );
      setLoading(false);
      setSuccess(true);
      requestFocus("success");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      setLoading(false);
      if (error instanceof RegistrationRequestError) {
        const translated = translateRegistrationError(error);
        setFieldErrors(translated.fieldErrors);
        setGeneralError(translated.generalError);
        if (translated.shouldResetCaptcha) {
          setCaptchaToken(null);
          setCaptchaResetKey((key) => key + 1);
        }
        if (error.code === "CAPTCHA_UNAVAILABLE") {
          setCaptchaUnavailable(true);
        }
        const firstInvalid = FIELD_ORDER.find(
          (field) => translated.fieldErrors[field] !== undefined,
        );
        if (firstInvalid !== undefined) {
          requestFocus(firstInvalid);
        } else if (translated.generalError !== null) {
          requestFocus("general");
        }
      } else {
        setGeneralError("err-generic");
        requestFocus("general");
      }
    }
  };

  if (success) {
    return (
      <PublicLayout variant="form">
        <section className="success-panel" role="status">
          <h1 id="success-title" tabIndex={-1} ref={successHeadingRef}>
            {t("reg-success-title")}
          </h1>
          <p>{t("reg-success-body")}</p>
          <p className="success-note">{t("reg-success-no-resend")}</p>
        </section>
      </PublicLayout>
    );
  }

  const errorEntries = Object.entries(fieldErrors).filter(
    (entry): entry is [RegistrationFieldName, MessageKey] =>
      entry[1] !== undefined,
  );

  const emailDescribedBy = fieldErrors.email
    ? "email-hint email-error"
    : "email-hint";
  const passwordDescribedBy = fieldErrors.password
    ? "password-hint password-error"
    : "password-hint";
  const confirmationDescribedBy = fieldErrors.passwordConfirmation
    ? "confirmation-error"
    : undefined;
  const languageDescribedBy = fieldErrors.language
    ? "language-hint language-error"
    : "language-hint";

  return (
    <PublicLayout variant="form">
      <div className="form-wrap">
        <header className="form-head">
          <h1 id="reg-title" tabIndex={-1} ref={headingRef}>
            {t("reg-title")}
          </h1>
          <p>{t("reg-intro")}</p>
        </header>

        {errorEntries.length > 1 && (
          <div id="error-summary" className="error-summary" role="alert">
            <p className="summary-title">{t("err-summary-title")}</p>
            <ul>
              {FIELD_ORDER.filter((field) => fieldErrors[field] !== undefined).map(
                (field) => {
                  const key = fieldErrors[field];
                  if (key === undefined) {
                    return null;
                  }
                  return (
                    <li key={field}>
                      <a
                        href={`#${FIELD_IDS[field]}`}
                        onClick={(event) => {
                          event.preventDefault();
                          requestFocus(field);
                        }}
                      >
                        {t(key)}
                      </a>
                    </li>
                  );
                },
              )}
            </ul>
          </div>
        )}

        {generalError !== null && (
          <div
            id="general-alert"
            className="alert"
            role="alert"
            tabIndex={-1}
            ref={generalAlertRef}
          >
            <span className="err-icon" aria-hidden="true">
              !
            </span>
            <span>{t(generalError)}</span>
          </div>
        )}

        <form
          id="reg-form"
          className="reg-form"
          noValidate
          aria-describedby="form-status"
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
        >
          <div className={`field${fieldErrors.email ? " has-error" : ""}`}>
            <label htmlFor="email">
              {t("reg-email-label")}{" "}
              <span className="required" aria-hidden="true">
                *
              </span>
              <span className="sr-only"> {t("required-label")}</span>
            </label>
            <input
              id="email"
              name="email"
              type="text"
              inputMode="email"
              autoComplete="email"
              spellCheck={false}
              required
              ref={emailRef}
              value={email}
              readOnly={loading}
              aria-invalid={fieldErrors.email ? "true" : undefined}
              aria-describedby={emailDescribedBy}
              onChange={(event: ChangeEvent<HTMLInputElement>) => {
                setEmail(event.target.value);
                clearFieldError("email");
              }}
              onBlur={() => setFieldError("email", validateEmail(email))}
            />
            <p className="hint" id="email-hint">
              {t("reg-email-hint")}
            </p>
            {fieldErrors.email && (
              <p className="field-error" id="email-error">
                <ErrorText messageKey={fieldErrors.email} />
              </p>
            )}
          </div>

          <div className={`field${fieldErrors.password ? " has-error" : ""}`}>
            <label htmlFor="password">
              {t("reg-password-label")}{" "}
              <span className="required" aria-hidden="true">
                *
              </span>
              <span className="sr-only"> {t("required-label")}</span>
            </label>
            <input
              id="password"
              name="password"
              type={showPasswords ? "text" : "password"}
              autoComplete="new-password"
              required
              ref={passwordRef}
              value={password}
              readOnly={loading}
              aria-invalid={fieldErrors.password ? "true" : undefined}
              aria-describedby={passwordDescribedBy}
              onChange={(event: ChangeEvent<HTMLInputElement>) => {
                setPassword(event.target.value);
                clearFieldError("password");
              }}
              onBlur={() => setFieldError("password", validatePassword(password))}
            />
            <p className="hint" id="password-hint">
              {t("reg-password-hint")}
            </p>
            {fieldErrors.password && (
              <p className="field-error" id="password-error">
                <ErrorText messageKey={fieldErrors.password} />
              </p>
            )}
          </div>

          <button
            className="show-all"
            type="button"
            id="toggle-passwords"
            aria-pressed={showPasswords}
            aria-controls="password password-confirmation"
            disabled={loading}
            onClick={() => setShowPasswords((value) => !value)}
          >
            <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
              <path
                d="M1.8 10s3-5.2 8.2-5.2S18.2 10 18.2 10s-3 5.2-8.2 5.2S1.8 10 1.8 10Z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
              />
              <circle
                cx="10"
                cy="10"
                r="2.4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
              />
            </svg>
            <span>
              {showPasswords
                ? t("reg-hide-password")
                : t("reg-show-password")}
            </span>
          </button>

          <div
            className={`field${fieldErrors.passwordConfirmation ? " has-error" : ""}`}
          >
            <label htmlFor="password-confirmation">
              {t("reg-confirm-label")}{" "}
              <span className="required" aria-hidden="true">
                *
              </span>
              <span className="sr-only"> {t("required-label")}</span>
            </label>
            <input
              id="password-confirmation"
              name="passwordConfirmation"
              type={showPasswords ? "text" : "password"}
              autoComplete="new-password"
              required
              ref={confirmationRef}
              value={passwordConfirmation}
              readOnly={loading}
              aria-invalid={
                fieldErrors.passwordConfirmation ? "true" : undefined
              }
              aria-describedby={confirmationDescribedBy}
              onChange={(event: ChangeEvent<HTMLInputElement>) => {
                setPasswordConfirmation(event.target.value);
                clearFieldError("passwordConfirmation");
              }}
              onBlur={() =>
                setFieldError(
                  "passwordConfirmation",
                  validateConfirmation(password, passwordConfirmation),
                )
              }
            />
            {fieldErrors.passwordConfirmation && (
              <p className="field-error" id="confirmation-error">
                <ErrorText messageKey={fieldErrors.passwordConfirmation} />
              </p>
            )}
          </div>

          <div className={`field${fieldErrors.language ? " has-error" : ""}`}>
            <label htmlFor="language">
              {t("reg-language-label")}{" "}
              <span className="required" aria-hidden="true">
                *
              </span>
              <span className="sr-only"> {t("required-label")}</span>
            </label>
            <select
              id="language"
              name="language"
              required
              ref={languageRef}
              value={formLanguage}
              disabled={loading}
              aria-invalid={fieldErrors.language ? "true" : undefined}
              aria-describedby={languageDescribedBy}
              onChange={(event: ChangeEvent<HTMLSelectElement>) => {
                setFormLanguage(event.target.value);
                clearFieldError("language");
              }}
              onBlur={() =>
                setFieldError("language", validateLanguage(formLanguage))
              }
            >
              <option value="">{t("reg-language-placeholder")}</option>
              <option value="es">{t("reg-language-option-es")}</option>
              <option value="en">{t("reg-language-option-en")}</option>
            </select>
            <p className="hint" id="language-hint">
              {t("reg-language-hint")}
            </p>
            {fieldErrors.language && (
              <p className="field-error" id="language-error">
                <ErrorText messageKey={fieldErrors.language} />
              </p>
            )}
          </div>

          <CaptchaWidget
            siteKey={resolvedSiteKey}
            language={language}
            onTokenChange={(token) => {
              setCaptchaToken(token);
              if (token !== null) {
                clearFieldError("captchaToken");
              }
            }}
            errorKey={fieldErrors.captchaToken ?? null}
            resetKey={captchaResetKey}
            isDisabled={loading}
            unavailable={captchaUnavailable}
            onAvailabilityChange={setIsCaptchaAvailable}
            runtime={captchaRuntime}
          />

          <button
            className="submit"
            id="submit-btn"
            type="submit"
            disabled={loading || !isCaptchaAvailable}
          >
            {loading ? t("reg-submit-loading") : t("reg-submit")}
          </button>
          <p
            id="form-status"
            className="sr-only"
            role="status"
            aria-live="polite"
          >
            {loading ? t("reg-submit-loading") : ""}
          </p>
        </form>

        <p className="form-foot">
          <span>{t("reg-has-account")}</span>{" "}
          <a href="/login">{t("reg-login-link")}</a>
        </p>
      </div>
    </PublicLayout>
  );
};
