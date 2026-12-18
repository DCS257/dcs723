import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";

import {
  FRONTEND_FORGOT_PASSWORD_ROUTE,
  FRONTEND_LOGIN_ROUTE,
  FRONTEND_ROOT_ROUTE,
} from "@dcs723/contracts/registration-validation";

import { PublicLayout } from "../../../components/PublicLayout";
import { useI18n } from "../../../i18n/LanguageContext";
import type { MessageKey } from "../../../i18n/messages";
import { navigateTo, readNavigationState } from "../../../lib/navigation";
import {
  createAuthService,
  type AuthService,
} from "../../../services/auth-service";
import { CaptchaWidget } from "../../registration/components/CaptchaWidget";
import type { RecaptchaRuntime } from "../../registration/captcha/recaptcha-runtime";
import { LogoutControl } from "../components/LogoutControl";
import { translateLoginError } from "../errors/translate-login-error";

export interface LoginPageProps {
  service?: AuthService;
  captchaRuntime?: RecaptchaRuntime;
  siteKey?: string;
  navigate?: (path: string, state?: { loggedOut?: boolean }) => void;
}

/**
 * P-01 / P-01b / P-03 · Página de Login (`/login`, TASK-021, TASK-024,
 * TASK-025). Sin opción «recordarme» ni aviso de caducidad (P-2, D-3).
 */
