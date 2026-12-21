import { Router } from "express";
import { query } from "../db.js";
import { requireAdmin } from "../middleware/auth.js";

/**
 * The four "today" KPI cards on the admin Dashboard: /api/admin/dashboard.
 * Everything else on that page (the trend chart, recent bookings) reuses
 * the existing /api/admin/reports and /api/admin/bookings endpoints — this
 * one exists only for the numbers that are specifically about today vs
 * yesterday.
 */
export const adminDashboardRouter = Router();

adminDashboardRouter.use(requireAdmin);

adminDashboardRouter.get("/", async (_req, res, next) => {
  try {
    const now = new Date();
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);
    const yesterdayStart = new Date(todayStart);
    yesterdayStart.setDate(yesterdayStart.getDate() - 1);

    const { rows } = await query(
      `SELECT
         (SELECT count(*) FROM bookings WHERE created_at >= $1)::int AS bookings_today,
         (SELECT count(*) FROM bookings WHERE created_at >= $2 AND created_at < $1)::int AS bookings_yesterday,
         (SELECT coalesce(sum(total_amount), 0) FROM bookings
           WHERE created_at >= $1 AND status <> 'cancelled')::float AS revenue_today,
         (SELECT coalesce(sum(total_amount), 0) FROM bookings
           WHERE created_at >= $2 AND created_at < $1 AND status <> 'cancelled')::float AS revenue_yesterday,
         (SELECT count(*) FROM bookings WHERE status = 'cancelled' AND cancelled_at >= $1)::int AS cancellations_today,
         (SELECT count(*) FROM bookings
           WHERE status = 'cancelled' AND cancelled_at >= $2 AND cancelled_at < $1)::int AS cancellations_yesterday,
         (SELECT count(*) FROM users WHERE is_active)::int AS active_users,
         (SELECT count(*) FROM users)::int AS total_users`,
      [todayStart.toISOString(), yesterdayStart.toISOString()]
    );
    const r = rows[0];

    res.json({
      bookingsToday: r.bookings_today,
      bookingsYesterday: r.bookings_yesterday,
      revenueToday: r.revenue_today,
      revenueYesterday: r.revenue_yesterday,
      cancellationsToday: r.cancellations_today,
      cancellationsYesterday: r.cancellations_yesterday,
      activeUsers: r.active_users,
      totalUsers: r.total_users,
    });
  } catch (err) {
    next(err);
  }
});
