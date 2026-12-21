// Thin client for the Navora API. Every network call in the app goes through
// here so the token handling and error shape live in exactly one place.

import type {
  TripRecord, BusResult, Seat, BusTrip, SeatLayout, BookingReceipt,
  TrainResult, Berth, TrainSeat, FlightResult, AirSeat, LaunchResult, LaunchUnit,
} from "@/app/app-types";

export type { BusTrip, SeatLayout, BookingReceipt };

/** One promo code as the homepage's "Offers for you" section sees it. */
export interface PublicOffer {
  id: string; code: string; badgeLabel: string; title: string;
  mode: "bus" | "train" | "air" | "launch" | null;
  paymentMethod: "card" | "bkash" | "nagad" | "rocket" | null;
  discountType: "flat" | "percent";
  discountValue: number; maxDiscount: number | null; minAmount: number;
  validUntil: string | null;
}

/** One "Today's Offer" announcement as a visitor sees it. Purely
 *  presentational — `code` is text to note down, not something this app
 *  redeems, so it carries no discount maths. */
export interface PublicTodaysOffer {
  id: string; title: string; subtitle: string | null;
  /** A path under /uploads — pass through `uploadSrc()` before using it. */
  imageUrl: string | null;
  code: string | null;
}

/** The same announcement in the admin table. `live` is "showing right now",
 *  which is `active` AND inside the start/end window — the two differ whenever
 *  staff switch something on ahead of time or leave an expired one on. */
export interface AdminTodaysOffer extends PublicTodaysOffer {
  startsAt: string | null; endsAt: string | null;
  active: boolean; live: boolean;
}

/** The image is uploaded separately, and `live` is derived, so neither is
 *  something the form sends. */
export type AdminTodaysOfferInput = Omit<AdminTodaysOffer, "id" | "imageUrl" | "live">;

/** What POST /api/offers/apply confirms — a preview only, re-checked again
 *  server-side at the moment a bus/train booking is actually paid for. */
export interface AppliedOffer { code: string; title: string; discount: number; total: number }

/** An offer as the admin Offers page sees it — every one, active or not. */
export interface AdminOffer {
  id: string; code: string; badgeLabel: string; title: string;
  mode: "bus" | "train" | "air" | "launch" | null;
  paymentMethod: "card" | "bkash" | "nagad" | "rocket" | null;
  discountType: "flat" | "percent";
  discountValue: number; maxDiscount: number | null; minAmount: number;
  validFrom: string | null; validUntil: string | null;
  active: boolean; timesUsed: number;
}

export type AdminOfferInput = Omit<AdminOffer, "id" | "timesUsed">;

/** One dated train departure's seat map for a single fare class, as returned
 *  by GET /api/train/trips/:tripId/classes/:fareClassId. */
export interface TrainTrip {
  id: string; date: string; name: string; number: string;
  from: string; to: string;
  departure: string; arrival: string; duration: string;
  fareClassId: string; classLabel: string; classCode: string; price: number;
}

/** One dated flight departure's seat map for a single cabin, as returned by
 *  GET /api/air/trips/:tripId/classes/:fareClassId. */
export interface AirTrip {
  id: string; date: string; airline: string; flightNumber: string;
  from: string; to: string;
  departure: string; arrival: string; duration: string;
  fareClassId: string; classLabel: string; classCode: string; price: number; baggage: string;
}

/** One dated launch departure's unit map for a single class, as returned by
 *  GET /api/launch/trips/:tripId/classes/:fareClassId. */
export interface LaunchTrip {
  id: string; date: string; name: string; operator: string;
  from: string; to: string;
  departure: string; arrival: string; duration: string;
  fareClassId: string; classCode: string; classLabel: string; classLabelBn: string;
  price: number; unitLabel: string; description: string; amenities: string[]; capacity: number;
}

const BASE = (import.meta.env.VITE_API_URL || "http://localhost:4000").replace(/\/+$/, "");
const TOKEN_KEY = "navora_token";
// Staff tokens live in sessionStorage so an admin session ends with the tab.
const ADMIN_TOKEN_KEY = "navora_admin_token";

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: "user" | "admin";
  /** A path under /uploads (e.g. "/uploads/avatars/3-xxxx.jpg"), or null. Pass
   *  through `avatarSrc()` before using it in an <img> — it isn't a full URL. */
  avatarUrl: string | null;
  createdAt: string;
  /** False for a traveller who joined through Google and hasn't set a password
   *  yet — the profile page then offers "Set a password" instead of "Change". */
  hasPassword?: boolean;
}

