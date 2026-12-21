import { Router } from "express";
import { getMaxSeatsPerBooking } from "../settings.js";

/**
 * The few platform settings the public site needs to behave correctly:
 * GET /api/settings. No sign-in required — the passenger picker on the
 * homepage runs before anyone has an account.
 *
 * Deliberately a short allow-list, not the whole platform_settings row: that
 * row also holds the commission rate and other things visitors have no
 * business seeing. Anything added here is public.
 */
export const settingsRouter = Router();

settingsRouter.get("/", async (_req, res, next) => {
  try {
    res.json({ maxSeatsPerBooking: await getMaxSeatsPerBooking() });
  } catch (err) {
    next(err);
  }
});
