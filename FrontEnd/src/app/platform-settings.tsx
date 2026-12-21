import { createContext, useContext } from "react";

/**
 * Platform settings the public site follows, owned by the admin panel
 * (Settings → Platform) and served by GET /api/settings.
 *
 * App.tsx fetches them once and provides them here, so the homepage's
 * passenger picker, the booking flows and the launch cabin picker all read
 * the same value instead of each carrying its own hard-coded copy — the state
 * of affairs that left the admin's "Max Seats / Booking" changing nothing.
 *
 * The server enforces the limit regardless; this exists so the site doesn't
 * offer a choice the server would refuse.
 */

/** What the site has always allowed, used until the real value arrives. */
export const DEFAULT_MAX_SEATS = 4;

export const PlatformSettingsContext = createContext({ maxSeatsPerBooking: DEFAULT_MAX_SEATS });

export const usePlatformSettings = () => useContext(PlatformSettingsContext);

/* The last value seen is kept on this device, so the next visit starts from it
   rather than from the default: a link straight into a booking page (with
   ?pax=6, say) would otherwise be trimmed to the default for the moment before
   the fetch returns. Storage can be unavailable (private windows, blocked site
   data), so every access is guarded. */
const KEY = "navora_max_seats";

export const readStoredMaxSeats = (): number => {
  try {
    const n = Number(localStorage.getItem(KEY));
    return Number.isInteger(n) && n >= 1 && n <= 20 ? n : DEFAULT_MAX_SEATS;
  } catch {
    return DEFAULT_MAX_SEATS;
  }
};

export const storeMaxSeats = (n: number) => {
  try { localStorage.setItem(KEY, String(n)); } catch { /* unavailable — fine */ }
};
