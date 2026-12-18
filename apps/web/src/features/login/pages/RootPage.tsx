import { useEffect, useMemo, useState } from "react";

import { FRONTEND_LOGIN_ROUTE } from "@dcs723/contracts/registration-validation";

import { useI18n } from "../../../i18n/LanguageContext";
import { navigateTo } from "../../../lib/navigation";
import {
  createAuthService,
  type AuthService,
} from "../../../services/auth-service";
import { LogoutControl } from "../components/LogoutControl";

export interface RootPageProps {
  service?: AuthService;
  navigate?: (path: string, state?: { loggedOut?: boolean }) => void;
}

/**
 * P-04 · Página raíz autenticada provisional (`/`, TASK-023). Deliberadamente
 * en blanco: único control «Cerrar sesión» cuando hay sesión válida; sin
 * sesión o ante error de comprobación redirige a `/login`.
 */
export const RootPage = ({
  service,
  navigate = navigateTo,
}: RootPageProps) => {
  const { t } = useI18n();
  const authService = useMemo(
    () => service ?? createAuthService(),
    [service],
  );
  const [state, setState] = useState<
    "checking" | "authenticated" | "redirecting"
  >("checking");

  useEffect(() => {
    document.title = t("page-title-root");
  }, [t]);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    authService
      .getSession({ signal: controller.signal })
      .then((session) => {
        if (cancelled) {
          return;
        }
        if (session.authenticated) {
          setState("authenticated");
        } else {
          setState("redirecting");
          navigate(FRONTEND_LOGIN_ROUTE);
        }
      })
      .catch((error: unknown) => {
        if (cancelled || (error instanceof DOMException && error.name === "AbortError")) {
          return;
        }
        setState("redirecting");
        navigate(FRONTEND_LOGIN_ROUTE);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [authService, navigate]);

  useEffect(() => {
    if (state === "authenticated") {
      document.getElementById("logout-button")?.focus();
    }
  }, [state]);

  if (state !== "authenticated") {
    return <main className="root-stage" />;
  }

  return (
    <main className="root-stage">
      <div className="root-tools">
        <LogoutControl
          service={authService}
          onLoggedOut={() => {
            navigate(FRONTEND_LOGIN_ROUTE, { loggedOut: true });
          }}
        />
      </div>
    </main>
  );
};
