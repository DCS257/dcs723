import type { ReactNode } from "react";

import { FRONTEND_ROOT_ROUTE } from "@dcs723/contracts/registration-validation";

import { useI18n } from "../i18n/LanguageContext";

interface PublicLayoutProps {
  children: ReactNode;
  variant?: "form" | "content";
}

const BrandPanel = () => {
  const { t } = useI18n();
  return (
    <aside className="brand" aria-label="DCSTrader">
      <a
        className="wordmark"
        href={FRONTEND_ROOT_ROUTE}
        aria-label={t("wordmark-aria")}
      >
        <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
          <rect x="1" y="1" width="24" height="24" rx="6" fill="var(--accent)" />
          <path
            d="M6 17l4-5 3.5 2.5L19 8"
            fill="none"
            stroke="var(--brand-panel)"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="19" cy="8" r="2.1" fill="var(--brand-panel)" />
        </svg>
        DCSTrader
      </a>
      <div className="brand-visual">
        <svg
          viewBox="0 0 380 150"
          role="img"
          aria-label={t("illustration-aria")}
        >
          <g stroke="var(--chart-grid)" strokeWidth="1">
            <line x1="0" y1="30" x2="380" y2="30" />
            <line x1="0" y1="75" x2="380" y2="75" />
            <line x1="0" y1="120" x2="380" y2="120" />
          </g>
          <path
            d="M0 122 L48 108 L96 116 L144 84 L196 94 L244 60 L292 70 L340 34 L380 22 L380 150 L0 150 Z"
            fill="var(--accent)"
            fillOpacity="0.16"
          />
          <path
            d="M0 122 L48 108 L96 116 L144 84 L196 94 L244 60 L292 70 L340 34 L380 22"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <g
            fill="var(--brand-panel)"
            stroke="var(--accent)"
            strokeWidth="2"
          >
            <circle cx="144" cy="84" r="4" />
            <circle cx="244" cy="60" r="4" />
            <circle cx="340" cy="34" r="4" />
          </g>
        </svg>
      </div>
    </aside>
  );
};

export const PublicLayout = ({
  children,
  variant = "form",
}: PublicLayoutProps) => (
  <div className="layout">
    <BrandPanel />
    <main className={variant === "form" ? "form-side" : "content-side"}>
      {children}
    </main>
  </div>
);