/** Turns a stored upload URL (absolute Vercel Blob https:// URL or relative
 *  local /uploads path) into something an <img> can load. */
export const uploadSrc = (url?: string | null): string | undefined => {
  if (!url) return undefined;
  if (/^https?:\/\//i.test(url) || url.startsWith("data:") || url.startsWith("blob:")) return url;
  return `${BASE}${url.startsWith("/") ? url : `/${url}`}`;
};

/** Turns the stored relative avatar path into something an <img> can load. */
export const avatarSrc = uploadSrc;

/** Thrown for any non-2xx response. `fields` maps a form field to its message. */
export class ApiError extends Error {
  fields: Record<string, string>;
  status: number;
  /** The full error body, for the extra keys a route may add (e.g. takenSeat). */
  body: Record<string, unknown>;
  /** Set when a booking failed because a seat was claimed first. */
  takenSeat?: string;

  constructor(message: string, status: number, body: Record<string, unknown> = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
    this.fields = (body.fields as Record<string, string>) ?? {};
    if (typeof body.takenSeat === "string") this.takenSeat = body.takenSeat;
  }
}

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t: string) => localStorage.setItem(TOKEN_KEY, t);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

export const getAdminToken = () => sessionStorage.getItem(ADMIN_TOKEN_KEY);
export const setAdminToken = (t: string) => sessionStorage.setItem(ADMIN_TOKEN_KEY, t);
export const clearAdminToken = () => sessionStorage.removeItem(ADMIN_TOKEN_KEY);

export interface AdminUser { id: string; fullName: string; email: string; phone: string | null; role: "admin" }

/** A bus route as the admin panel sees it, including live booking counts. */
export interface AdminBusRoute {
  id: string; operator: string; color: string;
  from: string; to: string;
  departure: string; arrival: string; overnight: boolean; duration: string;
  type: string; price: number;
  capacity: number; layout: "2+2" | "2+1"; rows: number;
  amenities: string[]; express: boolean;
  boardingPoints: string[]; droppingPoints: string[];
  active: boolean;
  upcomingBookings: number; totalBookings: number;
}

export type AdminBusRouteInput = Pick<AdminBusRoute,
  "operator" | "from" | "to" | "departure" | "arrival" | "type" | "price" |
  "layout" | "rows" | "amenities" | "express" | "boardingPoints" | "droppingPoints" | "active">;

/** One fare class on an admin-managed train route. */
export interface AdminTrainClass { id: string; code: string; label: string; price: number }

/** A train route as the admin panel sees it. Unlike bus, there's no operator
 *  field — Bangladesh Railway is the single national operator, and trains
 *  are told apart by name/number, not by who runs them. */
export interface AdminTrainRoute {
  id: string; name: string; number: string;
  from: string; to: string;
  departure: string; arrival: string; overnight: boolean; duration: string;
  operatingDays: string;
  classes: AdminTrainClass[];
  active: boolean;
  upcomingBookings: number; totalBookings: number;
}

export interface AdminTrainRouteInput {
  name: string; number: string; from: string; to: string;
  departure: string; arrival: string; operatingDays: string;
  classes: { code: string; price: number }[];
  active: boolean;
}

export interface AdminTrainOptions {
  stations: string[];
  classes: { code: string; label: string }[];
}

/** One cabin on an admin-managed flight route. */
export interface AdminAirCabin { id: string; code: string; label: string; price: number; baggage: string; refundable: boolean }

/** A flight route as the admin panel sees it. Airlines own their own routes,
 *  the same way bus companies do — unlike train's single national operator. */
export interface AdminAirRoute {
  id: string; operator: string; color: string;
  flightNumber: string; aircraft: string;
  from: string; to: string; fromCode: string; toCode: string;
  departure: string; arrival: string; overnight: boolean; duration: string;
  cabins: AdminAirCabin[];
  active: boolean;
  upcomingBookings: number; totalBookings: number;
}

export interface AdminAirRouteInput {
  operator: string; flightNumber: string; aircraft?: string;
  from: string; to: string; departure: string; arrival: string;
  cabins: { code: string; price: number; baggage: string; refundable: boolean }[];
  active: boolean;
}

export interface AdminAirOptions {
  operators: { name: string; color: string }[];
  airports: { code: string; city: string; name: string }[];
  cabins: { code: string; label: string }[];
}

/** One class on an admin-managed launch route. */
export interface AdminLaunchClass {
  id: string; code: string; label: string; labelBn: string;
  price: number; capacity: number; unitLabel: string;
  description: string; amenities: string[];
}

