import { useEffect, useRef, useState } from "react";

import { PublicLayout } from "../../../components/PublicLayout";
import { useI18n } from "../../../i18n/LanguageContext";
import type { MessageKey } from "../../../i18n/messages";
import {
  createRegistrationService,
  RegistrationRequestError,
  type RegistrationService,
} from "../../../services/registration-service";
import { translateRegistrationError } from "../errors/translate-registration-error";

export interface ConfirmEmailPageProps {
  service?: RegistrationService;
}

type ConfirmState =
  | "initial"
  | "loading"
  | "success"
  | "already-used"
  | "invalid"
  | "error-network"
  | "error-generic";

const readTokenFromLocation = (): string | null => {
  if (typeof window === "undefined") {
    return null;
  }
  return new URLSearchParams(window.location.search).get("token");
};

const isUsableToken = (token: string | null): token is string =>
  token !== null && token.length > 0 && token.length <= 256;

export const ConfirmEmailPage = ({ service }: ConfirmEmailPageProps) => {
  const { t } = useI18n();
  const registrationService = service ?? createRegistrationService();
  const token = readTokenFromLocation();

  const [state, setState] = useState<ConfirmState>(() =>
    isUsableToken(token) ? "initial" : "invalid",
  );
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    document.title = t("page-title-confirm");
  }, [t]);

  useEffect(() => {
    headingRef.current?.focus();
  }, [state]);

  useEffect(
    () => () => {
      abortControllerRef.current?.abort();
    },
    [],
  );

  const confirm = async (): Promise<void> => {
    if (!isUsableToken(token) || state === "loading") {
      return;
    }
    setState("loading");
    const controller = new AbortController();
    abortControllerRef.current = controller;
    try {
      await registrationService.confirm(token, { signal: controller.signal });
      setState("success");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      if (!(error instanceof RegistrationRequestError)) {
        setState("error-generic");
        return;
      }
      if (error.status === null || error.code === "NETWORK_ERROR") {
        setState("error-network");
        return;
      }
      if (error.code === "CONFIRMATION_TOKEN_ALREADY_USED") {
        setState("already-used");
        return;
      }
      if (error.code === "CONFIRMATION_TOKEN_INVALID") {
        setState("invalid");
        return;
      }
      const translated = translateRegistrationError(error);
      const generalError: MessageKey | null = translated.generalError;
      setState(
        generalError === "err-network" ? "error-network" : "error-generic",
      );
    }
  };

  const headingKey: MessageKey =
    state === "success"
      ? "conf-success-title"
      : state === "already-used"
        ? "conf-already-used-title"
        : state === "invalid"
          ? "conf-invalid-title"
          : "conf-title";

  const bodyKey: MessageKey | null =
    state === "initial"
      ? "conf-intro"
      : state === "loading"
        ? "conf-loading"
        : state === "success"
          ? "conf-success-body"
          : state === "already-used"
            ? "conf-already-used-body"
            : state === "invalid"
              ? "conf-invalid-body"
              : null;

  const isResultState =
    state === "success" || state === "already-used" || state === "invalid";

  const liveText =
    state === "loading"
      ? t("conf-loading")
      : state === "success"
        ? `${t("conf-success-title")}. ${t("conf-success-body")}`
        : state === "already-used"
          ? `${t("conf-already-used-title")}. ${t("conf-already-used-body")}`
          : state === "invalid"
            ? `${t("conf-invalid-title")}. ${t("conf-invalid-body")}`
            : "";

  return (
    <PublicLayout variant="content">
      <section
        className="panel"
        aria-labelledby="conf-heading"
        role={isResultState ? "status" : undefined}
      >
        {(state === "error-network" || state === "error-generic") && (
          <div id="alert-box" className="alert" role="alert">
            <span className="err-icon" aria-hidden="true">
              !
            </span>
            <span>
              {state === "error-network" ? t("err-network") : t("err-generic")}
            </span>
          </div>
        )}

        <h1 id="conf-heading" tabIndex={-1} ref={headingRef}>
          {t(headingKey)}
        </h1>
        {bodyKey !== null && <p id="conf-body">{t(bodyKey)}</p>}

        {(state === "already-used" || state === "invalid") && (
          <p id="conf-note" className="resend-note">
            {t("conf-no-resend")}
          </p>
        )}

        <div className="actions" id="conf-actions">
          {state === "initial" && (
            <button
              type="button"
              className="btn"
              id="confirm-btn"
              onClick={() => {
                void confirm();
              }}
            >
              {t("conf-submit")}
            </button>
          )}
          {state === "loading" && (
            <button type="button" className="btn" disabled>
              {t("conf-loading")}
            </button>
          )}
          {state === "success" && (
            <a className="btn btn-link" href="/login">
              {t("conf-success-login")}
            </a>
          )}
          {state === "already-used" && (
            <a className="btn btn-link" href="/login">
              {t("conf-success-login")}
            </a>
          )}
          {state === "invalid" && (
            <a className="btn btn-secondary" href="/login">
              {t("reg-login-link")}
            </a>
          )}
          {(state === "error-network" || state === "error-generic") && (
            <button
              type="button"
              className="btn"
              id="retry-btn"
              onClick={() => {
                void confirm();
              }}
            >
              {t("conf-retry")}
            </button>
          )}
        </div>

        <p
          id="live-status"
          className="sr-only"
          role="status"
          aria-live="polite"
        >
          {liveText}
        </p>
      </section>
    </PublicLayout>
  );
};
