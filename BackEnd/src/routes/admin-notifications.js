import { Router } from "express";
import { query } from "../db.js";
import { requireAdmin } from "../middleware/auth.js";

/**
 * The admin panel's notification bell: /api/admin/notifications. Backed by
 * admin_notifications (real booking/payment/refund events, written by
 * notify.js from the routes that actually cause them) rather than the
 * hardcoded three-item mock the bell used to render.
 *
 * Which types come back is filtered by the requesting admin's own
 * notify_new_booking / notify_payment / notify_refund / notify_system
 * toggles on the Settings page — so those toggles do something real: turning
 * one off genuinely removes that category from this admin's feed.
 */
export const adminNotificationsRouter = Router();

adminNotificationsRouter.use(requireAdmin);

const TYPE_FOR_PREF = {
  notify_new_booking: "new_booking",
  notify_payment: "payment",
  notify_refund: "refund",
  notify_system: "system",
};

const LIMIT = 30;

adminNotificationsRouter.get("/", async (req, res, next) => {
  try {
    const prefRes = await query(
      `INSERT INTO admin_preferences (admin_id) VALUES ($1)
       ON CONFLICT (admin_id) DO UPDATE SET admin_id = EXCLUDED.admin_id
       RETURNING notify_new_booking, notify_payment, notify_refund, notify_system, notifications_read_at`,
      [req.auth.sub]
    );
    const pref = prefRes.rows[0];

    const enabledTypes = Object.entries(TYPE_FOR_PREF)
      .filter(([col]) => pref[col])
      .map(([, type]) => type);

    if (enabledTypes.length === 0) {
      return res.json({ notifications: [], unreadCount: 0 });
    }

    const { rows } = await query(
      `SELECT id, type, message, booking_ref, created_at
         FROM admin_notifications
        WHERE type = ANY($1)
        ORDER BY created_at DESC
        LIMIT $2`,
      [enabledTypes, LIMIT]
    );

    const notifications = rows.map((r) => ({
      id: String(r.id),
      type: r.type,
      message: r.message,
      bookingRef: r.booking_ref,
      createdAt: r.created_at,
      unread: r.created_at > pref.notifications_read_at,
    }));

    res.json({
      notifications,
      unreadCount: notifications.filter((n) => n.unread).length,
    });
  } catch (err) {
    next(err);
  }
});

adminNotificationsRouter.post("/read", async (req, res, next) => {
  try {
    await query(
      `INSERT INTO admin_preferences (admin_id, notifications_read_at) VALUES ($1, now())
       ON CONFLICT (admin_id) DO UPDATE SET notifications_read_at = now()`,
      [req.auth.sub]
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