/** A launch route as the admin panel sees it. Launch companies own their
 *  own vessels, the same way bus companies own their own coaches. */
export interface AdminLaunchRoute {
  id: string; operator: string; color: string; name: string;
  from: string; to: string;
  departure: string; arrival: string; overnight: boolean; duration: string;
  operatingDays: string;
  classes: AdminLaunchClass[];
  active: boolean;
  upcomingBookings: number; totalBookings: number;
}

export interface AdminLaunchRouteInput {
  operator: string; name: string; from: string; to: string;
  departure: string; arrival: string; operatingDays: string;
  classes: { code: string; price: number; capacity: number; description: string; amenities: string[] }[];
  active: boolean;
}

export interface AdminLaunchOptions {
  operators: { name: string; color: string }[];
  ghats: string[];
  classes: { code: string; label: string; labelBn: string; unitLabel: string }[];
}

/** An operator (bus company, Bangladesh Railway, an airline, a launch
 *  company) as the admin Operators page sees it, across every mode. */
export interface AdminOperator {
  id: string; name: string; mode: "bus" | "train" | "air" | "launch";
  color: string; rating: number; active: boolean;
  activeRoutes: number; totalBookings: number;
}

export type AdminOperatorInput = Partial<Pick<AdminOperator, "name" | "rating" | "color" | "active">>;

/** A traveller account as the admin Users page sees it. */
export interface AdminAppUser {
  id: string; name: string; email: string; phone: string | null;
  active: boolean; joinDate: string; totalBookings: number;
}

/** One booking as the admin Bookings page sees it, across every mode. */
export interface AdminBooking {
  id: string; passenger: string;
  mode: "bus" | "train" | "air" | "launch";
  operator: string; from: string; to: string;
  date: string; time: string; class: string; seatClass: string;
  amount: number; status: "confirmed" | "pending" | "cancelled" | "refunded";
}

/** One payment as the admin Payments page sees it. The simulated checkout
 *  always records an immediate 'success', so "refunded" only ever shows up
 *  here when the booking behind it was later cancelled. */
export interface AdminPayment {
  id: string; txnRef: string; bookingRef: string; passenger: string;
  method: "card" | "bkash" | "nagad" | "rocket";
  amount: number; status: "success" | "pending" | "refunded" | "failed";
  date: string; time: string;
}

/** One mode's tally, keyed the same way across every field below. */
export type ModeTally = Record<"bus" | "train" | "air" | "launch", number>;

/** One row of the admin Reports "Top Routes" leaderboard. `growthPct` is
 *  null when the route had no bookings in the prior period to compare
 *  against — the page shows "New" rather than a fabricated spike. */
export interface AdminTopRoute {
  from: string; to: string; mode: "bus" | "train" | "air" | "launch";
  bookings: number; revenue: number; growthPct: number | null;
}

/** The admin Reports page's full dataset for one period, as returned by
 *  GET /api/admin/reports?period=7d|30d|90d|year. */
export interface AdminReport {
  period: "7d" | "30d" | "90d" | "year";
  daily: ({ d: string } & ModeTally)[];
  revenueByMode: ModeTally;
  bookingsByMode: ModeTally;
  totalRevenue: number;
  totalBookings: number;
  avgBookingValue: number;
  revenueGrowthPct: number | null;
  bookingsGrowthPct: number | null;
  avgValueGrowthPct: number | null;
  leadingMode: { mode: "bus" | "train" | "air" | "launch"; pct: number };
  topRoutes: AdminTopRoute[];
}

/** The admin Dashboard's four "today" KPI cards, as returned by
 *  GET /api/admin/dashboard. Everything else on that page (the trend chart,
 *  recent bookings) is drawn from adminReports()/adminBookings() instead. */
export interface AdminDashboardSummary {
  bookingsToday: number; bookingsYesterday: number;
  revenueToday: number; revenueYesterday: number;
  cancellationsToday: number; cancellationsYesterday: number;
  activeUsers: number; totalUsers: number;
}

export interface AdminBusOptions {
  operators: { name: string; color: string }[];
  cities: string[];
  stops: Record<string, string[]>;
}

/** The admin Settings page's ops-desk notification toggles, one row per admin. */
export interface AdminNotificationPrefs {
  newBooking: boolean;
  paymentAlert: boolean;
  refundRequest: boolean;
  systemAlert: boolean;
  dailyReport: boolean;
  weeklyDigest: boolean;
  smsAlerts: boolean;
  appPush: boolean;
}

/** The single platform-wide config row the admin Settings page edits. */
export interface AdminPlatformSettings {
  commissionPct: number;
  currency: string;
  timezone: string;
  maxSeatsPerBooking: number;
  bookingWindowDays: number;
  cancellationPolicy: string;
}

