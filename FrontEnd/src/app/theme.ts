/* ── Theme persistence ──────────────────────────────────────────────────────
   Mirrors the language helpers in i18n.tsx. The account's saved preference is
   the source of truth, but it only arrives once sign-in resolves, so the last
   choice made on this device is remembered too — otherwise every reload would
   flash the light theme before the preference lands, and logged-out visitors
   would lose their choice entirely. Storage can be unavailable (private
   windows, blocked site data), so every access is guarded. */
const STORAGE_KEY = "navora_theme";

export const readStoredTheme = (): boolean => {
  try {
    return localStorage.getItem(STORAGE_KEY) === "dark";
  } catch {
    return false;
  }
};

export const storeTheme = (isDark: boolean) => {
  try { localStorage.setItem(STORAGE_KEY, isDark ? "dark" : "light"); } catch { /* unavailable — fine */ }
};
