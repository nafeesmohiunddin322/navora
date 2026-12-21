import React, { useState, useEffect } from "react";
import {
  ArrowRight, ArrowLeft, Check, X, Filter, SlidersHorizontal, RefreshCw,
  Plane, Briefcase, Users, BaggageClaim, AlertCircle,
  Download, Printer, Home, Send, Phone, Mail, TicketCheck
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import type { FlightResult, FlightCabin, AirSeat, BookingState, PlaneSeatCol } from "@/app/app-types";
import { RouteBar, StepBar, STEP_LABELS_AIR, FormField, QRCode, Barcode } from "@/app/ui-components";
import {
  useMotionOK, usePress, StaggerChild, AnimatedNumber, DrawCheck, CheckRow,
  SPRING, SPRING_SOFT, DUR, EASE,
} from "@/app/motion";
import { WindowIcon, AisleIcon } from "@/app/app-icons";
import { api, ApiError, type AuthUser } from "@/app/api";
import { downloadTicketPdf } from "@/app/ticket-pdf";
import { to12Hour } from "@/app/format";
import { PhotoSeatMap, type SeatMapShell } from "@/app/photo-seat-map";
import planeBusinessShellImg from "@/assets_seats/plane/web/plane-business-shell.webp";
import planeEconomyShellImg from "@/assets_seats/plane/web/plane-economy-shell.webp";
import bizAvailableImg from "@/assets_seats/plane/web/biz-available.webp";
import bizBookedImg from "@/assets_seats/plane/web/biz-booked.webp";
import bizSelectedImg from "@/assets_seats/plane/web/biz-selected.webp";
import ecoAvailableImg from "@/assets_seats/plane/web/eco-available.webp";
import ecoBookedImg from "@/assets_seats/plane/web/eco-booked.webp";
import ecoSelectedImg from "@/assets_seats/plane/web/eco-selected.webp";

export const FlightResultCard = ({
  flight, selectedCabin, onSelectCabin, onBook
}: { flight:FlightResult; selectedCabin:string|null; onSelectCabin:(fid:string,cid:string)=>void; onBook:(f:FlightResult,c:FlightCabin)=>void }) => {
  const chosen = selectedCabin ? flight.cabins.find(c=>c.id===selectedCabin) : null;
  const ok = useMotionOK();
  /* Tap-only: a hover scale would fight the slightly larger resting scale the
     selected cabin tile holds, so it would shrink under the cursor. */
  const tilePress = ok ? { whileTap: { scale: 0.98 }, transition: SPRING } : {};

  const cardMotion = ok ? {
    whileHover: { y: -4, boxShadow: "0 18px 40px -20px rgba(18,36,74,0.45)" },
    transition: SPRING,
  } : {};
  /* "hover" is a variant label so the button's hover drives its arrow too. */
  const btnMotion = ok && chosen ? {
    variants: { rest: { scale: 1 }, hover: { scale: 1.04 } },
    initial: "rest", whileHover: "hover", whileTap: { scale: 0.96 },
    transition: SPRING,
  } : {};
  const arrowMotion = ok && chosen
    ? { variants: { rest: { x: 0 }, hover: { x: 3 } }, transition: SPRING }
    : {};

  return (
    <motion.div className="bg-card rounded-2xl border border-border shadow-sm" {...cardMotion}>
      {/* Main row */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-5">
        {/* Airline */}
        <div className="flex items-center gap-3 sm:w-48 shrink-0">
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center text-white text-lg font-black shrink-0 shadow-md" style={{ background:flight.color }}>{flight.logoLetter}</div>
          <div>
            <p className="text-sm font-black text-foreground leading-tight">{flight.airline}</p>
            <p className="text-[11px] font-bold text-muted-foreground font-mono">{flight.flightNumber}</p>
            <p className="text-[10px] text-muted-foreground">{flight.aircraft}</p>
          </div>
        </div>

        {/* Times + route */}
        <div className="flex items-center gap-3 flex-1 sm:justify-center">
          <div className="text-center">
            <p className="text-2xl font-black text-foreground" style={{ fontFamily:"'Poppins',sans-serif" }}>{to12Hour(flight.departure)}</p>
            <p className="text-sm font-black text-foreground">{flight.fromCode}</p>
            <p className="text-[10px] text-muted-foreground">{flight.fromCity}</p>
          </div>
          <div className="flex flex-col items-center flex-1 max-w-[130px]">
            <p className="text-xs text-muted-foreground font-medium">{flight.duration}</p>
            <div className="flex items-center gap-1 w-full my-1.5">
              <div className="flex-1 h-px bg-border"/>
              <Plane className="w-3.5 h-3.5 text-foreground shrink-0"/>
              <div className="flex-1 h-px bg-border"/>
            </div>
            <span className="text-[9px] font-black text-accent uppercase tracking-wide">
              {flight.stops===0?"Non-stop":`${flight.stops} stop`}
            </span>
          </div>
          <div className="text-center">
            <p className="text-2xl font-black text-foreground" style={{ fontFamily:"'Poppins',sans-serif" }}>{to12Hour(flight.arrival)}</p>
            <p className="text-sm font-black text-foreground">{flight.toCode}</p>
            <p className="text-[10px] text-muted-foreground">{flight.toCity}</p>
          </div>
        </div>

        {/* Book button */}
        <div className="shrink-0 flex flex-col items-end gap-1.5">
          {/* The fare only exists once a cabin is picked, so it drops in rather
              than appearing — and the number itself counts when the traveller
              switches between Economy and Business. */}
          <AnimatePresence initial={false}>
            {chosen && (
              <motion.div key="fare" className="text-right"
                initial={ok ? { opacity:0, y:-6 } : false}
                animate={{ opacity:1, y:0 }} exit={{ opacity:0, y:-6 }}
                transition={{ duration: DUR.sm, ease: EASE }}>
                <span className="text-2xl font-black text-foreground" style={{ fontFamily:"'Poppins',sans-serif" }}>
                  ৳<AnimatedNumber value={chosen.price} format={n=>n.toLocaleString()}/>
                </span>
                <span className="text-xs text-muted-foreground ml-1">/person</span>
              </motion.div>
            )}
          </AnimatePresence>
          <motion.button
            disabled={!chosen}
            onClick={()=>chosen&&onBook(flight,chosen)}
            className={`h-9 px-5 rounded-xl text-sm font-black whitespace-nowrap transition-colors inline-flex items-center justify-center gap-1.5 ${chosen?"bg-primary text-white hover:bg-primary-hover shadow-sm":"bg-muted text-muted-foreground cursor-not-allowed"}`}
            style={{ fontFamily:"'Poppins',sans-serif" }} {...btnMotion}>
            {chosen ? (
              <>Book {chosen.label==="Economy"?"ECO":"BIZ"}<motion.span className="inline-flex" {...arrowMotion}><ArrowRight className="w-4 h-4"/></motion.span></>
            ) : "Select cabin"}
          </motion.button>
        </div>
      </div>

      {/* Cabin selector */}
      <div className="px-5 pb-5 border-t border-border/60 pt-4">
        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2.5">Select Cabin Class</p>
        <div className="flex flex-wrap gap-3">
          {flight.cabins.map(c => {
            const soldOut = c.seatsLeft===0;
            const active = selectedCabin===c.id;
            const urgent = c.seatsLeft>0 && c.seatsLeft<=6;
            return (
              <motion.button
                key={c.id}
                disabled={soldOut}
                onClick={()=>!soldOut&&onSelectCabin(flight.id, c.id)}
                className={`flex items-center gap-4 px-4 py-3 rounded-2xl border-2 text-left transition-colors
                  ${soldOut?"opacity-40 cursor-not-allowed border-border bg-muted"
                    :active?"border-foreground bg-primary/5 shadow-sm"
                    :"border-border hover:border-foreground/40 bg-card"}`}
                animate={ok ? { scale: active ? 1.03 : 1 } : undefined} transition={SPRING}
                {...(soldOut ? {} : tilePress)}>
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${c.code==="business"?"bg-amber-100 dark:bg-amber-500/15":"bg-input-background"}`}>
                  {c.code==="business"?<Briefcase className={`w-4 h-4 ${active?"text-foreground":"text-amber-600 dark:text-amber-400"}`}/>:<Users className={`w-4 h-4 ${active?"text-foreground":"text-muted-foreground"}`}/>}
                </div>
                <div className="flex flex-col">
                  <span className={`text-xs font-black ${active?"text-foreground":"text-foreground"}`}>{c.label}</span>
                  <span className={`text-xl font-black leading-tight ${active?"text-foreground":"text-foreground"}`} style={{ fontFamily:"'Poppins',sans-serif" }}>৳{c.price.toLocaleString()}</span>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="flex items-center gap-1 text-[10px] text-muted-foreground"><BaggageClaim className="w-3 h-3"/>{c.baggage}</span>
                    {c.refundable&&<span className="text-[10px] text-accent font-bold">Refundable</span>}
                  </div>
                </div>
                <div className="ml-auto flex flex-col items-end gap-0.5">
                  <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${soldOut?"text-muted-foreground border-border":urgent?"text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10":"text-accent border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10"}`}>
                    {soldOut?"Sold out":urgent?`⚡ ${c.seatsLeft} left`:`${c.seatsLeft} seats`}
                  </span>
                  <AnimatePresence initial={false}>
                    {active && (
                      <motion.span key="tick" className="flex text-foreground mt-1"
                        initial={ok?{ opacity:0, scale:0.6 }:false} animate={{ opacity:1, scale:1 }}
                        exit={{ opacity:0, scale:0.6, transition:{ duration:0.1 } }} transition={SPRING}>
                        <DrawCheck className="w-4 h-4"/>
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>
    </motion.div>
  );
};

export const AirSearchResultsPage = ({
  fromCode, toCode, date, pax = 1, onBook, onHome
}: { fromCode:string; toCode:string; date:string; pax?:number; onBook:(f:FlightResult,c:FlightCabin)=>void; onHome:()=>void }) => {
  const prettyDate = (() => {
    const d = new Date(`${date}T00:00:00`);
    return Number.isNaN(d.getTime()) ? date
      : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  })();
  const [sort,setSort] = useState("departure");
  const [filterOpen,setFilterOpen] = useState(false);
  const [selectedCabins,setSelectedCabins] = useState<Record<string,string>>({});
  const [cabinFilter,setCabinFilter] = useState<string[]>([]);
  const [airlineFilter,setAirlineFilter] = useState<string[]>([]);
  const [departFilter,setDepartFilter] = useState<string[]>([]);
  const [maxPrice,setMaxPrice] = useState(15000);

  const [results,setResults] = useState<FlightResult[]>([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");

  /* Named motionOK rather than ok because the filter predicate below already
     binds an `ok` of its own for the time-slot test. */
  const motionOK = useMotionOK();
  const chipPress = usePress();

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError("");
    api.airSearch(fromCode, toCode, date)
      .then(({results}) => { if (!cancelled) setResults(results); })
      .catch(err => { if (!cancelled) setError(err instanceof ApiError ? err.message : "Couldn't load flights."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [fromCode, toCode, date]);

  const airlines = [...new Set(results.map(f=>f.airline))].sort();
  const priceCap = results.length ? Math.max(...results.map(f=>f.cabins[0]?.price??0)) : 15000;
  const TimeSlots: [string, number, number][] = [
    ["Morning (6am–12pm)", 6, 12],
    ["Afternoon (12–6pm)", 12, 18],
    ["Evening (6pm–10pm)", 18, 22],
  ];
  const hourOf = (t:string) => Number(t.split(":")[0]);

  const filtered = results.filter(f => {
    if (cabinFilter.length && !f.cabins.some(c=>cabinFilter.includes(c.code))) return false;
    if ((f.cabins[0]?.price ?? Infinity) > maxPrice) return false;
    if (airlineFilter.length && !airlineFilter.includes(f.airline)) return false;
    if (departFilter.length) {
      const h = hourOf(f.departure);
      const ok = TimeSlots.some(([label,lo,hi]) => departFilter.includes(label) && h>=lo && h<hi);
      if (!ok) return false;
    }
    return true;
  });

  const sorted = [...filtered].sort((a,b)=>
    sort==="price"?(a.cabins[0]?.price??9999)-(b.cabins[0]?.price??9999):
    sort==="duration"?a.duration.localeCompare(b.duration):
    a.departure.localeCompare(b.departure)
  );

  /* A value, not a component — as a component declared in the page body its
     identity changed every render, so React rebuilt the whole panel on each
     filter click and restarted any animation inside it. */
  const filterPanel = (
    <div className="space-y-6">
      <div>
        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-3">Cabin Class</p>
        <div className="flex gap-2">
          {[["economy","Economy"],["business","Business"]].map(([id,lbl])=>{
            const a=cabinFilter.includes(id);
            return <motion.button key={id} onClick={()=>setCabinFilter(p=>a?p.filter(x=>x!==id):[...p,id])} className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors flex-1 ${a?"bg-primary text-white border-foreground":"bg-card text-foreground border-border"}`} {...chipPress}>{lbl}</motion.button>;
          })}
        </div>
      </div>
      <div>
        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-3">Max Price</p>
        <input type="range" min={1000} max={priceCap} step={500} value={Math.min(maxPrice,priceCap)} onChange={e=>setMaxPrice(+e.target.value)} className="w-full accent-primary"/>
        <div className="flex justify-between text-xs text-muted-foreground mt-1">
          <span>৳1,000</span>
          <span className="font-black text-foreground">৳<AnimatedNumber value={Math.min(maxPrice,priceCap)} format={n=>n.toLocaleString()}/></span>
          <span>৳{priceCap.toLocaleString()}</span>
        </div>
      </div>
      <div>
        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-3">Airline</p>
        <div className="space-y-2">
          {airlines.map(a=>(
            <CheckRow key={a} on={airlineFilter.includes(a)} label={a}
              onToggle={()=>setAirlineFilter(p=>p.includes(a)?p.filter(x=>x!==a):[...p,a])}/>
          ))}
        </div>
      </div>
      <div>
        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-3">Departure Time</p>
        <div className="space-y-2">{TimeSlots.map(([t])=>(
          <CheckRow key={t} on={departFilter.includes(t)} label={t}
            onToggle={()=>setDepartFilter(p=>p.includes(t)?p.filter(x=>x!==t):[...p,t])}/>
        ))}</div>
      </div>
      <motion.button onClick={()=>{setCabinFilter([]);setMaxPrice(priceCap);setAirlineFilter([]);setDepartFilter([]);}} className="w-full h-9 rounded-xl border border-border text-sm font-bold text-muted-foreground hover:bg-muted transition-colors" {...chipPress}>Clear Filters</motion.button>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      <RouteBar icon="air" from={sorted[0]?.fromCity ?? fromCode} to={sorted[0]?.toCity ?? toCode} date={prettyDate} pax={pax} onEdit={onHome}/>
      <div className="border-b border-border bg-card">
        <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <button onClick={()=>setFilterOpen(o=>!o)} className="lg:hidden flex items-center gap-1.5 h-8 px-3 rounded-lg border border-border text-xs font-bold"><Filter className="w-3.5 h-3.5"/>Filters</button>
            <span className="text-sm text-muted-foreground">
              {loading ? "Searching…" : <><AnimatedNumber value={sorted.length} className="font-black text-foreground"/> flight{sorted.length===1?"":"s"} found</>}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground hidden sm:block">Sort:</span>
            {/* One shared pill slides between the options rather than a
                background appearing under whichever was clicked. */}
            {[["departure","Departure"],["price","Cheapest"],["duration","Fastest"]].map(([v,l])=>(
              <button key={v} onClick={()=>setSort(v)}
                className={`relative h-8 px-3 rounded-lg text-xs font-bold transition-colors ${sort===v?"text-white":"text-muted-foreground hover:bg-muted"}`}>
                {sort===v && <motion.span layoutId={motionOK ? "air-sort-pill" : undefined}
                  className="absolute inset-0 rounded-lg bg-primary" transition={SPRING}/>}
                <span className="relative z-10">{l}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
      {/* AnimatePresence keeps the drawer mounted long enough to slide back
          out, which a bare conditional cannot do. */}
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
        {/* Skeleton, error, empty and results crossfade between each other so
            the jump from "Searching…" to a full list reads as one motion. */}
        <div className="flex-1 min-w-0">
          <AnimatePresence mode="wait" initial={false}>
          {loading ? (
            <motion.div key="skeleton" className="space-y-4"
              initial={{ opacity:0 }} animate={{ opacity:1 }} exit={{ opacity:0 }}
              transition={{ duration: DUR.sm, ease: EASE }}>
              {[0,1,2].map(i=>(
                <div key={i} className="bg-card rounded-2xl border border-border p-5 shadow-sm animate-pulse">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-muted"/>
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
              <AlertCircle className="w-8 h-8 text-rose-400 mx-auto mb-3"/>
              <p className="text-sm font-bold text-foreground mb-1">{error}</p>
              <p className="text-xs text-muted-foreground mb-5">Please check your connection and try again.</p>
              <motion.button onClick={onHome} className="h-10 px-6 rounded-xl bg-primary text-white text-sm font-bold" {...chipPress}>Change search</motion.button>
            </motion.div>
          ) : sorted.length===0 ? (
            <motion.div key="empty" className="bg-card rounded-2xl border border-border p-12 text-center shadow-sm"
              initial={{ opacity:0, y:12 }} animate={{ opacity:1, y:0 }} exit={{ opacity:0 }}
              transition={{ duration: DUR.sm, ease: EASE }}>
              {/* The plane taxis in from the left — the mode's own icon doing
                  the thing the mode does, rather than a generic fade. */}
              <motion.div className="mx-auto mb-4 w-10"
                initial={motionOK?{ opacity:0, x:-24 }:false} animate={{ opacity:1, x:0 }}
                transition={{ duration: DUR.lg, ease: EASE }}>
                <Plane className="w-10 h-10 text-muted-foreground/30"/>
              </motion.div>
              <h3 className="text-lg font-black text-foreground mb-2">No flights found</h3>
              <p className="text-sm text-muted-foreground mb-6">
                {results.length ? "No flights match your current filters." : `We don't fly ${fromCode} → ${toCode} on ${date}.`}
              </p>
              <motion.button onClick={()=>{ if(results.length){setCabinFilter([]);setMaxPrice(priceCap);setAirlineFilter([]);setDepartFilter([]);} else onHome(); }}
                className="h-10 px-6 rounded-xl bg-primary text-white text-sm font-bold" {...chipPress}>
                {results.length ? "Clear All Filters" : "Change search"}
              </motion.button>
            </motion.div>
          ) : (
            /* Keyed by flight id and layout-animated, so changing the sort slides
               each card to its new place and a filtered-out card scales away
               while the rest close the gap. */
            <motion.div key="results" className="space-y-4"
              initial={{ opacity:0 }} animate={{ opacity:1 }} exit={{ opacity:0 }}
              transition={{ duration: DUR.sm, ease: EASE }}>
              <AnimatePresence initial={false}>
                {sorted.map((f,i)=>(
                  <StaggerChild key={f.id} index={i}>
                    <FlightResultCard flight={f}
                      selectedCabin={selectedCabins[f.id]||null}
                      onSelectCabin={(fid,cid)=>setSelectedCabins(p=>({...p,[fid]:cid}))}
                      onBook={onBook}/>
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

/* Photoreal cabin shells for the seat map (see photo-seat-map.tsx). Geometry is
   in each shell image's own pixels. Economy splits its 16 rows around the
   over-wing exit gap in the render (7 rows in front, 9 behind). It is shown
   sideways at the render's original framing; its cabin is long and narrow, so
   the map keeps a wide minimum width and scrolls sideways on smaller screens. */
const BUSINESS_SHELL: SeatMapShell = {
  src: planeBusinessShellImg, width: 1600, height: 460,
  top: [72, 192], bottom: [260, 384],
  blocks: [{ front: 917, rear: 364 }],
  seatRatio: 1.82, badgeX: "66%",
  sprites: { available: bizAvailableImg, reserved: bizBookedImg, selected: bizSelectedImg },
};
const ECONOMY_SHELL: SeatMapShell = {
  src: planeEconomyShellImg, width: 2400, height: 1340,
  top: [558, 644], bottom: [688, 772],
  blocks: [{ front: 2298, rear: 1600, rows: 7 }, { front: 1522, rear: 676 }],
  seatRatio: 1.48, badgeX: "68%",
  orientation: "horizontal", minWidth: 1800,
  sprites: { available: ecoAvailableImg, reserved: ecoBookedImg, selected: ecoSelectedImg },
};

export const AirSeatSelectionPage = ({
  flight, cabin, maxSeats=1, onContinue, onBack
}: { flight:FlightResult; cabin:FlightCabin; maxSeats?:number; onContinue:(seats:string[])=>void; onBack:()=>void }) => {
  const isBusiness = cabin.code==="business";
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  const [seats,setSeats] = useState<AirSeat[]>([]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError("");
    api.airSeatMap(flight.id, cabin.id)
      .then(({seats}) => { if (!cancelled) setSeats(seats); })
      .catch(err => setError(err instanceof ApiError ? err.message : "Couldn't load the seat map."))
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [flight.id, cabin.id]);

  const selected = seats.filter(s=>s.status==="selected").map(s=>s.label);

  const toggle = (id:string) => setSeats(prev=>prev.map(s=>{
    if (s.id!==id||s.status==="reserved") return s;
    if (s.status==="selected") return{...s,status:"available"};
    if (selected.length>=maxSeats) return s;
    return {...s,status:"selected"};
  }));

  const rows = isBusiness
    ? Array.from({length:4},(_,i)=>seats.filter(s=>s.row===i+1))
    : Array.from({length:16},(_,i)=>seats.filter(s=>s.row===i+5));

  const leftCols  = isBusiness ? ["A","B"] : ["A","B","C"];
  const rightCols = isBusiness ? ["D","F"] : ["D","E","F"];
  const orderedRows = rows.map(r=>[...r].sort((a,b)=>a.col.localeCompare(b.col)));
  const cabinShell = isBusiness ? BUSINESS_SHELL : ECONOMY_SHELL;

  const perSeat=cabin.price; const total=selected.length*perSeat+(selected.length>0?60:0);

  if (loading) return (
    <div className="min-h-screen bg-background">
      <RouteBar icon="air"/>
      <StepBar step={1} labels={STEP_LABELS_AIR}/>
      <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 py-20 text-center">
        <RefreshCw className="w-8 h-8 text-muted-foreground/40 mx-auto mb-4 animate-spin"/>
        <p className="text-sm text-muted-foreground">Loading seat map…</p>
      </div>
    </div>
  );

  if (error) return (
    <div className="min-h-screen bg-background">
      <RouteBar icon="air"/>
      <div className="max-w-md mx-auto px-4 py-20 text-center">
        <p className="text-sm font-bold text-foreground mb-1">{error}</p>
        <button onClick={onBack} className="mt-5 h-10 px-6 rounded-xl bg-primary text-white text-sm font-bold">Back to flights</button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      <RouteBar icon="air" from={flight.fromCity} to={flight.toCity} extra={`${cabin.label} · ${flight.flightNumber}`}/>
      <StepBar step={1} labels={STEP_LABELS_AIR}/>

      <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 py-6 flex flex-col lg:flex-row gap-6">
        <div className="flex-1 min-w-0">
          {/* Flight info header */}
          <div className="bg-card rounded-2xl border border-border shadow-sm p-4 mb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white text-sm font-black shrink-0 shadow-md" style={{ background:flight.color }}>{flight.logoLetter}</div>
              <div>
                <p className="font-black text-sm" style={{ fontFamily:"'Poppins',sans-serif" }}>{flight.airline} · {flight.flightNumber}</p>
                <p className="text-xs text-muted-foreground">{to12Hour(flight.departure)} → {to12Hour(flight.arrival)} · {flight.duration} · {flight.aircraft}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <span className={`px-2.5 py-1 rounded-full border font-bold ${isBusiness?"bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30":"bg-input-background text-foreground border-foreground/20"}`}>{cabin.label}</span>
              <span className="px-2.5 py-1 rounded-full bg-background text-muted-foreground border border-border font-bold">৳{cabin.price.toLocaleString()}/seat</span>
              <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 font-bold"><BaggageClaim className="w-3 h-3"/>{cabin.baggage}</span>
            </div>
          </div>

          {/* Seat map */}
          <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
            {/* Legend */}
            <div className="px-5 py-3 border-b border-border bg-background flex flex-wrap items-center gap-4 text-xs">
              {([["available","Available"],["selected","Selected"],["reserved","Taken"]] as const).map(([status,lbl])=>(
                <div key={lbl} className="flex items-center gap-1.5"><img src={cabinShell.sprites[status]} alt="" className="w-8 h-6 object-contain"/><span>{lbl}</span></div>
              ))}
              <span className="flex items-center gap-1 text-muted-foreground"><WindowIcon className="w-3 h-3 text-sky-600 dark:text-sky-400"/>A & F window</span>
              <span className="flex items-center gap-1 text-muted-foreground"><AisleIcon className="w-3 h-3 text-emerald-600 dark:text-emerald-400"/>{isBusiness?"B & D":"C & D"} aisle</span>
              {selected.length>0&&<div className="ml-auto font-black text-foreground">{selected.length} of {maxSeats} selected</div>}
            </div>

            <div className="p-4 sm:p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className={`flex-1 h-px ${isBusiness?"bg-amber-200 dark:bg-amber-500/25":"bg-input-background"}`}/>
                <span className={`text-[10px] font-black uppercase tracking-widest flex items-center gap-1 ${isBusiness?"text-amber-600 dark:text-amber-400":"text-muted-foreground"}`}>
                  {isBusiness?<><Briefcase className="w-3 h-3"/>Business Class · Rows 1–4</>:<><Users className="w-3 h-3"/>Economy Class · Rows 5–20</>}
                </span>
                <div className={`flex-1 h-px ${isBusiness?"bg-amber-200 dark:bg-amber-500/25":"bg-input-background"}`}/>
              </div>
              <PhotoSeatMap shell={cabinShell} rows={orderedRows} aisleAfter={leftCols.length}
                atLimit={selected.length>=maxSeats} onToggle={toggle} describe={s=>s.type}/>
            </div>
          </div>
        </div>

        {/* Fare sidebar */}
        <div className="lg:w-72 shrink-0">
          <div className="bg-card rounded-2xl border border-border shadow-sm sticky top-20 overflow-hidden">
            <div className="px-5 py-4 border-b border-border" style={{ background:"linear-gradient(135deg,#12244A,#0E3D26)" }}>
              <p className="text-white font-black text-sm">Fare Summary</p>
              <p className="text-white/60 text-xs mt-0.5">{flight.flightNumber} · {cabin.label}</p>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">Selected Seats</p>
                {selected.length===0
                  ? <p className="text-sm text-muted-foreground italic">No seats selected yet</p>
                  : <div className="flex flex-wrap gap-1.5">{selected.map(s=><span key={s} className="text-xs font-black px-2 py-1 rounded-lg bg-primary text-white">{s}</span>)}</div>}
                <p className="text-[11px] text-muted-foreground mt-2">You can select up to {maxSeats} seat{maxSeats!==1?"s":""} — that's how many passengers you searched for.</p>
              </div>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">Airline</span><span className="font-semibold text-xs">{flight.airline}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Flight</span><span className="font-bold font-mono">{flight.flightNumber}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Route</span><span className="font-bold">{flight.fromCode} → {flight.toCode}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Baggage</span><span className="font-semibold">{cabin.baggage}</span></div>
              </div>
              {selected.length>0&&(
                <div className="pt-4 border-t border-border space-y-2 text-sm">
                  <div className="flex justify-between text-muted-foreground"><span>৳{perSeat.toLocaleString()} × {selected.length}</span><span>৳{(perSeat*selected.length).toLocaleString()}</span></div>
                  <div className="flex justify-between text-muted-foreground"><span>Taxes & fees</span><span>৳60</span></div>
                  <div className="flex justify-between font-black text-base pt-2 border-t border-border"><span>Total</span><span>৳{total.toLocaleString()}</span></div>
                </div>
              )}
              <button disabled={selected.length===0} onClick={()=>onContinue(selected)}
                className={`w-full h-11 rounded-xl font-black text-sm flex items-center justify-center gap-2 transition-all ${selected.length>0?"text-white hover:-translate-y-0.5 shadow-md":"bg-muted text-muted-foreground cursor-not-allowed"}`}
                style={selected.length>0?{background:"linear-gradient(135deg,#12244A,#1FA65C)"}:{}}>
                {selected.length>0?<>Continue <ArrowRight className="w-4 h-4"/></>:"Select a seat"}
              </button>
              <button onClick={onBack} className="w-full text-sm text-muted-foreground hover:text-foreground flex items-center justify-center gap-1"><ArrowLeft className="w-3.5 h-3.5"/>Back to flights</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const AirPassengerInfoPage = ({
  booking, user, onContinue, onBack
}: { booking:BookingState; user:AuthUser; onContinue:(p:BookingState["passenger"])=>void; onBack:()=>void }) => {
  // Pre-filled from the traveller's account so they aren't retyping their own
  // name, phone and email — every field stays editable, and nothing here is
  // sent anywhere until they submit the form themselves.
  const [form,setForm] = useState({
    name: user.fullName, phone: user.phone ?? "", email: user.email,
    gender:"male", dob:"", passport:"",
  });
  const [submitted,setSubmitted] = useState(false);

  const err = {
    name:     submitted&&!form.name?"Full name is required.":"",
    phone:    submitted&&!form.phone?"Phone number is required."
              :submitted&&form.phone&&!/^(\+8801|01)\d{9}$/.test(form.phone.replace(/\s/g,""))?"Enter a valid BD phone number.":"",
    email:    submitted&&form.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)?"Enter a valid email.":"",
    dob:      submitted&&!form.dob?"Date of birth is required.":"",
    passport: submitted&&!form.passport?"Passport or NID number is required.":"",
  };

  const submit=(e:React.FormEvent)=>{e.preventDefault();setSubmitted(true);if(!form.name||!form.phone||err.phone||err.email||!form.dob||!form.passport)return;onContinue(form);};
  const perSeat=booking.flightCabin?.price??0; const seats=booking.seats.length; const total=perSeat*seats+60;

  return (
    <div className="min-h-screen bg-background">
      <RouteBar icon="air" from={booking.flight?.fromCity??"Dhaka"} to={booking.flight?.toCity??"Chittagong"} extra={booking.flightCabin?.label}/>
      <StepBar step={2} labels={STEP_LABELS_AIR}/>
      <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 py-6 flex flex-col lg:flex-row gap-6">
        <form onSubmit={submit} className="flex-1 min-w-0 space-y-5">
          <div className="bg-card rounded-2xl border border-border shadow-sm p-6">
            <h2 className="text-lg font-black text-foreground mb-1" style={{ fontFamily:"'Poppins',sans-serif" }}>Passenger Information</h2>
            <p className="text-sm text-muted-foreground mb-6">Step 2 of 4 — Enter details exactly as on your travel document</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2"><FormField label="Full Name (as on passport/NID)" id="name" placeholder="RAHEL AHMED" value={form.name} onChange={v=>setForm(f=>({...f,name:v}))} error={err.name} helper="Exactly as on your travel document — uppercase recommended"/></div>
              <FormField label="Phone Number" id="phone" type="tel" placeholder="+880 1XX XXX XXXX" value={form.phone} onChange={v=>setForm(f=>({...f,phone:v}))} error={err.phone} helper="Boarding confirmation will be sent here"/>
              <FormField label="Email Address (optional)" id="email" type="email" placeholder="rahel@example.com" value={form.email} onChange={v=>setForm(f=>({...f,email:v}))} error={err.email} helper="E-boarding pass will be sent here"/>
              <FormField label="Date of Birth" id="dob" type="date" placeholder="" value={form.dob} onChange={v=>setForm(f=>({...f,dob:v}))} error={err.dob} helper="Required for all air travel"/>
              <FormField label="Passport or NID Number" id="passport" placeholder="A1234567 or 19xxxxxxxxxxxxxxx" value={form.passport} onChange={v=>setForm(f=>({...f,passport:v}))} error={err.passport} helper="Passport for international, NID for domestic"/>
              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2 block">Gender</label>
                <div className="flex gap-2">{["male","female","other"].map(g=><button type="button" key={g} onClick={()=>setForm(f=>({...f,gender:g}))} className={`flex-1 h-11 rounded-xl border text-sm font-bold capitalize transition-all ${form.gender===g?"bg-primary text-white border-foreground":"bg-card text-muted-foreground border-border hover:border-foreground"}`}>{g}</button>)}</div>
              </div>
              <div className="sm:col-span-2">
                <div className="bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/30 rounded-xl p-3 flex items-start gap-2.5">
                  <Plane className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5"/>
                  <p className="text-xs text-blue-800 dark:text-blue-300 leading-relaxed">For domestic flights within Bangladesh, a valid NID is accepted in lieu of a passport. Please ensure the name matches your booking exactly.</p>
                </div>
              </div>
            </div>
          </div>
          <div className="bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-2xl p-4 flex items-start gap-3">
            <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"/>
            <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed"><strong>Cancellation Policy:</strong> Refundable tickets may be cancelled up to 4 hours before departure (refund subject to airline processing fee). Non-refundable tickets earn travel credit only. No-shows forfeit the full fare.</p>
          </div>
          <div className="flex gap-3">
            <button type="button" onClick={onBack} className="h-11 px-5 rounded-xl border border-border text-sm font-bold text-foreground hover:bg-muted flex items-center gap-2"><ArrowLeft className="w-4 h-4"/>Back</button>
            <button type="submit" className="flex-1 h-11 rounded-xl text-white font-black text-sm flex items-center justify-center gap-2 transition-all hover:opacity-90 hover:-translate-y-0.5 shadow-md" style={{ background:"linear-gradient(135deg,#12244A,#1FA65C)" }}>Continue to Payment <ArrowRight className="w-4 h-4"/></button>
          </div>
        </form>
        <div className="lg:w-64 shrink-0">
          <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden sticky top-20">
            <div className="px-4 py-3 border-b border-border bg-background"><p className="text-xs font-black uppercase tracking-widest text-muted-foreground">Booking Summary</p></div>
            <div className="p-4 space-y-3 text-sm">
              {booking.flight&&<>
                <div className="flex justify-between"><span className="text-muted-foreground">Flight</span><span className="font-bold font-mono">{booking.flight.flightNumber}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Route</span><span className="font-semibold">{booking.flight.fromCode} → {booking.flight.toCode}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Cabin</span><span className="font-semibold">{booking.flightCabin?.label}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Seats</span><span className="font-semibold text-xs">{booking.seats.join(", ")||"—"}</span></div>
              </>}
              <div className="pt-3 border-t border-border flex justify-between font-black"><span>Total</span><span className="text-foreground">৳{total.toLocaleString()}</span></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const BoardingPassPage = ({
  booking, onHome
}: { booking:BookingState; onHome:()=>void }) => {
  const flight   = booking.flight!;
  const cabin    = booking.flightCabin!;
  const seats    = booking.seats;
  const pax      = booking.passenger;
  const perSeat  = cabin.price;
  // booking.receipt.total is the server-confirmed amount actually charged,
  // including any promo discount — the flat estimate is only a fallback for
  // the rare case a receipt didn't come back.
  const total    = booking.receipt?.total ?? perSeat*seats.length+60;
  const gateNum  = `B${7 + (booking.ticketId.charCodeAt(7)%8)}`;
  const boarding = `${+flight.departure.split(":")[0]-0}:${((+flight.departure.split(":")[1]-30+60)%60).toString().padStart(2,"0")}`;
  const prettyDate = (() => {
    const d = new Date(`${flight.date}T00:00:00`);
    return Number.isNaN(d.getTime()) ? flight.date
      : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  })();

  const [downloading, setDownloading] = useState(false);
  const handleDownloadPdf = () => {
    if (downloading) return;
    setDownloading(true);
    try {
      downloadTicketPdf({
        ticketId: booking.ticketId, modeLabel: "Boarding Pass",
        fromCode: flight.fromCode, toCode: flight.toCode,
        fromName: flight.fromCity, toName: flight.toCity,
        dep: to12Hour(flight.departure), arr: to12Hour(flight.arrival), dur: flight.duration,
        detailRows: [
          ["Flight", `${flight.airline} ${flight.flightNumber}`], ["Cabin", cabin.label],
          ["Seat", seats[0] ?? "—"], ["Gate", gateNum], ["Date", prettyDate],
          ["Boarding", to12Hour(boarding)], ["Baggage", cabin.baggage],
        ],
        passengerName: pax.name, passengerPhone: pax.phone, passengerEmail: pax.email,
        total,
      });
    } finally { setDownloading(false); }
  };
  const handlePrint = () => window.print();

  return (
    <div className="min-h-screen bg-background">
      <style>{`
        @media print {
          body * { visibility: hidden; }
          #navora-boarding-pass, #navora-boarding-pass * { visibility: visible; }
          #navora-boarding-pass { position: absolute; top: 0; left: 0; width: 100%; margin: 0; box-shadow: none; border: none; }
          @page { margin: 12mm; }
        }
      `}</style>
      <StepBar step={4} labels={STEP_LABELS_AIR}/>

      {/* Success banner */}
      <div className="bg-accent">
        <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 py-5 flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-white/20 flex items-center justify-center shrink-0"><Check className="w-7 h-7 text-white"/></div>
          <div className="flex-1"><h1 className="text-xl font-black text-white" style={{ fontFamily:"'Poppins',sans-serif" }}>Booking Confirmed!</h1><p className="text-white/80 text-sm">Your boarding pass is ready. Check in online or at the airport counter.</p></div>
          <div className="flex items-center gap-2 text-white/80 text-xs bg-white/15 px-3 py-2 rounded-xl border border-white/20"><Send className="w-3.5 h-3.5 shrink-0"/><span>Sent to {pax.phone}{pax.email?` & ${pax.email}`:""}</span></div>
        </div>
      </div>

      <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 py-6 flex flex-col lg:flex-row gap-6">
        <div className="flex-1 min-w-0">
          {/* ─── BOARDING PASS CARD ─── */}
          <div id="navora-boarding-pass" className="bg-card rounded-3xl shadow-2xl overflow-hidden border border-border">
            {/* Airline colour header */}
            <div className="h-2 w-full" style={{ background:flight.color }}/>
            <div className="flex flex-col sm:flex-row">
              {/* ── Main body ── */}
              <div className="flex-1 p-6 sm:p-8 flex flex-col gap-6">
                {/* Airline + flight */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white text-base font-black shrink-0 shadow-md" style={{ background:flight.color }}>{flight.logoLetter}</div>
                    <div><p className="text-sm font-black" style={{ fontFamily:"'Poppins',sans-serif" }}>{flight.airline}</p><p className="text-[11px] font-bold text-muted-foreground font-mono">{flight.flightNumber}</p></div>
                  </div>
                  <span className={`text-[10px] font-black px-2.5 py-1 rounded-full border ${cabin.code==="business"?"bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30":"bg-input-background text-foreground border-foreground/20"}`}>{cabin.label}</span>
                </div>

                {/* Route — big city codes */}
                <div className="flex items-center gap-4">
                  <div>
                    <p className="text-5xl font-black tracking-tight text-foreground" style={{ fontFamily:"'Poppins',sans-serif" }}>{flight.fromCode}</p>
                    <p className="text-sm font-medium text-muted-foreground mt-0.5">{flight.fromCity}</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">{flight.fromAirport}</p>
                  </div>
                  <div className="flex flex-col items-center flex-1">
                    <Plane className="w-6 h-6 text-foreground rotate-0 shrink-0"/>
                    <div className="flex items-center gap-1 w-full my-2">
                      <div className="flex-1 h-px bg-border" style={{ backgroundImage:"repeating-linear-gradient(90deg,#CBD5E1 0,#CBD5E1 4px,transparent 4px,transparent 8px)" }}/>
                    </div>
                    <p className="text-xs font-bold text-muted-foreground">{flight.duration}</p>
                    <p className="text-[9px] font-black text-accent uppercase">Non-stop</p>
                  </div>
                  <div className="text-right">
                    <p className="text-5xl font-black tracking-tight text-foreground" style={{ fontFamily:"'Poppins',sans-serif" }}>{flight.toCode}</p>
                    <p className="text-sm font-medium text-muted-foreground mt-0.5">{flight.toCity}</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">{flight.toAirport}</p>
                  </div>
                </div>

                {/* Key details grid */}
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-4 pt-4 border-t border-dashed border-border">
                  {[
                    ["PASSENGER", pax.name||"—"],
                    ["SEAT",      seats[0]||"—"],
                    ["GATE",      gateNum],
                    ["DATE",      prettyDate],
                    ["BOARDING",  to12Hour(boarding)],
                    ["DEPARTS",   to12Hour(flight.departure)],
                    ["ARRIVES",   to12Hour(flight.arrival)],
                    ["BAGGAGE",   cabin.baggage],
                  ].map(([k,v])=>(
                    <div key={k}>
                      <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">{k}</p>
                      <p className="text-sm font-black text-foreground mt-0.5 truncate">{v}</p>
                    </div>
                  ))}
                </div>

                {/* Ticket number strip */}
                <div className="flex items-center justify-between bg-background rounded-xl px-4 py-2 border border-border">
                  <div><p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Booking Reference</p><p className="text-base font-black font-mono text-foreground">{booking.ticketId}</p></div>
                  <div className="text-right"><p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Class</p><p className="text-sm font-black text-foreground">{cabin.code==="business"?"J":"Y"}</p></div>
                </div>
              </div>

              {/* ── Tear perforation ── */}
              <div className="hidden sm:flex flex-col items-center justify-between py-6 relative w-5 shrink-0">
                <div className="absolute top-0 bottom-0 left-2.5 border-l-2 border-dashed border-border"/>
                {Array.from({length:10}).map((_,i)=><div key={i} className="w-5 h-5 rounded-full bg-background border border-border relative z-10"/>)}
              </div>
              <div className="sm:hidden h-px border-t-2 border-dashed border-border mx-6 relative">
                <div className="absolute -top-3 left-0 right-0 flex justify-between">
                  {Array.from({length:12}).map((_,i)=><div key={i} className="w-5 h-5 rounded-full bg-background border border-border"/>)}
                </div>
              </div>

              {/* ── QR + barcode stub ── */}
              <div className="w-full sm:w-44 shrink-0 p-6 flex flex-col items-center justify-center gap-4">
                <div>
                  <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground text-center mb-2">Scan at Gate</p>
                  <div className="group relative cursor-zoom-in w-32 h-32">
                    <QRCode value={booking.ticketId} dark={flight.color}/>
                    <div className="absolute inset-0 flex items-end justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-150 pb-1 pointer-events-none">
                      <span className="bg-primary/80 text-white text-[9px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap">Tap to enlarge</span>
                    </div>
                  </div>
                </div>
                <div className="w-full"><Barcode value={booking.ticketId}/><p className="text-[8px] font-mono text-center text-muted-foreground mt-1 tracking-widest">{booking.ticketId}</p></div>
                <div className="text-center">
                  <p className="text-[9px] text-muted-foreground">Total Paid</p>
                  <p className="text-xl font-black text-foreground" style={{ fontFamily:"'Poppins',sans-serif" }}>৳{total.toLocaleString()}</p>
                </div>
              </div>
            </div>

            {/* Bottom strip */}
            <div className="px-6 py-4 border-t border-border bg-background flex flex-col sm:flex-row items-center gap-3">
              <TicketCheck className="w-4 h-4 text-foreground shrink-0"/>
              <p className="text-xs text-muted-foreground flex-1">Present this boarding pass at Gate <strong>{gateNum}</strong>. Boarding closes <strong>15 minutes before departure</strong>. Valid photo ID required.</p>
              <div className="h-2 w-full sm:w-full" style={{ background:`repeating-linear-gradient(90deg,${flight.color} 0,${flight.color} 8px,transparent 8px,transparent 12px)`, borderRadius:2 }}/>
            </div>
          </div>

          {/* Actions */}
          <div className="mt-4 flex flex-col sm:flex-row gap-3">
            <button onClick={handleDownloadPdf} disabled={downloading}
              className="group flex-1 h-11 rounded-xl border bg-card text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-wait"
              style={{ borderColor:"#e5e7eb", transition:"transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease, background 0.15s ease" }}
              onMouseEnter={e=>{ const b=e.currentTarget; b.style.transform="translateY(-1.5px)"; b.style.boxShadow="0 6px 18px rgba(18,36,74,0.10)"; b.style.borderColor="#12244A"; b.style.background="rgba(18,36,74,0.05)"; }}
              onMouseLeave={e=>{ const b=e.currentTarget; b.style.transform=""; b.style.boxShadow=""; b.style.borderColor="#e5e7eb"; b.style.background="white"; }}>
              {downloading
                ? <RefreshCw className="w-4 h-4 text-foreground animate-spin"/>
                : <Download className="w-4 h-4 text-foreground group-hover:text-accent transition-colors duration-150"/>}
              <span className="text-foreground">{downloading?"Preparing…":"Download PDF"}</span>
            </button>
            <button onClick={handlePrint} className="group flex-1 h-11 rounded-xl border bg-card text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
              style={{ borderColor:"#e5e7eb", transition:"transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease, background 0.15s ease" }}
              onMouseEnter={e=>{ const b=e.currentTarget; b.style.transform="translateY(-1.5px)"; b.style.boxShadow="0 6px 18px rgba(18,36,74,0.10)"; b.style.borderColor="#12244A"; b.style.background="rgba(18,36,74,0.05)"; }}
              onMouseLeave={e=>{ const b=e.currentTarget; b.style.transform=""; b.style.boxShadow=""; b.style.borderColor="#e5e7eb"; b.style.background="white"; }}>
              <Printer className="w-4 h-4 text-foreground group-hover:text-accent transition-colors duration-150"/>
              <span className="text-foreground">Print Pass</span>
            </button>
            <button onClick={onHome}
              className="group flex-1 h-11 rounded-xl text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              style={{ background:"linear-gradient(135deg,#12244A,#1FA65C)", transition:"transform 0.15s ease, box-shadow 0.15s ease, filter 0.15s ease" }}
              onMouseEnter={e=>{ const b=e.currentTarget; b.style.transform="translateY(-3px)"; b.style.boxShadow="0 10px 28px rgba(18,36,74,0.30)"; b.style.filter="brightness(1.12) saturate(1.15)"; }}
              onMouseLeave={e=>{ const b=e.currentTarget; b.style.transform=""; b.style.boxShadow=""; b.style.filter=""; }}>
              <Home className="w-4 h-4 transition-transform duration-150 group-hover:-translate-x-0.5"/>
              Back to Home
            </button>
          </div>
        </div>

        {/* Sidebar */}
        <div className="lg:w-64 shrink-0 space-y-4">
          <div className="bg-card rounded-2xl border border-border shadow-sm p-4">
            <p className="text-xs font-black uppercase tracking-widest text-muted-foreground mb-3">Check-in Info</p>
            <div className="space-y-3">
              {[
                { label:"Online Check-in", val:"Opens 48h before departure", color:"text-emerald-600 dark:text-emerald-400" },
                { label:"Airport Counter", val:"Opens 2 hours before departure", color:"text-blue-600 dark:text-blue-400" },
                { label:"Baggage Drop", val:"Closes 45 min before departure", color:"text-amber-600 dark:text-amber-400" },
                { label:"Gate Closes",  val:"15 min before departure",         color:"text-rose-600 dark:text-rose-400" },
              ].map(({label,val,color})=>(
                <div key={label}><p className="text-xs font-black text-foreground">{label}</p><p className={`text-[11px] ${color} font-semibold mt-0.5`}>{val}</p></div>
              ))}
            </div>
          </div>

          <div className="bg-card rounded-2xl border border-border shadow-sm p-4">
            <p className="text-xs font-black uppercase tracking-widest text-muted-foreground mb-3">Notifications Sent</p>
            <div className="space-y-2.5">
              {[{icon:<Phone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400"/>,bg:"bg-emerald-50 dark:bg-emerald-500/10",title:"SMS Boarding Pass",sub:pax.phone||"+880 1XX"},
                ...(pax.email?[{icon:<Mail className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400"/>,bg:"bg-blue-50 dark:bg-blue-500/10",title:"E-Boarding Pass",sub:pax.email}]:[])
              ].map((n,i)=>(
                <div key={i} className="flex items-center gap-2.5">
                  <div className={`w-7 h-7 rounded-lg ${n.bg} flex items-center justify-center`}>{n.icon}</div>
                  <div className="flex-1 min-w-0"><p className="text-xs font-bold">{n.title}</p><p className="text-[10px] text-muted-foreground truncate">{n.sub}</p></div>
                  <Check className="w-4 h-4 text-accent shrink-0"/>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-card rounded-2xl border border-border shadow-sm p-4">
            <p className="text-xs font-black uppercase tracking-widest text-muted-foreground mb-3">Allowed Carry-on</p>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between"><span className="text-muted-foreground">Cabin bag</span><span className="font-bold">1 × 7kg</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Checked baggage</span><span className="font-bold">{cabin.baggage}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Laptop bag</span><span className="font-bold text-accent">Allowed</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Liquids (100ml)</span><span className="font-bold text-accent">Allowed</span></div>
            </div>
          </div>

          <div className="bg-input-background rounded-2xl border border-border p-4 space-y-2">
            <p className="text-xs font-black text-foreground">Manage Booking</p>
            <p className="text-xs text-muted-foreground">Change seat, add bags, or request a refund.</p>
            <button className="w-full h-8 rounded-lg border border-foreground/30 text-xs font-bold text-foreground hover:bg-card transition-colors">Manage Flight</button>
          </div>
        </div>
      </div>
    </div>
  );
};
