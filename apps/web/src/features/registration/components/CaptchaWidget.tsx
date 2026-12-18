import { useEffect, useRef, useState } from "react";

import type { MessageKey, UiLanguage } from "../../../i18n/messages";
import { useI18n } from "../../../i18n/LanguageContext";
import {
  createGoogleRecaptchaRuntime,
  type RecaptchaRuntime,
} from "../captcha/recaptcha-runtime";

export interface CaptchaWidgetProps {
  siteKey: string;
  language: UiLanguage;
  onTokenChange: (token: string | null) => void;
  errorKey?: MessageKey | null;
  resetKey?: number;
  isDisabled?: boolean;
  unavailable?: boolean;
  onAvailabilityChange?: (isAvailable: boolean) => void;
  runtime?: RecaptchaRuntime;
  labelKey?: MessageKey;
  loadErrorKey?: MessageKey;
}

type CaptchaStatus =
  | "loading"
  | "ready"
  | "passed"
  | "expired"
  | "error"
  | "load-error";

export const CaptchaWidget = ({
  siteKey,
  language,
  onTokenChange,
  errorKey = null,
  resetKey = 0,
  isDisabled = false,
  unavailable = false,
  onAvailabilityChange,
  runtime,
  labelKey = "reg-captcha-label",
  loadErrorKey = "reg-captcha-load-error",
}: CaptchaWidgetProps) => {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const groupRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<number | null>(null);
  const initialisedRef = useRef(false);
  const previousResetKeyRef = useRef(resetKey);
  const [status, setStatus] = useState<CaptchaStatus>("loading");
  const [announcement, setAnnouncement] = useState("");

  const announce = (message: string): void => {
    setAnnouncement("");
    if (typeof window !== "undefined") {
      window.setTimeout(() => setAnnouncement(message), 0);
    } else {
      setAnnouncement(message);
    }
  };

  useEffect(() => {
    if (initialisedRef.current) {
      return;
    }
    initialisedRef.current = true;

    const recaptchaRuntime = runtime ?? createGoogleRecaptchaRuntime();
    let isCancelled = false;

    const renderWidget = async (): Promise<void> => {
      if (siteKey.length === 0) {
        setStatus("load-error");
        onAvailabilityChange?.(false);
        return;
      }

      try {
        await recaptchaRuntime.load(language);
        if (isCancelled || containerRef.current === null) {
          return;
        }
        const widgetId = recaptchaRuntime.render(containerRef.current, {
          siteKey,
          language,
          callback: (token) => {
            setStatus("passed");
            onTokenChange(token);
            announce(t("captcha-passed-announce"));
          },
          expiredCallback: () => {
            setStatus("expired");
            onTokenChange(null);
            if (widgetIdRef.current !== null) {
              recaptchaRuntime.reset(widgetIdRef.current);
            }
            announce(t("captcha-reset-announce"));
          },
          errorCallback: () => {
            setStatus("error");
            onTokenChange(null);
            if (widgetIdRef.current !== null) {
              recaptchaRuntime.reset(widgetIdRef.current);
            }
            announce(t("captcha-reset-announce"));
          },
        });
        widgetIdRef.current = widgetId;
        if (!isCancelled) {
          setStatus("ready");
          onAvailabilityChange?.(true);
        }
      } catch {
        if (!isCancelled) {
          setStatus("load-error");
          onAvailabilityChange?.(false);
        }
      }
    };

    void renderWidget();

    return () => {
      isCancelled = true;
    };
    // El montaje inicial del widget es único; los cambios de idioma se aplican
    // al recargar la pantalla y el reinicio se gestiona por `resetKey`.
  }, []);

  useEffect(() => {
    if (previousResetKeyRef.current === resetKey) {
      return;
    }
    previousResetKeyRef.current = resetKey;
    if (widgetIdRef.current !== null) {
      (runtime ?? createGoogleRecaptchaRuntime()).reset(widgetIdRef.current);
    }
    onTokenChange(null);
    if (status === "passed" || status === "expired" || status === "error") {
      setStatus("ready");
    }
    announce(t("captcha-reset-announce"));
  }, [resetKey]);

  useEffect(() => {
    if (unavailable) {
      announce(t("err-captcha-unavailable"));
    }
  }, [unavailable]);

  const isLoadError = status === "load-error";
  const describedBy =
    errorKey !== null
      ? "captcha-error"
      : isLoadError
        ? "captcha-load-error"
        : undefined;

  const focusWidget = (): void => {
    const element = groupRef.current;
    if (element === null) {
      return;
    }
    const focusable = element.querySelector<HTMLElement>(
      "iframe, button, input",
    );
    if (focusable !== null) {
      focusable.focus();
    } else {
      element.focus();
    }
  };

  return (
    <div
      className={`field captcha${errorKey !== null ? " has-error" : ""}`}
      id="field-captcha"
    >
      <span className="group-label" id="captcha-label">
        {t(labelKey)}{" "}
        <span className="required" aria-hidden="true">
          *
        </span>
        <span className="sr-only"> {t("required-label")}</span>
      </span>
      <div
        className="captcha-box"
        id="captcha"
        role="group"
        aria-labelledby="captcha-label"
        aria-invalid={errorKey !== null ? "true" : undefined}
        aria-describedby={describedBy}
        tabIndex={-1}
        ref={groupRef}
      >
        {!isLoadError && (
          <>
            <div
              className="captcha-widget-frame"
              ref={containerRef}
              data-testid="captcha-widget"
            />
            <button
              type="button"
              className="captcha-audio"
              disabled={isDisabled}
              onClick={focusWidget}
            >
              {t("captcha-audio")}
            </button>
          </>
        )}
      </div>
      {isLoadError && (
        <p className="field-error" id="captcha-load-error">
          <span className="err-icon" aria-hidden="true">
            !
          </span>
          <span>{t(loadErrorKey)}</span>
        </p>
      )}
      {errorKey !== null && (
        <p className="field-error" id="captcha-error">
          <span className="err-icon" aria-hidden="true">
            !
          </span>
          <span>{t(errorKey)}</span>
        </p>
      )}
      <p
        className="sr-only"
        id="captcha-status"
        role="status"
        aria-live="polite"
      >
        {announcement}
      </p>
    </div>
  );
};
