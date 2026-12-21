// Every URL in the app, in one place. Components link through these rather than
// hard-coding strings, so a path only ever changes here.

export const paths = {
  home: "/",
  login: "/login",
  staffLogin: "/staff-login",

  dashboard: (tab: DashboardTab = "upcoming") => `/dashboard/${tab}`,

  bus:    { results: "/bus/results",    seats: "/bus/seats" },
  train:  { results: "/train/results",  seats: "/train/seats" },
  air:    { results: "/air/results",    seats: "/air/seats", passenger: "/air/passenger" },
  launch: { results: "/launch/results", cabin: "/launch/cabin" },

  /** The "All routes" browse page from the homepage's Popular Routes section. */
  allRoutes: (mode: "bus" | "train" | "air" | "launch" = "bus") => `/routes/${mode}`,

  /** Every active offer — "View more" in the homepage's Offers section. `mode`
   *  pre-selects a filter tab; `code` scrolls to and highlights one offer. */
  allOffers: (opts: { mode?: "bus" | "train" | "air" | "launch"; code?: string } = {}) => {
    const q = new URLSearchParams();
    if (opts.mode) q.set("mode", opts.mode);
    if (opts.code) q.set("code", opts.code);
    const s = q.toString();
    return s ? `/offers?${s}` : "/offers";
  },

  booking: {
    passenger: "/booking/passenger",
    payment: "/booking/payment",
    confirmation: "/booking/confirmation",
    boardingPass: "/booking/boarding-pass",
  },

  admin: (section: AdminSection = "dashboard") => `/admin/${section}`,
} as const;

export type DashboardTab = "upcoming" | "past" | "profile";
export const DASHBOARD_TABS: DashboardTab[] = ["upcoming", "past", "profile"];

export type AdminSection =
  | "dashboard" | "bookings" | "routes" | "operators" | "offers" | "todaysOffer"
  | "users" | "payments" | "reports" | "settings";
export const ADMIN_SECTIONS: AdminSection[] = [
  "dashboard", "bookings", "routes", "operators", "offers", "todaysOffer",
  "users", "payments", "reports", "settings",
];

/** Where each mode's search results live, for "back to results" links. */
export const resultsPathFor = (mode: "bus" | "train" | "air" | "launch") =>
  ({ bus: paths.bus.results, train: paths.train.results,
     air: paths.air.results, launch: paths.launch.results }[mode]);

/** The seat/cabin step for each mode — the step just before passenger details. */
export const seatsPathFor = (mode: "bus" | "train" | "air" | "launch") =>
  ({ bus: paths.bus.seats, train: paths.train.seats,
     air: paths.air.seats, launch: paths.launch.cabin }[mode]);
