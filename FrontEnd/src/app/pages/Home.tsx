import React, { useState, useEffect, useRef } from "react";
import {
  ArrowRight, ArrowLeft, ArrowLeftRight, ArrowUpDown, Search, Star, ChevronRight,
  Users, MapPin, Plane, PlaneTakeoff, PlaneLanding, Clock, Tag, Zap, ShieldCheck,
  RefreshCw, Anchor, Waves, LayoutDashboard, Ticket, Sparkles
} from "lucide-react";
import type { Lang, HPage } from "@/app/app-types";
import { STR } from "@/app/app-types";
import { BusIcon, TrainIcon, FerryIcon, Wordmark } from "@/app/app-icons";
import { DatePickerField } from "@/app/ui-components";
import { STATIONS, BD_AIRPORTS, GHATS, POPULAR_ROUTES } from "@/app/app-data";
const heroIllustration = IMG_HERO;
import { IMG_BKASHHOME, IMG_HERO } from "@/app/app-images";
import { api, type PublicOffer } from "@/app/api";
import { to12Hour } from "@/app/format";
import { Dropdown } from "@/app/dropdown";
import { useSmoothScroll, RevealWords, RevealStagger, RevealItem } from "@/app/scroll-reveal";
import { usePlatformSettings } from "@/app/platform-settings";
import { useTodaysOffer, hasSeenTodaysOffer, markTodaysOfferSeen } from "@/app/todays-offer";
import { TRUST_FEATURES, TrustFeatureDialog, type TrustFeature } from "@/app/trust-features";
const bkashLogoSrc = IMG_BKASHHOME;

/**
 * A muted, looping background video that only plays while its section is
 * actually on screen — an IntersectionObserver pauses it once it scrolls
 * out, so four autoplaying videos don't all fight for bandwidth/battery at
 * once. `muted` is set both as an attribute and imperatively in JS: some of
 * the source clips were exported with an audio track, and browsers refuse
 * autoplay-with-sound outright, so this guarantees silence either way.
 */
const SectionVideo = ({ src, className, poster, style }: { src: string; className?: string; poster?: string; style?: React.CSSProperties }) => {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.muted = true;
    el.volume = 0;
    const io = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) el.play().catch(() => {}); else el.pause(); },
      { threshold: 0.15 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <video
      ref={ref}
      className={className}
      style={style}
      src={src}
      poster={poster}
      muted
      loop
      playsInline
      preload="metadata"
      aria-hidden="true"
    />
  );
};

/** Outlined, dot-flanked uppercase button — the page's secondary CTA style. */
const DotButton = ({ children, onClick, tone = "light", className = "" }: { children: React.ReactNode; onClick?: () => void; tone?: "light" | "dark"; className?: string }) => (
  <button type="button" onClick={onClick}
    className={`inline-flex items-center gap-3 h-10 px-4 rounded-lg border text-[11px] font-semibold uppercase tracking-[0.16em] whitespace-nowrap transition-colors duration-300 ${
      tone === "light" ? "border-white/35 text-white hover:bg-white hover:text-[#12244A]" : "border-foreground/20 text-foreground hover:bg-primary hover:text-white"
    } ${className}`}>
    <span className="w-1 h-1 rounded-full bg-current opacity-70"/>
    {children}
    <span className="w-1 h-1 rounded-full bg-current opacity-70"/>
  </button>
);

/** Editorial section heading: numbered eyebrow, oversized title, optional action on the right. */
const SectionHeader = ({ index, eyebrow, title, action }: { index: string; eyebrow: string; title: string; action?: React.ReactNode }) => (
  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5 mb-8 sm:mb-12">
    <div className="min-w-0">
      <div className="flex items-center gap-3 mb-4 text-[11px] font-semibold uppercase tracking-[0.2em] text-white/60">
        <span className="text-[#27C96F]">{index}</span>
        <span className="w-8 h-px bg-white/30"/>
        {eyebrow}
      </div>
      <RevealWords key={title} text={title}
        className="text-3xl sm:text-5xl font-semibold text-white tracking-[-0.025em] leading-[1.05]"
        style={{ fontFamily:"'Poppins',sans-serif", textShadow:"0 2px 18px rgba(0,0,0,0.3)" }}/>
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);

const GLASS: React.CSSProperties = { background:"rgba(255,255,255,0.08)", backdropFilter:"blur(12px)", WebkitBackdropFilter:"blur(12px)", borderColor:"rgba(255,255,255,0.14)" };

/** Offers-section tab → the offer mode it shows. */
const OFFER_TAB_MODE: Record<string, HPage> = { Bus: "bus", Train: "train", Flight: "air", Launch: "launch" };

/* The Offers section keeps its four-card shape however many offers the admin
   adds; "View more" opens /offers, which lists every one of them. */
const HOME_OFFER_LIMIT = 4;

