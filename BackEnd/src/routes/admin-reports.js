import { Router } from "express";
import { query } from "../db.js";
import { requireAdmin } from "../middleware/auth.js";

/**
 * Platform-wide analytics for the admin Reports page: /api/admin/reports.
 *
 * "Bookings" counts every booking made in the window regardless of what
 * happened to it afterwards (a cancellation is still booking activity worth
 * reporting on); "Revenue" only counts what wasn't later cancelled, since a
 * cancelled booking's money doesn't stay on the books. Growth percentages
 * compare the requested window against the immediately preceding window of
 * the same length (e.g. the last 7 days vs the 7 days before that).
 */
export const adminReportsRouter = Router();

adminReportsRouter.use(requireAdmin);

const PERIOD_DAYS = { "7d": 7, "30d": 30, "90d": 90, year: 365 };
const MODES = ["bus", "train", "air", "launch"];
const zeroByMode = () => Object.fromEntries(MODES.map((m) => [m, 0]));

// Avoid toLocaleDateString's locale-dependent month abbreviation (en-GB's
// ICU data renders September as "Sept", not "Sep" like every other month,
// which would stick out next to the "07 Sep 2026" format used everywhere else).
const MONTH_ABBR = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const fmtDay = (d) => `${String(d.getDate()).padStart(2, "0")} ${MONTH_ABBR[d.getMonth()]}`;

