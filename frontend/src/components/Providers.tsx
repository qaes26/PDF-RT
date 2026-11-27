"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { getDict, type Dictionary } from "@/lib/i18n";
import type { CapabilitiesResponse, Locale, ThemeMode } from "@/lib/types";
import { fetchCapabilities } from "@/lib/api";

interface AppContextValue {
  locale: Locale;
  dir: "rtl" | "ltr";
  setLocale: (loc: Locale) => void;
  toggleLocale: () => void;
  t: Dictionary;
  theme: ThemeMode;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  pendingFiles: File[];
  setPendingFiles: (files: File[]) => void;
  consumePendingFiles: () => File[];
  clearPendingFiles: () => void;
  capabilities: CapabilitiesResponse | null;
  refreshCapabilities: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

const THEME_STORAGE_KEY = "pdf-master-theme";
const LOCALE_STORAGE_KEY = "pdf-master-locale";

export function Providers({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("ar");
  const [theme, setThemeState] = useState<ThemeMode>("light");
  const [pendingFiles, setPendingFilesState] = useState<File[]>([]);
  const [capabilities, setCapabilities] = useState<CapabilitiesResponse | null>(
    null
  );

  // Hydrate persisted locale and theme on client mount
  useEffect(() => {
    try {
      const savedLocale = localStorage.getItem(LOCALE_STORAGE_KEY);
      if (savedLocale === "ar" || savedLocale === "en") {
        setLocaleState(savedLocale);
      }
      const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
      if (savedTheme === "dark" || savedTheme === "light") {
        setThemeState(savedTheme);
      } else if (
        window.matchMedia &&
        window.matchMedia("(prefers-color-scheme: dark)").matches
      ) {
        setThemeState("dark");
      }
    } catch {
      // Ignore storage access errors in restricted contexts
    }
  }, []);

  // Sync html dir, lang, and dark class
  useEffect(() => {
    const html = document.documentElement;
    html.lang = locale;
    html.dir = locale === "ar" ? "rtl" : "ltr";
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // ignore
    }
  }, [locale]);

  useEffect(() => {
    const html = document.documentElement;
    if (theme === "dark") {
      html.classList.add("dark");
    } else {
      html.classList.remove("dark");
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const refreshCapabilities = useCallback(async () => {
    try {
      const data = await fetchCapabilities();
      setCapabilities(data);
    } catch {
      // Backend might be starting up; fail silently here
    }
  }, []);

  useEffect(() => {
    refreshCapabilities();
  }, [refreshCapabilities]);

  const setLocale = useCallback((loc: Locale) => setLocaleState(loc), []);
  const toggleLocale = useCallback(
    () => setLocaleState((prev) => (prev === "ar" ? "en" : "ar")),
    []
  );

  const setTheme = useCallback((mode: ThemeMode) => setThemeState(mode), []);
  const toggleTheme = useCallback(
    () => setThemeState((prev) => (prev === "dark" ? "light" : "dark")),
    []
  );

  const setPendingFiles = useCallback((files: File[]) => {
    setPendingFilesState(files);
  }, []);

  const clearPendingFiles = useCallback(() => {
    setPendingFilesState([]);
  }, []);

  const consumePendingFiles = useCallback(() => {
    const current = pendingFiles;
    if (current.length > 0) {
      setPendingFilesState([]);
    }
    return current;
  }, [pendingFiles]);

  const value = useMemo<AppContextValue>(
    () => ({
      locale,
      dir: locale === "ar" ? "rtl" : "ltr",
      setLocale,
      toggleLocale,
      t: getDict(locale),
      theme,
      setTheme,
      toggleTheme,
      pendingFiles,
      setPendingFiles,
      consumePendingFiles,
      clearPendingFiles,
      capabilities,
      refreshCapabilities,
    }),
    [
      locale,
      setLocale,
      toggleLocale,
      theme,
      setTheme,
      toggleTheme,
      pendingFiles,
      setPendingFiles,
      consumePendingFiles,
      clearPendingFiles,
      capabilities,
      refreshCapabilities,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useAppContext must be used inside <Providers>");
  }
  return ctx;
}
