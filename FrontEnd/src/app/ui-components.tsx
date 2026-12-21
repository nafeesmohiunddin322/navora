import React, { useState, useEffect } from "react";
import {
  User, ArrowRight, ArrowLeft, Calendar, Users, Check, AlertCircle,
  ChevronRight, ChevronDown, ChevronLeft, LayoutDashboard,
  Plane, Ticket, Lock, Sparkles
} from "lucide-react";
import { BusIcon, TrainIcon, FerryIcon, Wordmark } from "@/app/app-icons";
import { useTodaysOffer } from "@/app/todays-offer";
import { useLang } from "@/app/i18n";

export const STEP_LABELS_BUS   = ["Select Seats",  "Passenger Info", "Payment", "Confirmation"];
export const STEP_LABELS_TRAIN = ["Select Berth",  "Passenger Info", "Payment", "Confirmation"];
export const STEP_LABELS_AIR    = ["Select Seats",  "Passenger Info", "Payment", "Boarding Pass"];
export const STEP_LABELS_LAUNCH = ["Select Cabin",  "Passenger Info", "Payment", "Confirmation"];

export const Navbar = ({ onHome, onAuth, onTrips, onProfile, loggedIn = false, avatarUrl, initials = "" }: {
  onHome: () => void; onAuth: () => void; onTrips?: () => void; onProfile?: () => void;
  loggedIn?: boolean; avatarUrl?: string; initials?: string;
}) => {
  // Read rather than prop-drilled: App.tsx owns the announcements and mounts
  // the dialog once, so this only has to ask for it to open.
  const { offers: todaysOffers, isOpen: offerOpen, openOffer } = useTodaysOffer();
  const { t } = useLang();

  return (
  <nav className="bg-card border-b border-border sticky top-0 z-50 shadow-sm">
    <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 h-14 flex items-center gap-3">
      <button onClick={onHome} className="shrink-0"><Wordmark/></button>
      <div className="flex-1"/>
      {todaysOffers.length > 0 && (
        <button onClick={openOffer} aria-haspopup="dialog" aria-expanded={offerOpen}
          className="h-8 px-3 rounded-xl text-accent text-xs font-bold flex items-center gap-1.5 hover:bg-accent/10 transition-colors">
          <Sparkles className="w-3.5 h-3.5"/>
          <span className="hidden sm:inline">{t.todaysOffer}</span>
        </button>
      )}
      {loggedIn && onTrips && (
        <button onClick={onTrips} className="h-8 px-3 rounded-xl bg-input-background text-foreground text-xs font-bold flex items-center gap-1.5 hover:bg-input-background-hover transition-colors">
          <Ticket className="w-3.5 h-3.5"/>My Trips
        </button>
      )}
      {loggedIn ? (
        <button onClick={onProfile}
          className="w-8 h-8 rounded-full overflow-hidden flex items-center justify-center text-white text-xs font-black shrink-0 transition-opacity hover:opacity-80"
          style={{ background:"linear-gradient(135deg,#1FA65C,#15803d)" }}
          title="My Profile">
          {avatarUrl ? <img src={avatarUrl} alt="" className="w-full h-full object-cover"/> : initials}
        </button>
      ) : (
        <button onClick={onAuth} className="h-8 px-4 rounded-xl bg-primary text-white text-xs font-bold flex items-center gap-1.5 hover:bg-primary-hover transition-colors">
          <User className="w-3.5 h-3.5"/>Login
        </button>
      )}
    </div>
  </nav>
  );
};

/* Home screen's navy → green brand gradient, shared by header bars and primary CTAs. */
export const BRAND_GRADIENT = "linear-gradient(135deg,#12244A 0%,#1FA65C 100%)";