export const LoginPage = ({
  service,
  captchaRuntime,
  siteKey,
  navigate = navigateTo,
}: LoginPageProps) => {
  const { language, t } = useI18n();
  const authService = useMemo(
    () => service ?? createAuthService(),
    [service],
  );
  const resolvedSiteKey =
    siteKey ?? import.meta.env.VITE_RECAPTCHA_SITE_KEY ?? "";

  const [bootstrapLoading, setBootstrapLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [succeeded, setSucceeded] = useState(false);
  const [loggedOut, setLoggedOut] = useState<boolean>(
    () => readNavigationState().loggedOut === true,
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaResetKey, setCaptchaResetKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [generalError, setGeneralError] = useState<MessageKey | null>(null);
  const [focusAlertNonce, setFocusAlertNonce] = useState(0);

  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const authHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const loggedOutRef = useRef<HTMLDivElement | null>(null);
  const alertRef = useRef<HTMLDivElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    document.title = t("page-title-login");
  }, [t]);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    setBootstrapLoading(true);

    authService
      .getSession({ signal: controller.signal })
      .then((session) => {
        if (cancelled) {
          return;
        }
        setAuthenticated(session.authenticated);
        setBootstrapLoading(false);
      })
      .catch((error: unknown) => {
        if (cancelled || (error instanceof DOMException && error.name === "AbortError")) {
          return;
        }
        setBootstrapLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [authService]);

  useEffect(
    () => () => {
      abortControllerRef.current?.abort();
    },
    [],
  );

  useEffect(() => {
    if (authenticated) {
      authHeadingRef.current?.focus();
    } else if (loggedOut && !bootstrapLoading) {
      loggedOutRef.current?.focus();
    } else if (!bootstrapLoading) {
      headingRef.current?.focus();
    }
  }, [authenticated, loggedOut, bootstrapLoading]);

  useEffect(() => {
    if (focusAlertNonce > 0 && generalError !== null) {
      alertRef.current?.focus();
    }
  }, [focusAlertNonce, generalError]);

  const handleSubmit = async (
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    event.preventDefault();
    if (loading || bootstrapLoading) {
      return;
    }

    setLoading(true);
    setGeneralError(null);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      await authService.login(
        {
          email,
          password,
          captchaToken: captchaToken ?? "",
        },
        { signal: controller.signal },
      );
      setLoading(false);
      setSucceeded(true);
      navigate(FRONTEND_ROOT_ROUTE);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      setLoading(false);
      setGeneralError(translateLoginError(error));
      setPassword("");
      setCaptchaToken(null);
      setCaptchaResetKey((key) => key + 1);
      setFocusAlertNonce((nonce) => nonce + 1);
    }
  };

  const forgotLink = (
    <p className="form-foot">
      <a id="login-forgot-link" href={FRONTEND_FORGOT_PASSWORD_ROUTE}>
        {t("login-forgot-link")}
      </a>
    </p>
  );

  if (authenticated) {
    return (
      <PublicLayout variant="content">
        <section
          className="panel"
          aria-labelledby="auth-heading"
          role="status"
        >
          <h1 id="auth-heading" tabIndex={-1} ref={authHeadingRef}>
            {t("login-authenticated-title")}
          </h1>
          <p>{t("login-authenticated-body")}</p>
          <div className="actions">
            <a className="btn" id="login-continue" href={FRONTEND_ROOT_ROUTE}>
              {t("login-continue")}
            </a>
            <LogoutControl
              service={authService}
              buttonId="logout-btn"
              className="btn btn-secondary"
              onLoggedOut={() => {
                setAuthenticated(false);
                setLoggedOut(true);
                navigate(FRONTEND_LOGIN_ROUTE, { loggedOut: true });
              }}
            />
          </div>
          {forgotLink}
        </section>
      </PublicLayout>
    );
  }

  if (succeeded) {
    return (
      <PublicLayout variant="form">
        <div className="form-wrap" />
      </PublicLayout>
    );
  }

  return (
    <PublicLayout variant="form">
      <div className="form-wrap">
        {loggedOut && (
          <div
            id="info-status"
            className="info-status"
            role="status"
            tabIndex={-1}
            ref={loggedOutRef}
          >
            <span className="info-icon" aria-hidden="true">
              i
            </span>
            <span>{t("login-logged-out")}</span>
          </div>
        )}

        <header className="form-head">
          <h1 id="login-title" tabIndex={-1} ref={headingRef}>
            {t("login-title")}
          </h1>
          <p>{t("login-intro")}</p>
        </header>

        {bootstrapLoading && (
          <p
            id="bootstrap-status"
            className="bootstrap-status"
            role="status"
            aria-live="polite"
          >
            <span className="spinner" aria-hidden="true" />
            <span>{t("login-bootstrap-loading")}</span>
          </p>
        )}

        {generalError !== null && (
          <div
            id="general-alert"
            className="alert"
            role="alert"
            tabIndex={-1}
            ref={alertRef}
          >
            <span className="err-icon" aria-hidden="true">
              !
            </span>
            <span>{t(generalError)}</span>
          </div>
        )}

        <form
          id="login-form"
          className="reg-form"
          noValidate
          aria-describedby="form-status"
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
        >
          <div className="field">
            <label htmlFor="email">
              {t("login-email-label")}{" "}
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
              autoCapitalize="none"
              spellCheck={false}
              required
              value={email}
              readOnly={loading}
              aria-describedby="email-hint"
              onChange={(event: ChangeEvent<HTMLInputElement>) => {
                setEmail(event.target.value);
              }}
            />
            <p className="hint" id="email-hint">
              {t("login-email-hint")}
            </p>
          </div>

          <div className="field">
            <label htmlFor="password">
              {t("login-password-label")}{" "}
              <span className="required" aria-hidden="true">
                *
              </span>
              <span className="sr-only"> {t("required-label")}</span>
            </label>
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              readOnly={loading}
              onChange={(event: ChangeEvent<HTMLInputElement>) => {
                setPassword(event.target.value);
              }}
            />
          </div>

          <button
            className="show-all toggle-password"
            id="toggle-password"
            type="button"
            aria-pressed={showPassword}
            aria-controls="password"
            disabled={loading}
            onClick={() => setShowPassword((value) => !value)}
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
              {showPassword
                ? t("login-hide-password")
                : t("login-show-password")}
            </span>
          </button>

          <CaptchaWidget
            siteKey={resolvedSiteKey}
            language={language}
            onTokenChange={setCaptchaToken}
            resetKey={captchaResetKey}
            isDisabled={loading}
            runtime={captchaRuntime}
            labelKey="login-captcha-label"
            loadErrorKey="login-captcha-load-error"
          />

          <button
            className="submit"
            id="submit-btn"
            type="submit"
            disabled={bootstrapLoading || loading}
          >
            {loading ? t("login-submit-loading") : t("login-submit")}
          </button>
          <p
            id="form-status"
            className="sr-only"
            role="status"
            aria-live="polite"
          >
            {loading ? t("login-submit-loading") : ""}
          </p>
        </form>

        {forgotLink}
      </div>
    </PublicLayout>
  );
};
