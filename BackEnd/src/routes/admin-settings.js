import { Router } from "express";
import { z } from "zod";
import { query } from "../db.js";
import { requireAdmin, signToken } from "../middleware/auth.js";

/**
 * The admin Settings page's notification preferences, platform-wide config,
 * and "sign out everywhere" action: /api/admin/settings/*.
 *
 * Profile editing and password changes aren't here — they're the exact same
 * operation as a traveller's own account, so the Settings page calls the
 * existing /api/profile and /api/profile/password endpoints with the admin's
 * own bearer token rather than duplicating that logic.
 */
export const adminSettingsRouter = Router();

adminSettingsRouter.use(requireAdmin);

function fieldErrors(err) {
  const out = {};
  for (const issue of err.issues) {
    const key = issue.path[0];
    if (key && !out[key]) out[key] = issue.message;
  }
  return out;
}

/* ── Notification preferences ───────────────────────────────────────────── */

const publicNotifs = (row) => ({
  newBooking: row.notify_new_booking,
  paymentAlert: row.notify_payment,
  refundRequest: row.notify_refund,
  systemAlert: row.notify_system,
  dailyReport: row.notify_daily_report,
  weeklyDigest: row.notify_weekly_digest,
  smsAlerts: row.notify_sms,
  appPush: row.notify_app_push,
});

const notifsSchema = z.object({
  newBooking: z.boolean().optional(),
  paymentAlert: z.boolean().optional(),
  refundRequest: z.boolean().optional(),
  systemAlert: z.boolean().optional(),
  dailyReport: z.boolean().optional(),
  weeklyDigest: z.boolean().optional(),
  smsAlerts: z.boolean().optional(),
  appPush: z.boolean().optional(),
});

adminSettingsRouter.get("/notifications", async (req, res, next) => {
  try {
    // Defaults are written on first read so the row always exists afterwards,
    // the same trick /api/profile/preferences uses for travellers.
    const { rows } = await query(
      `INSERT INTO admin_preferences (admin_id) VALUES ($1)
       ON CONFLICT (admin_id) DO UPDATE SET admin_id = EXCLUDED.admin_id
       RETURNING *`,
      [req.auth.sub]
    );
    res.json({ notifications: publicNotifs(rows[0]) });
  } catch (err) {
    next(err);
  }
});

adminSettingsRouter.patch("/notifications", async (req, res, next) => {
  const parsed = notifsSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Validation failed", fields: fieldErrors(parsed.error) });
  }
  const p = parsed.data;

  try {
    const { rows } = await query(
      `INSERT INTO admin_preferences
         (admin_id, notify_new_booking, notify_payment, notify_refund, notify_system,
          notify_daily_report, notify_weekly_digest, notify_sms, notify_app_push)
       VALUES ($1, COALESCE($2,TRUE), COALESCE($3,TRUE), COALESCE($4,TRUE), COALESCE($5,TRUE),
                   COALESCE($6,FALSE), COALESCE($7,FALSE), COALESCE($8,FALSE), COALESCE($9,TRUE))
       ON CONFLICT (admin_id) DO UPDATE SET
         notify_new_booking   = COALESCE($2, admin_preferences.notify_new_booking),
         notify_payment       = COALESCE($3, admin_preferences.notify_payment),
         notify_refund        = COALESCE($4, admin_preferences.notify_refund),
         notify_system        = COALESCE($5, admin_preferences.notify_system),
         notify_daily_report  = COALESCE($6, admin_preferences.notify_daily_report),
         notify_weekly_digest = COALESCE($7, admin_preferences.notify_weekly_digest),
         notify_sms           = COALESCE($8, admin_preferences.notify_sms),
         notify_app_push      = COALESCE($9, admin_preferences.notify_app_push),
         updated_at           = now()
       RETURNING *`,
      [
        req.auth.sub,
        p.newBooking ?? null, p.paymentAlert ?? null, p.refundRequest ?? null, p.systemAlert ?? null,
        p.dailyReport ?? null, p.weeklyDigest ?? null, p.smsAlerts ?? null, p.appPush ?? null,
      ]
    );
    res.json({ notifications: publicNotifs(rows[0]) });
  } catch (err) {
    next(err);
  }
});