export const RouteBar = ({
  from = "Dhaka", to = "Chittagong", date = "18 Jul 2026", pax = 1,
  icon = "bus", extra, onEdit
}: {
  from?: string; to?: string; date?: string; pax?: number;
  icon?: "bus" | "train" | "air" | "launch"; extra?: string; onEdit?: () => void;
}) => (
  <div style={{ background: BRAND_GRADIENT }}>
    <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 py-4 flex flex-wrap items-center gap-3">
      <div className="flex items-center gap-2 text-white font-black text-lg" style={{ fontFamily: "'Poppins',sans-serif" }}>
        {icon==="air"    ? <Plane className="w-5 h-5 text-[#27C96F]"/>
        :icon==="train"  ? <TrainIcon className="w-5 h-5 text-[#27C96F]"/>
        :icon==="launch" ? <FerryIcon className="w-5 h-5 text-[#27C96F]"/>
        :                  <BusIcon className="w-5 h-5 text-[#27C96F]"/>}
        {from}
        <ArrowRight className="w-4 h-4 text-white/50"/>
        {to}
      </div>
      <div className="flex flex-wrap items-center gap-3 text-white/80 text-sm">
        <span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5"/>{date}</span>
        <span className="flex items-center gap-1"><Users className="w-3.5 h-3.5"/>{pax} pax</span>
        {extra && <span className="text-[#27C96F] font-semibold text-xs bg-white/10 px-2.5 py-0.5 rounded-full border border-white/15">{extra}</span>}
      </div>
      {onEdit && (
        <button onClick={onEdit} style={{ background: BRAND_GRADIENT }}
          className="ml-auto text-xs font-bold text-white border border-white/30 px-3 py-1.5 rounded-lg shadow-md hover:-translate-y-0.5 hover:shadow-lg transition-all">
          Edit Search
        </button>
      )}
    </div>
  </div>
);

