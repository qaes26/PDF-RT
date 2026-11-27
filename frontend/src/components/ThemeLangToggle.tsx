"use client";

import React from "react";
import { Languages, Moon, Sun } from "lucide-react";
import { useAppContext } from "./Providers";

export function ThemeLangToggle() {
  const { locale, toggleLocale, theme, toggleTheme, t } = useAppContext();

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={toggleLocale}
        aria-label={locale === "ar" ? "Switch to English" : "التبديل إلى العربية"}
        data-testid="lang-toggle"
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-white/80 dark:bg-slate-800/80 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-violet-500/50 hover:text-violet-700 dark:hover:text-violet-300 transition-all"
      >
        <Languages className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
        <span>{t.nav.switchLang}</span>
      </button>

      <button
        type="button"
        onClick={toggleTheme}
        aria-label={theme === "dark" ? t.nav.themeLight : t.nav.themeDark}
        data-testid="theme-toggle"
        className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-white/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:border-violet-500/50 hover:text-violet-600 dark:hover:text-violet-300 transition-all"
      >
        {theme === "dark" ? (
          <Sun className="h-4 w-4 text-amber-400" />
        ) : (
          <Moon className="h-4 w-4 text-indigo-700" />
        )}
      </button>
    </div>
  );
}
