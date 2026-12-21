import React, { useState, useEffect, useRef } from "react";
import { Routes, Route, Navigate, Outlet, useNavigate, useLocation, useParams, useSearchParams } from "react-router";
import type { Lang, BookingState, HPage } from "@/app/app-types";
import { INIT_BOOKING } from "@/app/app-types";
import { Navbar } from "@/app/ui-components";
import { BusSearchResultsPage, BusSeatSelectionPage } from "@/app/flows/BusFlow";
import { TrainSearchResultsPage, TrainSeatSelectionPage } from "@/app/flows/TrainFlow";
import { AirSearchResultsPage, AirSeatSelectionPage, AirPassengerInfoPage, BoardingPassPage } from "@/app/flows/AirFlow";
import { LaunchSearchResultsPage, LaunchCabinSelectionPage } from "@/app/flows/LaunchFlow";
import { PassengerInfoPage, PaymentPage, ConfirmationPage } from "@/app/flows/SharedFlow";
import { AuthPage } from "@/app/pages/AuthPage";
import { AdminLoginPage } from "@/app/pages/AdminLoginPage";
import { HomePage } from "@/app/pages/Home";
import { DashboardPage } from "@/app/pages/Dashboard";
import { AdminPanel } from "@/app/pages/AdminPanel";
import { AllRoutesPage } from "@/app/pages/AllRoutes";
import { AllOffersPage } from "@/app/pages/AllOffers";
import { NotFoundPage } from "@/app/pages/NotFound";
import { LangContext, readStoredLang, storeLang } from "@/app/i18n";
import { readStoredTheme, storeTheme } from "@/app/theme";
import { TodaysOfferProvider, TodaysOfferDialog } from "@/app/todays-offer";
import { PlatformSettingsContext, readStoredMaxSeats, storeMaxSeats } from "@/app/platform-settings";
import { api, clearToken, getToken, getAdminToken, clearAdminToken, avatarSrc, type AuthUser, type AdminUser } from "@/app/api";
import {
  paths, resultsPathFor, seatsPathFor,
  DASHBOARD_TABS, ADMIN_SECTIONS,
  type DashboardTab, type AdminSection,
} from "@/app/routes";

/** Every navigation starts at the top of the new page, the way a page load would. */
const ScrollToTop = () => {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
};

/**
 * Booking steps carry state that only exists mid-flow, so a deep link or a
 * refresh can land on a step with nothing to render. Rather than show a blank
 * screen, send the traveller back to the step that can rebuild that state.
 */
