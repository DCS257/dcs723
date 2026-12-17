import { Suspense, lazy, useEffect, useState } from "react";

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
  import("./features/registration/pages/LoginPage").then((module) => ({
    default: module.LoginPage,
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
  } else if (path === "/login") {
    page = <LoginPage />;
  }

  return <Suspense fallback={<RouteLoading />}>{page}</Suspense>;
};

export const App = () => (
  <I18nProvider>
    <Routes />
  </I18nProvider>
);
