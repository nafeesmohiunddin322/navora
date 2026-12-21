import React, { useEffect, useState } from "react";
import {
  ArrowLeft, ArrowRight, Search, Star, MapPin, RefreshCw, AlertCircle,
} from "lucide-react";
import type { HPage } from "@/app/app-types";
import { BusIcon, TrainIcon, FerryIcon } from "@/app/app-icons";
import { Plane } from "lucide-react";
import { api, ApiError, type BusRouteSummary } from "@/app/api";
import { to12Hour } from "@/app/format";

interface TrainRouteSummary {
  id: string; operator: string; from: string; to: string;
  departure: string; arrival: string; duration: string; price: number; rating: number;
}

type AirRouteSummary = TrainRouteSummary;

const MODE_META: Record<HPage, { label: string; icon: React.ReactNode; accent: string }> = {
  bus:    { label: "Bus",    icon: <BusIcon className="w-4 h-4"/>,   accent: "text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-500/10 border-orange-200 dark:border-orange-500/30" },
  train:  { label: "Train",  icon: <TrainIcon className="w-4 h-4"/>, accent: "text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/10 border-blue-200 dark:border-blue-500/30" },
  air:    { label: "Flight", icon: <Plane className="w-4 h-4"/>,     accent: "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10 border-indigo-200 dark:border-indigo-500/30" },
  launch: { label: "Launch", icon: <FerryIcon className="w-4 h-4"/>, accent: "text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-500/10 border-teal-200 dark:border-teal-500/30" },
};

/** One row's worth of what every mode's card needs, whichever source it came from. */
interface RouteRow {
  key: string; operator: string; from: string; to: string;
  time: string; fare: string; rating: number;
}

const fromBusSummary = (r: BusRouteSummary): RouteRow => ({
  key: r.id, operator: r.operator, from: r.from, to: r.to,
  time: `${to12Hour(r.departure)} → ${to12Hour(r.arrival)} · ${r.duration}`,
  fare: `৳${r.price.toLocaleString()}`, rating: r.rating,
});

const fromTrainSummary = (r: TrainRouteSummary): RouteRow => ({
  key: r.id, operator: r.operator, from: r.from, to: r.to,
  time: `${to12Hour(r.departure)} → ${to12Hour(r.arrival)} · ${r.duration}`,
  fare: `৳${r.price.toLocaleString()}`, rating: r.rating,
});

const fromAirSummary = fromTrainSummary;
const fromLaunchSummary = fromTrainSummary;

/**
 * "All Routes" — reached from the Popular Routes section on the homepage.
 * Bus, train, flight and launch are all backed by the real timetable in the
 * database now.
 */