/* ── Platform settings ───────────────────────────────────────────────────── */

const publicPlatform = (row) => ({
  commissionPct: Number(row.commission_pct),
  currency: row.currency,
  timezone: row.timezone,
  maxSeatsPerBooking: row.max_seats_per_booking,
  bookingWindowDays: row.booking_window_days,
  cancellationPolicy: row.cancellation_policy,
});

const platformSchema = z.object({
  commissionPct: z.coerce.number().min(0, "Must be 0 or more").max(100, "Must be 100 or less").optional(),
  currency: z.string().trim().min(1).max(40).optional(),
  timezone: z.string().trim().min(1).max(40).optional(),
  maxSeatsPerBooking: z.coerce.number().int().min(1, "Must be at least 1").max(20, "That looks too high").optional(),
  bookingWindowDays: z.coerce.number().int().min(1, "Must be at least 1 day").max(365, "That looks too long").optional(),
  cancellationPolicy: z.string().trim().min(1, "Required").max(2000).optional(),
});

adminSettingsRouter.get("/platform", async (_req, res, next) => {
  try {
    const { rows } = await query(
      `INSERT INTO platform_settings (id) VALUES (1)
       ON CONFLICT (id) DO UPDATE SET id = EXCLUDED.id
       RETURNING *`
    );
    res.json({ platform: publicPlatform(rows[0]) });
  } catch (err) {
    next(err);
  }
});

adminSettingsRouter.patch("/platform", async (req, res, next) => {
  const parsed = platformSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Validation failed", fields: fieldErrors(parsed.error) });
  }
  const p = parsed.data;

  try {
    const { rows } = await query(
      `INSERT INTO platform_settings
         (id, commission_pct, currency, timezone, max_seats_per_booking, booking_window_days, cancellation_policy)
       VALUES (1, COALESCE($1,3.5), COALESCE($2,'BDT (Bangladeshi Taka)'), COALESCE($3,'Asia/Dhaka (UTC+6)'),
                  COALESCE($4,4), COALESCE($5,90), COALESCE($6,''))
       ON CONFLICT (id) DO UPDATE SET
         commission_pct        = COALESCE($1, platform_settings.commission_pct),
         currency              = COALESCE($2, platform_settings.currency),
         timezone              = COALESCE($3, platform_settings.timezone),
         max_seats_per_booking = COALESCE($4, platform_settings.max_seats_per_booking),
         booking_window_days   = COALESCE($5, platform_settings.booking_window_days),
         cancellation_policy   = COALESCE($6, platform_settings.cancellation_policy),
         updated_at            = now()
       RETURNING *`,
      [
        p.commissionPct ?? null, p.currency ?? null, p.timezone ?? null,
        p.maxSeatsPerBooking ?? null, p.bookingWindowDays ?? null, p.cancellationPolicy ?? null,
      ]
    );
    res.json({ platform: publicPlatform(rows[0]) });
  } catch (err) {
    next(err);
  }
});

/* ── POST /api/admin/settings/clear-sessions ────────────────────────────── */
// Signs this admin out of every other session by invalidating every token
// issued before now (the same mechanism a password change already uses) —
// then hands back a fresh token so the tab that asked for this stays signed in.

adminSettingsRouter.post("/clear-sessions", async (req, res, next) => {
  try {
    const { rows } = await query(
      `UPDATE users SET password_changed_at = now()
        WHERE id = $1
      RETURNING id, email, role`,
      [req.auth.sub]
    );
    if (!rows[0]) return res.status(404).json({ error: "Account no longer exists" });
    res.json({ ok: true, token: signToken(rows[0]) });
  } catch (err) {
    next(err);
  }
});
