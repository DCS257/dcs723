import { useEffect, useRef, useState } from "react";

import { FRONTEND_LOGIN_ROUTE } from "@dcs723/contracts/registration-validation";

import { useI18n } from "../../../i18n/LanguageContext";
import { navigateTo } from "../../../lib/navigation";
import type { AuthService } from "../../../services/auth-service";

export interface LogoutControlProps {
  service: AuthService;
  /** Acción tras el éxito; por defecto navega a `/login` con el aviso. */
  onLoggedOut?: () => void;
  buttonId?: string;
  className?: string;
}

/**
 * P-02 · Control de cierre de la sesión actual (TASK-022). No ofrece cierre de
 * sesión en todos los dispositivos (P-3).
 */
export const LogoutControl = ({
  service,
  onLoggedOut,
  buttonId = "logout-button",
  className = "btn",
}: LogoutControlProps) => {
  const { t } = useI18n();
  const [loading, setLoading] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [focusNonce, setFocusNonce] = useState(0);
  const alertRef = useRef<HTMLDivElement | null>(null);
  const statusRef = useRef<HTMLParagraphElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      abortControllerRef.current?.abort();
    },
    [],
  );

  useEffect(() => {
    if (hasError && focusNonce > 0) {
      alertRef.current?.focus();
    }
  }, [hasError, focusNonce]);

  useEffect(() => {
    if (loading) {
      statusRef.current?.focus();
    }
  }, [loading]);

  const handleLogout = async (): Promise<void> => {
    if (loading) {
      return;
    }
    setLoading(true);
    setHasError(false);
    const controller = new AbortController();
    abortControllerRef.current = controller;
    try {
      await service.logout({ signal: controller.signal });
      setLoading(false);
      if (onLoggedOut !== undefined) {
        onLoggedOut();
      } else {
        navigateTo(FRONTEND_LOGIN_ROUTE, { loggedOut: true });
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      setLoading(false);
      setHasError(true);
      setFocusNonce((previous) => previous + 1);
    }
  };

  return (
    <div className="logout-control">
      {hasError && (
        <div
          id="logout-alert"
          className="alert"
          role="alert"
          tabIndex={-1}
          ref={alertRef}
        >
          <span className="err-icon" aria-hidden="true">
            !
          </span>
          <span>{t("logout-error")}</span>
        </div>
      )}
      <button
        className={className}
        id={buttonId}
        type="button"
        disabled={loading}
        aria-describedby="logout-status"
        onClick={() => {
          void handleLogout();
        }}
      >
        {loading ? t("logout-loading") : t("logout-button")}
      </button>
      <p
        id="logout-status"
        className="sr-only"
        role="status"
        aria-live="polite"
        tabIndex={-1}
        ref={statusRef}
      >
        {loading ? t("logout-loading") : ""}
      </p>
    </div>
  );
};