/** One row of the admin panel's notification bell feed. */
export interface AdminNotification {
  id: string;
  type: "new_booking" | "payment" | "refund" | "system";
  message: string;
  bookingRef: string | null;
  createdAt: string;
  unread: boolean;
}

/** One row of the bus timetable, not tied to any travel date — for browsing. */
export interface BusRouteSummary {
  id: string; operator: string; type: string;
  from: string; to: string;
  departure: string; arrival: string; duration: string;
  price: number; rating: number;
  amenities: string[]; color: string; express: boolean;
}

async function request<T>(path: string, init: RequestInit = {}, as: "user" | "admin" = "user"): Promise<T> {
  // Traveller and staff sessions are kept apart, so signing into the admin
  // panel never replaces — or leaks into — the customer site's session.
  const token = as === "admin" ? getAdminToken() : getToken();

  // A FormData body (file uploads) must NOT get an explicit Content-Type —
  // the browser sets one itself, including the multipart boundary, only if
  // the header is left for it to fill in.
  const isFormData = init.body instanceof FormData;

  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...init,
      headers: {
        ...(isFormData ? {} : { "Content-Type": "application/json" }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...init.headers,
      },
    });
  } catch {
    throw new ApiError("Can't reach the server. Please check your connection and try again.", 0);
  }

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(body.error ?? `Request failed (${res.status})`, res.status, body);
  }
  return body as T;
}

export interface Preferences {
  notifySms: boolean;
  notifyEmail: boolean;
  notifyOffers: boolean;
  theme: "light" | "dark";
  language: "en" | "bn";
}

export interface TripStats {
  total: number;
  upcoming: number;
  modesUsed: number;
  totalSpent: number;
}

interface AuthResponse { token: string; user: AuthUser }