export const HomePage = ({
  onBusSearch, onTrainSearch, onAirSearch, onLaunchSearch, onAllRoutes, onAllOffers, onAuth, onDashboard, onTrips, onProfile,
  isDark, setIsDark, lang, setLang, loggedIn, avatarUrl, initials = ""
}: { onBusSearch:(from:string,to:string,date:string,pax?:number)=>void; onTrainSearch:(from:string,to:string,date?:string,pax?:number)=>void; onAirSearch:(from:string,to:string,date?:string,pax?:number)=>void; onLaunchSearch:(from:string,to:string,date?:string)=>void; onAllRoutes:(mode:HPage)=>void; onAllOffers:(opts?:{ mode?:HPage; code?:string })=>void; onAuth:()=>void; onDashboard:()=>void; onTrips?:()=>void; onProfile?:()=>void; isDark:boolean; setIsDark:(v:boolean)=>void; lang:Lang; setLang:(v:Lang)=>void; loggedIn:boolean; avatarUrl?:string; initials?:string }) => {
  const t = STR[lang];
  useSmoothScroll();
  // The nav floats fully transparent over the hero; once the page scrolls it
  // gains a faint dark glass so its white links stay legible over content.
  const [scrolled,setScrolled] = useState(false);
  useEffect(()=>{
    const onScroll = ()=>setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive:true });
    return ()=>window.removeEventListener("scroll", onScroll);
  }, []);
  const [hpage,setHpage] = useState<HPage>("bus");
  const [from,setFrom] = useState("Kamalapur (Dhaka)");
  const [to,setTo] = useState("Chattogram");
  const [airFrom,setAirFrom] = useState("DAC");
  const [airTo,setAirTo] = useState("CGP");
  const [ghatFrom,setGhatFrom] = useState("Sadarghat (Dhaka)");
  const [ghatTo,setGhatTo] = useState("Barishal Ghat");
  const todayIso = `${new Date().getFullYear()}-${String(new Date().getMonth()+1).padStart(2,"0")}-${String(new Date().getDate()).padStart(2,"0")}`;
  const [busDate,setBusDate]       = useState(todayIso);
  const [busFrom,setBusFrom]       = useState("Dhaka");
  const [busTo,setBusTo]           = useState("Chittagong");
  const [busPax,setBusPax]         = useState(1);
  const [busCities,setBusCities]   = useState<string[]>(["Dhaka","Chittagong"]);
  useEffect(()=>{ api.busCities().then(({cities})=>setBusCities(cities)).catch(()=>{}); }, []);
  const [trainStations,setTrainStations] = useState<string[]>(STATIONS);
  useEffect(()=>{ api.trainStations().then(({stations})=>setTrainStations(stations)).catch(()=>{}); }, []);
  const [trainPax,setTrainPax]     = useState(1);
  const [trainDate,setTrainDate]   = useState(todayIso);
  const [airAirports,setAirAirports] = useState(BD_AIRPORTS);
  useEffect(()=>{ api.airAirports().then(({airports})=>{ if(airports.length) setAirAirports(airports); }).catch(()=>{}); }, []);
  const [airDate,setAirDate]       = useState(todayIso);
  const [launchGhats,setLaunchGhats] = useState<string[]>(GHATS);
  useEffect(()=>{ api.launchGhats().then(({ghats})=>{ if(ghats.length) setLaunchGhats(ghats); }).catch(()=>{}); }, []);
  const [launchDate,setLaunchDate] = useState(todayIso);
  const [offerTab,setOfferTab]     = useState("All");
  // Which "Travel with more confidence" card's Know more dialog is open.
  const [openFeature,setOpenFeature] = useState<TrustFeature|null>(null);
  const [offers,setOffers]         = useState<PublicOffer[]>([]);
  useEffect(()=>{ api.offers().then(({offers})=>setOffers(offers)).catch(()=>{}); }, []);
  // An offer with no mode applies everywhere, so it counts under every tab.
  const visibleOffers = offers
    .filter(o => offerTab==="All" || o.mode===null || o.mode===OFFER_TAB_MODE[offerTab])
    .slice(0, HOME_OFFER_LIMIT);
  const [airPax,setAirPax]         = useState("1");
  const swap = ()=>{ const t=from; setFrom(to); setTo(t); };
  const swapAir = ()=>{ const t=airFrom; setAirFrom(airTo); setAirTo(t); };
  const swapGhat = ()=>{ const t=ghatFrom; setGhatFrom(ghatTo); setGhatTo(t); };
  const swapBus = ()=>{ const t=busFrom; setBusFrom(busTo); setBusTo(t); };
  /* Today's announcements. They pop up by themselves the first time someone
     lands here in a browser session; after that the nav entry re-opens them.
     Keyed on the whole live set, so staff switching one on or off brings the
     popup back rather than being swallowed by an earlier dismissal. */
  const { offers: todaysOffers, isOpen: offerOpen, openOffer } = useTodaysOffer();
  useEffect(()=>{
    if (todaysOffers.length === 0 || hasSeenTodaysOffer(todaysOffers)) return;
    markTodaysOfferSeen(todaysOffers);
    openOffer();
  }, [todaysOffers, openOffer]);

  // One option per seat the admin allows per booking (Settings → Platform).
  const { maxSeatsPerBooking } = usePlatformSettings();
  const paxOptions = Array.from({ length: maxSeatsPerBooking }, (_, i) => i + 1)
    .map(n=>({ value:String(n), label:`${n} ${n===1?"Passenger":"Passengers"}` }));

  /**
   * The hero's single joined search bar, shared by every mode:
   * route (from ⇄ to) · date · passengers · search. Called as a plain
   * function rather than rendered as a nested component so the dropdowns
   * inside keep their open/month state across Home re-renders.
   */
  const renderSearchBar = ({ from, to, onSwap, date, pax, onSearch, cta }: {
    from:React.ReactNode; to:React.ReactNode; onSwap:()=>void; date:React.ReactNode; pax?:React.ReactNode; onSearch:()=>void; cta:string;
  }) => (
    <div className="flex flex-col lg:flex-row lg:items-stretch gap-1.5 lg:gap-0 rounded-[20px] bg-card border border-foreground/[0.08] p-1.5 shadow-[0_1px_2px_rgba(18,36,74,0.04)]">
      <div className="relative flex flex-col sm:flex-row lg:flex-[2.1] min-w-0">
        <div className="flex-1 min-w-0 sm:pr-4">{from}</div>
        <div className="h-px mx-4 sm:h-auto sm:w-px sm:mx-0 sm:my-4 bg-primary/10"/>
        <div className="flex-1 min-w-0 sm:pl-4">{to}</div>
        <button type="button" onClick={onSwap} aria-label="Swap origin and destination"
          className="group absolute z-10 right-12 sm:right-auto sm:left-1/2 top-1/2 -translate-y-1/2 sm:-translate-x-1/2 w-9 h-9 rounded-full bg-card border border-foreground/15 text-foreground shadow-[0_2px_8px_rgba(18,36,74,0.08)] hover:bg-primary hover:text-white hover:border-foreground flex items-center justify-center transition-colors duration-200">
          <ArrowUpDown className="w-4 h-4 sm:hidden transition-transform duration-300 group-hover:rotate-180"/>
          <ArrowLeftRight className="w-4 h-4 hidden sm:block transition-transform duration-300 group-hover:rotate-180"/>
        </button>
      </div>
      <div className="h-px mx-4 lg:h-auto lg:w-px lg:mx-0 lg:my-4 bg-primary/10"/>
      <div className={`grid ${pax ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"} lg:flex-[1.4] min-w-0`}>
        <div className="min-w-0">{date}</div>
        {pax && <div className="min-w-0 relative sm:pl-px">
          <span className="hidden sm:block absolute left-0 top-4 bottom-4 w-px bg-primary/10"/>
          {pax}
        </div>}
      </div>
      <button type="button" onClick={onSearch}
        className="group lg:ml-1.5 h-14 lg:h-auto px-7 rounded-2xl bg-primary hover:bg-accent text-white flex items-center justify-center gap-3 shrink-0 transition-colors duration-300 shadow-[0_10px_24px_-10px_rgba(18,36,74,0.6)]">
        <Search className="w-4 h-4"/>
        <span className="text-[12px] font-semibold uppercase tracking-[0.16em] whitespace-nowrap">{cta}</span>
        <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1"/>
      </button>
    </div>
  );

  const MODES: [HPage, string, React.ReactNode][] = [
    ["bus",    "Bus",    <BusIcon className="w-3.5 h-3.5"/>],
    ["train",  "Train",  <TrainIcon className="w-3.5 h-3.5"/>],
    ["air",    "Flight", <Plane className="w-3.5 h-3.5"/>],
    ["launch", "Launch", <FerryIcon className="w-3.5 h-3.5"/>],
  ];

  return (
    <div className="min-h-screen" style={{ background:"#0d3d2e" }}>
      <nav className={`fixed top-0 inset-x-0 z-40 border-b transition-[background-color,border-color,backdrop-filter] duration-300 ${scrolled?"bg-[#0a1f18]/55 backdrop-blur-md border-white/10":"bg-transparent border-transparent"}`}>
        <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 h-16 grid grid-cols-[1fr_auto_1fr] items-center gap-4">
          <div className="justify-self-start"><Wordmark dark/></div>
          <div className="hidden md:flex items-center gap-8 h-16">
            {MODES.map(([k,lbl])=>(
              <button key={k} onClick={()=>setHpage(k)}
                className={`relative h-full flex items-center text-[11px] font-semibold uppercase tracking-[0.18em] transition-colors duration-200 ${hpage===k?"text-white":"text-white/60 hover:text-white"}`}>
                {lbl}
                <span className={`absolute left-0 right-0 bottom-0 h-[2px] rounded-full bg-accent origin-center transition-transform duration-300 ${hpage===k?"scale-x-100":"scale-x-0"}`}/>
              </button>
            ))}
          </div>
          <div className="col-start-3 justify-self-end flex items-center gap-3">
            {todaysOffers.length > 0 && (
              <button onClick={openOffer} aria-haspopup="dialog" aria-expanded={offerOpen}
                className="hidden md:flex items-center gap-2 h-9 px-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/75 hover:text-white transition-colors">
                <Sparkles className="w-3.5 h-3.5"/>{t.todaysOffer}
              </button>
            )}
            {/* Icon-only below md, where the label wouldn't fit beside the avatar. */}
            {todaysOffers.length > 0 && (
              <button onClick={openOffer} aria-label={t.todaysOffer} aria-haspopup="dialog" aria-expanded={offerOpen}
                className="md:hidden w-8 h-8 rounded-full flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 transition-colors">
                <Sparkles className="w-4 h-4"/>
              </button>
            )}
            {loggedIn && (
              <button onClick={onTrips ?? onDashboard} className="hidden md:flex items-center gap-2 h-9 px-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/75 hover:text-white transition-colors">
                <Ticket className="w-3.5 h-3.5"/>My Trips
              </button>
            )}
            {loggedIn ? (
              <button onClick={onProfile ?? onDashboard}
                className="w-8 h-8 rounded-full overflow-hidden flex items-center justify-center text-white text-xs font-black shrink-0 hover:opacity-80 transition-opacity"
                style={{ background:"linear-gradient(135deg,#1FA65C,#15803d)" }}
                title="My Profile">
                {avatarUrl ? <img src={avatarUrl} alt="" className="w-full h-full object-cover"/> : initials}
              </button>
            ) : (
              <DotButton onClick={onAuth} className="h-9">Login</DotButton>
            )}
          </div>
        </div>
        {/* Mobile tab bar */}
        <div className="md:hidden flex border-t border-white/10">
          {MODES.map(([k,lbl,icon])=>(
            <button key={k} onClick={()=>setHpage(k)} className={`relative flex-1 flex flex-col items-center gap-1 py-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] transition-colors ${hpage===k?"text-white":"text-white/55"}`}>
              <span className={`absolute left-4 right-4 top-0 h-[2px] rounded-full bg-accent transition-transform duration-300 ${hpage===k?"scale-x-100":"scale-x-0"}`}/>
              {icon}{lbl}
            </button>
          ))}
        </div>
      </nav>

      {/* Hero — full-bleed video with text overlay. The search card lives
          inside it (not overflow-hidden, so dropdown panels aren't clipped)
          so the video runs behind the whole card with no background strip. */}
      <div className="relative w-full" style={{ minHeight: 340 }}>
        {/* Illustration fills full width, sky extends behind */}
        <div className="absolute inset-0" style={{ background:"#0d3d2e" }}/>
        <SectionVideo
          src="/videos/hero.mp4"
          poster={heroIllustration}
          className="absolute inset-0 w-full h-full object-cover object-bottom"
          style={{ objectPosition:"center bottom" }}
        />
        {/* Subtle left-side gradient so text stays readable over the sky */}
        <div className="absolute inset-0" style={{ background:"linear-gradient(to right, rgba(10,30,20,0.72) 0%, rgba(10,30,20,0.35) 55%, rgba(10,30,20,0) 100%)" }}/>

        {/* A faint, slowly-bobbing mode icon in the open sky for depth. */}
        <div key={`float-${hpage}`} className="hero-float hero-fade-up absolute right-6 top-8 sm:right-16 sm:top-10 text-white/10 pointer-events-none hidden sm:block">
          {hpage==="air"?<Plane className="w-28 h-28"/>:hpage==="train"?<TrainIcon className="w-28 h-28"/>:hpage==="launch"?<FerryIcon className="w-28 h-28"/>:<BusIcon className="w-28 h-28"/>}
        </div>

        {/* Text — upper-left, over the open sky. `key` remounts this block
            (replaying the fade-up) whenever the traveller switches mode. */}
        <div key={hpage} className="relative z-10 max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 pt-40 md:pt-28 lg:pt-32 pb-10 sm:pb-14">
          <div className="hero-fade-up hero-fade-up-1 inline-flex items-center gap-2.5 mb-5 h-8 px-3.5 rounded-full border border-white/25 bg-white/[0.06] backdrop-blur-sm">
            <span className="w-1 h-1 rounded-full bg-[#27C96F]"/>
            <span className="text-white/90 text-[11px] font-semibold uppercase tracking-[0.2em]">{hpage==="air"?t.heroTagAir:hpage==="train"?t.heroTagTrain:hpage==="launch"?t.heroTagLaunch:t.heroTagBus}</span>
            <span className="w-1 h-1 rounded-full bg-[#27C96F]"/>
          </div>
          <h1 className="hero-fade-up hero-fade-up-2 text-4xl sm:text-5xl lg:text-6xl font-semibold text-white mb-4 leading-[1.04] tracking-[-0.025em] whitespace-pre-line max-w-2xl" style={{ fontFamily:"'Poppins',sans-serif", textShadow:"0 2px 18px rgba(0,0,0,0.35)" }}>
            {hpage==="air"?t.heroAir:hpage==="train"?t.heroTrain:hpage==="launch"?t.heroLaunch:t.heroBus}
          </h1>
          <p className="hero-fade-up hero-fade-up-3 text-white/75 text-sm sm:text-base leading-relaxed max-w-md" style={{ textShadow:"0 1px 6px rgba(0,0,0,0.5)" }}>
            {hpage==="air"?t.subAir:hpage==="train"?t.subTrain:hpage==="launch"?t.subLaunch:t.subBus}
          </p>
        </div>

      {/* Floating search card — a frosted outer frame around a warm off-white
          panel. Its negative bottom margin pulls the routes section up
          underneath it, so the card straddles the two video bands. Every
          mode renders the same joined bar, so switching doesn't reflow it.
          z-20 (not z-10): the routes section's content layer is z-10 and
          comes later in the DOM, so at equal z it would sit on top of the
          card's lower half and swallow every click on the fields. */}
      <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 -mb-20 sm:-mb-24 relative z-20">
        <div className="hero-card-rise rounded-[30px] p-2 sm:p-2.5"
          style={{ background:"rgba(255,255,255,0.12)", border:"1px solid rgba(255,255,255,0.22)", backdropFilter:"blur(18px)", WebkitBackdropFilter:"blur(18px)", boxShadow:"0 40px 90px -30px rgba(3,18,12,0.7)" }}>
          <div className="rounded-[24px] bg-surface-warm p-3 sm:p-5 lg:p-6">
            <div className="flex items-center justify-between gap-3 mb-3 sm:mb-5">
              <div role="tablist" aria-label="Travel mode" className="inline-flex p-1 rounded-full bg-surface-warm-muted">
                {MODES.map(([k,lbl,icon])=>(
                  <button key={k} role="tab" aria-selected={hpage===k} aria-label={lbl} onClick={()=>setHpage(k)}
                    className={`h-9 px-3.5 sm:px-4 rounded-full flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] transition-all duration-200 ${hpage===k?"bg-primary text-white shadow-[0_4px_14px_rgba(18,36,74,0.25)]":"text-foreground/55 hover:text-foreground"}`}>
                    {icon}<span className={hpage===k?"":"hidden sm:inline"}>{lbl}</span>
                  </button>
                ))}
              </div>
              <div className="hidden lg:flex items-center gap-6 text-[11px] font-semibold uppercase tracking-[0.14em] text-foreground/50">
                <span className="flex items-center gap-2"><Zap className="w-3.5 h-3.5 text-accent"/>Instant e-ticket</span>
                <span className="flex items-center gap-2"><ShieldCheck className="w-3.5 h-3.5 text-accent"/>Secure checkout</span>
              </div>
            </div>

            {hpage==="air" ? renderSearchBar({
              from: <Dropdown variant="segment" label="From" value={airFrom} onChange={setAirFrom}
                      icon={<PlaneTakeoff className="w-4 h-4 text-foreground"/>}
                      options={airAirports.map(a=>({ value:a.code, label:`${a.code} — ${a.city}`, sub:a.name }))}/>,
              to:   <Dropdown variant="segment" label="To" value={airTo} onChange={setAirTo}
                      icon={<PlaneLanding className="w-4 h-4 text-accent"/>}
                      options={airAirports.filter(a=>a.code!==airFrom).map(a=>({ value:a.code, label:`${a.code} — ${a.city}`, sub:a.name }))}/>,
              onSwap: swapAir,
              date: <DatePickerField variant="segment" label="Travel date" value={airDate} onChange={setAirDate}/>,
              pax:  <Dropdown variant="segment" label="Travellers" value={airPax} onChange={setAirPax} searchable={false}
                      icon={<Users className="w-4 h-4 text-foreground"/>} options={paxOptions}/>,
              onSearch: ()=>onAirSearch(airFrom,airTo,airDate,+airPax),
              cta: t.searchFlight,
            }) : hpage==="train" ? renderSearchBar({
              from: <Dropdown variant="segment" label="From station" value={from} onChange={setFrom}
                      icon={<TrainIcon className="w-4 h-4 text-foreground"/>} options={trainStations}/>,
              to:   <Dropdown variant="segment" label="To station" value={to} onChange={setTo}
                      icon={<MapPin className="w-4 h-4 text-accent"/>} options={trainStations.filter(s=>s!==from)}/>,
              onSwap: swap,
              date: <DatePickerField variant="segment" label="Travel date" value={trainDate} onChange={setTrainDate}/>,
              pax:  <Dropdown variant="segment" label="Travellers" value={String(trainPax)} onChange={v=>setTrainPax(+v)} searchable={false}
                      icon={<Users className="w-4 h-4 text-foreground"/>} options={paxOptions}/>,
              onSearch: ()=>onTrainSearch(from, to, trainDate, trainPax),
              cta: t.searchTrain,
            }) : hpage==="launch" ? renderSearchBar({
              from: <Dropdown variant="segment" label="From ghat" value={ghatFrom} onChange={setGhatFrom}
                      icon={<Anchor className="w-4 h-4 text-foreground"/>} options={launchGhats}/>,
              to:   <Dropdown variant="segment" label="To ghat" value={ghatTo} onChange={setGhatTo}
                      icon={<Waves className="w-4 h-4 text-accent"/>} options={launchGhats.filter(g=>g!==ghatFrom)}/>,
              onSwap: swapGhat,
              date: <DatePickerField variant="segment" label="Travel date" value={launchDate} onChange={setLaunchDate}/>,
              onSearch: ()=>onLaunchSearch(ghatFrom,ghatTo,launchDate),
              cta: t.searchLaunch,
            }) : renderSearchBar({
              from: <Dropdown variant="segment" label="From" value={busFrom} onChange={setBusFrom}
                      icon={<MapPin className="w-4 h-4 text-foreground"/>} options={busCities}/>,
              to:   <Dropdown variant="segment" label="To" value={busTo} onChange={setBusTo}
                      icon={<MapPin className="w-4 h-4 text-accent"/>} options={busCities}/>,
              onSwap: swapBus,
              date: <DatePickerField variant="segment" label="Journey date" value={busDate} onChange={setBusDate}/>,
              pax:  <Dropdown variant="segment" label="Travellers" value={String(busPax)} onChange={v=>setBusPax(+v)} searchable={false}
                      icon={<Users className="w-4 h-4 text-foreground"/>} options={paxOptions}/>,
              onSearch: ()=>onBusSearch(busFrom,busTo,busDate,busPax),
              cta: t.searchBus,
            })}

            {hpage==="launch" && (
              <p className="mt-3 sm:mt-4 px-1 flex items-center gap-2 text-xs text-foreground/60">
                <Anchor className="w-3.5 h-3.5 text-accent shrink-0"/>
                Most launch routes depart in the evening and arrive the next morning.
              </p>
            )}
          </div>
        </div>
      </div>
      </div>

      {/* Popular routes — full-bleed video band */}
      <div className="relative overflow-hidden" style={{ background:"#0d3d2e" }}>
        <SectionVideo src="/videos/popular-routes.mp4" className="absolute inset-0 w-full h-full object-cover"/>
        <div className="absolute inset-0" style={{ background:"linear-gradient(180deg, rgba(10,26,20,0.72) 0%, rgba(10,26,20,0.55) 45%, rgba(10,26,20,0.85) 100%)" }}/>
        <div className="relative z-10 max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 pt-40 pb-20 sm:pt-56 sm:pb-28">
          <SectionHeader index="01" eyebrow="Routes"
            title={hpage==="air"?"Popular Flight Routes":hpage==="train"?"Popular Train Routes":hpage==="launch"?"Popular River Routes":"Popular Bus Routes"}
            action={<DotButton onClick={()=>onAllRoutes(hpage)}>All routes</DotButton>}/>
          <RevealStagger className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {POPULAR_ROUTES[hpage].map((r,i)=>(
              <RevealItem key={i} className="h-full">
              <button
                onClick={()=>hpage==="air"?onAirSearch(r.from,r.to,airDate,+airPax):hpage==="train"?onTrainSearch("Kamalapur (Dhaka)",r.to,trainDate,trainPax):hpage==="launch"?onLaunchSearch("Sadarghat (Dhaka)",r.to,launchDate):onBusSearch(r.from,r.to,busDate,busPax)}
                className="group w-full h-full rounded-[20px] border p-5 sm:p-6 text-left transition-all duration-300 hover:-translate-y-1 hover:bg-white/[0.14]"
                style={GLASS}>
                <div className="flex items-center gap-2.5 mb-7">
                  <span className="w-8 h-8 rounded-full flex items-center justify-center border border-white/15 bg-white/10 text-white shrink-0">
                    {hpage==="air"?<Plane className="w-3.5 h-3.5"/>:hpage==="train"?<TrainIcon className="w-3.5 h-3.5"/>:hpage==="launch"?<FerryIcon className="w-3.5 h-3.5"/>:<BusIcon className="w-3.5 h-3.5"/>}
                  </span>
                  <span className="truncate text-[11px] font-semibold uppercase tracking-[0.16em] text-white/65">{r.name}</span>
                  <span className="ml-auto flex items-center gap-1 text-xs text-white/70 shrink-0"><Star className="w-3 h-3 text-amber-400 fill-amber-400"/>{r.rating}</span>
                </div>
                <div className="flex items-center gap-3 text-xl sm:text-2xl font-semibold text-white tracking-[-0.02em]" style={{ fontFamily:"'Poppins',sans-serif" }}>
                  <span className="truncate">{r.from}</span>
                  <span className="relative flex-1 min-w-6 h-px bg-white/25">
                    <ArrowRight className="absolute -right-1 -top-[7px] w-3.5 h-3.5 text-white/60 transition-transform duration-300 group-hover:translate-x-1"/>
                  </span>
                  <span className="truncate">{r.to}</span>
                </div>
                <div className="flex items-end justify-between mt-7 pt-4 border-t border-white/10">
                  <div>
                    <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-white/45 mb-1">From</span>
                    <span className="text-lg font-semibold text-[#27C96F]">{r.fare}</span>
                  </div>
                  <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/60"><Clock className="w-3.5 h-3.5"/>{to12Hour(r.time)}</span>
                </div>
              </button>
              </RevealItem>
            ))}
          </RevealStagger>
        </div>
      </div>

      {/* Offers for you — full-bleed video band */}
      <div className="relative overflow-hidden" style={{ background:"#12244A" }}>
        <SectionVideo src="/videos/offers.mp4" className="absolute inset-0 w-full h-full object-cover"/>
        <div className="absolute inset-0" style={{ background:"linear-gradient(180deg, rgba(10,18,36,0.78) 0%, rgba(10,18,36,0.6) 45%, rgba(10,18,36,0.85) 100%)" }}/>
        <div className="relative z-10 max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 py-20 sm:py-28">
        <SectionHeader index="02" eyebrow="Offers" title="Offers for you"
          action={<DotButton onClick={()=>onAllOffers(offerTab==="All" ? {} : { mode: OFFER_TAB_MODE[offerTab] })}>View more</DotButton>}/>

        {/* Filter tabs */}
        <div className="flex items-center gap-2 mb-6 flex-wrap">
          {["All","Bus","Train","Flight","Launch"].map(tab=>(
            <button key={tab} onClick={()=>setOfferTab(tab)}
              className={`h-9 px-4 rounded-full text-[11px] font-semibold uppercase tracking-[0.16em] border transition-all duration-200 ${offerTab===tab?"bg-white text-[#12244A] border-white":"bg-transparent text-white/70 border-white/25 hover:border-white/60 hover:text-white"}`}>
              {tab}
            </button>
          ))}
        </div>

        {/* Offer cards — horizontal scroll on mobile */}
        <RevealStagger className="flex gap-4 overflow-x-auto pb-2 -mx-4 px-4 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-2 lg:grid-cols-4">
          {visibleOffers.length===0 ? (
            <p className="text-sm text-white/70 italic">
              {offers.length===0 ? "No offers available right now." : `No ${offerTab.toLowerCase()} offers right now.`}
            </p>
          ) : visibleOffers.map((o,i)=>{
                const isBkash = o.paymentMethod==="bkash";
                const variant = isBkash ? "bkash" : i%2===0 ? "tint" : "solid";
                const ModeIcon = o.mode==="train"?TrainIcon:o.mode==="air"?Plane:o.mode==="launch"?FerryIcon:BusIcon;
                const validText = o.validUntil
                  ? `Valid till ${new Date(o.validUntil).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"})}`
                  : "Limited time offer";
                const accent = variant==="solid" ? "#1FA65C" : variant==="bkash" ? "#E2136E" : "#5B9CF6";
                return (
                  <RevealItem key={o.id} className="shrink-0 w-64 sm:w-auto">
                  <div title={o.title} role="button" tabIndex={0}
                    onClick={()=>onAllOffers({ code:o.code })}
                    onKeyDown={e=>{ if (e.key==="Enter"||e.key===" ") { e.preventDefault(); onAllOffers({ code:o.code }); } }}
                    className="group rounded-[20px] p-6 flex flex-col gap-4 relative overflow-hidden cursor-pointer border transition-all duration-300 hover:-translate-y-1 h-full hover:bg-white/[0.14]"
                    style={{ minHeight:210, ...GLASS }}>
                    <span className="text-[10px] font-semibold uppercase tracking-[0.16em] px-2.5 py-1 rounded-full w-fit text-white" style={{ background:accent }}>
                      {o.badgeLabel}
                    </span>
                    <div className="pr-10">
                      <p className="font-semibold text-lg leading-snug tracking-[-0.01em] text-white" style={{ fontFamily:"'Poppins',sans-serif" }}>{o.title}</p>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] mt-2 text-white/50">{validText}</p>
                    </div>
                    {/* Coupon chip — inverts on hover */}
                    <div className="mt-auto flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 w-fit border shadow-sm transition-all duration-150 bg-white/90 group-hover:text-white"
                      style={{ borderColor:"rgba(255,255,255,0.3)" }}
                      onMouseEnter={e=>{ (e.currentTarget as HTMLElement).style.background = accent; }}
                      onMouseLeave={e=>{ (e.currentTarget as HTMLElement).style.background = ""; }}>
                      <Tag className="w-3 h-3 transition-colors duration-150 group-hover:text-white" style={{ color:accent }}/>
                      <span className="text-xs font-black tracking-wider text-[#12244A] group-hover:text-white transition-colors duration-150">{o.code}</span>
                    </div>
                    {/* Corner icon */}
                    {variant==="bkash" ? (
                      <div className="absolute top-3 right-3 w-10 h-10 rounded-full overflow-hidden flex items-center justify-center bg-white shadow-sm transition-all duration-150 group-hover:scale-110 group-hover:rotate-6" style={{ transformOrigin:"center" }}>
                        <img src={bkashLogoSrc} alt="bKash" className="w-full h-full object-contain"/>
                      </div>
                    ) : variant==="solid" ? (
                      <div className="absolute top-3 right-3 w-10 h-10 rounded-full bg-white/15 flex items-center justify-center transition-all duration-150 group-hover:scale-110 group-hover:rotate-6" style={{ transformOrigin:"center" }}>
                        <Zap className="w-5 h-5 text-white"/>
                      </div>
                    ) : (
                      <div className="absolute bottom-3 right-3 opacity-15 transition-all duration-150 group-hover:opacity-25 group-hover:scale-110 group-hover:rotate-6" style={{ transformOrigin:"center" }}>
                        <ModeIcon className="w-14 h-14 text-white"/>
                      </div>
                    )}
                  </div>
                  </RevealItem>
                );
              })}
        </RevealStagger>
        </div>
      </div>

      {/* What's new — full-bleed video band */}
      <div className="relative overflow-hidden" style={{ background:"#0d3d2e" }}>
        <SectionVideo src="/videos/trust.mp4" className="absolute inset-0 w-full h-full object-cover"/>
        <div className="absolute inset-0" style={{ background:"linear-gradient(180deg, rgba(10,26,20,0.7) 0%, rgba(10,26,20,0.55) 45%, rgba(10,26,20,0.85) 100%)" }}/>
        <div className="relative z-10 max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 py-20 sm:py-28">
        <SectionHeader index="03" eyebrow="What's new" title="Travel with more confidence"/>

        <RevealStagger className="flex gap-4 overflow-x-auto pb-2 -mx-4 px-4 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-2 lg:grid-cols-4 sm:gap-5">
          {TRUST_FEATURES.map((f,i)=>(
            <RevealItem key={f.id} className="shrink-0 w-64 sm:w-auto">
              <div role="button" tabIndex={0} aria-label={`${f.title} — know more`}
                onClick={()=>setOpenFeature(f)}
                onKeyDown={e=>{ if (e.key==="Enter"||e.key===" ") { e.preventDefault(); setOpenFeature(f); } }}
                className="group rounded-[20px] p-6 flex flex-col relative overflow-hidden cursor-pointer h-full border transition-all duration-300 hover:-translate-y-1 hover:bg-white/[0.14]"
                style={{ minHeight:260, ...GLASS }}>
                <div className="flex items-start justify-between mb-10">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/45">
                    0{i+1}{!f.available && <span className="ml-2 px-2 py-0.5 rounded-full bg-[#F0B26B] text-[#3a2a08] tracking-[0.14em]">Coming soon</span>}
                  </span>
                  <span className="w-11 h-11 rounded-full flex items-center justify-center border border-white/15 bg-white/[0.06] transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6">
                    <f.Icon className="w-5 h-5" style={{ color:f.color }}/>
                  </span>
                </div>
                <div className="flex-1">
                  <p className="font-semibold text-white text-xl leading-tight tracking-[-0.015em] mb-2" style={{ fontFamily:"'Poppins',sans-serif" }}>{f.title}</p>
                  <p className="text-white/60 text-sm leading-relaxed">{f.body}</p>
                </div>
                <div className="flex items-center gap-2 mt-6 text-[11px] font-semibold uppercase tracking-[0.16em]" style={{ color:f.color }}>
                  <span className="w-1 h-1 rounded-full bg-current"/>Know more
                  <ArrowRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1"/>
                </div>
              </div>
            </RevealItem>
          ))}
        </RevealStagger>
        </div>
      </div>

      <TrustFeatureDialog
        feature={openFeature}
        onClose={()=>setOpenFeature(null)}
        // Only Easy Cancellation has something to do. Cancelling lives under
        // My Trips, which needs an account, so signed-out visitors are sent to
        // sign in instead.
        onPrimary={openFeature?.id==="cancellation" ? ()=>{ setOpenFeature(null); if (loggedIn) onTrips?.(); else onAuth(); } : undefined}
        primaryLabel={loggedIn ? "Go to My Trips" : "Sign in to manage bookings"}/>

      <footer className="relative overflow-hidden">
        <SectionVideo src="/videos/footer.mp4" className="absolute inset-0 w-full h-full object-cover"/>
        <div className="absolute inset-0" style={{ background:"linear-gradient(135deg, rgba(18,36,74,0.88) 0%, rgba(14,61,38,0.88) 100%)" }}/>
        <div className="relative z-10 max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 pt-16 sm:pt-24">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr] gap-10 mb-12">
            <div>
              <Wordmark dark/>
              <p className="text-white/80 text-2xl sm:text-3xl font-semibold tracking-[-0.02em] leading-tight mt-6 max-w-sm" style={{ fontFamily:"'Poppins',sans-serif" }}>Every journey,<br/>one platform.</p>
            </div>
            {[["Company",["About Us","Careers","Blog","Press"]],["Support",["Help Center","Contact","Refunds","Track Booking"]],["Legal",["Terms","Privacy","Cookie Policy","Security"]]].map(([h,links])=>(
              <div key={h as string}>
                <h4 className="text-white/45 text-[11px] font-semibold uppercase tracking-[0.2em] mb-5">{h as string}</h4>
                <ul className="space-y-3">{(links as string[]).map(l=><li key={l}><a href="#" className="text-white/75 text-sm hover:text-[#27C96F] transition-colors">{l}</a></li>)}</ul>
              </div>
            ))}
          </div>
          <div className="pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4">
            <p className="text-white/40 text-[11px] uppercase tracking-[0.14em]">© 2026 Navora Technologies Ltd. Dhaka, Bangladesh.</p>
            <div className="inline-flex items-center gap-2 h-8 px-3 rounded-full border border-white/20 text-white/70 text-[11px] font-semibold uppercase tracking-[0.14em]"><ShieldCheck className="w-3.5 h-3.5 text-[#27C96F]"/>256-bit SSL Secured</div>
          </div>
          {/* Oversized, faded wordmark bleeding off the bottom edge */}
          <p aria-hidden="true" className="select-none pointer-events-none text-center font-semibold leading-[0.8] tracking-[-0.05em] text-white/[0.07] mt-10 -mb-[0.1em]"
            style={{ fontFamily:"'Poppins',sans-serif", fontSize:"clamp(5rem, 22vw, 24rem)" }}>
            Navora
          </p>
        </div>
      </footer>
    </div>
  );
};

export default HomePage;
