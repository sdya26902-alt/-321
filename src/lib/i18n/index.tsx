import { api } from "@/convex/_generated/api";
import { useAuth } from "@/hooks/use-auth";
import { useMutation } from "convex/react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { ar } from "./ar";
import { en } from "./en";
import { ku } from "./ku";

export type Lang = "ar" | "en" | "ku";

const dictionaries: Record<Lang, Record<string, string>> = { ar, en, ku };

const STORAGE_KEY = "maw3idi.lang";

function initialLang(): Lang {
  if (typeof window === "undefined") return "ar";
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored === "ar" || stored === "en" || stored === "ku") return stored;
  return "ar";
}

type I18nContextValue = {
  lang: Lang;
  dir: "rtl" | "ltr";
  setLang: (lang: Lang) => void;
  /** Translate a key; falls back to Arabic, then the raw key. */
  t: (key: string, params?: Record<string, string | number>) => string;
  /** Pick the right text from a server-side {ar,en,ku} object. */
  pick: (text: { ar?: string; en?: string; ku?: string } | null | undefined) => string;
};

const I18nContext = createContext<I18nContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);
  const { isAuthenticated } = useAuth();
  const updateProfile = useMutation(api.profiles.updateProfile);

  const dir: "rtl" | "ltr" = lang === "ar" ? "rtl" : "ltr";

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    window.localStorage.setItem(STORAGE_KEY, lang);
  }, [lang, dir]);

  const setLang = useCallback(
    (next: Lang) => {
      setLangState(next);
      if (isAuthenticated) {
        updateProfile({ language: next }).catch(() => {});
      }
    },
    [isAuthenticated, updateProfile],
  );

  const t = useCallback(
    (key: string, params?: Record<string, string | number>) => {
      let value =
        dictionaries[lang][key] ?? (ar as Record<string, string>)[key] ?? key;
      if (params) {
        for (const [k, v] of Object.entries(params)) {
          value = value.replace(`{${k}}`, String(v));
        }
      }
      return value;
    },
    [lang],
  );

  const pick = useCallback(
    (text: { ar?: string; en?: string; ku?: string } | null | undefined) => {
      if (!text) return "";
      return text[lang] ?? text.ar ?? "";
    },
    [lang],
  );

  const value = useMemo(
    () => ({ lang, dir, setLang, t, pick }),
    [lang, dir, setLang, t, pick],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (ctx === null) {
    throw new Error("useI18n must be used within LanguageProvider");
  }
  return ctx;
}
