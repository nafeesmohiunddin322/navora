import React, { useState, useEffect } from "react";
import {
  ArrowRight, ArrowLeft, Check, X, Filter, SlidersHorizontal, RefreshCw
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import type { TrainResult, TrainClass, Berth, TrainSeat, SeatStatus } from "@/app/app-types";
import { RouteBar, StepBar, STEP_LABELS_TRAIN } from "@/app/ui-components";
import {
  useMotionOK, usePress, StaggerChild, AnimatedNumber, DrawCheck, CheckRow,
  SPRING, SPRING_SOFT, DUR, EASE,
} from "@/app/motion";
import { TrainIcon } from "@/app/app-icons";
import { api, ApiError } from "@/app/api";
import { to12Hour } from "@/app/format";

export const TrainResultCard = ({
  train, selectedClass, onSelectClass, onBook
}: { train:TrainResult; selectedClass:string|null; onSelectClass:(tid:string,cid:string)=>void; onBook:(t:TrainResult,tc:TrainClass)=>void }) => {
  const chosen = selectedClass ? train.classes.find(c=>c.id===selectedClass) : null;
  const ok = useMotionOK();
  /* Tap-only, deliberately: a hover scale here would fight the slightly larger
     resting scale the selected tile holds, so the tile would shrink when the
     cursor landed on the one already chosen. */
  const tilePress = ok ? { whileTap: { scale: 0.97 }, transition: SPRING } : {};

  const cardMotion = ok ? {
    whileHover: { y: -4, boxShadow: "0 18px 40px -20px rgba(18,36,74,0.45)" },
    transition: SPRING,
  } : {};
  /* "hover" is a variant label so the button's own hover drives its arrow too
     — see the matching note in BusFlow. */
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
      <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-5">
        <div className="flex items-center gap-3 sm:w-52 shrink-0">
          <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center shrink-0"><TrainIcon className="w-5 h-5 text-white"/></div>
          <div><p className="text-sm font-black text-foreground leading-tight" style={{ fontFamily:"'Poppins',sans-serif" }}>{train.name}</p><p className="text-[11px] text-muted-foreground font-mono">#{train.number}</p></div>
        </div>
        <div className="flex items-center gap-3 flex-1 sm:justify-center">
          <div className="text-center"><p className="text-xl font-black text-foreground" style={{ fontFamily:"'Poppins',sans-serif" }}>{to12Hour(train.departure)}</p><p className="text-[11px] font-bold text-foreground">{train.fromCode}</p></div>
          <div className="flex flex-col items-center flex-1 max-w-[110px]">
            <p className="text-xs text-muted-foreground font-medium">{train.duration}</p>
            <div className="flex items-center gap-1 w-full my-1"><div className="flex-1 h-px bg-border"/><ArrowRight className="w-3 h-3 text-muted-foreground shrink-0"/><div className="flex-1 h-px bg-border"/></div>
            <span className="text-[9px] font-black text-muted-foreground uppercase tracking-wide">{train.days}</span>
          </div>
          <div className="text-center"><p className="text-xl font-black text-foreground" style={{ fontFamily:"'Poppins',sans-serif" }}>{to12Hour(train.arrival)}</p><p className="text-[11px] font-bold text-foreground">{train.toCode}</p></div>
        </div>
        <motion.button disabled={!chosen} onClick={()=>chosen&&onBook(train,chosen)}
          className={`h-9 px-5 rounded-xl text-sm font-black transition-colors whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5 ${chosen?"bg-primary text-white hover:bg-primary-hover shadow-sm":"bg-muted text-muted-foreground cursor-not-allowed"}`}
          style={{ fontFamily:"'Poppins',sans-serif" }} {...btnMotion}>
          {chosen ? (
            <>Book {chosen.shortLabel}<motion.span className="inline-flex" {...arrowMotion}><ArrowRight className="w-4 h-4"/></motion.span></>
          ) : "Select class"}
        </motion.button>
      </div>
      <div className="px-5 pb-5 border-t border-border/60 pt-4">
        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2.5">Select Class</p>
        {/* The chosen class springs forward slightly rather than only changing
            colour. animate targets a single value (not a keyframe array) so it
            settles once on selection instead of replaying on every re-render. */}
        <div className="flex flex-wrap gap-2">{train.classes.map(tc=>{const soldOut=tc.available===0;const active=selectedClass===tc.id;const urgent=tc.available>0&&tc.available<=5;return(
          <motion.button key={tc.id} disabled={soldOut} onClick={()=>!soldOut&&onSelectClass(train.id,tc.id)}
            className={`flex flex-col items-start px-3 py-2 rounded-xl border-2 text-left transition-colors ${soldOut?"opacity-40 cursor-not-allowed border-border bg-muted":active?"border-foreground bg-primary/5":"border-border hover:border-foreground/40 bg-card"}`}
            animate={ok ? { scale: active ? 1.04 : 1 } : undefined} transition={SPRING}
            {...(soldOut ? {} : tilePress)}>
            <span className={`text-[10px] font-black uppercase tracking-wide ${active?"text-foreground":"text-muted-foreground"}`}>{tc.label}</span>
            <span className={`text-base font-black leading-tight ${active?"text-foreground":"text-foreground"}`} style={{ fontFamily:"'Poppins',sans-serif" }}>৳{tc.price}</span>
            <span className={`text-[10px] font-bold ${soldOut?"text-muted-foreground":urgent?"text-rose-600 dark:text-rose-400":"text-accent"}`}>{soldOut?"Sold out":urgent?`⚡ ${tc.available} left`:`${tc.available} seats`}</span>
          </motion.button>);})}</div>
      </div>
    </motion.div>
  );
};