export const api = {
  signup(input: { fullName: string; email: string; password: string; phone?: string }) {
    return request<AuthResponse>("/api/auth/signup", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  login(input: { email: string; password: string }) {
    return request<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  /** Exchanges the Firebase ID token from the Google popup for a Navora
   *  session — same response as login(), plus whether the account is new. */
  firebaseLogin(idToken: string) {
    return request<AuthResponse & { created: boolean }>("/api/auth/firebase", {
      method: "POST",
      body: JSON.stringify({ idToken }),
    });
  },

  me() {
    return request<{ user: AuthUser }>("/api/auth/me");
  },

  /* ── Admin ─────────────────────────────────────────────────────────── */

  adminLogin(input: { email: string; password: string }) {
    return request<{ token: string; admin: AdminUser }>("/api/admin/login", {
      method: "POST",
      body: JSON.stringify(input),
    }, "admin");
  },

  adminMe() {
    return request<{ admin: AdminUser }>("/api/admin/me", {}, "admin");
  },

  adminBusOptions() {
    return request<AdminBusOptions>("/api/admin/bus/options", {}, "admin");
  },

  adminBusRoutes() {
    return request<{ routes: AdminBusRoute[] }>("/api/admin/bus/routes", {}, "admin");
  },

  adminCreateBusRoute(input: AdminBusRouteInput) {
    return request<{ route: AdminBusRoute }>("/api/admin/bus/routes", {
      method: "POST", body: JSON.stringify(input),
    }, "admin");
  },

  adminUpdateBusRoute(id: string, input: AdminBusRouteInput) {
    return request<{ route: AdminBusRoute }>(`/api/admin/bus/routes/${encodeURIComponent(id)}`, {
      method: "PATCH", body: JSON.stringify(input),
    }, "admin");
  },

  adminSetBusRouteActive(id: string, active: boolean) {
    return request<{ route: AdminBusRoute }>(`/api/admin/bus/routes/${encodeURIComponent(id)}`, {
      method: "PATCH", body: JSON.stringify({ active }),
    }, "admin");
  },

  adminDeleteBusRoute(id: string) {
    return request<{ ok: true }>(`/api/admin/bus/routes/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }, "admin");
  },

  adminTrainOptions() {
    return request<AdminTrainOptions>("/api/admin/train/options", {}, "admin");
  },

  adminTrainRoutes() {
    return request<{ routes: AdminTrainRoute[] }>("/api/admin/train/routes", {}, "admin");
  },

  adminCreateTrainRoute(input: AdminTrainRouteInput) {
    return request<{ route: AdminTrainRoute }>("/api/admin/train/routes", {
      method: "POST", body: JSON.stringify(input),
    }, "admin");
  },

  adminUpdateTrainRoute(id: string, input: AdminTrainRouteInput) {
    return request<{ route: AdminTrainRoute }>(`/api/admin/train/routes/${encodeURIComponent(id)}`, {
      method: "PATCH", body: JSON.stringify(input),
    }, "admin");
  },

  adminSetTrainRouteActive(id: string, active: boolean) {
    return request<{ route: AdminTrainRoute }>(`/api/admin/train/routes/${encodeURIComponent(id)}`, {
      method: "PATCH", body: JSON.stringify({ active }),
    }, "admin");
  },

  adminDeleteTrainRoute(id: string) {
    return request<{ ok: true }>(`/api/admin/train/routes/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }, "admin");
  },

  adminAirOptions() {
    return request<AdminAirOptions>("/api/admin/air/options", {}, "admin");
  },

  adminAirRoutes() {
    return request<{ routes: AdminAirRoute[] }>("/api/admin/air/routes", {}, "admin");
  },

  adminCreateAirRoute(input: AdminAirRouteInput) {
    return request<{ route: AdminAirRoute }>("/api/admin/air/routes", {
      method: "POST", body: JSON.stringify(input),
    }, "admin");
  },

  adminUpdateAirRoute(id: string, input: AdminAirRouteInput) {
    return request<{ route: AdminAirRoute }>(`/api/admin/air/routes/${encodeURIComponent(id)}`, {
      method: "PATCH", body: JSON.stringify(input),
    }, "admin");
  },

  adminSetAirRouteActive(id: string, active: boolean) {
    return request<{ route: AdminAirRoute }>(`/api/admin/air/routes/${encodeURIComponent(id)}`, {
      method: "PATCH", body: JSON.stringify({ active }),
    }, "admin");
  },

  adminDeleteAirRoute(id: string) {
    return request<{ ok: true }>(`/api/admin/air/routes/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }, "admin");
  },

  adminLaunchOptions() {
    return request<AdminLaunchOptions>("/api/admin/launch/options", {}, "admin");
  },

  adminLaunchRoutes() {
    return request<{ routes: AdminLaunchRoute[] }>("/api/admin/launch/routes", {}, "admin");
  },

  adminCreateLaunchRoute(input: AdminLaunchRouteInput) {
    return request<{ route: AdminLaunchRoute }>("/api/admin/launch/routes", {
      method: "POST", body: JSON.stringify(input),
    }, "admin");
  },

  adminUpdateLaunchRoute(id: string, input: AdminLaunchRouteInput) {
    return request<{ route: AdminLaunchRoute }>(`/api/admin/launch/routes/${encodeURIComponent(id)}`, {
      method: "PATCH", body: JSON.stringify(input),
    }, "admin");
  },

  adminSetLaunchRouteActive(id: string, active: boolean) {
    return request<{ route: AdminLaunchRoute }>(`/api/admin/launch/routes/${encodeURIComponent(id)}`, {
      method: "PATCH", body: JSON.stringify({ active }),
    }, "admin");
  },

  adminDeleteLaunchRoute(id: string) {
    return request<{ ok: true }>(`/api/admin/launch/routes/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }, "admin");
  },

  adminOperators() {
    return request<{ operators: AdminOperator[] }>("/api/admin/operators", {}, "admin");
  },

  adminUpdateOperator(id: string, input: AdminOperatorInput) {
    return request<{ operator: AdminOperator }>(`/api/admin/operators/${encodeURIComponent(id)}`, {
      method: "PATCH", body: JSON.stringify(input),
    }, "admin");
  },

  adminSetOperatorActive(id: string, active: boolean) {
    return request<{ operator: AdminOperator }>(`/api/admin/operators/${encodeURIComponent(id)}`, {
      method: "PATCH", body: JSON.stringify({ active }),
    }, "admin");
  },

  adminDeleteOperator(id: string) {
    return request<{ ok: true }>(`/api/admin/operators/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }, "admin");
  },

  adminUsers() {
    return request<{ users: AdminAppUser[] }>("/api/admin/users", {}, "admin");
  },

  adminSetUserActive(id: string, active: boolean) {
    return request<{ user: AdminAppUser }>(`/api/admin/users/${encodeURIComponent(id)}`, {
      method: "PATCH", body: JSON.stringify({ active }),
    }, "admin");
  },

  adminBookings() {
    return request<{ bookings: AdminBooking[] }>("/api/admin/bookings", {}, "admin");
  },

  adminCancelBooking(ref: string) {
    return request<{ booking: AdminBooking }>(`/api/admin/bookings/${encodeURIComponent(ref)}/cancel`, {
      method: "POST",
    }, "admin");
  },

  adminPayments() {
    return request<{ payments: AdminPayment[] }>("/api/admin/payments", {}, "admin");
  },

  adminReports(period: AdminReport["period"]) {
    return request<AdminReport>(`/api/admin/reports?${new URLSearchParams({ period })}`, {}, "admin");
  },

  adminDashboard() {
    return request<AdminDashboardSummary>("/api/admin/dashboard", {}, "admin");
  },

  // Admin profile/password reuse the traveller /api/profile* endpoints —
  // an admin account is just a `users` row with role='admin', so the same
  // logic applies, only routed with the admin bearer token.
  updateAdminProfile(input: { fullName: string; phone?: string }) {
    return request<{ user: AuthUser }>("/api/profile", {
      method: "PATCH",
      body: JSON.stringify(input),
    }, "admin");
  },

  changeAdminPassword(input: { currentPassword: string; newPassword: string; confirmPassword: string }) {
    return request<{ ok: true; token: string }>("/api/profile/password", {
      method: "POST",
      body: JSON.stringify(input),
    }, "admin");
  },

  adminNotificationPrefs() {
    return request<{ notifications: AdminNotificationPrefs }>("/api/admin/settings/notifications", {}, "admin");
  },

  updateAdminNotificationPrefs(input: Partial<AdminNotificationPrefs>) {
    return request<{ notifications: AdminNotificationPrefs }>("/api/admin/settings/notifications", {
      method: "PATCH",
      body: JSON.stringify(input),
    }, "admin");
  },

  adminPlatformSettings() {
    return request<{ platform: AdminPlatformSettings }>("/api/admin/settings/platform", {}, "admin");
  },

  updateAdminPlatformSettings(input: Partial<AdminPlatformSettings>) {
    return request<{ platform: AdminPlatformSettings }>("/api/admin/settings/platform", {
      method: "PATCH",
      body: JSON.stringify(input),
    }, "admin");
  },

  // Bumps the admin's own password_changed_at, invalidating every other
  // token issued before now, and hands back a fresh one for this tab.
  clearAdminSessions() {
    return request<{ ok: true; token: string }>("/api/admin/settings/clear-sessions", {
      method: "POST",
    }, "admin");
  },

  adminNotifications() {
    return request<{ notifications: AdminNotification[]; unreadCount: number }>("/api/admin/notifications", {}, "admin");
  },

  markAdminNotificationsRead() {
    return request<{ ok: true }>("/api/admin/notifications/read", { method: "POST" }, "admin");
  },

  /* ── Dashboard ─────────────────────────────────────────────────────── */

  trips() {
    return request<{ trips: TripRecord[]; stats: TripStats }>("/api/trips");
  },

  cancelTrip(ref: string) {
    return request<{ trip: TripRecord }>(`/api/trips/${encodeURIComponent(ref)}/cancel`, {
      method: "POST",
    });
  },

  /* ── Profile ───────────────────────────────────────────────────────── */

  // Email is fixed at signup and is not part of this payload — the server
  // ignores it outright, so the type shouldn't invite callers to send one.
  updateProfile(input: { fullName: string; phone?: string }) {
    return request<{ user: AuthUser }>("/api/profile", {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  },

  uploadAvatar(file: File) {
    const body = new FormData();
    body.append("avatar", file);
    return request<{ user: AuthUser }>("/api/profile/avatar", { method: "POST", body });
  },

  deleteAvatar() {
    return request<{ user: AuthUser }>("/api/profile/avatar", { method: "DELETE" });
  },

  // Returns a replacement token: changing the password invalidates every token
  // issued beforehand, including the one this call was made with.
  changePassword(input: { currentPassword: string; newPassword: string; confirmPassword: string }) {
    return request<{ ok: true; token: string }>("/api/profile/password", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  getPreferences() {
    return request<{ preferences: Preferences }>("/api/profile/preferences");
  },

  updatePreferences(input: Partial<Preferences>) {
    return request<{ preferences: Preferences }>("/api/profile/preferences", {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  },

  /* ── Bus ───────────────────────────────────────────────────────────── */

  busCities() {
    return request<{ cities: string[] }>("/api/bus/cities");
  },

  // The full timetable, independent of a travel date — for browsing "All Routes"
  // rather than searching one specific journey.
  busRoutes() {
    return request<{ routes: BusRouteSummary[] }>("/api/bus/routes");
  },

  busSearch(from: string, to: string, date: string) {
    const q = new URLSearchParams({ from, to, date });
    return request<{ from: string; to: string; date: string; results: BusResult[] }>(
      `/api/bus/search?${q}`
    );
  },

  busTrip(tripId: string) {
    return request<{ trip: BusTrip; layout: SeatLayout; seats: Seat[] }>(
      `/api/bus/trips/${encodeURIComponent(tripId)}`
    );
  },

  /**
   * Saves a booking's PDF ticket to the device — the same file the ticket
   * email attaches, drawn by the server. A plain <a href> can't fetch it: the
   * endpoint is owner-only and needs the bearer token, which links don't send.
   */
  async downloadTicket(ref: string) {
    const token = getToken();
    let res: Response;
    try {
      res = await fetch(`${BASE}/api/bookings/${encodeURIComponent(ref)}/ticket.pdf`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
    } catch {
      throw new ApiError("Can't reach the server. Please check your connection and try again.", 0);
    }
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new ApiError(body.error ?? `Request failed (${res.status})`, res.status, body);
    }
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = `Navora-Ticket-${ref}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    // Revoked on a delay: some browsers read the URL after click() returns.
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  },

  /** Emails the ticket again. Limited server-side to once a minute per booking. */
  emailTicket(ref: string) {
    return request<{ sent: true; to: string }>(`/api/bookings/${encodeURIComponent(ref)}/email-ticket`, { method: "POST" });
  },

  bookBus(input: {
    tripId: string;
    seats: string[];
    boardingPoint: string;
    droppingPoint: string;
    passenger: { name: string; phone: string; email?: string };
    payMethod: string;
    accountHint?: string;
    promoCode?: string;
  }) {
    return request<{ booking: BookingReceipt }>("/api/bookings/bus", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  /* ── Train ─────────────────────────────────────────────────────────── */

  trainStations() {
    return request<{ stations: string[] }>("/api/train/stations");
  },

  trainRoutes() {
    return request<{ routes: { id: string; operator: string; from: string; to: string; departure: string; arrival: string; duration: string; price: number; rating: number }[] }>(
      "/api/train/routes"
    );
  },

  trainSearch(from: string, to: string, date: string) {
    const q = new URLSearchParams({ from, to, date });
    return request<{ from: string; to: string; date: string; results: TrainResult[] }>(
      `/api/train/search?${q}`
    );
  },

  trainSeatMap(tripId: string, fareClassId: string) {
    return request<{
      trip: TrainTrip; isBerth: boolean; coaches: string[];
      seatsByCoach: Record<string, (Berth | TrainSeat)[]>;
    }>(`/api/train/trips/${encodeURIComponent(tripId)}/classes/${encodeURIComponent(fareClassId)}`);
  },

  bookTrain(input: {
    tripId: string;
    fareClassId: string;
    seats: { coach: string; label: string }[];
    passenger: { name: string; phone: string; email?: string };
    payMethod: string;
    accountHint?: string;
    promoCode?: string;
  }) {
    return request<{ booking: BookingReceipt }>("/api/bookings/train", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  /* ── Air ───────────────────────────────────────────────────────────── */

  airAirports() {
    return request<{ airports: { code: string; city: string; name: string }[] }>("/api/air/airports");
  },

  airRoutes() {
    return request<{ routes: { id: string; operator: string; from: string; to: string; departure: string; arrival: string; duration: string; price: number; rating: number }[] }>(
      "/api/air/routes"
    );
  },

  airSearch(from: string, to: string, date: string) {
    const q = new URLSearchParams({ from, to, date });
    return request<{ from: string; to: string; date: string; results: FlightResult[] }>(
      `/api/air/search?${q}`
    );
  },

  airSeatMap(tripId: string, fareClassId: string) {
    return request<{ trip: AirTrip; isBusiness: boolean; seats: AirSeat[] }>(
      `/api/air/trips/${encodeURIComponent(tripId)}/classes/${encodeURIComponent(fareClassId)}`
    );
  },

  bookAir(input: {
    tripId: string;
    fareClassId: string;
    seats: string[];
    passenger: { name: string; phone: string; email?: string };
    payMethod: string;
    accountHint?: string;
    promoCode?: string;
  }) {
    return request<{ booking: BookingReceipt }>("/api/bookings/air", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  /* ── Launch ────────────────────────────────────────────────────────── */

  launchGhats() {
    return request<{ ghats: string[] }>("/api/launch/ghats");
  },

  launchRoutes() {
    return request<{ routes: { id: string; operator: string; from: string; to: string; departure: string; arrival: string; duration: string; price: number; rating: number }[] }>(
      "/api/launch/routes"
    );
  },

  launchSearch(from: string, to: string, date: string) {
    const q = new URLSearchParams({ from, to, date });
    return request<{ from: string; to: string; date: string; results: LaunchResult[] }>(
      `/api/launch/search?${q}`
    );
  },

  launchSeatMap(tripId: string, fareClassId: string) {
    return request<{ trip: LaunchTrip; units: LaunchUnit[] }>(
      `/api/launch/trips/${encodeURIComponent(tripId)}/classes/${encodeURIComponent(fareClassId)}`
    );
  },

  bookLaunch(input: {
    tripId: string;
    fareClassId: string;
    seats: string[];
    passenger: { name: string; phone: string; email?: string };
    payMethod: string;
    accountHint?: string;
    promoCode?: string;
  }) {
    return request<{ booking: BookingReceipt }>("/api/bookings/launch", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  /* ── Offers ────────────────────────────────────────────────────────── */

  /** The few platform settings the public site follows (Admin → Settings →
   *  Platform). No sign-in needed. */
  publicSettings() {
    return request<{ maxSeatsPerBooking: number }>("/api/settings");
  },

  offers() {
    return request<{ offers: PublicOffer[] }>("/api/offers");
  },

  applyOffer(input: { code: string; mode: string; amount: number; payMethod?: string }) {
    return request<AppliedOffer>("/api/offers/apply", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  adminOffers() {
    return request<{ offers: AdminOffer[] }>("/api/admin/offers", {}, "admin");
  },

  adminCreateOffer(input: AdminOfferInput) {
    return request<{ offer: AdminOffer }>("/api/admin/offers", {
      method: "POST", body: JSON.stringify(input),
    }, "admin");
  },

  adminUpdateOffer(id: string, input: AdminOfferInput) {
    return request<{ offer: AdminOffer }>(`/api/admin/offers/${encodeURIComponent(id)}`, {
      method: "PATCH", body: JSON.stringify(input),
    }, "admin");
  },

  adminSetOfferActive(id: string, active: boolean) {
    return request<{ offer: AdminOffer }>(`/api/admin/offers/${encodeURIComponent(id)}`, {
      method: "PATCH", body: JSON.stringify({ active }),
    }, "admin");
  },

  adminDeleteOffer(id: string) {
    return request<{ ok: true }>(`/api/admin/offers/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }, "admin");
  },

  /* ── Today's Offer ─────────────────────────────────────────────────── */

  /** Everything staff have switched on and dated for right now, in the order
   *  the popup cycles it. An empty list just means nothing is running. */
  todaysOffer() {
    return request<{ offers: PublicTodaysOffer[] }>("/api/todays-offer");
  },

  adminTodaysOffers() {
    return request<{ offers: AdminTodaysOffer[] }>("/api/admin/todays-offer", {}, "admin");
  },

  adminCreateTodaysOffer(input: AdminTodaysOfferInput) {
    return request<{ offer: AdminTodaysOffer }>("/api/admin/todays-offer", {
      method: "POST",
      body: JSON.stringify(input),
    }, "admin");
  },

  adminUpdateTodaysOffer(id: string, input: AdminTodaysOfferInput) {
    return request<{ offer: AdminTodaysOffer }>(`/api/admin/todays-offer/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }, "admin");
  },

  /** `active` on its own is the table's switch — the server treats a body of
   *  exactly { active } as a toggle rather than an edit. */
  adminSetTodaysOfferActive(id: string, active: boolean) {
    return request<{ offer: AdminTodaysOffer }>(`/api/admin/todays-offer/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify({ active }),
    }, "admin");
  },

  adminDeleteTodaysOffer(id: string) {
    return request<{ ok: true }>(`/api/admin/todays-offer/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }, "admin");
  },

  adminUploadTodaysOfferImage(id: string, file: File) {
    const body = new FormData();
    body.append("image", file);
    return request<{ offer: AdminTodaysOffer }>(`/api/admin/todays-offer/${encodeURIComponent(id)}/image`, {
      method: "POST",
      body,
    }, "admin");
  },

  adminDeleteTodaysOfferImage(id: string) {
    return request<{ offer: AdminTodaysOffer }>(`/api/admin/todays-offer/${encodeURIComponent(id)}/image`, {
      method: "DELETE",
    }, "admin");
  },

  /** Confirms with the password — or, for an account that has none (joined
   *  through Google), with the account's email typed out. */
  deleteAccount(confirm: { password: string } | { confirmEmail: string }) {
    return request<{ ok: true }>("/api/profile", {
      method: "DELETE",
      body: JSON.stringify(confirm),
    });
  },
};
