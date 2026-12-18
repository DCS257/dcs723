import { useI18n } from "../i18n/LanguageContext";

/** Control global de idioma de la interfaz `es`/`en` (TASK-017, CA-14). */
export const LanguageSwitcher = () => {
  const { language, setLanguage, t } = useI18n();

  return (
    <div
      className="language-switcher"
      role="group"
      aria-label={t("language-switcher-label")}
    >
      <button
        type="button"
        className="language-button"
        aria-pressed={language === "es"}
        onClick={() => setLanguage("es")}
      >
        {t("language-switcher-es")}
      </button>
      <button
        type="button"
        className="language-button"
        aria-pressed={language === "en"}
        onClick={() => setLanguage("en")}
      >
        {t("language-switcher-en")}
      </button>
    </div>
  );
};
