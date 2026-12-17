import { useEffect, useRef } from "react";

import { PublicLayout } from "../../../components/PublicLayout";
import { useI18n } from "../../../i18n/LanguageContext";

/** Destino reservado a MOD-002; no implementa login ni crea sesión. */
export const LoginPage = () => {
  const { t } = useI18n();
  const headingRef = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    document.title = t("page-title-login");
    headingRef.current?.focus();
  }, [t]);

  return (
    <PublicLayout variant="content">
      <section className="panel">
        <h1 id="login-heading" tabIndex={-1} ref={headingRef}>
          {t("reg-login-link")}
        </h1>
      </section>
    </PublicLayout>
  );
};