export const TrainSearchResultsPage = ({
  from, to, date, pax = 1, onBook, onHome
}: { from:string; to:string; date:string; pax?:number; onBook:(t:TrainResult,tc:TrainClass)=>void; onHome:()=>void }) => {
  const [sort,setSort] = useState("departure");
  const [filterOpen,setFilterOpen] = useState(false);
  const [selectedClasses,setSelectedClasses] = useState<Record<string,string>>({});
  const [classFilter,setClassFilter] = useState<string[]>([]);

  const [results,setResults] = useState<TrainResult[]>([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");

  const motionOK = useMotionOK();
  const chipPress = usePress();

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError("");
    api.trainSearch(from, to, date)
      .then(({results}) => { if (!cancelled) setResults(results); })
      .catch(err => { if (!cancelled) setError(err instanceof ApiError ? err.message : "Couldn't load trains."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [from, to, date]);

  const CLASSES = ["shovon","snigdha","ac_chair","ac_berth","first_class"];
  const CLASS_LABELS: Record<string,string> = { shovon:"Shovon",snigdha:"Snigdha (AC)",ac_chair:"AC Chair",ac_berth:"AC Berth",first_class:"1st Class" };

  const filtered = classFilter.length
    ? results.filter(t => t.classes.some(c => classFilter.includes(c.code)))
    : results;

  const sorted = [...filtered].sort((a,b)=>sort==="price"?(a.classes[0]?.price??999)-(b.classes[0]?.price??999):sort==="duration"?a.duration.localeCompare(b.duration):a.departure.localeCompare(b.departure));

  /* A value, not a component — as a component declared in the page body its
     identity changed every render, so React rebuilt the whole panel on each
     filter click and restarted any animation inside it. */
  const filterPanel = (
    <div className="space-y-6">
      <div><p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-3">Class</p>
        <div className="flex flex-wrap gap-2">{CLASSES.map(c=>{const a=classFilter.includes(c);return(
          <motion.button key={c} onClick={()=>setClassFilter(p=>a?p.filter(x=>x!==c):[...p,c])}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${a?"bg-primary text-white border-foreground":"bg-card text-foreground border-border"}`}
            {...chipPress}>{CLASS_LABELS[c]}</motion.button>);})}</div>
      </div>
      <motion.button onClick={()=>setClassFilter([])} className="w-full h-9 rounded-xl border border-border text-sm font-bold text-muted-foreground hover:bg-muted transition-colors" {...chipPress}>Clear Filters</motion.button>
    </div>
  );

  const prettyDate = (() => {
    const d = new Date(`${date}T00:00:00`);
    return Number.isNaN(d.getTime()) ? date
      : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  })();

  return (
    <div className="min-h-screen bg-background">
      <RouteBar icon="train" from={from} to={to} date={prettyDate} pax={pax} onEdit={onHome}/>
      <div className="border-b border-border bg-card">
        <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <button onClick={()=>setFilterOpen(o=>!o)} className="lg:hidden flex items-center gap-1.5 h-8 px-3 rounded-lg border border-border text-xs font-bold"><Filter className="w-3.5 h-3.5"/>Filters</button>
            <span className="text-sm text-muted-foreground">
              {loading ? "Searching…" : <><AnimatedNumber value={sorted.length} className="font-black text-foreground"/> train{sorted.length===1?"":"s"} found</>}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {/* One shared pill slides between the options rather than a
                background appearing under whichever was clicked. */}
            {[["departure","Departure"],["price","Price ↑"],["duration","Fastest"]].map(([v,l])=>(
              <button key={v} onClick={()=>setSort(v)}
                className={`relative h-8 px-3 rounded-lg text-xs font-bold transition-colors ${sort===v?"text-white":"text-muted-foreground hover:bg-muted"}`}>
                {sort===v && <motion.span layoutId={motionOK ? "train-sort-pill" : undefined}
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
              {/* The compass assembles itself. The ring swings in rather than
                  drawing on, because animating pathLength drives stroke-dasharray
                  and would overwrite the 6/4 dashes that make it dashed. */}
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
              <h3 className="text-lg font-black text-foreground mb-2">No trains found</h3>
              <p className="text-sm text-muted-foreground max-w-xs mx-auto mb-6">
                {results.length ? "No trains match your current filters." : `We don't run ${from} → ${to} on ${prettyDate}.`}
              </p>
              <motion.button onClick={()=>{ if(results.length){setClassFilter([]);} else onHome(); }}
                className="h-10 px-6 rounded-xl bg-primary text-white text-sm font-bold" {...chipPress}>
                {results.length ? "Clear All Filters" : "Change search"}
              </motion.button>
            </motion.div>
          ) : (
            /* Keyed by train id and layout-animated, so changing the sort slides
               each card to its new place and a filtered-out card scales away
               while the rest close the gap. */
            <motion.div key="results" className="space-y-4"
              initial={{ opacity:0 }} animate={{ opacity:1 }} exit={{ opacity:0 }}
              transition={{ duration: DUR.sm, ease: EASE }}>
              <AnimatePresence initial={false}>
                {sorted.map((t,i)=>(
                  <StaggerChild key={t.id} index={i}>
                    <TrainResultCard train={t} selectedClass={selectedClasses[t.id]||null}
                      onSelectClass={(tid,cid)=>setSelectedClasses(p=>({...p,[tid]:cid}))}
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

export const BerthTile=({berth,onToggle}:{berth:Berth;onToggle:(id:string)=>void})=>{
  const typeColors:Record<Berth["type"],string>={lower:"bg-blue-50 dark:bg-blue-500/10 border-blue-200 dark:border-blue-500/30",upper:"bg-indigo-50 dark:bg-indigo-500/10 border-indigo-200 dark:border-indigo-500/30","side-lower":"bg-teal-50 dark:bg-teal-500/10 border-teal-200 dark:border-teal-500/30","side-upper":"bg-cyan-50 dark:bg-cyan-500/10 border-cyan-200 dark:border-cyan-500/30"};
  const baseStyle=berth.status==="reserved"?"bg-muted border-muted-foreground/20 text-muted-foreground opacity-50 cursor-not-allowed":berth.status==="selected"?"bg-primary border-foreground text-white cursor-pointer":`${typeColors[berth.type]} border-2 hover:border-foreground/50 cursor-pointer text-foreground`;
  return(<button disabled={berth.status==="reserved"} onClick={()=>onToggle(berth.id)} className={`flex flex-col items-center justify-center rounded-xl border-2 transition-all p-1.5 min-w-[48px] ${baseStyle}`}><span className="text-[10px] font-black leading-none">{berth.label}</span>{berth.status==="reserved"&&<X className="w-3 h-3"/>}{berth.status==="selected"&&<Check className="w-3 h-3"/>}</button>);
};

const SeatTile = ({ seat, onToggle }: { seat: TrainSeat; onToggle: (id:string)=>void }) => {
  const s: Record<SeatStatus,string> = {
    available:"bg-card border-2 border-border hover:border-accent hover:bg-emerald-50 cursor-pointer text-foreground",
    reserved:"bg-muted border-2 border-muted-foreground/20 cursor-not-allowed text-muted-foreground opacity-50",
    selected:"bg-primary border-2 border-foreground text-white cursor-pointer shadow-md",
  };
  return (
    <button disabled={seat.status==="reserved"} onClick={()=>onToggle(seat.id)}
      className={`w-10 h-10 rounded-xl text-xs font-black flex items-center justify-center transition-all duration-100 ${s[seat.status]}`}>
      {seat.status==="reserved"?<X className="w-3.5 h-3.5"/>:seat.status==="selected"?<Check className="w-3.5 h-3.5"/>:seat.label}
    </button>
  );
};

export const TrainSeatSelectionPage=({train,trainClass,maxSeats=1,onContinue,onBack}:{train:TrainResult;trainClass:TrainClass;maxSeats?:number;onContinue:(seats:string[],coach:string)=>void;onBack:()=>void})=>{
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  const [isBerth,setIsBerth] = useState(trainClass.code==="ac_berth");
  const [coaches,setCoaches] = useState<string[]>([]);
  const [activeCoach,setActiveCoach] = useState("");
  const [berthsByCoach,setBerthsByCoach] = useState<Record<string,Berth[]>>({});
  const [seatsByCoach,setSeatsByCoach] = useState<Record<string,TrainSeat[]>>({});

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError("");
    api.trainSeatMap(train.id, trainClass.id)
      .then(({isBerth, coaches, seatsByCoach}) => {
        if (cancelled) return;
        setIsBerth(isBerth);
        setCoaches(coaches);
        setActiveCoach(coaches[0] ?? "");
        if (isBerth) setBerthsByCoach(seatsByCoach as Record<string,Berth[]>);
        else setSeatsByCoach(seatsByCoach as Record<string,TrainSeat[]>);
      })
      .catch(err => setError(err instanceof ApiError ? err.message : "Couldn't load the seat map."))
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [train.id, trainClass.id]);

  const currentBerths=berthsByCoach[activeCoach]??[];const currentSeats=seatsByCoach[activeCoach]??[];
  const selectedBerths=Object.entries(berthsByCoach).flatMap(([c,bs])=>bs.filter(b=>b.status==="selected").map(b=>({coach:c,label:b.label,typeLabel:b.typeLabel})));
  const selectedSeats=Object.entries(seatsByCoach).flatMap(([c,ss])=>ss.filter(s=>s.status==="selected").map(s=>({coach:c,label:s.label})));
  const totalSelected=isBerth?selectedBerths.length:selectedSeats.length;
  const toggleBerth=(id:string)=>setBerthsByCoach(prev=>{const list=[...(prev[activeCoach]??[])];const idx=list.findIndex(b=>b.id===id);if(idx===-1||list[idx].status==="reserved")return prev;if(list[idx].status==="available"&&selectedBerths.length>=maxSeats)return prev;list[idx]={...list[idx],status:list[idx].status==="selected"?"available":"selected"};return{...prev,[activeCoach]:list};});
  const toggleSeat=(id:string)=>setSeatsByCoach(prev=>{const list=[...(prev[activeCoach]??[])];const idx=list.findIndex(s=>s.id===id);if(idx===-1||list[idx].status==="reserved")return prev;if(list[idx].status==="available"&&selectedSeats.length>=maxSeats)return prev;list[idx]={...list[idx],status:list[idx].status==="selected"?"available":"selected"};return{...prev,[activeCoach]:list};});
  const handleContinue=()=>{if(isBerth)onContinue(selectedBerths.map(b=>`${b.coach} ${b.label}`),selectedBerths[0]?.coach??activeCoach);else onContinue(selectedSeats.map(s=>`${s.coach} ${s.label}`),selectedSeats[0]?.coach??activeCoach);};
  const perSeat=trainClass.price;const total=totalSelected*perSeat+(totalSelected>0?40:0);
  const comps=isBerth?Array.from({length:4},(_,i)=>({num:i+1,lower:currentBerths.filter(b=>b.comp===i+1&&b.type==="lower"),upper:currentBerths.filter(b=>b.comp===i+1&&b.type==="upper"),side:currentBerths.filter(b=>b.comp===i+1&&(b.type==="side-lower"||b.type==="side-upper"))})):[];
  const seatRows=!isBerth?Array.from({length:10},(_,i)=>currentSeats.slice(i*4,i*4+4)):[];

  if (loading) return (
    <div className="min-h-screen bg-background">
      <RouteBar icon="train"/>
      <StepBar step={1} labels={STEP_LABELS_TRAIN}/>
      <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 py-20 text-center">
        <RefreshCw className="w-8 h-8 text-muted-foreground/40 mx-auto mb-4 animate-spin"/>
        <p className="text-sm text-muted-foreground">Loading seat map…</p>
      </div>
    </div>
  );

  if (error) return (
    <div className="min-h-screen bg-background">
      <RouteBar icon="train"/>
      <div className="max-w-md mx-auto px-4 py-20 text-center">
        <p className="text-sm font-bold text-foreground mb-1">{error}</p>
        <button onClick={onBack} className="mt-5 h-10 px-6 rounded-xl bg-primary text-white text-sm font-bold">Back to results</button>
      </div>
    </div>
  );

  return(
    <div className="min-h-screen bg-background">
      <RouteBar icon="train" from={train.fromStation.split(" (")[0]} to={train.toStation} extra={`${trainClass.label} · ৳${trainClass.price}`}/>
      <StepBar step={1} labels={STEP_LABELS_TRAIN}/>
      <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 py-6 flex flex-col lg:flex-row gap-6">
        <div className="flex-1 min-w-0 space-y-4">
          <div className="bg-card rounded-2xl border border-border shadow-sm p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3"><div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center shrink-0"><TrainIcon className="w-5 h-5 text-white"/></div><div><p className="font-black text-sm" style={{ fontFamily:"'Poppins',sans-serif" }}>{train.name} <span className="font-mono text-xs text-muted-foreground">#{train.number}</span></p><p className="text-xs text-muted-foreground">{to12Hour(train.departure)} → {to12Hour(train.arrival)}</p></div></div>
            <div className="flex flex-wrap gap-2 text-xs"><span className="px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30 font-bold">{trainClass.label}</span><span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 font-bold">{trainClass.available} available</span></div>
          </div>
          <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
            <div className="px-5 pt-4 pb-3 border-b border-border bg-background">
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">{isBerth?"Select Coach":"Select Car"}</p>
              <div className="flex flex-wrap gap-2">{coaches.map(c=><button key={c} onClick={()=>setActiveCoach(c)} className={`px-3.5 py-2 rounded-xl text-xs font-black border-2 transition-all ${activeCoach===c?"bg-primary text-white border-foreground shadow-sm":"bg-card text-foreground border-border hover:border-foreground/50"}`}>{isBerth?`Coach ${c}`:`Car ${c}`}</button>)}</div>
            </div>
            {isBerth?(
              <div className="p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">{comps.map(({num,lower,upper,side})=>(
                  <div key={num} className="border border-border rounded-2xl overflow-hidden">
                    <div className="bg-background px-3 py-2 border-b border-border flex items-center justify-between"><span className="text-xs font-black">Compartment {num}</span><span className="text-[10px] text-muted-foreground">{[...lower,...upper,...side].filter(b=>b.status==="available").length} available</span></div>
                    <div className="p-3 space-y-2">
                      <div className="flex items-center gap-2"><div className="w-12 text-[10px] font-black text-indigo-600 dark:text-indigo-400 uppercase shrink-0">Upper</div><div className="flex gap-1.5">{upper.map(b=><BerthTile key={b.id} berth={b} onToggle={toggleBerth}/>)}</div></div>
                      <div className="flex items-center gap-2"><div className="w-12 text-[10px] font-black text-blue-600 dark:text-blue-400 uppercase shrink-0">Lower</div><div className="flex gap-1.5">{lower.map(b=><BerthTile key={b.id} berth={b} onToggle={toggleBerth}/>)}</div></div>
                      <div className="flex items-center gap-2 pt-1 border-t border-dashed border-border"><div className="w-12 text-[10px] font-black text-teal-600 dark:text-teal-400 uppercase shrink-0">Side</div><div className="flex gap-1.5">{side.sort((a)=>a.type==="side-upper"?-1:1).map(b=><BerthTile key={b.id} berth={b} onToggle={toggleBerth}/>)}</div></div>
                    </div>
                  </div>
                ))}</div>
              </div>
            ):(
              <div className="p-5">
                <div className="flex items-center justify-center gap-2 mb-3"><div className="w-5"/>{["A","B"].map(c=><div key={c} className="w-10 text-center text-[10px] font-black text-muted-foreground">{c}</div>)}<div className="w-8 text-center text-[9px] text-muted-foreground/50">│</div>{["C","D"].map(c=><div key={c} className="w-10 text-center text-[10px] font-black text-muted-foreground">{c}</div>)}</div>
                <div className="space-y-2">{seatRows.map((row,ri)=><div key={ri} className="flex items-center justify-center gap-2"><div className="w-5 text-[10px] text-muted-foreground text-right shrink-0">{ri+1}</div><div className="flex gap-1.5">{row.slice(0,2).map(s=><SeatTile key={s.id} seat={s} onToggle={toggleSeat}/>)}</div><div className="w-8 flex items-center justify-center"><div className="w-px h-8 bg-border/60"/></div><div className="flex gap-1.5">{row.slice(2,4).map(s=><SeatTile key={s.id} seat={s} onToggle={toggleSeat}/>)}</div></div>)}</div>
              </div>
            )}
          </div>
        </div>
        <div className="lg:w-72 shrink-0">
          <div className="bg-card rounded-2xl border border-border shadow-sm sticky top-20 overflow-hidden">
            <div className="px-5 py-4 border-b border-border" style={{ background:"linear-gradient(135deg,#12244A,#0E3D26)" }}><p className="text-white font-black text-sm">Booking Summary</p><p className="text-white/60 text-xs mt-0.5">{train.name} · {trainClass.label}</p></div>
            <div className="p-5 space-y-4">
              <div><p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">Selected {isBerth?"Berths":"Seats"}</p>{totalSelected===0?<p className="text-sm text-muted-foreground italic">None selected yet</p>:<div className="space-y-1">{(isBerth?selectedBerths.map(b=>`${b.coach} · ${b.label} (${b.typeLabel})`):selectedSeats.map(s=>`${s.coach} · ${s.label}`)).map((l,i)=><div key={i} className="flex items-center gap-1.5 text-xs"><Check className="w-3 h-3 text-accent shrink-0"/><span className="font-semibold">{l}</span></div>)}</div>}<p className="text-[11px] text-muted-foreground mt-2">You can select up to {maxSeats} {isBerth?"berth":"seat"}{maxSeats!==1?"s":""} — that's how many passengers you searched for.</p></div>
              {totalSelected>0&&<div className="pt-4 border-t border-border space-y-2 text-sm"><div className="flex justify-between text-muted-foreground"><span>৳{perSeat} × {totalSelected}</span><span>৳{perSeat*totalSelected}</span></div><div className="flex justify-between text-muted-foreground"><span>Service fee</span><span>৳40</span></div><div className="flex justify-between font-black text-base pt-2 border-t border-border"><span>Total</span><span>৳{total}</span></div></div>}
              <button disabled={totalSelected===0} onClick={handleContinue} className={`w-full h-11 rounded-xl font-black text-sm flex items-center justify-center gap-2 transition-all ${totalSelected>0?"text-white hover:-translate-y-0.5 shadow-md":"bg-muted text-muted-foreground cursor-not-allowed"}`} style={totalSelected>0?{background:"linear-gradient(135deg,#12244A,#1FA65C)"}:{}}>{totalSelected>0?<>Continue <ArrowRight className="w-4 h-4"/></>:"Select at least 1"}</button>
              <button onClick={onBack} className="w-full text-sm text-muted-foreground hover:text-foreground flex items-center justify-center gap-1"><ArrowLeft className="w-3.5 h-3.5"/>Back to results</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