adminReportsRouter.get("/", async (req, res, next) => {
  const period = PERIOD_DAYS[req.query.period] ? String(req.query.period) : "30d";
  const days = PERIOD_DAYS[period];

  // [start, now) is the requested window; [prevStart, start) is the same
  // length immediately before it, used only to compute growth percentages.
  const now = new Date();
  const start = new Date(now);
  start.setDate(start.getDate() - (days - 1));
  start.setHours(0, 0, 0, 0);
  const prevStart = new Date(start);
  prevStart.setDate(prevStart.getDate() - days);

  try {
    const [dailyRes, priorRes, routesRes, priorRoutesRes] = await Promise.all([
      query(
        `SELECT b.created_at::date AS day, r.mode, count(*)::int AS n,
                coalesce(sum(CASE WHEN b.status <> 'cancelled' THEN b.total_amount ELSE 0 END), 0)::float AS rev
           FROM bookings b JOIN trips t ON t.id = b.trip_id JOIN routes r ON r.id = t.route_id
          WHERE b.created_at >= $1
          GROUP BY 1, 2`,
        [start.toISOString()]
      ),
      query(
        `SELECT r.mode, count(*)::int AS n,
                coalesce(sum(CASE WHEN b.status <> 'cancelled' THEN b.total_amount ELSE 0 END), 0)::float AS rev
           FROM bookings b JOIN trips t ON t.id = b.trip_id JOIN routes r ON r.id = t.route_id
          WHERE b.created_at >= $1 AND b.created_at < $2
          GROUP BY r.mode`,
        [prevStart.toISOString(), start.toISOString()]
      ),
      query(
        `SELECT CASE WHEN o.kind = 'airport' THEN o.city ELSE o.name END AS "from",
                CASE WHEN d.kind = 'airport' THEN d.city ELSE d.name END AS "to",
                r.mode,
                count(*)::int AS bookings,
                coalesce(sum(CASE WHEN b.status <> 'cancelled' THEN b.total_amount ELSE 0 END), 0)::float AS revenue
           FROM bookings b JOIN trips t ON t.id = b.trip_id JOIN routes r ON r.id = t.route_id
           JOIN locations o ON o.id = r.origin_id JOIN locations d ON d.id = r.destination_id
          WHERE b.created_at >= $1
          GROUP BY 1, 2, r.mode
          ORDER BY bookings DESC
          LIMIT 8`,
        [start.toISOString()]
      ),
      query(
        `SELECT CASE WHEN o.kind = 'airport' THEN o.city ELSE o.name END AS "from",
                CASE WHEN d.kind = 'airport' THEN d.city ELSE d.name END AS "to",
                r.mode, count(*)::int AS bookings
           FROM bookings b JOIN trips t ON t.id = b.trip_id JOIN routes r ON r.id = t.route_id
           JOIN locations o ON o.id = r.origin_id JOIN locations d ON d.id = r.destination_id
          WHERE b.created_at >= $1 AND b.created_at < $2
          GROUP BY 1, 2, r.mode`,
        [prevStart.toISOString(), start.toISOString()]
      ),
    ]);

    // Zero-filled daily series so the chart has one point per calendar day
    // even on days with no bookings, rather than a gap.
    const byDay = new Map();
    for (const r of dailyRes.rows) {
      const key = r.day.toISOString().slice(0, 10);
      byDay.set(key, { ...(byDay.get(key) ?? zeroByMode()), [r.mode]: r.n });
    }
    const revenueByMode = zeroByMode();
    for (const r of dailyRes.rows) revenueByMode[r.mode] = (revenueByMode[r.mode] ?? 0) + r.rev;

    const daily = [];
    for (let i = 0; i < days; i++) {
      const d = new Date(start);
      d.setDate(d.getDate() + i);
      const key = d.toISOString().slice(0, 10);
      daily.push({ d: fmtDay(d), ...(byDay.get(key) ?? zeroByMode()) });
    }

    const bookingsByMode = zeroByMode();
    for (const day of daily) for (const m of MODES) bookingsByMode[m] += day[m];

    const priorByMode = zeroByMode();
    const priorRevenueByMode = zeroByMode();
    for (const r of priorRes.rows) { priorByMode[r.mode] = r.n; priorRevenueByMode[r.mode] = r.rev; }

    const totalBookings = MODES.reduce((s, m) => s + bookingsByMode[m], 0);
    const totalRevenue = MODES.reduce((s, m) => s + revenueByMode[m], 0);
    const priorTotalBookings = MODES.reduce((s, m) => s + priorByMode[m], 0);
    const priorTotalRevenue = MODES.reduce((s, m) => s + priorRevenueByMode[m], 0);
    const avgBookingValue = totalBookings ? Math.round(totalRevenue / totalBookings) : 0;
    const priorAvgBookingValue = priorTotalBookings ? Math.round(priorTotalRevenue / priorTotalBookings) : 0;

    // null growth (rather than +100%) when there's nothing in the prior
    // window to compare against — "new" reads more honestly than a spike.
    const growthPct = (cur, prior) => (prior > 0 ? ((cur - prior) / prior) * 100 : cur > 0 ? null : 0);

    const leadingMode = MODES.reduce((a, b) => (bookingsByMode[b] > bookingsByMode[a] ? b : a), MODES[0]);

    const priorRouteMap = new Map(
      priorRoutesRes.rows.map((r) => [`${r.from}|${r.to}|${r.mode}`, r.bookings])
    );
    const topRoutes = routesRes.rows.map((r) => {
      const prior = priorRouteMap.get(`${r.from}|${r.to}|${r.mode}`) ?? 0;
      return {
        from: r.from, to: r.to, mode: r.mode,
        bookings: r.bookings, revenue: r.revenue,
        growthPct: growthPct(r.bookings, prior),
      };
    });

    res.json({
      period,
      daily,
      revenueByMode,
      bookingsByMode,
      totalRevenue,
      totalBookings,
      avgBookingValue,
      revenueGrowthPct: growthPct(totalRevenue, priorTotalRevenue),
      bookingsGrowthPct: growthPct(totalBookings, priorTotalBookings),
      avgValueGrowthPct: growthPct(avgBookingValue, priorAvgBookingValue),
      leadingMode: {
        mode: leadingMode,
        pct: totalBookings ? Math.round((bookingsByMode[leadingMode] / totalBookings) * 100) : 0,
      },
      topRoutes,
    });
  } catch (err) {
    next(err);
  }
});