export const AllRoutesPage = ({
  mode, onSwitchMode, onSearch, onBack,
}: {
  mode: HPage;
  onSwitchMode: (m: HPage) => void;
  onSearch: (from: string, to: string) => void;
  onBack: () => void;
}) => {
  const [busRoutes, setBusRoutes] = useState<BusRouteSummary[]>([]);
  const [trainRoutes, setTrainRoutes] = useState<TrainRouteSummary[]>([]);
  const [airRoutes, setAirRoutes] = useState<AirRouteSummary[]>([]);
  const [launchRoutes, setLaunchRoutes] = useState<AirRouteSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError("");
    const req = mode === "bus" ? api.busRoutes()
      : mode === "train" ? api.trainRoutes()
      : mode === "air" ? api.airRoutes()
      : api.launchRoutes();
    req
      .then(({ routes }) => {
        if (cancelled) return;
        if (mode === "bus") setBusRoutes(routes as BusRouteSummary[]);
        else if (mode === "train") setTrainRoutes(routes as TrainRouteSummary[]);
        else if (mode === "air") setAirRoutes(routes as AirRouteSummary[]);
        else setLaunchRoutes(routes as AirRouteSummary[]);
      })
      .catch(err => { if (!cancelled) setError(err instanceof ApiError ? err.message : "Couldn't load routes."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [mode]);

  const rows: RouteRow[] = mode === "bus" ? busRoutes.map(fromBusSummary)
    : mode === "train" ? trainRoutes.map(fromTrainSummary)
    : mode === "air" ? airRoutes.map(fromAirSummary)
    : launchRoutes.map(fromLaunchSummary);

  const q = query.trim().toLowerCase();
  const filtered = q
    ? rows.filter(r => `${r.operator} ${r.from} ${r.to}`.toLowerCase().includes(q))
    : rows;

  const meta = MODE_META[mode];

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border bg-card">
        <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 py-4">
          <button onClick={onBack} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-3">
            <ArrowLeft className="w-4 h-4"/>Back to Home
          </button>
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <h1 className="text-xl font-black text-foreground" style={{ fontFamily:"'Poppins',sans-serif" }}>
              All {meta.label} Routes
            </h1>
            <div className="flex gap-1.5">
              {(Object.keys(MODE_META) as HPage[]).map(m => {
                const on = m === mode;
                const mm = MODE_META[m];
                return (
                  <button key={m} onClick={() => onSwitchMode(m)}
                    className={`h-9 px-3.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-colors border ${on ? "bg-primary text-white border-foreground" : "bg-card text-muted-foreground border-border hover:border-foreground/40"}`}>
                    {mm.icon}{mm.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 py-6">
        <div className="relative mb-5 max-w-sm">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2"/>
          <input value={query} onChange={e => setQuery(e.target.value)}
            placeholder="Search operator or city…"
            className="w-full h-11 pl-10 pr-4 rounded-xl border border-border bg-card text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 transition-all"/>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[0,1,2,3,4,5].map(i => (
              <div key={i} className="bg-card rounded-2xl border border-border p-4 shadow-sm animate-pulse">
                <div className="h-3 w-24 bg-muted rounded mb-3"/>
                <div className="h-4 w-32 bg-muted rounded mb-2"/>
                <div className="h-3 w-20 bg-muted rounded"/>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="bg-card rounded-2xl border border-rose-200 dark:border-rose-500/30 p-10 text-center shadow-sm">
            <AlertCircle className="w-8 h-8 text-rose-400 mx-auto mb-3"/>
            <p className="text-sm font-bold text-foreground mb-1">{error}</p>
            <p className="text-xs text-muted-foreground mb-5">Check that the API is running on port 4000.</p>
            <button onClick={() => onSwitchMode(mode)} className="h-10 px-6 rounded-xl bg-primary text-white text-sm font-black">Try again</button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-card rounded-2xl border border-border p-12 text-center shadow-sm">
            <MapPin className="w-10 h-10 text-muted-foreground/30 mx-auto mb-4"/>
            <h3 className="text-lg font-black text-foreground mb-2">No routes found</h3>
            <p className="text-sm text-muted-foreground">
              {q ? "Try a different search." : `No ${meta.label.toLowerCase()} routes are available right now.`}
            </p>
          </div>
        ) : (
          <>
            <p className="text-xs text-muted-foreground mb-3">
              <span className="font-black text-foreground">{filtered.length}</span> route{filtered.length!==1?"s":""}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filtered.map(r => (
                <button key={r.key} onClick={() => onSearch(r.from, r.to)}
                  className="bg-card rounded-2xl border border-border p-4 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all text-left">
                  <div className="flex items-center gap-2 mb-3">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center border ${meta.accent}`}>
                      {meta.icon}
                    </div>
                    <span className="text-xs font-bold text-muted-foreground truncate">{r.operator}</span>
                    <span className="ml-auto flex items-center gap-0.5 text-xs text-muted-foreground shrink-0">
                      <Star className="w-3 h-3 text-amber-400 fill-amber-400"/>{r.rating.toFixed(1)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 font-black text-base text-foreground mb-1" style={{ fontFamily:"'Poppins',sans-serif" }}>
                    <span className="truncate">{r.from}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-muted-foreground shrink-0"/>
                    <span className="truncate">{r.to}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>{r.time}</span>
                    <span className="font-black text-foreground text-sm">{r.fare}</span>
                  </div>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default AllRoutesPage;
