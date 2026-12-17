import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  isUiLanguage,
  messages,
  type MessageKey,
  type UiLanguage,
} from "./messages";

interface I18nContextValue {
  language: UiLanguage;
  setLanguage: (language: UiLanguage) => void;
  t: (key: MessageKey) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export const readLanguageFromLocation = (): UiLanguage => {
  if (typeof window === "undefined") {
    return "es";
  }
  const queryLanguage = new URLSearchParams(window.location.search).get("lang");
  return isUiLanguage(queryLanguage) ? queryLanguage : "es";
};

export interface I18nProviderProps {
  children: ReactNode;
  initialLanguage?: UiLanguage;
}

export const I18nProvider = ({
  children,
  initialLanguage,
}: I18nProviderProps) => {
  const [language, setLanguage] = useState<UiLanguage>(
    () => initialLanguage ?? readLanguageFromLocation(),
  );

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const t = useCallback(
    (key: MessageKey) => messages[language][key],
    [language],
  );

  const value = useMemo<I18nContextValue>(
    () => ({ language, setLanguage, t }),
    [language, t],
  );

  return (
    <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
  );
};

export const useI18n = (): I18nContextValue => {
  const context = useContext(I18nContext);
  if (context === null) {
    throw new Error("useI18n debe usarse dentro de I18nProvider");
  }
  return context;
};
