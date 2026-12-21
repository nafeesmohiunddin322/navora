import React, { useState, useEffect } from "react";
import {
  ArrowRight, ArrowLeft, Star, X, Filter, SlidersHorizontal, Wifi, Zap, Coffee, RefreshCw
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import type { BusResult, Seat, SeatStatus } from "@/app/app-types";
import { RouteBar, StepBar, STEP_LABELS_BUS, BRAND_GRADIENT } from "@/app/ui-components";
import {
  useMotionOK, usePress, StaggerChild, AnimatedNumber, CheckRow,
  SPRING, SPRING_SOFT, DUR, EASE,
} from "@/app/motion";
import { amenityIcon } from "@/app/app-data";
import { api, ApiError, type BusTrip, type SeatLayout } from "@/app/api";
import { to12Hour } from "@/app/format";
import { PhotoSeatMap, type SeatMapShell } from "@/app/photo-seat-map";
import busShellImg from "@/assets_seats/bus/bus-shell.png";
import seatAvailableImg from "@/assets_seats/bus/seat-available.png";
import seatBookedImg from "@/assets_seats/bus/seat-booked.png";
import seatSelectedImg from "@/assets_seats/bus/seat-selected.png";

export const BusResultCard = ({ bus, from, to, onBook }: {
  bus: BusResult; from: string; to: string; onBook: (b: BusResult) => void;
}) => {
  const soldOut = bus.seatsLeft === 0; const urgent = bus.seatsLeft > 0 && bus.seatsLeft <= 5;
  const ok = useMotionOK();
  const seatBadge = soldOut ? "bg-slate-100 dark:bg-slate-500/15 text-slate-500 border-slate-200 dark:border-slate-500/30"
    : urgent ? "bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-500/30"
    : "bg-accent/10 text-accent border-accent/30";
  const bookBtn = soldOut ? "bg-muted text-muted-foreground cursor-not-allowed"
    : "text-white shadow-sm";
  const bookStyle = { fontFamily:"'Poppins',sans-serif", ...(soldOut ? {} : { background: BRAND_GRADIENT }) };

  /* The card lifts on a spring instead of the flat CSS translate it used to
     do, and its shadow blooms with it so the lift reads as height rather than
     as a nudge. Sold-out cards stay put — there is nothing to click, so
     nothing should invite a click. */
  const cardMotion = ok && !soldOut ? {
    whileHover: { y: -4, boxShadow: "0 18px 40px -20px rgba(18,36,74,0.45)" },
    transition: SPRING,
  } : {};

  /* The button's hover state is a variant *label* rather than a style object,
     because Framer propagates a label down to children: that is what lets
     hovering the button slide its arrow out from under the text, with no
     hover listener of the arrow's own. */
  const btnMotion = ok && !soldOut ? {
    variants: { rest: { scale: 1 }, hover: { scale: 1.04 } },
    initial: "rest", whileHover: "hover", whileTap: { scale: 0.96 },
    transition: SPRING,
  } : {};
  const arrowMotion = ok && !soldOut
    ? { variants: { rest: { x: 0 }, hover: { x: 3 } }, transition: SPRING }
    : {};

  const rating = (
    <div className="flex items-center gap-1 text-[10px] font-bold text-white bg-accent px-2 py-0.5 rounded-full">
      <Star className="w-3 h-3 text-white fill-white"/>{bus.rating}
    </div>
  );

  /* One button, rendered by both the mobile and desktop layouts. They were
     already byte-identical, and keeping them in step matters more now that the
     button carries motion state. */
  const bookButton = (
    <motion.button disabled={soldOut} onClick={()=>!soldOut&&onBook(bus)}
      className={`w-32 h-10 rounded-xl text-sm font-black shrink-0 inline-flex items-center justify-center gap-1.5 ${bookBtn}`}
      style={bookStyle} {...btnMotion}>
      {soldOut ? "Unavailable" : (
        <>Book Seat<motion.span className="inline-flex" {...arrowMotion}><ArrowRight className="w-4 h-4"/></motion.span></>
      )}
    </motion.button>
  );

  return (
    <motion.div
      className={`bg-card rounded-2xl border border-border shadow-sm ${soldOut?"opacity-60":""}`}
      {...cardMotion}>
      {/* Mobile layout */}
      <div className="sm:hidden p-5 flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white text-sm font-black shrink-0" style={{ background:bus.color }}>{bus.operator[0]}</div>
          <div><p className="text-sm font-bold text-foreground leading-tight">{bus.operator}</p><span className="text-[10px] font-bold text-muted-foreground bg-muted px-2 py-0.5 rounded-full">{bus.type}</span></div>
          <div className="ml-auto flex flex-col items-end gap-1">
            <span className="text-lg font-black text-accent" style={{ fontFamily:"'Poppins',sans-serif" }}>৳{bus.price}</span>
            <span className="text-[10px] text-muted-foreground">/seat</span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-center"><p className="text-xl font-black" style={{ fontFamily:"'Poppins',sans-serif" }}>{to12Hour(bus.departure)}</p><p className="text-[10px] text-muted-foreground truncate max-w-[70px]">{from}</p></div>
          <div className="flex flex-col items-center flex-1">
            <p className="text-[10px] text-muted-foreground">{bus.duration}</p>
            <div className="flex items-center gap-1 w-full my-1"><div className="flex-1 h-px bg-border"/><ArrowRight className="w-3 h-3 text-muted-foreground shrink-0"/><div className="flex-1 h-px bg-border"/></div>
            {bus.express && <span className="text-[9px] font-black text-accent uppercase tracking-wide">Express</span>}
          </div>
          <div className="text-center"><p className="text-xl font-black" style={{ fontFamily:"'Poppins',sans-serif" }}>{to12Hour(bus.arrival)}</p><p className="text-[10px] text-muted-foreground truncate max-w-[70px]">{to}</p></div>
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className={`text-xs font-bold px-2.5 py-1 rounded-full border ${seatBadge}`}>
              {soldOut?"Sold Out":urgent?`⚡ ${bus.seatsLeft} left`:`${bus.seatsLeft} seats`}
            </div>
            {rating}
          </div>
          {bookButton}
        </div>
      </div>

      {/* Desktop layout — strict 4-column grid, all columns equal, fixed button */}
      <div className="hidden sm:grid p-5 gap-6" style={{ gridTemplateColumns:"minmax(0,1.8fr) minmax(0,2fr) minmax(0,1fr) 128px", alignItems:"center" }}>

        {/* Col 1: Operator */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white text-sm font-black shrink-0" style={{ background:bus.color }}>{bus.operator[0]}</div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-foreground leading-tight truncate">{bus.operator}</p>
            <span className="text-[10px] font-bold text-muted-foreground bg-muted px-2 py-0.5 rounded-full whitespace-nowrap">{bus.type}</span>
          </div>
        </div>

        {/* Col 2: Time / Duration */}
        <div className="flex items-center gap-2 justify-center">
          <div className="text-center shrink-0">
            <p className="text-xl font-black text-foreground" style={{ fontFamily:"'Poppins',sans-serif" }}>{to12Hour(bus.departure)}</p>
            <p className="text-[10px] text-muted-foreground font-medium truncate max-w-[80px]">{from}</p>
          </div>
          <div className="flex flex-col items-center flex-1 min-w-0">
            <p className="text-[10px] text-muted-foreground font-medium whitespace-nowrap">{bus.duration}</p>
            <div className="flex items-center gap-1 w-full my-1"><div className="flex-1 h-px bg-border"/><ArrowRight className="w-3 h-3 text-muted-foreground shrink-0"/><div className="flex-1 h-px bg-border"/></div>
            {bus.express ? <span className="text-[9px] font-black text-accent uppercase tracking-wide">Express</span> : <span className="text-[9px] text-transparent select-none">·</span>}
          </div>
          <div className="text-center shrink-0">
            <p className="text-xl font-black text-foreground" style={{ fontFamily:"'Poppins',sans-serif" }}>{to12Hour(bus.arrival)}</p>
            <p className="text-[10px] text-muted-foreground font-medium truncate max-w-[80px]">{to}</p>
          </div>
        </div>

        {/* Col 3: Price + availability + rating */}
        <div className="flex flex-col items-end gap-1.5">
          <div>
            <span className="text-xl font-black text-accent" style={{ fontFamily:"'Poppins',sans-serif" }}>৳{bus.price}</span>
            <span className="text-[10px] text-muted-foreground ml-1">/seat</span>
          </div>
          <div className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${seatBadge}`}>
            {soldOut?"Sold Out":urgent?`⚡ ${bus.seatsLeft} left`:`${bus.seatsLeft} seats`}
          </div>
          {rating}
        </div>

        {/* Col 4: Book button — fixed 128×40, always right-aligned */}
        <div className="flex items-center justify-end">{bookButton}</div>
      </div>
    </motion.div>
  );
};

export const SEAT_IMG: Record<SeatStatus, string> = {
  available: seatAvailableImg, reserved: seatBookedImg, selected: seatSelectedImg,
};

/* Photoreal coach shell for the seat map (see photo-seat-map.tsx): the empty
   bus render, cropped to the bus (1164×299), with its passenger floor running
   from the driver-cabin partition back to the rear wall. The seat-number badge
   sits over the cushion, where the seat renders emboss an "X" — so the X only
   shows on booked seats, which carry no badge. */
const BUS_SHELL: SeatMapShell = {
  src: busShellImg, width: 1164, height: 299,
  top: [30, 114], bottom: [168, 243],
  blocks: [{ front: 926, rear: 52 }],
  seatRatio: 1.45, badgeX: "63%",
  mobileWidth: "78%",
  sprites: SEAT_IMG,
};

export const BusSearchResultsPage = ({
  from, to, date, pax = 1, onBook, onHome
}: {
  from: string; to: string; date: string; pax?: number;
  onBook: (tripId: string) => void; onHome: () => void;
}) => {
  const [sort,setSort] = useState("departure");
  const [filterOpen,setFilterOpen] = useState(false);
  const [maxPrice,setMaxPrice] = useState(1000);
  const [types,setTypes] = useState<string[]>([]);
  const [slots,setSlots] = useState<string[]>([]);

  const [results,setResults] = useState<BusResult[]>([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");

  /* Named motionOK rather than ok because the filter predicate below already
     binds an `ok` of its own for the time-slot test. */
  const motionOK = useMotionOK();
  const chipPress = usePress();

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError("");
    api.busSearch(from, to, date)
      .then(({results}) => { if (!cancelled) setResults(results); })
      .catch(err => { if (!cancelled) setError(err instanceof ApiError ? err.message : "Couldn't load buses."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [from, to, date]);

  const BusTypes = ["AC","Non-AC","AC Sleeper","Semi-Sleeper"];
  const TimeSlots: [string, number, number][] = [
    ["Early Morning (0–6am)", 0, 6],
    ["Morning (6am–12pm)", 6, 12],
    ["Afternoon (12–6pm)", 12, 18],
    ["Night (6pm–12am)", 18, 24],
  ];

  const hourOf = (t: string) => Number(t.split(":")[0]);

  const filtered = results.filter(b => {
    if (b.price > maxPrice) return false;
    if (types.length && !types.includes(b.type)) return false;
    if (slots.length) {
      const h = hourOf(b.departure);
      const ok = TimeSlots.some(([label,lo,hi]) => slots.includes(label) && h >= lo && h < hi);
      if (!ok) return false;
    }
    return true;
  });

  const sorted = [...filtered].sort((a,b) =>
    sort==="price"    ? a.price-b.price :
    sort==="rating"   ? b.rating-a.rating :
    sort==="duration" ? a.duration.localeCompare(b.duration) :
                        a.departure.localeCompare(b.departure));

  const priceCap = results.length ? Math.max(...results.map(r=>r.price)) : 1000;

  /* A value rather than a component. Declared inside the page it belongs to it
     needs the filter state, but as a `<FilterPanel/>` component that identity
     changed on every render, so React tore the panel down and rebuilt it each
     time a filter moved — which restarts the check-mark draw and the chip
     springs below on every keystroke of interaction. As an element it simply
     re-renders in place. */
  const filterPanel = (
    <div className="space-y-6">
      <div><p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-3">Departure Time</p>
        <div className="space-y-2">{TimeSlots.map(([t])=>(
          <CheckRow key={t} on={slots.includes(t)} label={t}
            onToggle={()=>setSlots(p=>p.includes(t)?p.filter(x=>x!==t):[...p,t])}/>
        ))}</div>
      </div>
      <div><p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-3">Max Price</p>
        <input type="range" min={100} max={priceCap} step={50} value={Math.min(maxPrice,priceCap)}
          onChange={e=>setMaxPrice(+e.target.value)} className="w-full accent-primary"/>
        <div className="flex justify-between text-xs text-muted-foreground mt-1">
          <span>৳100</span>
          <span className="font-black text-foreground">৳<AnimatedNumber value={Math.min(maxPrice,priceCap)}/></span>
          <span>৳{priceCap}</span>
        </div>
      </div>
      <div><p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-3">Bus Type</p>
        <div className="flex flex-wrap gap-2">{BusTypes.map(t=>{
          const a = types.includes(t);
          return (
            <motion.button key={t} onClick={()=>setTypes(p=>a?p.filter(x=>x!==t):[...p,t])}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${a?"text-white border-transparent shadow-sm":"bg-card text-foreground border-border"}`}
              style={a?{background:BRAND_GRADIENT}:undefined}
              {...chipPress}>{t}</motion.button>
          );
        })}</div>
      </div>
      <motion.button onClick={()=>{setMaxPrice(priceCap);setTypes([]);setSlots([]);}}
        className="w-full h-9 rounded-xl border border-border text-sm font-bold text-muted-foreground hover:bg-muted transition-colors"
        {...chipPress}>Clear Filters</motion.button>
    </div>
  );

  const prettyDate = (() => {
    const d = new Date(`${date}T00:00:00`);
    return Number.isNaN(d.getTime()) ? date
      : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  })();

  return (
    <div className="min-h-screen bg-background">
      <RouteBar icon="bus" onEdit={onHome} from={from} to={to} date={prettyDate} pax={pax}/>
      <div className="border-b border-border bg-card">
        <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <button onClick={()=>setFilterOpen(o=>!o)} className="lg:hidden flex items-center gap-1.5 h-8 px-3 rounded-lg border border-border text-xs font-bold"><Filter className="w-3.5 h-3.5"/>Filters</button>
            <span className="text-sm text-muted-foreground">
              {loading ? "Searching…" : <><AnimatedNumber value={sorted.length} className="font-black text-foreground"/> bus{sorted.length===1?"":"es"} found</>}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground hidden sm:block">Sort:</span>
            {/* The selected pill is one shared element that slides between the
                four options (layoutId), instead of a background colour
                appearing under whichever was clicked. The label sits above it
                on its own stacking context so the moving pill passes behind
                the text rather than over it. */}
            {[["departure","Departure"],["price","Price ↑"],["duration","Fastest"],["rating","Rating"]].map(([v,l])=>(
              <button key={v} onClick={()=>setSort(v)}
                className={`relative h-8 px-3 rounded-lg text-xs font-bold transition-colors ${sort===v?"text-white":"text-muted-foreground hover:bg-muted"}`}>
                {sort===v && <motion.span
                  layoutId={motionOK ? "bus-sort-pill" : undefined}
                  className="absolute inset-0 rounded-lg bg-primary shadow-[0_6px_16px_-8px_rgba(18,36,74,0.6)]"
                  transition={SPRING}/>}
                <span className="relative z-10">{l}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
      {/* The mobile filter drawer used to appear and vanish outright. Under
          AnimatePresence it slides in off the right edge and — the part a bare
          conditional cannot do — stays mounted long enough to slide back out. */}
      <AnimatePresence>
        {filterOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <motion.div className="flex-1 bg-black/40" onClick={()=>setFilterOpen(false)}
              initial={{ opacity:0 }} animate={{ opacity:1 }} exit={{ opacity:0 }}
              transition={{ duration: DUR.sm, ease: EASE }}/>
            <motion.div className="w-72 bg-card h-full overflow-y-auto shadow-2xl"
              initial={motionOK ? { x:"100%" } : { opacity:0 }}
              animate={{ x:0, opacity:1 }}
              exit={motionOK ? { x:"100%" } : { opacity:0 }}
              transition={SPRING_SOFT}>
              <div className="flex items-center justify-between p-4 border-b border-border">
                <p className="font-black text-sm">Filters</p>
                <button onClick={()=>setFilterOpen(false)}><X className="w-5 h-5"/></button>
              </div>
              <div className="p-4">{filterPanel}</div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 py-6 flex gap-6">
        <aside className="hidden lg:block w-60 shrink-0"><div className="bg-card rounded-2xl border border-border p-5 shadow-sm sticky top-20"><div className="flex items-center gap-2 mb-5"><SlidersHorizontal className="w-4 h-4 text-foreground"/><p className="text-sm font-black">Filters</p></div>{filterPanel}</div></aside>
        {/* The four states this column can be in — skeleton, error, empty,
            results — crossfade between each other rather than swapping outright,
            so the jump from "Searching…" to a full list reads as one motion.
            mode="wait" keeps the outgoing state from overlapping the incoming
            one, which would otherwise double the column's height mid-fade. */}
        <div className="flex-1 min-w-0">
          <AnimatePresence mode="wait" initial={false}>
          {loading ? (
            <motion.div key="skeleton" className="space-y-3"
              initial={{ opacity:0 }} animate={{ opacity:1 }} exit={{ opacity:0 }}
              transition={{ duration: DUR.sm, ease: EASE }}>
              {[0,1,2].map(i=>(
                <div key={i} className="bg-card rounded-2xl border border-border p-5 shadow-sm animate-pulse">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-muted"/>
                    <div className="space-y-2 flex-1"><div className="h-3 w-32 bg-muted rounded"/><div className="h-2.5 w-20 bg-muted rounded"/></div>
                    <div className="h-6 w-16 bg-muted rounded"/>
                  </div>
                </div>
              ))}
            </motion.div>
          ) : error ? (
            <motion.div key="error" className="bg-card rounded-2xl border border-rose-200 dark:border-rose-500/30 p-10 text-center shadow-sm"
              initial={{ opacity:0, y:12 }} animate={{ opacity:1, y:0 }} exit={{ opacity:0 }}
              transition={{ duration: DUR.sm, ease: EASE }}>
              <p className="text-sm font-bold text-foreground mb-1">{error}</p>
              <p className="text-xs text-muted-foreground mb-5">Please check your connection and try again.</p>
              <motion.button onClick={onHome} className="h-10 px-6 rounded-xl bg-primary text-white text-sm font-bold" {...chipPress}>Change search</motion.button>
            </motion.div>
          ) : sorted.length===0 ? (
            <motion.div key="empty" className="bg-card rounded-2xl border border-border p-12 text-center shadow-sm"
              initial={{ opacity:0, y:12 }} animate={{ opacity:1, y:0 }} exit={{ opacity:0 }}
              transition={{ duration: DUR.sm, ease: EASE }}>
              {/* The compass assembles itself, which gives the empty state
                  something to do while the traveller reads it. The ring swings
                  in rather than drawing on: pathLength animates by driving
                  stroke-dasharray, which would overwrite the 6/4 dash pattern
                  that makes this ring dashed in the first place. The needle
                  below has no dashes, so it can draw normally. */}
              <svg className="w-20 h-20 mx-auto mb-5 text-muted-foreground/40" viewBox="0 0 80 80" fill="none">
                <motion.circle cx="40" cy="40" r="38" stroke="currentColor" strokeWidth="2" strokeDasharray="6 4"
                  initial={motionOK?{ opacity:0, rotate:-90, scale:0.85 }:false}
                  animate={{ opacity:1, rotate:0, scale:1 }}
                  style={{ originX:"50%", originY:"50%" }}
                  transition={{ duration: DUR.lg, ease: EASE }}/>
                <motion.path d="M25 40Q40 25 55 40Q40 55 25 40Z" stroke="currentColor" strokeWidth="1.5" fill="none"
                  initial={motionOK?{ pathLength:0 }:false} animate={{ pathLength:1 }}
                  transition={{ duration: DUR.md, ease: EASE, delay: 0.25 }}/>
                <motion.circle cx="40" cy="40" r="4" fill="currentColor" opacity="0.4"
                  initial={motionOK?{ scale:0 }:false} animate={{ scale:1 }}
                  style={{ originX:"50%", originY:"50%" }}
                  transition={{ ...SPRING, delay: 0.5 }}/>
              </svg>
              <h3 className="text-lg font-black text-foreground mb-2">No buses found</h3>
              <p className="text-sm text-muted-foreground max-w-xs mx-auto mb-6">
                {results.length ? "No buses match your current filters." : `We don't run ${from} → ${to} on ${prettyDate}.`}
              </p>
              <motion.button onClick={()=>{ if(results.length){setMaxPrice(priceCap);setTypes([]);setSlots([]);} else onHome(); }}
                className="h-10 px-6 rounded-xl bg-primary text-white text-sm font-bold" {...chipPress}>
                {results.length ? "Clear All Filters" : "Change search"}
              </motion.button>
            </motion.div>
          ) : (
            /* Cards are keyed by trip id and carry layout animation, so changing
               the sort slides each card to its new place and a card filtered out
               scales away while the rest close the gap — the list re-orders in
               front of the traveller rather than being replaced under them. */
            <motion.div key="results" className="space-y-3"
              initial={{ opacity:0 }} animate={{ opacity:1 }} exit={{ opacity:0 }}
              transition={{ duration: DUR.sm, ease: EASE }}>
              <AnimatePresence initial={false}>
                {sorted.map((bus,i)=>(
                  <StaggerChild key={bus.id} index={i}>
                    <BusResultCard bus={bus} from={from} to={to} onBook={()=>onBook(bus.id)}/>
                  </StaggerChild>
                ))}
              </AnimatePresence>
            </motion.div>
          )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};

export const BusSeatSelectionPage = ({
  tripId, maxSeats = 1, onContinue, onBack
}: {
  tripId: string;
  /** How many seats this booking may select — the passenger count chosen
   *  back on the search form. Defaults to 1, same as that form's own default. */
  maxSeats?: number;
  onContinue: (trip: BusTrip, seats: string[], boarding: string, dropping: string) => void;
  onBack: () => void;
}) => {
  const [trip,setTrip]     = useState<BusTrip|null>(null);
  const [layout,setLayout] = useState<SeatLayout>({ rows:8, cols:["A","B","C","D"], aisleAfter:2 });
  const [seats,setSeats]   = useState<Seat[]>([]);
  const [loading,setLoading] = useState(true);
  const [error,setError]   = useState("");
  const [boarding,setBoarding] = useState("");
  const [dropping,setDropping] = useState("");

  const load = () => {
    setLoading(true); setError("");
    return api.busTrip(tripId)
      .then(({trip, layout, seats}) => {
        setTrip(trip); setLayout(layout); setSeats(seats);
        // Default to the first listed stop, but never clobber a choice already made.
        setBoarding(b => b || trip.boardingPoints[0] || "");
        setDropping(d => d || trip.droppingPoints[0] || "");
      })
      .catch(err => setError(err instanceof ApiError ? err.message : "Couldn't load this bus."))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [tripId]);

  const selected = seats.filter(s=>s.status==="selected").map(s=>s.label);

  const toggle = (id:string)=>setSeats(prev=>prev.map(s=>{
    if(s.id!==id||s.status==="reserved")return s;
    if(s.status==="selected")return{...s,status:"available"};
    if(selected.length>=maxSeats)return s;
    return{...s,status:"selected"};
  }));

  const cols = layout.cols;
  const split = layout.aisleAfter ?? 2;
  const rows = Array.from({length:layout.rows},(_,i)=>seats.slice(i*cols.length,(i+1)*cols.length));

  const perSeat = trip?.price ?? 0;
  const total = selected.length*perSeat + (selected.length>0 ? 60 : 0);

  if (loading) return (
    <div className="min-h-screen bg-background">
      <RouteBar icon="bus"/>
      <StepBar step={1} labels={STEP_LABELS_BUS}/>
      <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 py-20 text-center">
        <RefreshCw className="w-8 h-8 text-muted-foreground/40 mx-auto mb-4 animate-spin"/>
        <p className="text-sm text-muted-foreground">Loading seat map…</p>
      </div>
    </div>
  );

  if (error || !trip) return (
    <div className="min-h-screen bg-background">
      <RouteBar icon="bus"/>
      <div className="max-w-md mx-auto px-4 py-20 text-center">
        <p className="text-sm font-bold text-foreground mb-1">{error || "Bus not found"}</p>
        <button onClick={onBack} className="mt-5 h-10 px-6 rounded-xl bg-primary text-white text-sm font-bold">Back to results</button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      <RouteBar icon="bus" from={trip.from} to={trip.to} pax={maxSeats}/>
      <StepBar step={1} labels={STEP_LABELS_BUS}/>
      <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 py-6 flex flex-col lg:flex-row gap-6">
        <div className="flex-1 min-w-0">
          <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <div><p className="font-black text-sm" style={{ fontFamily:"'Poppins',sans-serif" }}>{trip.operator}</p><p className="text-xs text-muted-foreground">{to12Hour(trip.departure)} → {to12Hour(trip.arrival)} · {trip.type}</p></div>
              <span className="text-xs font-bold text-accent bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 px-2.5 py-1 rounded-full">{seats.filter(s=>s.status!=="reserved").length} seats available</span>
            </div>
            <div className="flex items-center gap-5 px-5 py-3 bg-background border-b border-border text-xs text-muted-foreground">
              {([["available","Available"],["reserved","Booked"],["selected","Selected"]] as const).map(([status,lbl])=>(
                <div key={lbl} className="flex items-center gap-1.5"><img src={SEAT_IMG[status]} alt="" className="w-8 h-6 object-contain"/>{lbl}</div>
              ))}
              <div className="ml-auto font-black text-foreground">{selected.length} of {maxSeats} selected</div>
            </div>
            <div className="p-4 sm:p-6">
              <PhotoSeatMap shell={BUS_SHELL} rows={rows} aisleAfter={split} atLimit={selected.length>=maxSeats} onToggle={toggle}/>
              {selected.length>=maxSeats && (
                <p className="text-center text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-xl py-2 mt-4">
                  You can select up to {maxSeats} seat{maxSeats!==1?"s":""} — that's how many passengers you searched for.
                </p>
              )}
            </div>
            <div className="px-5 pb-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {([["Boarding Point",trip.boardingPoints,boarding,setBoarding,"border-foreground bg-primary/5","border-foreground","bg-primary"],
                 ["Dropping Point",trip.droppingPoints,dropping,setDropping,"border-accent bg-emerald-50 dark:bg-emerald-500/10","border-accent","bg-accent"]] as const).map(([title,pts,val,set,activeCls,radioActiveBorder,radioDot])=>(
                <div key={title}><label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2 block">{title}</label>
                  <div className="space-y-1.5">{pts.map(p=>(
                    <label key={p} onClick={()=>set(p)} className={`flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer transition-all ${val===p?activeCls:"border-border hover:border-muted-foreground/40"}`}>
                      <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${val===p?radioActiveBorder:"border-border"}`}>{val===p&&<div className={`w-2 h-2 rounded-full ${radioDot}`}/>}</div>
                      <span className="text-sm font-medium">{p}</span>
                    </label>
                  ))}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="lg:w-72 shrink-0">
          <div className="bg-card rounded-2xl border border-border shadow-sm sticky top-20 overflow-hidden">
            <div className="px-5 py-4 border-b border-border" style={{ background:"linear-gradient(135deg,#12244A,#0E3D26)" }}>
              <p className="text-white font-black text-sm">Fare Summary</p>
              <p className="text-white/60 text-xs mt-0.5">{trip.operator} · {trip.type}</p>
            </div>
            <div className="p-5 space-y-4">
              <div><p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">Selected Seats</p>
                {selected.length===0?<p className="text-sm text-muted-foreground italic">No seats selected yet</p>:<div className="flex flex-wrap gap-1.5">{selected.map(s=><span key={s} className="text-xs font-black px-2 py-1 rounded-lg bg-primary text-white">{s}</span>)}</div>}
              </div>
              {selected.length>0&&<div className="pt-4 border-t border-border space-y-2 text-sm">
                <div className="flex justify-between text-muted-foreground"><span>৳{perSeat} × {selected.length}</span><span>৳{perSeat*selected.length}</span></div>
                <div className="flex justify-between text-muted-foreground"><span>Service fee</span><span>৳40</span></div>
                <div className="flex justify-between text-muted-foreground"><span>Convenience fee</span><span>৳20</span></div>
                <div className="flex justify-between font-black text-base pt-2 border-t border-border"><span>Total</span><span>৳{total}</span></div>
              </div>}
              <button disabled={selected.length===0} onClick={()=>onContinue(trip,selected,boarding,dropping)}
                className={`w-full h-11 rounded-xl font-black text-sm flex items-center justify-center gap-2 transition-all ${selected.length>0?"text-white hover:-translate-y-0.5 shadow-md":"bg-muted text-muted-foreground cursor-not-allowed"}`}
                style={selected.length>0?{background:"linear-gradient(135deg,#12244A,#1FA65C)"}:{}}>
                {selected.length>0?<>Continue <ArrowRight className="w-4 h-4"/></>:"Select at least 1 seat"}
              </button>
              <button onClick={onBack} className="w-full text-sm text-muted-foreground hover:text-foreground flex items-center justify-center gap-1"><ArrowLeft className="w-3.5 h-3.5"/>Back to results</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
