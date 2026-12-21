import React, { useState, useEffect } from "react";
import {
  ArrowRight, ArrowLeft, Check, X, Filter, SlidersHorizontal, RefreshCw, AlertCircle,
  Waves, Anchor, Wind, BedDouble, Crown, Zap, Coffee, Wifi,
  Briefcase
} from "lucide-react";
import type { LaunchResult, LaunchCabinClass, LaunchUnit, SeatStatus } from "@/app/app-types";
import deckAvailableImg from "@/assets_seats/launch/web/deck-available.webp";
import deckBookedImg from "@/assets_seats/launch/web/deck-booked.webp";
import deckSelectedImg from "@/assets_seats/launch/web/deck-selected.webp";
import singleAvailableTopImg from "@/assets_seats/launch/web/single-available-top.webp";
import singleBookedTopImg from "@/assets_seats/launch/web/single-booked-top.webp";
import singleSelectedTopImg from "@/assets_seats/launch/web/single-selected-top.webp";
import doubleAvailableTopImg from "@/assets_seats/launch/web/double-available-top.webp";
import doubleBookedTopImg from "@/assets_seats/launch/web/double-booked-top.webp";
import doubleSelectedTopImg from "@/assets_seats/launch/web/double-selected-top.webp";
import vipAvailableTopImg from "@/assets_seats/launch/web/vip-available-top.webp";
import vipBookedTopImg from "@/assets_seats/launch/web/vip-booked-top.webp";
import vipSelectedTopImg from "@/assets_seats/launch/web/vip-selected-top.webp";
import { motion, AnimatePresence } from "motion/react";
import { RouteBar, StepBar, STEP_LABELS_LAUNCH } from "@/app/ui-components";
import {
  useMotionOK, usePress, StaggerChild, AnimatedNumber, DrawCheck, CheckRow,
  SPRING, SPRING_SOFT, DUR, EASE,
} from "@/app/motion";
import { api, ApiError } from "@/app/api";
import { usePlatformSettings } from "@/app/platform-settings";
import { to12Hour } from "@/app/format";

const LAUNCH_CABIN_DEFS: Record<LaunchCabinClass["code"], { icon: React.ReactNode; gradient: string }> = {
  deck:   { icon: <Wind className="w-5 h-5"/>,      gradient:"from-sky-50 to-blue-50"   },
  single: { icon: <BedDouble className="w-5 h-5"/>, gradient:"from-violet-50 to-indigo-50" },
  double: { icon: <BedDouble className="w-5 h-5"/>, gradient:"from-emerald-50 to-teal-50" },
  vip:    { icon: <Crown className="w-5 h-5"/>,     gradient:"from-amber-50 to-orange-50" },
};

