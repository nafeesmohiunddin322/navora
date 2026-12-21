// Shared display formatting so every screen — user-facing and admin — renders
// times the same way. Data stays in 24-hour "HH:MM" wherever it's stored,
// searched, sorted or compared (the bus API, mock data, <input type="time">
// values); this only converts at the point something is actually shown to a
// person.

/**
 * "07:00" → "7:00 AM", "19:30" → "7:30 PM", "00:15" → "12:15 AM".
 * Anything that isn't a plain 24-hour HH:MM string (already-formatted text,
 * "—", etc.) is returned unchanged rather than mangled.
 *
 * Passes `undefined`/`null`/`""` straight through (rather than coercing to
 * `""`) so call sites that fall back with `dep ?? "—"` keep working — an
 * empty string would short-circuit that `??` and print as blank instead.
 */
export function to12Hour<T extends string | null | undefined>(time: T): T {
  if (!time) return time;
  const m = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!m) return time;

  const h24 = Number(m[1]);
  const minutes = m[2];
  if (h24 > 23) return time;

  const suffix = h24 < 12 ? "AM" : "PM";
  const h12 = h24 % 12 || 12;
  return `${h12}:${minutes} ${suffix}` as T;
}

/** "07:00 → 14:15" style ranges, formatted on both sides at once. */
export function to12HourRange(from?: string | null, to?: string | null, sep = " → "): string {
  return `${to12Hour(from) ?? ""}${sep}${to12Hour(to) ?? ""}`;
}

/**
 * A full timestamp (Date, ISO string, or anything `new Date()` accepts) as a
 * 12-hour time, for admin tables that show "when" something happened rather
 * than a scheduled departure/arrival.
 */
export function formatClockTime(value: Date | string | number): string {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
}
