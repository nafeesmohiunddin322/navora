import express from "express";
import cors from "cors";
import { config, isVercel } from "./config.js";
import { assertConnection } from "./db.js";
import { authRouter } from "./routes/auth.js";
import { tripsRouter } from "./routes/trips.js";
import { profileRouter } from "./routes/profile.js";
import { busRouter } from "./routes/bus.js";
import { trainRouter } from "./routes/train.js";
import { airRouter } from "./routes/air.js";
import { launchRouter } from "./routes/launch.js";
import { bookingsRouter } from "./routes/bookings.js";
import { adminRouter } from "./routes/admin.js";
import { adminBusRouter } from "./routes/admin-bus.js";
import { adminTrainRouter } from "./routes/admin-train.js";
import { adminAirRouter } from "./routes/admin-air.js";
import { adminLaunchRouter } from "./routes/admin-launch.js";
import { adminOperatorsRouter } from "./routes/admin-operators.js";
import { adminUsersRouter } from "./routes/admin-users.js";
import { adminBookingsRouter } from "./routes/admin-bookings.js";
import { adminPaymentsRouter } from "./routes/admin-payments.js";
import { adminReportsRouter } from "./routes/admin-reports.js";
import { adminDashboardRouter } from "./routes/admin-dashboard.js";
import { adminSettingsRouter } from "./routes/admin-settings.js";
import { adminNotificationsRouter } from "./routes/admin-notifications.js";
import { offersRouter } from "./routes/offers.js";
import { settingsRouter } from "./routes/settings.js";
import { adminOffersRouter } from "./routes/admin-offers.js";
import { todaysOfferRouter } from "./routes/todays-offer.js";
import { adminTodaysOfferRouter } from "./routes/admin-todays-offer.js";
import { UPLOADS_DIR, useBlobStorage } from "./uploads.js";
import { verifyMailer } from "./mailer.js";
import { firebaseEnabled } from "./firebase.js";

const app = express();

app.use(
  cors({
    origin(origin, cb) {
      if (!origin || config.allowedOrigins.includes(origin.replace(/\/+$/, ""))) {
        return cb(null, true);
      }
      return cb(null, false);
    },
  })
);
app.use(express.json({ limit: "100kb" }));

// Local-dev static serving for disk-backed uploads (skipped on Vercel where
// uploads are stored in Vercel Blob and served directly from Blob URLs).
if (!isVercel) {
  app.use("/uploads", express.static(UPLOADS_DIR));
}

app.get("/", (_req, res) => res.json({ ok: true, service: "navora-api" }));
app.get("/api/health", (_req, res) => res.json({ ok: true, service: "navora-api" }));

app.use("/api/auth", authRouter);
app.use("/api/trips", tripsRouter);
app.use("/api/profile", profileRouter);
app.use("/api/bus", busRouter);
app.use("/api/train", trainRouter);
app.use("/api/air", airRouter);
app.use("/api/launch", launchRouter);
app.use("/api/bookings", bookingsRouter);
app.use("/api/admin/bus", adminBusRouter);
app.use("/api/admin/train", adminTrainRouter);
app.use("/api/admin/air", adminAirRouter);
app.use("/api/admin/launch", adminLaunchRouter);
app.use("/api/admin/operators", adminOperatorsRouter);
app.use("/api/admin/users", adminUsersRouter);
app.use("/api/admin/bookings", adminBookingsRouter);
app.use("/api/admin/payments", adminPaymentsRouter);
app.use("/api/admin/reports", adminReportsRouter);
app.use("/api/admin/dashboard", adminDashboardRouter);
app.use("/api/admin/settings", adminSettingsRouter);
app.use("/api/admin/notifications", adminNotificationsRouter);
app.use("/api/admin/offers", adminOffersRouter);
app.use("/api/admin/todays-offer", adminTodaysOfferRouter);
app.use("/api/offers", offersRouter);
app.use("/api/todays-offer", todaysOfferRouter);
app.use("/api/settings", settingsRouter);
app.use("/api/admin", adminRouter);

app.use((_req, res) => res.status(404).json({ error: "Not found" }));

// Anything a route passes to next(err) lands here. The real error stays in the
// server log; the client only ever sees a generic message.
app.use((err, _req, res, next) => {
  console.error("[api]", err);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: "Something went wrong on our end" });
});

export default app;

// Only start the HTTP listener and run boot-time checks in local development.
// On Vercel, the exported Express app is invoked directly by Fluid Compute.
if (!isVercel) {
  try {
    const info = await assertConnection();
    console.log(`  ✓ database: ${info.db} (as ${info.usr})`);
  } catch (err) {
    const hint =
      err.code === "3D000" || err.code === "28P01"
        ? "  → run `npm run db:setup` then `npm run db:migrate`"
        : "  → is the postgresql service running?";
    console.error(`\n  ✗ cannot reach database: ${err.message}\n${hint}\n`);
    process.exit(1);
  }

  // Not awaited: an SMTP server that is slow to answer shouldn't hold up the
  // API, and a failed login is reported rather than fatal — see mailer.js.
  verifyMailer();
  console.log(firebaseEnabled
    ? `  ✓ google/facebook sign-in: Firebase project ${config.firebase.projectId}`
    : "  • google/facebook sign-in: disabled (set FIREBASE_PROJECT_ID in .env)");
  console.log(useBlobStorage
    ? "  ✓ uploads: Vercel Blob"
    : "  • uploads: local disk (BackEnd/uploads)");

  app.listen(config.port, () => {
    console.log(`  ✓ Navora API on http://localhost:${config.port}`);
    console.log(`  ✓ allowing origins: ${config.allowedOrigins.join(", ")}\n`);
  });
}