export const LaunchResultCard = ({
  launch, selectedCabin, onSelectCabin, onBook
}: { launch:LaunchResult; selectedCabin:string|null; onSelectCabin:(lid:string,cid:string)=>void; onBook:(l:LaunchResult,c:LaunchCabinClass)=>void }) => {
  const chosen = selectedCabin ? launch.classes.find(c=>c.id===selectedCabin) : null;
  const overnight = +launch.departure.split(":")[0] >= 15;
  const ok = useMotionOK();
  /* Tap-only: a hover scale would fight the slightly larger resting scale the
     selected class tile holds, so it would shrink under the cursor. */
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
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-5">
        <div className="flex items-center gap-3 sm:w-52 shrink-0">
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center text-white text-lg font-black shrink-0 shadow-md" style={{ background:launch.color }}>
            {launch.logoLetter}
          </div>
          <div>
            <p className="text-sm font-black text-foreground leading-tight" style={{ fontFamily:"'Poppins',sans-serif" }}>{launch.name}</p>
            <p className="text-[11px] text-muted-foreground font-medium">{launch.operator}</p>
            <div className="flex items-center gap-1.5 mt-0.5">
              {overnight && <span className="text-[9px] font-black text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-500/30 px-1.5 py-0.5 rounded-full uppercase tracking-wide">Overnight</span>}
              <span className="text-[9px] font-black text-muted-foreground uppercase tracking-wide">{launch.days}</span>
            </div>
          </div>
        </div>

        {/* Route times */}
        <div className="flex items-center gap-3 flex-1 sm:justify-center">
          <div className="text-center">
            <p className="text-2xl font-black text-foreground" style={{ fontFamily:"'Poppins',sans-serif" }}>{to12Hour(launch.departure)}</p>
            <p className="text-xs font-bold text-foreground">{launch.fromGhat.split(" (")[0]}</p>
          </div>
          <div className="flex flex-col items-center flex-1 max-w-[110px]">
            <p className="text-xs text-muted-foreground font-medium">{launch.duration}</p>
            <div className="flex items-center gap-1 w-full my-1.5">
              <div className="flex-1 h-px bg-border"/>
              <Waves className="w-3.5 h-3.5 text-blue-400 shrink-0"/>
              <div className="flex-1 h-px bg-border"/>
            </div>
            <span className="text-[9px] font-black text-blue-500 uppercase tracking-wide">River Route</span>
          </div>
          <div className="text-center">
            <p className="text-2xl font-black text-foreground" style={{ fontFamily:"'Poppins',sans-serif" }}>{to12Hour(launch.arrival)}</p>
            <p className="text-xs font-bold text-foreground">{launch.toGhat.split(" ")[0]}</p>
          </div>
        </div>

        {/* Book button */}
        <div className="shrink-0 flex flex-col items-end gap-1.5">
          {/* The fare only exists once a class is picked, so it drops in rather
              than appearing — and the number counts when the traveller moves
              between Deck, Single, Double and VIP. */}
          <AnimatePresence initial={false}>
            {chosen && (
              <motion.div key="fare" className="text-right"
                initial={ok ? { opacity:0, y:-6 } : false}
                animate={{ opacity:1, y:0 }} exit={{ opacity:0, y:-6 }}
                transition={{ duration: DUR.sm, ease: EASE }}>
                <span className="text-2xl font-black text-foreground" style={{ fontFamily:"'Poppins',sans-serif" }}>
                  ৳<AnimatedNumber value={chosen.pricePerUnit} format={n=>n.toLocaleString()}/>
                </span>
                <span className="text-xs text-muted-foreground ml-1">/{chosen.unitLabel.replace("per ","")}</span>
              </motion.div>
            )}
          </AnimatePresence>
          <motion.button
            disabled={!chosen}
            onClick={()=>chosen&&onBook(launch,chosen)}
            className={`h-9 px-5 rounded-xl text-sm font-black whitespace-nowrap transition-colors inline-flex items-center justify-center gap-1.5 ${chosen?"bg-primary text-white hover:bg-primary-hover shadow-sm":"bg-muted text-muted-foreground cursor-not-allowed"}`}
            style={{ fontFamily:"'Poppins',sans-serif" }} {...btnMotion}>
            {chosen ? (
              <>Book {chosen.label}<motion.span className="inline-flex" {...arrowMotion}><ArrowRight className="w-4 h-4"/></motion.span></>
            ) : "Select class"}
          </motion.button>
        </div>
      </div>

      {/* Class selector */}
      <div className="px-5 pb-5 border-t border-border/60 pt-4">
        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-3">Select Class</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {launch.classes.map(c => {
            const soldOut = c.available===0;
            const active  = selectedCabin===c.id;
            const urgent  = c.available>0 && c.available<=4;
            const def = LAUNCH_CABIN_DEFS[c.code];
            return (
              <motion.button key={c.id} disabled={soldOut} onClick={()=>!soldOut&&onSelectCabin(launch.id, c.id)}
                className={`flex flex-col items-start p-3 rounded-2xl border-2 text-left transition-colors
                  ${soldOut?"opacity-40 cursor-not-allowed border-border bg-muted":active?`border-foreground bg-gradient-to-br ${def.gradient} shadow-sm`:`bg-gradient-to-br ${def.gradient} border-transparent hover:border-foreground/30`}`}
                animate={ok ? { scale: active ? 1.04 : 1 } : undefined} transition={SPRING}
                {...(soldOut ? {} : tilePress)}>
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center mb-2 transition-colors ${active?"bg-primary text-white":"bg-white/70 text-foreground"}`}>{def.icon}</div>
                <span className={`text-[10px] font-black uppercase tracking-wide leading-tight ${active?"text-foreground":"text-foreground"}`}>{c.label}</span>
                <span className="text-[9px] text-muted-foreground">{c.labelBn}</span>
                <span className={`text-base font-black mt-1 ${active?"text-foreground":"text-foreground"}`} style={{ fontFamily:"'Poppins',sans-serif" }}>৳{c.pricePerUnit.toLocaleString()}</span>
                <span className={`text-[10px] font-bold mt-0.5 ${soldOut?"text-muted-foreground":urgent?"text-rose-600 dark:text-rose-400":"text-accent"}`}>
                  {soldOut?"Sold out":urgent?`⚡ ${c.available} left`:`${c.available} available`}
                </span>
                <AnimatePresence initial={false}>
                  {active && (
                    <motion.span key="tick" className="flex text-foreground mt-1 self-end"
                      initial={ok?{ opacity:0, scale:0.6 }:false} animate={{ opacity:1, scale:1 }}
                      exit={{ opacity:0, scale:0.6, transition:{ duration:0.1 } }} transition={SPRING}>
                      <DrawCheck className="w-3.5 h-3.5"/>
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.button>
            );
          })}
        </div>
      </div>
    </motion.div>
  );
};

export const LaunchSearchResultsPage = ({
  fromGhat, toGhat, date, onBook, onHome
}: { fromGhat:string; toGhat:string; date:string; onBook:(l:LaunchResult,c:LaunchCabinClass)=>void; onHome:()=>void }) => {
  const [sort,setSort] = useState("departure");
  const [filterOpen,setFilterOpen] = useState(false);
  const [selectedCabins,setSelectedCabins] = useState<Record<string,string>>({});
  const [cabinFilter,setCabinFilter] = useState<LaunchCabinClass["code"][]>([]);
  const [operatorFilter,setOperatorFilter] = useState<string[]>([]);
  const [departFilter,setDepartFilter] = useState<string[]>([]);

  const [results,setResults] = useState<LaunchResult[]>([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");

  /* Named motionOK rather than ok because the filter predicate below already
     binds an `ok` of its own for the time-slot test. */
  const motionOK = useMotionOK();
  const chipPress = usePress();

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError("");
    api.launchSearch(fromGhat, toGhat, date)
      .then(({results}) => { if (!cancelled) setResults(results); })
      .catch(err => { if (!cancelled) setError(err instanceof ApiError ? err.message : "Couldn't load launches."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [fromGhat, toGhat, date]);

  const operators = [...new Set(results.map(l=>l.operator))].sort();
  const TimeSlots: [string, number, number][] = [
    ["Afternoon (12–6pm)", 12, 18],
    ["Evening (6–10pm)", 18, 22],
    ["Night (10pm–2am)", 22, 26],
  ];
  const hourOf = (t:string) => Number(t.split(":")[0]);

  const relevant = results.filter(l => {
    if (cabinFilter.length && !l.classes.some(c=>cabinFilter.includes(c.code))) return false;
    if (operatorFilter.length && !operatorFilter.includes(l.operator)) return false;
    if (departFilter.length) {
      const h = hourOf(l.departure);
      const ok = TimeSlots.some(([label,lo,hi]) => departFilter.includes(label) && (h>=lo && h<hi || h+24>=lo && h+24<hi));
      if (!ok) return false;
    }
    return true;
  });

  const sorted = [...relevant].sort((a,b)=>
    sort==="price"?(a.classes[0]?.pricePerUnit??9999)-(b.classes[0]?.pricePerUnit??9999):
    sort==="duration"?a.duration.localeCompare(b.duration):
    a.departure.localeCompare(b.departure)
  );

  /* A value, not a component — as a component declared in the page body its
     identity changed every render, so React rebuilt the whole panel on each
     filter click and restarted any animation inside it. */
  const filterPanel = (
    <div className="space-y-6">
      <div>
        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-3">Class</p>
        <div className="grid grid-cols-2 gap-2">
          {(["deck","single","double","vip"] as LaunchCabinClass["code"][]).map(id => {
            const labels: Record<string,string> = { deck:"Deck",single:"Single Cabin",double:"Double Cabin",vip:"VIP Cabin" };
            const a = cabinFilter.includes(id);
            return (
              <motion.button key={id} onClick={()=>setCabinFilter(p=>a?p.filter(x=>x!==id):[...p,id])}
                className={`px-2 py-2 rounded-xl text-xs font-bold border-2 flex items-center gap-1.5 transition-colors ${a?"bg-primary text-white border-foreground":"bg-card text-foreground border-border"}`}
                {...chipPress}>
                <span className={a?"text-white":"text-foreground"}>{LAUNCH_CABIN_DEFS[id].icon}</span>{labels[id]}
              </motion.button>
            );
          })}
        </div>
      </div>
      <div>
        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-3">Operator</p>
        <div className="space-y-2">
          {operators.map(op=>(
            <CheckRow key={op} on={operatorFilter.includes(op)} label={op}
              onToggle={()=>setOperatorFilter(p=>p.includes(op)?p.filter(x=>x!==op):[...p,op])}/>
          ))}
        </div>
      </div>
      <div>
        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-3">Departure</p>
        <div className="space-y-2">
          {TimeSlots.map(([t])=>(
            <CheckRow key={t} on={departFilter.includes(t)} label={t}
              onToggle={()=>setDepartFilter(p=>p.includes(t)?p.filter(x=>x!==t):[...p,t])}/>
          ))}
        </div>
      </div>
      <motion.button onClick={()=>{setCabinFilter([]);setOperatorFilter([]);setDepartFilter([]);}} className="w-full h-9 rounded-xl border border-border text-sm font-bold text-muted-foreground hover:bg-muted transition-colors" {...chipPress}>Clear Filters</motion.button>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      <RouteBar icon="launch" from={fromGhat.split(" (")[0]} to={toGhat.split(" ")[0]} onEdit={onHome}/>
      <div className="border-b border-border bg-card">
        <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <button onClick={()=>setFilterOpen(o=>!o)} className="lg:hidden flex items-center gap-1.5 h-8 px-3 rounded-lg border border-border text-xs font-bold"><Filter className="w-3.5 h-3.5"/>Filters</button>
            <span className="text-sm text-muted-foreground">
              {loading ? "Searching…" : <><AnimatedNumber value={sorted.length} className="font-black text-foreground"/> launch{sorted.length===1?"":"es"} found</>}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground hidden sm:block">Sort:</span>
            {/* One shared pill slides between the options rather than a
                background appearing under whichever was clicked. */}
            {[["departure","Departure"],["price","Cheapest"],["duration","Fastest"]].map(([v,l])=>(
              <button key={v} onClick={()=>setSort(v)}
                className={`relative h-8 px-3 rounded-lg text-xs font-bold transition-colors ${sort===v?"text-white":"text-muted-foreground hover:bg-muted"}`}>
                {sort===v && <motion.span layoutId={motionOK ? "launch-sort-pill" : undefined}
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
        <div className="flex-1 min-w-0 space-y-4">
          {/* Safety notice */}
          <div className="bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/30 rounded-2xl p-4 flex items-start gap-3">
            <Anchor className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5"/>
            <p className="text-xs text-blue-800 dark:text-blue-300 leading-relaxed"><strong>Travel Advisory:</strong> All routes operate overnight on the Padma–Buriganga river system. Wear a life jacket during boarding. Deck class passengers are advised to bring warm clothing for the river breeze.</p>
          </div>
          {/* Skeleton, error, empty and results crossfade between each other so
              the jump from "Searching…" to a full list reads as one motion. The
              advisory above stays put through all of it. */}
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
              {/* The waves roll rather than fade — the mode's own icon doing the
                  thing the mode does, as the plane taxis in on the air page. */}
              <motion.div className="mx-auto mb-4 w-10"
                initial={motionOK?{ opacity:0, y:8 }:false}
                animate={motionOK?{ opacity:1, y:[0,-3,0] }:{ opacity:1 }}
                transition={motionOK?{ opacity:{ duration: DUR.md, ease: EASE }, y:{ duration:2.4, repeat:Infinity, ease:"easeInOut" } }:undefined}>
                <Waves className="w-10 h-10 text-muted-foreground/30"/>
              </motion.div>
              <h3 className="text-lg font-black text-foreground mb-2">No launches found</h3>
              <p className="text-sm text-muted-foreground mb-6">
                {results.length ? "No launches match your current filters." : `We don't run ${fromGhat.split(" (")[0]} → ${toGhat.split(" ")[0]} on this date.`}
              </p>
              <motion.button onClick={()=>{ if(results.length){setCabinFilter([]);setOperatorFilter([]);setDepartFilter([]);} else onHome(); }}
                className="h-10 px-6 rounded-xl bg-primary text-white text-sm font-bold" {...chipPress}>
                {results.length ? "Clear All Filters" : "Change search"}
              </motion.button>
            </motion.div>
          ) : (
            /* Keyed by launch id and layout-animated, so changing the sort slides
               each card to its new place and a filtered-out card scales away
               while the rest close the gap. */
            <motion.div key="results" className="space-y-4"
              initial={{ opacity:0 }} animate={{ opacity:1 }} exit={{ opacity:0 }}
              transition={{ duration: DUR.sm, ease: EASE }}>
              <AnimatePresence initial={false}>
                {sorted.map((l,i)=>(
                  <StaggerChild key={l.id} index={i}>
                    <LaunchResultCard launch={l}
                      selectedCabin={selectedCabins[l.id]||null}
                      onSelectCabin={(lid,cid)=>setSelectedCabins(p=>({...p,[lid]:cid}))}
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

/* ── Launch seat & cabin picker ──────────────────────────────────────────────
   Every numbered unit is shown as its own top-down render — a deck seat, or a
   cabin seen from above with its door at the bottom — in a wrapping grid,
   unit 1 first. */
type LaunchSprites = Record<SeatStatus, string>;
const LAUNCH_SPRITES: Record<LaunchCabinClass["code"], LaunchSprites> = {
  deck:   { available: deckAvailableImg,      reserved: deckBookedImg,      selected: deckSelectedImg },
  single: { available: singleAvailableTopImg, reserved: singleBookedTopImg, selected: singleSelectedTopImg },
  double: { available: doubleAvailableTopImg, reserved: doubleBookedTopImg, selected: doubleSelectedTopImg },
  vip:    { available: vipAvailableTopImg,    reserved: vipBookedTopImg,    selected: vipSelectedTopImg },
};

/** The deck-seat renders face right, so they are turned upright here. */
const LaunchUnitImage = ({ code, status, className = "" }: { code: LaunchCabinClass["code"]; status: SeatStatus; className?: string }) => (
  <img src={LAUNCH_SPRITES[code][status]} alt="" draggable={false}
    className={`object-contain select-none pointer-events-none ${code === "deck" ? "-rotate-90" : ""} ${className}`}/>
);

const LaunchUnitGrid = ({ code, units, atLimit, onToggle }: {
  code: LaunchCabinClass["code"]; units: LaunchUnit[]; atLimit: boolean; onToggle: (id: string) => void;
}) => {
  const isDeck = code === "deck";
  const noun = isDeck ? "Seat" : "Cabin";
  return (
    <div className={`grid gap-2 sm:gap-3 ${isDeck ? "grid-cols-[repeat(auto-fill,minmax(60px,1fr))]" : "grid-cols-[repeat(auto-fill,minmax(96px,1fr))]"}`}>
      {units.map(unit => {
        const blocked = unit.status === "available" && atLimit;
        return (
          <button key={unit.id} type="button"
            disabled={unit.status === "reserved"}
            aria-disabled={blocked || undefined}
            aria-pressed={unit.status === "selected"}
            aria-label={`${noun} ${unit.label}, ${unit.status === "reserved" ? "taken" : unit.status}`}
            title={`${noun} ${unit.label}`}
            onClick={() => onToggle(unit.id)}
            className={`relative ${isDeck ? "aspect-square" : "aspect-[344/546]"} rounded-xl outline-none transition-[transform,filter,opacity] duration-200 focus-visible:drop-shadow-[0_0_6px_rgba(39,201,111,1)] ${
              unit.status === "reserved" ? "cursor-not-allowed"
              : blocked ? "opacity-55 cursor-not-allowed"
              : "cursor-pointer hover:scale-[1.05] hover:drop-shadow-[0_0_8px_rgba(39,201,111,0.85)]"
            }`}>
            <LaunchUnitImage code={code} status={unit.status} className="absolute inset-0 w-full h-full"/>
            {unit.status !== "reserved" && (
              <span className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-[4px] px-1.5 py-0.5 text-[10px] font-semibold leading-none whitespace-nowrap shadow-sm ${
                unit.status === "selected" ? "bg-accent text-white" : "bg-white/90 text-foreground"
              }`}>
                {unit.label}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};

export const LaunchCabinSelectionPage = ({
  launch, cabin, maxQty=4, onContinue, onBack
}: { launch:LaunchResult; cabin:LaunchCabinClass; maxQty?:number; onContinue:(seats:string[],qty:number)=>void; onBack:()=>void }) => {
  const isDeck = cabin.code==="deck";
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  const [units,setUnits] = useState<LaunchUnit[]>([]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError("");
    api.launchSeatMap(launch.id, cabin.id)
      .then(({units}) => { if (!cancelled) setUnits(units); })
      .catch(err => setError(err instanceof ApiError ? err.message : "Couldn't load the seat map."))
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [launch.id, cabin.id]);

  const selected = units.filter(u=>u.status==="selected").map(u=>u.label);
  // The admin's Max Seats / Booking applies to every mode. Deck seats used to
  // be allowed up to six regardless; they now follow the same limit, so one
  // setting means one rule.
  const { maxSeatsPerBooking } = usePlatformSettings();
  const cap = Math.min(maxQty, maxSeatsPerBooking);

  const toggle = (id:string) => setUnits(prev=>prev.map(u=>{
    if (u.id!==id||u.status==="reserved") return u;
    if (u.status==="selected") return{...u,status:"available"};
    if (selected.length>=cap) return u;
    return {...u,status:"selected"};
  }));

  const qty = selected.length;
  const perUnit = cabin.pricePerUnit;
  const svcFee = 40;
  const total = perUnit * qty + svcFee;
  const def = LAUNCH_CABIN_DEFS[cabin.code];

  const AMENITY_ICONS: Record<string,React.ReactNode> = {
    "AC":<Zap className="w-3 h-3 text-blue-500"/>,
    "Fan":<Wind className="w-3 h-3 text-sky-500"/>,
    "TV":<span className="text-[9px] font-black text-slate-500">TV</span>,
    "En-suite":<span className="text-[9px] font-black text-teal-500">WC</span>,
    "Bedding":<span className="text-[9px] font-black text-violet-500">BED</span>,
    "2 Berths":<BedDouble className="w-3 h-3 text-indigo-500"/>,
    "Porthole":<span className="text-[9px] font-black text-sky-600 dark:text-sky-400">◎</span>,
    "Room service":<Coffee className="w-3 h-3 text-amber-600 dark:text-amber-400"/>,
    "Wi-Fi":<Wifi className="w-3 h-3 text-emerald-500"/>,
    "Open air":<Waves className="w-3 h-3 text-blue-400"/>,
    "River view":<Waves className="w-3 h-3 text-blue-400"/>,
    "Night river view":<Waves className="w-3 h-3 text-blue-400"/>,
    "Panoramic view":<Waves className="w-3 h-3 text-blue-400"/>,
    "Upper deck":<Anchor className="w-3 h-3 text-indigo-500"/>,
    "Balcony":<Anchor className="w-3 h-3 text-teal-500"/>,
    "Heritage vessel":<Anchor className="w-3 h-3 text-amber-600 dark:text-amber-400"/>,
    "Heritage decor":<Anchor className="w-3 h-3 text-amber-600 dark:text-amber-400"/>,
    "Antique decor":<Anchor className="w-3 h-3 text-amber-600 dark:text-amber-400"/>,
    "First class":<Crown className="w-3 h-3 text-amber-500"/>,
    "Butler":<Crown className="w-3 h-3 text-amber-500"/>,
    "Sofa":<Briefcase className="w-3 h-3 text-violet-500"/>,
    "Desk":<Briefcase className="w-3 h-3 text-slate-500"/>,
  };

  if (loading) return (
    <div className="min-h-screen bg-background">
      <RouteBar icon="launch"/>
      <StepBar step={1} labels={STEP_LABELS_LAUNCH}/>
      <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 py-20 text-center">
        <RefreshCw className="w-8 h-8 text-muted-foreground/40 mx-auto mb-4 animate-spin"/>
        <p className="text-sm text-muted-foreground">Loading seat map…</p>
      </div>
    </div>
  );

  if (error) return (
    <div className="min-h-screen bg-background">
      <RouteBar icon="launch"/>
      <div className="max-w-md mx-auto px-4 py-20 text-center">
        <p className="text-sm font-bold text-foreground mb-1">{error}</p>
        <button onClick={onBack} className="mt-5 h-10 px-6 rounded-xl bg-primary text-white text-sm font-bold">Back to results</button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      <RouteBar icon="launch" from={launch.fromGhat.split(" (")[0]} to={launch.toGhat.split(" ")[0]}
        extra={`${cabin.label} · ৳${cabin.pricePerUnit.toLocaleString()}/${cabin.unitLabel.replace("per ","")}`}/>
      <StepBar step={1} labels={STEP_LABELS_LAUNCH}/>

      <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 py-6 flex flex-col lg:flex-row gap-6">
        <div className="flex-1 min-w-0 space-y-4">
          {/* Launch + class info header */}
          <div className="bg-card rounded-2xl border border-border shadow-sm p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl flex items-center justify-center text-white text-lg font-black shrink-0 shadow-md" style={{ background:launch.color }}>{launch.logoLetter}</div>
              <div>
                <p className="font-black text-sm" style={{ fontFamily:"'Poppins',sans-serif" }}>{launch.name}</p>
                <p className="text-xs text-muted-foreground">{launch.operator} · {to12Hour(launch.departure)} → {to12Hour(launch.arrival)} ({launch.duration})</p>
                <p className="text-xs text-muted-foreground">{launch.fromGhat} → {launch.toGhat}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border-2 text-xs font-black bg-gradient-to-br ${def.gradient} border-foreground/20 text-foreground`}>
                {def.icon}{cabin.label}
              </span>
              <span className="text-xs px-2.5 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 font-bold">{cabin.available} available</span>
            </div>
          </div>

          {/* Class detail card */}
          <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
            <div className="px-5 pt-5 pb-3 border-b border-border bg-background">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center bg-gradient-to-br ${def.gradient} text-foreground`}>{def.icon}</div>
                <div>
                  <h3 className="font-black text-foreground">{cabin.label} <span className="text-muted-foreground font-medium text-sm">({cabin.labelBn})</span></h3>
                  <p className="text-xs text-muted-foreground">{cabin.unitLabel} · capacity {cabin.capacity}</p>
                </div>
              </div>
            </div>
            <div className="p-5 space-y-5">
              <p className="text-sm text-muted-foreground leading-relaxed">{cabin.description}</p>

              {/* Amenities */}
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2.5">Included Amenities</p>
                <div className="flex flex-wrap gap-2">
                  {cabin.amenities.map(a=>(
                    <div key={a} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-background border border-border text-xs font-medium">
                      {AMENITY_ICONS[a] ?? <Check className="w-3 h-3 text-accent"/>}
                      <span>{a}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Seat / cabin picker */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                    {isDeck?"Select Seats":"Select Cabins"}
                  </p>
                  <p className="text-xs text-muted-foreground">You can select up to {cap} — max {cap}</p>
                </div>
                <div className="flex flex-wrap items-center gap-4 mb-3 text-xs">
                  {([["available","Available"],["selected","Selected"],["reserved","Taken"]] as const).map(([status,lbl])=>(
                    <div key={lbl} className="flex items-center gap-1.5"><LaunchUnitImage code={cabin.code} status={status} className="w-7 h-7"/><span>{lbl}</span></div>
                  ))}
                </div>
                <LaunchUnitGrid code={cabin.code} units={units} atLimit={selected.length>=cap} onToggle={toggle}/>
                {!isDeck && (
                  <p className="text-xs text-muted-foreground mt-3 flex items-center gap-1.5">
                    <BedDouble className="w-3.5 h-3.5 shrink-0"/>
                    Each {cabin.label.toLowerCase()} accommodates up to {cabin.code==="vip"?2:cabin.code==="double"?2:1} {cabin.code==="double"||cabin.code==="vip"?"passengers":"passenger"}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <div className="lg:w-72 shrink-0">
          <div className="bg-card rounded-2xl border border-border shadow-sm sticky top-20 overflow-hidden">
            <div className="px-5 py-4 border-b border-border" style={{ background:"linear-gradient(135deg,#12244A,#0E3D26)" }}>
              <p className="text-white font-black text-sm">Booking Summary</p>
              <p className="text-white/60 text-xs mt-0.5">{launch.name}</p>
            </div>
            <div className="p-5 space-y-4">
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">Route</span><span className="font-semibold text-xs text-right">{launch.fromGhat.split(" (")[0]} → {launch.toGhat.split(" ")[0]}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Departure</span><span className="font-bold">{to12Hour(launch.departure)}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Arrival</span><span className="font-bold">{to12Hour(launch.arrival)}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Class</span><span className="font-bold">{cabin.label}</span></div>
              </div>
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">Selected {isDeck?"Seats":"Cabins"}</p>
                {selected.length===0
                  ? <p className="text-sm text-muted-foreground italic">None selected yet</p>
                  : <div className="flex flex-wrap gap-1.5">{selected.map(s=><span key={s} className="text-xs font-black px-2 py-1 rounded-lg bg-primary text-white">{s}</span>)}</div>}
              </div>
              {qty>0&&(
                <div className="pt-4 border-t border-border space-y-2 text-sm">
                  <div className="flex justify-between text-muted-foreground"><span>৳{perUnit.toLocaleString()} × {qty}</span><span>৳{(perUnit*qty).toLocaleString()}</span></div>
                  <div className="flex justify-between text-muted-foreground"><span>Service fee</span><span>৳{svcFee}</span></div>
                  <div className="flex justify-between font-black text-base pt-2 border-t border-border"><span>Total</span><span>৳{total.toLocaleString()}</span></div>
                </div>
              )}
              <button disabled={qty===0} onClick={()=>onContinue(selected, qty)}
                className={`w-full h-11 rounded-xl font-black text-sm flex items-center justify-center gap-2 transition-all ${qty>0?"text-white hover:-translate-y-0.5 shadow-md":"bg-muted text-muted-foreground cursor-not-allowed"}`}
                style={qty>0?{ background:"linear-gradient(135deg,#12244A,#1FA65C)" }:{}}>
                {qty>0?<>Continue <ArrowRight className="w-4 h-4"/></>:`Select at least 1`}
              </button>
              <button onClick={onBack} className="w-full text-sm text-muted-foreground hover:text-foreground flex items-center justify-center gap-1"><ArrowLeft className="w-3.5 h-3.5"/>Back to results</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