export const StepBar = ({ step, labels = STEP_LABELS_BUS }: { step: number; labels?: string[] }) => (
  <div className="bg-card border-b border-border">
    <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 py-4">
      <div className="flex items-center">
        {labels.map((label, i) => {
          const n = i + 1; const done = n < step; const active = n === step;
          return (
            <div key={n} className="flex items-center flex-1 last:flex-none">
              <div className="flex flex-col items-center gap-1 shrink-0">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-black border-2 transition-all
                  ${done ? "bg-accent border-accent text-white" : active ? "bg-primary border-foreground text-white" : "bg-card border-border text-muted-foreground"}`}>
                  {done ? <Check className="w-4 h-4"/> : n}
                </div>
                <span className={`text-[10px] font-bold hidden sm:block whitespace-nowrap ${active ? "text-foreground" : done ? "text-accent" : "text-muted-foreground"}`}>{label}</span>
              </div>
              {i < labels.length - 1 && (
                <div className={`flex-1 h-0.5 mx-2 mb-4 rounded-full transition-all ${done ? "bg-accent" : "bg-border"}`}/>
              )}
            </div>
          );
        })}
      </div>
    </div>
  </div>
);

export const QRCode = ({ value, dark = "#12244A" }: { value: string; dark?: string }) => {
  const cells = Array.from({ length: 21 }, (_, r) =>
    Array.from({ length: 21 }, (_, c) => {
      if ((r<7&&c<7)||(r<7&&c>13)||(r>13&&c<7)) return true;
      if ((r>=1&&r<=5&&c>=1&&c<=5)||(r>=1&&r<=5&&c>=15&&c<=19)||(r>=15&&r<=19&&c>=1&&c<=5)) return false;
      if ((r===2||r===4)&&(c>=2&&c<=4||(c>=15&&c<=18))||(r>=15&&r<=18&&(c===2||c===4))) return true;
      return (value.charCodeAt((r*21+c)%value.length)*37+r*13+c*7)%3===0;
    })
  );
  return (
    <svg viewBox="0 0 23 23" className="w-full h-full" style={{ imageRendering:"pixelated" }}>
      <rect width="23" height="23" fill="white"/>
      {cells.map((row,r)=>row.map((on,c)=>on?<rect key={`${r},${c}`} x={c+1} y={r+1} width="1" height="1" fill={dark}/>:null))}
    </svg>
  );
};

export const Barcode = ({ value }: { value: string }) => {
  const bars = Array.from({ length: 60 }, (_, i) => {
    const w = ((value.charCodeAt(i % value.length) + i * 7) % 3) + 1;
    return { w, gap: ((value.charCodeAt((i + 3) % value.length) + i * 3) % 2) + 1 };
  });
  return (
    <div className="flex items-end gap-px h-10 overflow-hidden">
      {bars.map((b, i) => (
        <div key={i} className="shrink-0 bg-foreground"
          style={{ width: b.w, height: `${55 + ((i * 13 + b.w * 7) % 45)}%` }}/>
      ))}
    </div>
  );
};

export const FormField = ({label,id,type="text",placeholder,value,error,onChange,helper}:{label:string;id:string;type?:string;placeholder:string;value:string;error?:string;onChange:(v:string)=>void;helper?:string}) => (
  <div className="flex flex-col gap-1.5">
    <label htmlFor={id} className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{label}</label>
    <div className={`flex items-center rounded-xl border bg-card h-11 transition-all ${error?"border-rose-400 ring-2 ring-rose-400/20":"border-border focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20"}`}>
      <input id={id} type={type} value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder} className="flex-1 px-4 bg-transparent text-sm outline-none"/>
      {error&&<AlertCircle className="w-4 h-4 text-rose-500 mr-3.5 shrink-0"/>}
      {!error&&value&&<Check className="w-4 h-4 text-accent mr-3.5 shrink-0"/>}
    </div>
    {error&&<p className="text-xs text-rose-600 dark:text-rose-400 font-semibold">{error}</p>}
    {helper&&!error&&<p className="text-xs text-muted-foreground">{helper}</p>}
  </div>
);

export const ProfileFormField = ({label,id,value,onChange,type="text",placeholder,error,readOnly,hint}:{label:string;id:string;value:string;onChange:(v:string)=>void;type?:string;placeholder:string;error?:string;readOnly?:boolean;hint?:string}) => (
  <div>
    <label htmlFor={id} className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1.5 block">{label}</label>
    <div className="relative">
      <input id={id} type={type} value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder}
        readOnly={readOnly} disabled={readOnly} aria-readonly={readOnly}
        className={`w-full h-11 px-4 border rounded-xl text-sm outline-none transition-all ${
          readOnly
            ? "bg-muted/60 border-border text-muted-foreground cursor-not-allowed pr-10"
            : error
              ? "bg-card border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20"
              : "bg-card border-border focus:border-accent focus:ring-2 focus:ring-accent/20"
        }`}/>
      {readOnly && (
        <Lock className="w-3.5 h-3.5 text-muted-foreground absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none"/>
      )}
    </div>
    {error && <p className="text-xs text-rose-500 mt-1.5">{error}</p>}
    {hint && !error && <p className="text-xs text-muted-foreground mt-1.5">{hint}</p>}
  </div>
);

export const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
export const DAYS   = ["Su","Mo","Tu","We","Th","Fr","Sa"];

export const DatePickerField = ({ label, value, onChange, variant = "field" }: { label: string; value: string; onChange: (v: string) => void; variant?: "field" | "segment" }) => {
  const today = new Date();
  const parse  = (s: string) => s ? new Date(s) : today;
  const fmt    = (d: Date) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
  const display= (s: string) => { const d = parse(s); return s ? `${d.getDate()} ${MONTHS[d.getMonth()].slice(0,3)} ${d.getFullYear()}` : "Select date"; };

  const sel  = value || fmt(today);
  const selD = parse(sel);

  const [open, setOpen]       = useState(false);
  const [month, setMonth]     = useState(selD.getMonth());
  const [year,  setYear]      = useState(selD.getFullYear());
  const ref = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const pick = (iso: string) => { onChange(iso); setOpen(false); };
  const quickPick = (offset: number) => {
    const d = new Date(today); d.setDate(d.getDate() + offset);
    setMonth(d.getMonth()); setYear(d.getFullYear()); pick(fmt(d));
  };
  const prevMonth = () => { if (month === 0) { setMonth(11); setYear(y => y-1); } else setMonth(m => m-1); };
  const nextMonth = () => { if (month === 11) { setMonth(0); setYear(y => y+1); } else setMonth(m => m+1); };

  const firstDay  = new Date(year, month, 1).getDay();
  const daysInMon = new Date(year, month+1, 0).getDate();
  const cells: (number|null)[] = [...Array(firstDay).fill(null), ...Array.from({length:daysInMon},(_,i)=>i+1)];
  while (cells.length % 7 !== 0) cells.push(null);

  const isSel = (d: number) => sel === fmt(new Date(year, month, d));
  const isToday = (d: number) => { const t = today; return t.getFullYear()===year && t.getMonth()===month && t.getDate()===d; };
  const isPast  = (d: number) => new Date(year, month, d) < new Date(today.getFullYear(), today.getMonth(), today.getDate());

  return (
    <div className="relative" ref={ref}>
      {variant === "segment" ? (
      <button type="button" onClick={()=>setOpen(o=>!o)}
        className={`w-full h-[76px] flex items-center gap-3 rounded-2xl px-4 text-left transition-colors duration-200 ${open?"bg-surface-warm-active":"hover:bg-surface-warm-hover"}`}>
        <span className="shrink-0 w-9 h-9 rounded-full bg-primary/[0.05] flex items-center justify-center">
          <Calendar className="w-4 h-4 text-foreground"/>
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-foreground/45 mb-0.5">{label}</span>
          <span className="block truncate text-[15px] font-semibold text-foreground">{display(sel)}</span>
          <span className="block truncate text-[11px] text-foreground/50">{selD.toLocaleDateString("en-GB",{ weekday:"long" })}</span>
        </span>
        <ChevronDown className={`w-4 h-4 text-foreground/35 shrink-0 transition-transform duration-200 ${open?"rotate-180 text-accent":""}`}/>
      </button>
      ) : (<>
      <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1.5 block">{label}</label>
      <button type="button" onClick={()=>setOpen(o=>!o)}
        className={`w-full flex items-center gap-2 border rounded-xl h-12 px-3.5 bg-background transition-all text-left ${open?"border-accent ring-2 ring-accent/20":"border-border hover:border-accent/50"}`}>
        <Calendar className="w-4 h-4 text-muted-foreground shrink-0"/>
        <span className={`flex-1 text-sm font-medium ${value ? "text-foreground" : "text-muted-foreground"}`}>{display(value)}</span>
        <ChevronDown className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform ${open?"rotate-180":""}`}/>
      </button>
      </>)}

      {open && (
        <div className="absolute top-full left-0 mt-2 z-50 bg-card rounded-2xl border border-border shadow-2xl p-4 w-72">
          <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-3">Date of Journey</p>

          <div className="flex gap-2 mb-4">
            {[["Today",0],["Tomorrow",1]].map(([lbl,off])=>(
              <button key={lbl as string} type="button" onClick={()=>quickPick(off as number)}
                className="flex-1 h-8 rounded-lg text-xs font-bold border-2 border-accent text-accent hover:bg-accent hover:text-white transition-all">
                {lbl as string}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between mb-3">
            <button type="button" onClick={prevMonth} className="w-7 h-7 rounded-lg hover:bg-muted flex items-center justify-center transition-colors">
              <ChevronLeft className="w-4 h-4"/>
            </button>
            <span className="text-sm font-black text-foreground">{MONTHS[month]} {year}</span>
            <button type="button" onClick={nextMonth} className="w-7 h-7 rounded-lg hover:bg-muted flex items-center justify-center transition-colors">
              <ChevronRight className="w-4 h-4"/>
            </button>
          </div>

          <div className="grid grid-cols-7 mb-1">
            {DAYS.map(d=><div key={d} className="text-center text-[10px] font-black text-muted-foreground py-1">{d}</div>)}
          </div>

          <div className="grid grid-cols-7 gap-y-0.5">
            {cells.map((d,i)=>(
              <div key={i} className="flex items-center justify-center">
                {d === null ? null : (
                  <button type="button"
                    disabled={isPast(d)}
                    onClick={()=>pick(fmt(new Date(year,month,d)))}
                    className={`w-8 h-8 rounded-full text-xs font-bold transition-all
                      ${isSel(d) ? "bg-primary text-white shadow-md" :
                        isToday(d) ? "border-2 border-accent text-accent font-black" :
                        isPast(d) ? "text-muted-foreground/40 cursor-not-allowed" :
                        "hover:bg-input-background text-foreground"}`}>
                    {d}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