const Step = ({ ready, fallback, children }: {
  ready: boolean; fallback: string; children: React.ReactNode;
}) => (ready ? <>{children}</> : <Navigate to={fallback} replace/>);

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();

  const [booking, setBooking] = useState<BookingState>(INIT_BOOKING);
  // Boot in the theme this device last used, for the same reason as the
  // language below: no light flash while the saved preference loads.
  const [isDark, setIsDark]   = useState(readStoredTheme);
  // Boot in the language this device last used, so a Bangla reader doesn't
  // get an English flash while their saved preference is still loading.
  const [lang, setLang]       = useState<Lang>(readStoredLang);
  const [user, setUser]       = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const isLoggedIn = user !== null;
  // Shared by every avatar bubble in the app — the profile page is the only
  // place that edits a photo, but this is where everyone else sees it.
  const userInitials = user?.fullName.trim().split(" ").map(w => w[0]).slice(0, 2).join("").toUpperCase() || "?";

  /**
   * Whether someone was ALREADY signed in the moment they arrived at /login —
   * not the live `isLoggedIn` value. The /login route uses this (rather than
   * `isLoggedIn` directly) to decide whether to bounce away immediately.
   *
   * Using the live value instead races with a fresh sign-in on this same
   * page: `onLogin` calls setUser (flipping isLoggedIn to true) and then
   * navigate(), both in one tick — but on the render in between, the URL can
   * still read as "/login" with isLoggedIn now true, which would trigger a
   * reflexive "already logged in, go to the dashboard" redirect that wins the
   * race against onLogin's own navigate, undoing the "send them back into
   * their booking" behavior entirely.
   */
  const wasLoggedInOnArrival = useRef(false);
  const prevPathnameRef = useRef(location.pathname);
  const prevAuthCheckedRef = useRef(authChecked);
  const justArrivedAtLogin = location.pathname === paths.login && prevPathnameRef.current !== paths.login;
  // Someone who loads /login directly (bookmark, typed URL) while a stored
  // token is still valid starts out with isLoggedIn still false — the /api/me
  // check that would flip it hasn't resolved yet — so that transition needs
  // capturing too, not just a change of pathname.
  const authJustResolvedOnLogin = location.pathname === paths.login && !prevAuthCheckedRef.current && authChecked;
  if (justArrivedAtLogin || authJustResolvedOnLogin) {
    wasLoggedInOnArrival.current = isLoggedIn;
  }
  prevPathnameRef.current = location.pathname;
  prevAuthCheckedRef.current = authChecked;

  // The staff session is a server-issued token checked against /api/admin/me.
  // It used to be a sessionStorage flag that anyone could set from devtools.
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [adminChecked, setAdminChecked] = useState(false);
  const isAdminAuth = admin !== null;

  useEffect(() => {
    storeTheme(isDark);
    document.documentElement.classList.toggle("dark", isDark);
  }, [isDark]);

  // <html lang> tells screen readers which voice to use and lets the browser
  // pick Bengali-capable fonts and hyphenation.
  useEffect(() => {
    storeLang(lang);
    document.documentElement.lang = lang;
  }, [lang]);

  /* The account's saved theme and language are applied here, once per
     sign-in, rather than by the Profile tab. The tab used to do it every time
     it mounted — and changing the language re-renders the app, which remounts
     the tab, whose fetch could land before the save did and flip the language
     straight back to the old value. Keyed on the user id, this runs on refresh
     and on fresh sign-in, but not when a profile edit replaces the user object. */
  useEffect(() => {
    if (!user) return;
    api.getPreferences()
      .then(({ preferences }) => {
        setIsDark(preferences.theme === "dark");
        setLang(preferences.language);
      })
      .catch(() => {/* keep this device's current settings */});
  }, [user?.id]);

  // Restore the session on refresh: a stored JWT is only trusted once the
  // server confirms it still maps to a live user.
  useEffect(() => {
    if (!getToken()) { setAuthChecked(true); return; }
    api.me()
      .then(({ user }) => setUser(user))
      .catch(() => clearToken())
      .finally(() => setAuthChecked(true));
  }, []);

  useEffect(() => {
    sessionStorage.removeItem("navora_admin_auth");   // retire the old forgeable flag
    if (!getAdminToken()) { setAdminChecked(true); return; }
    api.adminMe()
      .then(({ admin }) => setAdmin(admin))
      .catch(() => clearAdminToken())
      .finally(() => setAdminChecked(true));
  }, []);

  const genId = () => `NV-2026-${Math.floor(80000 + Math.random() * 15000)}`;

  /** Today's date, in the shape the bus search API expects. */
  const todayIso = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  /** The admin-set "Max Seats / Booking" (Settings → Platform). Fetched once;
   *  starts from the last value this device saw so a deep link isn't trimmed to
   *  the default for the moment before the fetch returns. The server enforces
   *  the limit itself — this only stops the site offering what it would refuse. */
  const [maxSeats, setMaxSeats] = useState<number>(readStoredMaxSeats);
  useEffect(() => {
    api.publicSettings()
      .then(({ maxSeatsPerBooking }) => { setMaxSeats(maxSeatsPerBooking); storeMaxSeats(maxSeatsPerBooking); })
      .catch(() => {/* keep the last known value */});
  }, []);

  /** Passenger counts are capped to the same 1–max range Home's picker offers,
   *  so a hand-edited URL can't ask a seat page for a cap outside that. */
  const clampPax = (pax?: number | string | null) =>
    Math.min(maxSeats, Math.max(1, parseInt(String(pax ?? "1"), 10) || 1));

  /**
   * The four "start a search" actions, shared by the homepage's search forms
   * and the "All Routes" browse page so both send someone to the same place.
   * `date` is only meaningful for bus (train/air/launch results aren't
   * date-filtered yet), but every handler accepts it so all four share one
   * signature — that's what lets AllRoutesRoute below pick one by mode.
   */
  const goBusSearch = (from: string, to: string, date?: string, pax?: number) => {
    setBooking({ ...INIT_BOOKING, mode: "bus" });
    navigate(`${paths.bus.results}?${new URLSearchParams({
      from, to, date: date ?? todayIso(), pax: String(pax ?? 1),
    })}`);
  };
  const goTrainSearch = (from: string, to: string, date?: string, pax?: number) => {
    const n = clampPax(pax);
    setBooking({ ...INIT_BOOKING, mode: "train", trainPax: n });
    navigate(`${paths.train.results}?${new URLSearchParams({
      from, to, date: date ?? todayIso(), pax: String(n),
    })}`);
  };
  const goAirSearch = (from: string, to: string, date?: string, pax?: number) => {
    const n = clampPax(pax);
    setBooking({ ...INIT_BOOKING, mode: "air", airPax: n });
    navigate(`${paths.air.results}?${new URLSearchParams({
      from, to, date: date ?? todayIso(), pax: String(n),
    })}`);
  };
  const goLaunchSearch = (from: string, to: string, date?: string) => {
    setBooking({ ...INIT_BOOKING, mode: "launch" });
    navigate(`${paths.launch.results}?${new URLSearchParams({
      from, to, date: date ?? todayIso(),
    })}`);
  };

  const handleAdminLogin = (a: AdminUser) => {
    setAdmin(a);
    navigate(paths.admin(), { replace: true });
  };

  const handleAdminLogout = () => {
    clearAdminToken();
    setAdmin(null);
    navigate(paths.staffLogin, { replace: true });
  };

  const signOut = () => { clearToken(); setUser(null); navigate(paths.home); };

  /* ── Guards ───────────────────────────────────────────────────────────── */

  /** The dashboard is entirely about the signed-in traveller. */
  const RequireUser = ({ children }: { children: React.ReactNode }) => {
    // Wait for /api/auth/me before deciding, or a refresh would bounce a
    // logged-in traveller to the login page every time.
    if (!authChecked) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background">
          <div className="w-8 h-8 rounded-full border-2 border-foreground/20 border-t-[#12244A] animate-spin"/>
        </div>
      );
    }
    if (!user) return <Navigate to={paths.login} replace state={{ from: location.pathname }}/>;
    return <>{children}</>;
  };

  const RequireAdmin = ({ children }: { children: React.ReactNode }) => {
    // Same reasoning as RequireUser: don't bounce a signed-in admin to the
    // login screen while their token is still being verified after a refresh.
    if (!adminChecked) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background">
          <div className="w-8 h-8 rounded-full border-2 border-foreground/20 border-t-[#12244A] animate-spin"/>
        </div>
      );
    }
    return isAdminAuth ? <>{children}</> : <Navigate to={paths.staffLogin} replace/>;
  };

  /* ── Layout for the booking flow (the only pages with the Navbar) ─────── */

  const BookingLayout = () => (
    <>
      <Navbar
        onHome={() => navigate(paths.home)}
        onAuth={() => navigate(paths.login)}
        onTrips={() => navigate(paths.dashboard("upcoming"))}
        onProfile={() => navigate(paths.dashboard("profile"))}
        loggedIn={isLoggedIn} avatarUrl={avatarSrc(user?.avatarUrl)} initials={userInitials}/>
      <Outlet/>
    </>
  );

  /* ── Tab-driven pages ─────────────────────────────────────────────────── */

  const DashboardRoute = () => {
    const { tab } = useParams<{ tab: string }>();
    if (!DASHBOARD_TABS.includes(tab as DashboardTab)) {
      return <Navigate to={paths.dashboard()} replace/>;
    }
    return (
      <DashboardPage
        user={user!} onUserUpdate={setUser}
        tab={tab as DashboardTab}
        onTabChange={(t) => navigate(paths.dashboard(t))}
        onHome={() => navigate(paths.home)}
        onNewSearch={() => navigate(paths.home)}
        onSignOut={signOut}
        isDark={isDark} setIsDark={setIsDark} lang={lang} setLang={setLang}/>
    );
  };

  /**
   * The bus search lives in the query string rather than in React state, so a
   * results page can be linked, refreshed or shared and still show the same
   * buses. The same goes for the chosen departure on the seat map.
   */
  const BusResultsRoute = () => {
    const [params] = useSearchParams();
    const from = params.get("from") ?? "";
    const to   = params.get("to") ?? "";
    const date = params.get("date") ?? "";
    // Clamped to the same range Home's own passenger picker offers, so a
    // hand-edited URL can't ask the seat page for a cap outside that.
    const pax  = clampPax(params.get("pax"));
    if (!from || !to || !date) return <Navigate to={paths.home} replace/>;

    return (
      <BusSearchResultsPage
        from={from} to={to} date={date} pax={pax}
        onBook={(tripId) => navigate(`${paths.bus.seats}?trip=${encodeURIComponent(tripId)}&pax=${pax}`)}
        onHome={() => navigate(paths.home)}/>
    );
  };

  const BusSeatsRoute = () => {
    const [params] = useSearchParams();
    const tripId = params.get("trip") ?? "";
    const pax    = clampPax(params.get("pax"));
    if (!tripId) return <Navigate to={paths.home} replace/>;

    return (
      <BusSeatSelectionPage
        tripId={tripId} maxSeats={pax}
        onContinue={(busTrip, seats, boarding, dropping) => {
          setBooking(b => ({ ...b, mode: "bus", busTrip, seats, boarding, dropping }));
          navigate(paths.booking.passenger);
        }}
        onBack={() => navigate(-1)}/>
    );
  };

  /** Same reasoning as BusResultsRoute — from/to/date live in the query
   *  string so a train results page can be linked, refreshed or shared. */
  const TrainResultsRoute = () => {
    const [params] = useSearchParams();
    const from = params.get("from") ?? "";
    const to   = params.get("to") ?? "";
    const date = params.get("date") ?? "";
    const pax  = clampPax(params.get("pax"));
    if (!from || !to || !date) return <Navigate to={paths.home} replace/>;

    return (
      <TrainSearchResultsPage
        from={from} to={to} date={date} pax={pax}
        onBook={(train, trainClass) => {
          // Re-applied from the URL so a refreshed or shared results link
          // still caps the seat map at the passenger count searched for.
          setBooking(b => ({ ...b, mode: "train", train, trainClass, trainPax: pax,
            trainCoach: trainClass.code === "ac_berth" ? "B1" : "S1" }));
          navigate(paths.train.seats);
        }}
        onHome={() => navigate(paths.home)}/>
    );
  };

  /** Same reasoning as BusResultsRoute — from/to/date live in the query
   *  string so a flight results page can be linked, refreshed or shared. */
  const AirResultsRoute = () => {
    const [params] = useSearchParams();
    const from = params.get("from") ?? "";
    const to   = params.get("to") ?? "";
    const date = params.get("date") ?? "";
    const pax  = clampPax(params.get("pax"));
    if (!from || !to || !date) return <Navigate to={paths.home} replace/>;

    return (
      <AirSearchResultsPage
        fromCode={from} toCode={to} date={date} pax={pax}
        onBook={(flight, flightCabin) => {
          setBooking(b => ({ ...b, mode: "air", flight, flightCabin, airPax: pax }));
          navigate(paths.air.seats);
        }}
        onHome={() => navigate(paths.home)}/>
    );
  };

  /** Same reasoning as BusResultsRoute — from/to/date live in the query
   *  string so a launch results page can be linked, refreshed or shared. */
  const LaunchResultsRoute = () => {
    const [params] = useSearchParams();
    const from = params.get("from") ?? "";
    const to   = params.get("to") ?? "";
    const date = params.get("date") ?? "";
    if (!from || !to || !date) return <Navigate to={paths.home} replace/>;

    return (
      <LaunchSearchResultsPage
        fromGhat={from} toGhat={to} date={date}
        onBook={(launch, launchCabin) => {
          setBooking(b => ({ ...b, mode: "launch", launch, launchCabin }));
          navigate(paths.launch.cabin);
        }}
        onHome={() => navigate(paths.home)}/>
    );
  };

  const ALL_MODES: HPage[] = ["bus", "train", "air", "launch"];

  const AllRoutesRoute = () => {
    const { mode } = useParams<{ mode: string }>();
    if (!ALL_MODES.includes(mode as HPage)) {
      return <Navigate to={paths.allRoutes()} replace/>;
    }
    const m = mode as HPage;
    const search = { bus: goBusSearch, train: goTrainSearch, air: goAirSearch, launch: goLaunchSearch }[m];

    return (
      <AllRoutesPage
        mode={m}
        onSwitchMode={(next) => navigate(paths.allRoutes(next))}
        onSearch={(from, to) => search(from, to, todayIso())}
        onBack={() => navigate(paths.home)}/>
    );
  };

  /** ?mode= pre-selects a filter tab and ?code= highlights one offer — both
   *  set by the homepage (View more, or clicking a single offer card). An
   *  unknown mode is ignored rather than breaking the page. */
  const AllOffersRoute = () => {
    const [params] = useSearchParams();
    const mode = params.get("mode");
    return (
      <AllOffersPage
        initialMode={ALL_MODES.includes(mode as HPage) ? (mode as HPage) : undefined}
        highlightCode={params.get("code") ?? undefined}
        onBack={() => navigate(paths.home)}/>
    );
  };

  const AdminRoute = () => {
    const { section } = useParams<{ section: string }>();
    if (!ADMIN_SECTIONS.includes(section as AdminSection)) {
      return <Navigate to={paths.admin()} replace/>;
    }
    return (
      <AdminPanel
        admin={admin!}
        section={section as AdminSection}
        onSectionChange={(s) => navigate(paths.admin(s))}
        onExit={() => navigate(paths.home)}
        onLogout={handleAdminLogout}/>
    );
  };

  /* ── Routes ───────────────────────────────────────────────────────────── */

  return (
    <LangContext.Provider value={{ lang, setLang }}>
    <PlatformSettingsContext.Provider value={{ maxSeatsPerBooking: maxSeats }}>
    <TodaysOfferProvider>
    <div className={isDark ? "dark" : ""}>
      <style>{`
        @keyframes navora-fade-in {
          from { opacity:0; }
          to   { opacity:1; }
        }
        .navora-page { animation: navora-fade-in 0.2s ease both; }
        button { transition: transform 0.1s ease, opacity 0.1s ease; }
        button:active:not(:disabled) { transform: scale(0.97); opacity: 0.9; }
      `}</style>

      <ScrollToTop/>

      {/* Mounted once, outside the path-keyed wrapper below: any navbar can
          open it, and navigating doesn't tear it down mid-read. */}
      <TodaysOfferDialog/>

      {/* Keyed on the path so each page replays the fade-in, as it did before. */}
      <div key={location.pathname} className="navora-page">
        <Routes>
          {/* ── Public ──────────────────────────────────────────────────── */}
          <Route path={paths.home} element={
            <HomePage
              onBusSearch={goBusSearch}
              onTrainSearch={goTrainSearch}
              onAirSearch={goAirSearch}
              onLaunchSearch={goLaunchSearch}
              onAllRoutes={(mode) => navigate(paths.allRoutes(mode))}
              onAllOffers={(opts) => navigate(paths.allOffers(opts))}
              onAuth={() => navigate(paths.login)}
              onDashboard={() => navigate(paths.dashboard())}
              onTrips={() => navigate(paths.dashboard("upcoming"))}
              onProfile={() => navigate(paths.dashboard("profile"))}
              isDark={isDark} setIsDark={setIsDark} lang={lang} setLang={setLang}
              loggedIn={isLoggedIn} avatarUrl={avatarSrc(user?.avatarUrl)} initials={userInitials}/>
          }/>

          <Route path={paths.login} element={
            wasLoggedInOnArrival.current
              ? <Navigate to={paths.dashboard()} replace/>
              : <AuthPage
                  onBack={() => navigate(paths.home)}
                  onLogin={(u, via) => {
                    setUser(u);
                    // RequireUser stashed where the traveller was headed (e.g.
                    // mid-booking) before it sent them here — send them back
                    // there instead of always landing on the dashboard. That
                    // wins for Google/Facebook sign-ins too: someone about to
                    // pay must land back in checkout, not on their profile.
                    // Otherwise a social sign-in opens the profile, where a new
                    // account's details (phone, photo) can be filled in.
                    const from = (location.state as { from?: string } | null)?.from;
                    const social = via === "google" || via === "facebook";
                    const fallback = social ? paths.dashboard("profile") : paths.dashboard();
                    navigate(from ?? fallback, { replace: true });
                  }}
                  onAdminLogin={() => navigate(paths.staffLogin)}/>
          }/>

          <Route path={paths.staffLogin} element={
            isAdminAuth
              ? <Navigate to={paths.admin()} replace/>
              : <AdminLoginPage onBack={() => navigate(paths.login)} onLogin={handleAdminLogin}/>
          }/>

          {/* ── Traveller dashboard ─────────────────────────────────────── */}
          <Route path="/dashboard" element={<Navigate to={paths.dashboard()} replace/>}/>
          <Route path="/dashboard/:tab" element={<RequireUser><DashboardRoute/></RequireUser>}/>

          {/* ── Booking flow ────────────────────────────────────────────── */}
          <Route element={<BookingLayout/>}>
            {/* Browse — "All routes" from the homepage's Popular Routes section */}
            <Route path="/routes" element={<Navigate to={paths.allRoutes()} replace/>}/>
            <Route path="/routes/:mode" element={<AllRoutesRoute/>}/>
            {/* Browse — "View more" from the homepage's Offers section */}
            <Route path="/offers" element={<AllOffersRoute/>}/>

            {/* Bus */}
            <Route path={paths.bus.results} element={<BusResultsRoute/>}/>
            <Route path={paths.bus.seats}   element={<BusSeatsRoute/>}/>

            {/* Train */}
            <Route path={paths.train.results} element={<TrainResultsRoute/>}/>
            <Route path={paths.train.seats} element={
              <Step ready={!!booking.train && !!booking.trainClass} fallback={paths.train.results}>
                <TrainSeatSelectionPage
                  train={booking.train!} trainClass={booking.trainClass!} maxSeats={booking.trainPax}
                  onContinue={(seats, coach) => {
                    setBooking(b => ({ ...b, seats, trainCoach: coach }));
                    navigate(paths.booking.passenger);
                  }}
                  onBack={() => navigate(paths.train.results)}/>
              </Step>
            }/>

            {/* Air */}
            <Route path={paths.air.results} element={<AirResultsRoute/>}/>
            <Route path={paths.air.seats} element={
              <Step ready={!!booking.flight && !!booking.flightCabin} fallback={paths.air.results}>
                <AirSeatSelectionPage
                  flight={booking.flight!} cabin={booking.flightCabin!} maxSeats={booking.airPax}
                  onContinue={(seats) => { setBooking(b => ({ ...b, seats })); navigate(paths.air.passenger); }}
                  onBack={() => navigate(paths.air.results)}/>
              </Step>
            }/>
            <Route path={paths.air.passenger} element={
              <RequireUser>
                <Step ready={!!booking.flight} fallback={paths.air.results}>
                  <AirPassengerInfoPage
                    booking={booking}
                    user={user!}
                    onContinue={(passenger) => { setBooking(b => ({ ...b, passenger })); navigate(paths.booking.payment); }}
                    onBack={() => navigate(paths.air.seats)}/>
                </Step>
              </RequireUser>
            }/>

            {/* Launch */}
            <Route path={paths.launch.results} element={<LaunchResultsRoute/>}/>
            <Route path={paths.launch.cabin} element={
              <Step ready={!!booking.launch && !!booking.launchCabin} fallback={paths.launch.results}>
                <LaunchCabinSelectionPage
                  launch={booking.launch!} cabin={booking.launchCabin!}
                  onContinue={(seats, qty) => {
                    setBooking(b => ({ ...b, seats, launchQty: qty }));
                    navigate(paths.booking.passenger);
                  }}
                  onBack={() => navigate(paths.launch.results)}/>
              </Step>
            }/>

            {/* Shared tail of the flow — from here on the booking is tied to an
                account (it needs to appear in that traveller's dashboard, and
                its passenger form is pre-filled from their profile), so both
                steps sit behind RequireUser. A guest who gets this far is sent
                to log in and, since `booking` lives in memory rather than the
                URL, lands right back here afterwards with nothing lost. */}
            <Route path={paths.booking.passenger} element={
              <RequireUser>
                <Step ready={booking.seats.length > 0 || booking.mode === "launch"} fallback={resultsPathFor(booking.mode)}>
                  <PassengerInfoPage
                    booking={booking}
                    user={user!}
                    onContinue={(passenger) => { setBooking(b => ({ ...b, passenger })); navigate(paths.booking.payment); }}
                    onBack={() => navigate(seatsPathFor(booking.mode))}/>
                </Step>
              </RequireUser>
            }/>
            <Route path={paths.booking.payment} element={
              <RequireUser>
                <Step ready={!!booking.passenger.name} fallback={paths.booking.passenger}>
                  <PaymentPage
                    booking={booking}
                    onPay={async (method, accountHint, promoCode) => {
                      // Every mode is now wired to a real booking endpoint.
                      if (booking.mode === "bus" && booking.busTrip) {
                        const { booking: receipt } = await api.bookBus({
                          tripId: booking.busTrip.id,
                          seats: booking.seats,
                          boardingPoint: booking.boarding,
                          droppingPoint: booking.dropping,
                          passenger: {
                            name: booking.passenger.name,
                            phone: booking.passenger.phone,
                            email: booking.passenger.email || undefined,
                          },
                          payMethod: method,
                          accountHint,
                          promoCode,
                        });
                        setBooking(b => ({ ...b, receipt, ticketId: receipt.ref, payMethod: method, promoCode: receipt.offerCode ?? undefined, discount: receipt.discount }));
                      } else if (booking.mode === "train" && booking.train && booking.trainClass) {
                        // Seats are stored as "<coach> <label>" strings (see
                        // TrainFlow's handleContinue), which the API expects
                        // split back into structured {coach, label} pairs.
                        const seats = booking.seats.map(s => {
                          const [coach, ...rest] = s.split(" ");
                          return { coach, label: rest.join(" ") };
                        });
                        const { booking: receipt } = await api.bookTrain({
                          tripId: booking.train.id,
                          fareClassId: booking.trainClass.id,
                          seats,
                          passenger: {
                            name: booking.passenger.name,
                            phone: booking.passenger.phone,
                            email: booking.passenger.email || undefined,
                          },
                          payMethod: method,
                          accountHint,
                          promoCode,
                        });
                        setBooking(b => ({ ...b, receipt, ticketId: receipt.ref, payMethod: method, promoCode: receipt.offerCode ?? undefined, discount: receipt.discount }));
                      } else if (booking.mode === "air" && booking.flight && booking.flightCabin) {
                        const { booking: receipt } = await api.bookAir({
                          tripId: booking.flight.id,
                          fareClassId: booking.flightCabin.id,
                          seats: booking.seats,
                          passenger: {
                            name: booking.passenger.name,
                            phone: booking.passenger.phone,
                            email: booking.passenger.email || undefined,
                          },
                          payMethod: method,
                          accountHint,
                          promoCode,
                        });
                        setBooking(b => ({ ...b, receipt, ticketId: receipt.ref, payMethod: method, promoCode: receipt.offerCode ?? undefined, discount: receipt.discount }));
                      } else if (booking.mode === "launch" && booking.launch && booking.launchCabin) {
                        const { booking: receipt } = await api.bookLaunch({
                          tripId: booking.launch.id,
                          fareClassId: booking.launchCabin.id,
                          seats: booking.seats,
                          passenger: {
                            name: booking.passenger.name,
                            phone: booking.passenger.phone,
                            email: booking.passenger.email || undefined,
                          },
                          payMethod: method,
                          accountHint,
                          promoCode,
                        });
                        setBooking(b => ({ ...b, receipt, ticketId: receipt.ref, payMethod: method, promoCode: receipt.offerCode ?? undefined, discount: receipt.discount }));
                      } else {
                        setBooking(b => ({ ...b, ticketId: genId(), payMethod: method, promoCode }));
                      }
                      navigate(booking.mode === "air" ? paths.booking.boardingPass : paths.booking.confirmation,
                               { replace: true });   // Back shouldn't return to payment
                    }}
                    onSeatTaken={() => navigate(
                      // Preserve however many seats they'd chosen before the
                      // conflict, so getting bounced back doesn't shrink their cap to 1.
                      booking.mode === "train" ? paths.train.seats
                        : booking.mode === "air" ? paths.air.seats
                        : booking.mode === "launch" ? paths.launch.cabin
                        : `${paths.bus.seats}?trip=${encodeURIComponent(booking.busTrip?.id ?? "")}&pax=${Math.max(1, booking.seats.length)}`
                    )}
                    onBack={() => navigate(booking.mode === "air" ? paths.air.passenger : paths.booking.passenger)}/>
                </Step>
              </RequireUser>
            }/>
            <Route path={paths.booking.confirmation} element={
              <Step ready={!!booking.ticketId} fallback={paths.home}>
                <ConfirmationPage booking={booking}
                  onHome={() => { setBooking(INIT_BOOKING); navigate(paths.home); }}/>
              </Step>
            }/>
            <Route path={paths.booking.boardingPass} element={
              <Step ready={!!booking.ticketId && !!booking.flight} fallback={paths.home}>
                <BoardingPassPage booking={booking}
                  onHome={() => { setBooking(INIT_BOOKING); navigate(paths.home); }}/>
              </Step>
            }/>
          </Route>

          {/* ── Admin ───────────────────────────────────────────────────── */}
          <Route path="/admin" element={<Navigate to={paths.admin()} replace/>}/>
          <Route path="/admin/:section" element={<RequireAdmin><AdminRoute/></RequireAdmin>}/>

          {/* ── Anything else ───────────────────────────────────────────── */}
          <Route path="*" element={<NotFoundPage/>}/>
        </Routes>
      </div>
    </div>
    </TodaysOfferProvider>
    </PlatformSettingsContext.Provider>
    </LangContext.Provider>
  );
}
