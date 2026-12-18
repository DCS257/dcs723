import { Suspense, lazy, useEffect, useState } from "react";

import {
  FRONTEND_FORGOT_PASSWORD_ROUTE,
  FRONTEND_LOGIN_ROUTE,
  FRONTEND_ROOT_ROUTE,
} from "@dcs723/contracts/registration-validation";

import { LanguageSwitcher } from "./components/LanguageSwitcher";
import { I18nProvider, useI18n } from "./i18n/LanguageContext";
import "./styles/app.css";

const RegisterPage = lazy(() =>
  import("./features/registration/pages/RegisterPage").then((module) => ({
    default: module.RegisterPage,
  })),
);
const ConfirmEmailPage = lazy(() =>
  import("./features/registration/pages/ConfirmEmailPage").then((module) => ({
    default: module.ConfirmEmailPage,
  })),
);
const LoginPage = lazy(() =>
  import("./features/login/pages/LoginPage").then((module) => ({
    default: module.LoginPage,
  })),
);
const RootPage = lazy(() =>
  import("./features/login/pages/RootPage").then((module) => ({
    default: module.RootPage,
  })),
);

const readPath = (): string =>
  typeof window === "undefined" ? "/register" : window.location.pathname;

const RouteLoading = () => {
  const { t } = useI18n();
  return (
    <p className="route-loading" role="status" aria-live="polite">
      {t("reg-submit-loading")}
    </p>
  );
};

const Routes = () => {
  const [path, setPath] = useState(readPath);

  useEffect(() => {
    const onPopState = (): void => {
      setPath(readPath());
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  let page = <RegisterPage />;
  if (path === "/confirm-email") {
    page = <ConfirmEmailPage />;
  } else if (path === FRONTEND_LOGIN_ROUTE) {
    page = <LoginPage />;
  } else if (path === FRONTEND_ROOT_ROUTE) {
    page = <RootPage />;
  } else if (path === FRONTEND_FORGOT_PASSWORD_ROUTE) {
    // Ruta reservada a MOD-003: MOD-002 no implementa lógica ni pantalla de
    // recuperación de contraseña.
    page = <main className="route-reserved" />;
  }

  return <Suspense fallback={<RouteLoading />}>{page}</Suspense>;
};

export const App = () => (
  <I18nProvider>
    <LanguageSwitcher />
    <Routes />
  </I18nProvider>
);
