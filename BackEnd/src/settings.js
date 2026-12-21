import { query } from "./db.js";

/**
 * Platform settings the rest of the API acts on — the values an admin edits
 * under Settings → Platform, stored in the one-row `platform_settings` table.
 *
 * Read on demand rather than cached: it is a single primary-key lookup, and a
 * cache would mean a change made in the admin panel doesn't take effect until
 * the server restarts (or the cache expires) — exactly the "I changed it and
 * nothing happened" this module exists to prevent.
 */

/** Used only if the settings row has never been created, so a fresh database
 *  still behaves the way the site always has. */
export const DEFAULT_MAX_SEATS = 4;

/** How many seats, berths or cabins one booking may hold. */
export async function getMaxSeatsPerBooking() {
  const { rows } = await query("SELECT max_seats_per_booking FROM platform_settings WHERE id = 1");
  return rows[0]?.max_seats_per_booking ?? DEFAULT_MAX_SEATS;
}
