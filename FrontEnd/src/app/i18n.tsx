import React, { createContext, useContext } from "react";
import { STR, type Lang } from "@/app/app-types";

/**
 * The app's language, available to any component without prop-drilling.
 *
 * App.tsx owns the state and provides it here. Pages that already receive
 * `lang` as a prop (Home, the dashboard) keep working unchanged; this exists
 * for the leaf components beneath them — trip cards, the cancel dialog —
 * that never had a way to learn the language.
 */
export const LangContext = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({
  lang: "en", setLang: () => {},
});

/** Fills `{name}` placeholders in a translated template. */
export const fmt = (tpl: string, vars: Record<string, string | number>) =>
  tpl.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));

/**
 * Drops a React node — usually a <strong> — into a translated sentence at its
 * `{key}` placeholder. Needed because the two languages put the emphasised
 * word in different places: "confirmed for NV-123" becomes
 * "NV-123-এর বাতিল নিশ্চিত", so the markup can't be hard-wired around the text.
 */
export const slot = (tpl: string, key: string, node: React.ReactNode) => {
  const [before, after = ""] = tpl.split(`{${key}}`);
  return <>{before}{node}{after}</>;
};

export const useLang = () => {
  const { lang, setLang } = useContext(LangContext);
  return {
    lang, setLang,
    t: STR[lang],
    /** A number formatted for the active language — Bengali digits in বাংলা,
     *  matching the "৫০০+" style the homepage's Bengali copy already uses. */
    num: (n: number) => n.toLocaleString(lang === "bn" ? "bn-BD" : "en-US"),
  };
};

/* ── Persistence ────────────────────────────────────────────────────────────
   The account's saved preference is the source of truth, but it can only be
   read after sign-in resolves. Remembering the last choice on this device
   means the app boots straight into the right language — no English flash
   before the preference arrives — and logged-out visitors keep their choice
   too. Storage can be unavailable (private windows, blocked site data), so
   every access is guarded and falls back to English. */
const STORAGE_KEY = "navora_lang";

export const readStoredLang = (): Lang => {
  try {
    return localStorage.getItem(STORAGE_KEY) === "bn" ? "bn" : "en";
  } catch {
    return "en";
  }
};

export const storeLang = (lang: Lang) => {
  try { localStorage.setItem(STORAGE_KEY, lang); } catch { /* unavailable — fine */ }
};
