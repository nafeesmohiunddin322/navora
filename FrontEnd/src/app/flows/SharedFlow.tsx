import React, { useState } from "react";
import {
  ArrowRight, ArrowLeft, Check, AlertCircle, Lock, RefreshCw, CreditCard,
  Smartphone, ShieldCheck, CircleCheckBig, Send, Phone, Download, Printer, Home,
  TicketCheck, Tag, X, Mail
} from "lucide-react";
import { downloadTicketPdf } from "@/app/ticket-pdf";
import type { BookingState, PayMethod } from "@/app/app-types";
import { api, ApiError, type AuthUser } from "@/app/api";
import { RouteBar, StepBar, STEP_LABELS_BUS, STEP_LABELS_TRAIN, STEP_LABELS_AIR, STEP_LABELS_LAUNCH, FormField, QRCode } from "@/app/ui-components";
import { BusIcon, TrainIcon, FerryIcon, Wordmark } from "@/app/app-icons";
import { IMG_BKASHPAYMENT, IMG_NAGAD, IMG_ROCKET } from "@/app/app-images";
import { to12Hour } from "@/app/format";
const bkashLogo = IMG_BKASHPAYMENT;
const nagadLogo = IMG_NAGAD;
const rocketLogo = IMG_ROCKET;

/** "2026-09-14" → "14 Sep 2026". Bus is the only mode with a real travel date
 *  on the booking so far; train/launch still fall back to RouteBar's default. */
const fmtDate = (iso?: string): string | undefined => {
  if (!iso) return undefined;
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime())
    ? undefined
    : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

export const PassengerInfoPage = ({
  booking, user, onContinue, onBack
}: { booking:BookingState; user:AuthUser; onContinue:(p:BookingState["passenger"])=>void; onBack:()=>void }) => {
  // Pre-filled from the traveller's account so they aren't retyping their own
  // name, phone and email on every booking — every field stays editable, and
  // nothing here is sent anywhere until they submit the form themselves.
  const [form,setForm] = useState({
    name: user.fullName, phone: user.phone ?? "", email: user.email,
    gender:"male", dob:"", passport:"",
  });
  const [submitted,setSubmitted] = useState(false);
  const isTrain  = booking.mode==="train";
  const isLaunch = booking.mode==="launch";
  const stepLabels = isTrain?STEP_LABELS_TRAIN:isLaunch?STEP_LABELS_LAUNCH:STEP_LABELS_BUS;
  const seats = booking.seats;
  const summary = isTrain&&booking.train ? { label1:"Train",val1:booking.train.name,label2:"Class",val2:booking.trainClass?.label??"—",label3:"Seats/Berths",val3:seats.length?`${seats.length} selected`:"—",total:(booking.trainClass?.price??0)*seats.length+40 }
    :isLaunch&&booking.launch ? { label1:"Launch",val1:booking.launch.name,label2:"Class",val2:booking.launchCabin?.label??"—",label3:"Selection",val3:seats.join(", ")||"—",total:(booking.launchCabin?.pricePerUnit??0)*seats.length+40 }
    :booking.busTrip ? { label1:"Operator",val1:booking.busTrip.operator,label2:"Type",val2:booking.busTrip.type,label3:"Seats",val3:seats.join(", "),total:booking.busTrip.price*seats.length+60 } : null;
  const err = {
    name:  submitted&&!form.name?"Full name is required.":"",
    phone: submitted&&!form.phone?"Phone number is required.":submitted&&form.phone&&!/^(\+8801|01)\d{9}$/.test(form.phone.replace(/\s/g,""))?"Enter a valid BD phone number.":"",
    email: submitted&&form.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)?"Enter a valid email.":"",
  };
  const submit=(e:React.FormEvent)=>{e.preventDefault();setSubmitted(true);if(!form.name||!form.phone||err.phone||err.email)return;onContinue(form);};

  return(
    <div className="min-h-screen bg-background">
      <RouteBar icon={isLaunch?"launch":isTrain?"train":"bus"}
        from={isLaunch?booking.launch?.fromGhat.split(" (")[0]:isTrain?booking.train?.fromStation.split(" (")[0]:booking.busTrip?.from}
        to={isLaunch?booking.launch?.toGhat.split(" ")[0]:isTrain?booking.train?.toStation:booking.busTrip?.to}
        date={!isTrain && !isLaunch ? fmtDate(booking.busTrip?.date) : undefined}
        pax={isLaunch ? booking.launchQty : Math.max(seats.length, 1)}
        extra={isLaunch&&booking.launchCabin?booking.launchCabin.label:isTrain&&booking.trainClass?booking.trainClass.label:undefined}/>
      <StepBar step={2} labels={stepLabels}/>
      <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 py-6 flex flex-col lg:flex-row gap-6">
        <form onSubmit={submit} className="flex-1 min-w-0 space-y-5">
          <div className="bg-card rounded-2xl border border-border shadow-sm p-6">
            <h2 className="text-lg font-black text-foreground mb-1" style={{ fontFamily:"'Poppins',sans-serif" }}>Passenger Information</h2>
            <p className="text-sm text-muted-foreground mb-6">Step 2 of 4 — Pre-filled from your profile. Edit anything, e.g. if you're booking for someone else.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2"><FormField label="Full Name" id="name" placeholder="Rahel Ahmed" value={form.name} onChange={v=>setForm(f=>({...f,name:v}))} error={err.name} helper="As on your National ID card"/></div>
              <FormField label="Phone Number" id="phone" type="tel" placeholder="+880 1XX XXX XXXX" value={form.phone} onChange={v=>setForm(f=>({...f,phone:v}))} error={err.phone} helper="Confirmation will be sent here"/>
              <FormField label="Email Address (optional)" id="email" type="email" placeholder="rahel@example.com" value={form.email} onChange={v=>setForm(f=>({...f,email:v}))} error={err.email} helper="E-ticket will be sent here"/>
              <div><label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2 block">Gender</label><div className="flex gap-2">{["male","female","other"].map(g=><button type="button" key={g} onClick={()=>setForm(f=>({...f,gender:g}))} className={`flex-1 h-11 rounded-xl border text-sm font-bold capitalize transition-all ${form.gender===g?"bg-primary text-white border-foreground":"bg-card text-muted-foreground border-border hover:border-foreground"}`}>{g}</button>)}</div></div>
              <FormField label="National ID (optional)" id="nid" placeholder="19xxxxxxxxxxxxxxx" value="" onChange={()=>{}} helper="Required for some routes"/>
            </div>
          </div>
          <div className="bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-2xl p-4 flex items-start gap-3"><AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"/><p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed"><strong>Cancellation Policy:</strong> Free cancellation up to {isTrain?"4":"6"} hours before departure. After that, a {isTrain?"30":"25"}% fee applies.</p></div>
          <div className="flex gap-3">
            <button type="button" onClick={onBack} className="h-11 px-5 rounded-xl border border-border text-sm font-bold text-foreground hover:bg-muted flex items-center gap-2"><ArrowLeft className="w-4 h-4"/>Back</button>
            <button type="submit" className="flex-1 h-11 rounded-xl text-white font-black text-sm flex items-center justify-center gap-2 hover:opacity-90 hover:-translate-y-0.5 shadow-md" style={{ background:"linear-gradient(135deg,#12244A,#1FA65C)" }}>Continue to Payment <ArrowRight className="w-4 h-4"/></button>
          </div>
        </form>
        {summary&&<div className="lg:w-64 shrink-0"><div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden sticky top-20"><div className="px-4 py-3 border-b border-border bg-background"><p className="text-xs font-black uppercase tracking-widest text-muted-foreground">Booking Summary</p></div><div className="p-4 space-y-3 text-sm"><div className="flex justify-between"><span className="text-muted-foreground">{summary.label1}</span><span className="font-semibold text-xs text-right max-w-[120px]">{summary.val1}</span></div><div className="flex justify-between"><span className="text-muted-foreground">{summary.label2}</span><span className="font-semibold">{summary.val2}</span></div><div className="flex justify-between"><span className="text-muted-foreground">{summary.label3}</span><span className="font-semibold text-xs">{summary.val3}</span></div><div className="pt-3 border-t border-border flex justify-between font-black"><span>Total</span><span className="text-foreground">৳{summary.total}</span></div></div></div></div>}
      </div>
    </div>
  );
};

export const PaymentPage = ({
  booking, onPay, onBack, onSeatTaken
}: {
  booking:BookingState;
  onPay:(method:PayMethod, accountHint?:string, promoCode?:string)=>Promise<void>;
  onBack:()=>void;
  onSeatTaken?:()=>void;
}) => {
  const [payError,setPayError] = useState("");
  const [takenSeat,setTakenSeat] = useState("");
  const [method,setMethod] = useState<PayMethod>("bkash");
  const [loading,setLoading] = useState(false);
  const [card,setCard] = useState({ number:"",expiry:"",cvv:"",name:"" });
  const [mobile,setMobile] = useState("");
  const [promoInput,setPromoInput] = useState("");
  const [promoBusy,setPromoBusy] = useState(false);
  const [promoError,setPromoError] = useState("");
  const [applied,setApplied] = useState<{ code:string; title:string; discount:number } | null>(null);
  const isAir    = booking.mode==="air";
  const isTrain  = booking.mode==="train";
  const isLaunch = booking.mode==="launch";
  const stepLabels = isAir?STEP_LABELS_AIR:isTrain?STEP_LABELS_TRAIN:isLaunch?STEP_LABELS_LAUNCH:STEP_LABELS_BUS;
  const perSeat = isAir?(booking.flightCabin?.price??0):isTrain?(booking.trainClass?.price??0):isLaunch?(booking.launchCabin?.pricePerUnit??0):(booking.busTrip?.price??0);
  const seats = isLaunch ? booking.launchQty : booking.seats.length;
  // The real fee the server charges (bookings.js's FEES.service/convenience)
  // is the same flat amount for every mode — air's fare already bakes in
  // its own taxes via the cabin price, so this estimate must match what
  // /api/bookings/air actually confirms, not a different guessed figure.
  const svcFee = 40; const convFee = 20;
  const baseFare = perSeat*seats;
  const discount = applied?.discount ?? 0;
  const total = Math.max(0, baseFare - discount) + svcFee + convFee;

  const applyPromo = async () => {
    const code = promoInput.trim();
    if (!code) return;
    setPromoBusy(true); setPromoError("");
    try {
      const result = await api.applyOffer({ code, mode: booking.mode, amount: baseFare, payMethod: method });
      setApplied({ code: result.code, title: result.title, discount: result.discount });
    } catch (err) {
      setApplied(null);
      setPromoError(err instanceof ApiError ? err.message : "Couldn't apply that code.");
    } finally {
      setPromoBusy(false);
    }
  };
  const removePromo = () => { setApplied(null); setPromoInput(""); setPromoError(""); };
  const methods: { id:PayMethod; label:string; color:string; img?:string }[] = [
    { id:"card",   label:"Card",   color:"#12244A" },
    { id:"bkash",  label:"bKash",  color:"#E2136E", img:bkashLogo },
    { id:"nagad",  label:"Nagad",  color:"#F6821F", img:nagadLogo },
    { id:"rocket", label:"Rocket", color:"#8B1FAB", img:rocketLogo },
  ];
  const formatCard=(v:string)=>v.replace(/\D/g,"").slice(0,16).replace(/(\d{4})/g,"$1 ").trim();
  const formatExpiry=(v:string)=>{const d=v.replace(/\D/g,"").slice(0,4);return d.length>2?`${d.slice(0,2)}/${d.slice(2)}`:d;};
  return(
    <div className="min-h-screen bg-background">
      <RouteBar icon={isAir?"air":isLaunch?"launch":isTrain?"train":"bus"}
        from={isAir?booking.flight?.fromCity:isLaunch?booking.launch?.fromGhat.split(" (")[0]:isTrain?booking.train?.fromStation.split(" (")[0]:booking.busTrip?.from}
        to={isAir?booking.flight?.toCity:isLaunch?booking.launch?.toGhat.split(" ")[0]:isTrain?booking.train?.toStation:booking.busTrip?.to}
        date={!isAir && !isTrain && !isLaunch ? fmtDate(booking.busTrip?.date) : undefined}
        pax={seats}
        extra={isAir?booking.flightCabin?.label:isLaunch?booking.launchCabin?.label:isTrain&&booking.trainClass?booking.trainClass.label:undefined}/>
      <StepBar step={3} labels={stepLabels}/>
      <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 py-6 flex flex-col lg:flex-row gap-6">
        <div className="flex-1 min-w-0 space-y-5">
          <div className="bg-card rounded-2xl border border-border shadow-sm p-5">
            <h2 className="text-base font-black text-foreground mb-4" style={{ fontFamily:"'Poppins',sans-serif" }}>Payment Method</h2>
            <div className="grid grid-cols-4 gap-2 mb-6">{methods.map(m=>(
              <button key={m.id} onClick={()=>setMethod(m.id)} className={`flex flex-col items-center gap-2 p-3 rounded-xl border-2 transition-all ${method===m.id?"border-foreground bg-primary/5":"border-border hover:border-muted-foreground/40"}`}>
                <div className="w-9 h-9 rounded-xl flex items-center justify-center overflow-hidden shrink-0 bg-card border border-border/50">
                  {m.img
                    ? <img src={m.img} alt={m.label} className="w-full h-full object-contain p-0.5"/>
                    : <CreditCard className="w-5 h-5" style={{ color:m.color }}/>}
                </div>
                <span className="text-xs font-bold text-foreground">{m.label}</span>
              </button>
            ))}</div>
            {method==="card"?(
              <div className="space-y-4">
                <div className="flex items-center border border-border rounded-xl h-11 px-4 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20 bg-card"><CreditCard className="w-4 h-4 text-muted-foreground mr-2 shrink-0"/><input value={card.number} onChange={e=>setCard(c=>({...c,number:formatCard(e.target.value)}))} placeholder="1234 5678 9012 3456" maxLength={19} className="flex-1 bg-transparent text-sm font-mono placeholder:text-muted-foreground/60 outline-none tracking-widest"/></div>
                <div className="grid grid-cols-2 gap-3"><input value={card.expiry} onChange={e=>setCard(c=>({...c,expiry:formatExpiry(e.target.value)}))} placeholder="MM/YY" maxLength={5} className="h-11 px-4 border border-border rounded-xl text-sm font-mono outline-none focus:border-accent"/><input value={card.cvv} onChange={e=>setCard(c=>({...c,cvv:e.target.value.replace(/\D/,"").slice(0,4)}))} placeholder="CVV" maxLength={4} type="password" className="h-11 px-4 border border-border rounded-xl text-sm font-mono outline-none focus:border-accent"/></div>
                <input value={card.name} onChange={e=>setCard(c=>({...c,name:e.target.value}))} placeholder="CARDHOLDER NAME" className="w-full h-11 px-4 border border-border rounded-xl text-sm uppercase tracking-wide outline-none focus:border-accent"/>
              </div>
            ):(
              <div className="space-y-4">
                <div className="p-4 rounded-xl border border-border bg-background flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center overflow-hidden shrink-0 bg-card border border-border shadow-sm">
                    {methods.find(m=>m.id===method)?.img
                      ? <img src={methods.find(m=>m.id===method)!.img} alt={methods.find(m=>m.id===method)!.label} className="w-full h-full object-contain p-1"/>
                      : <CreditCard className="w-6 h-6 text-foreground"/>}
                  </div>
                  <div><p className="font-bold text-sm">{methods.find(m=>m.id===method)?.label} Payment</p><p className="text-xs text-muted-foreground">Enter your registered mobile number</p></div>
                </div>
                <div className="flex items-center border border-border rounded-xl h-11 px-4 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20 bg-card"><Smartphone className="w-4 h-4 text-muted-foreground mr-2 shrink-0"/><input value={mobile} onChange={e=>setMobile(e.target.value)} placeholder="+880 1XX XXX XXXX" type="tel" className="flex-1 bg-transparent text-sm outline-none"/></div>
                <p className="text-xs text-muted-foreground flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5 text-accent"/>You'll receive a PIN prompt to confirm payment.</p>
              </div>
            )}
          </div>

          <div className="bg-card rounded-2xl border border-border shadow-sm p-5">
            <h2 className="text-base font-black text-foreground mb-3" style={{ fontFamily:"'Poppins',sans-serif" }}>Promo Code</h2>
            {applied ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-accent/30 bg-accent/5 px-4 py-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Tag className="w-4 h-4 text-accent shrink-0"/>
                  <div className="min-w-0">
                    <p className="text-sm font-black text-foreground">{applied.code} applied</p>
                    <p className="text-xs text-muted-foreground truncate">{applied.title}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-sm font-black text-accent">−৳{applied.discount.toLocaleString()}</span>
                  <button onClick={removePromo} className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-rose-50 text-muted-foreground hover:text-rose-600 transition-colors" title="Remove code">
                    <X className="w-3.5 h-3.5"/>
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <div className="flex gap-2">
                  <div className="flex-1 flex items-center border border-border rounded-xl h-11 px-4 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20 bg-card">
                    <Tag className="w-4 h-4 text-muted-foreground mr-2 shrink-0"/>
                    <input value={promoInput} onChange={e=>{ setPromoInput(e.target.value.toUpperCase()); setPromoError(""); }}
                      onKeyDown={e=>{ if(e.key==="Enter"){ e.preventDefault(); applyPromo(); } }}
                      placeholder="Enter promo code" className="flex-1 bg-transparent text-sm font-bold tracking-wide uppercase outline-none placeholder:font-normal placeholder:normal-case placeholder:text-muted-foreground/60"/>
                  </div>
                  <button onClick={applyPromo} disabled={promoBusy || !promoInput.trim()}
                    className="h-11 px-5 rounded-xl text-sm font-black text-white shrink-0 disabled:opacity-50 disabled:cursor-not-allowed hover:opacity-90 transition-opacity"
                    style={{ background:"#12244A" }}>
                    {promoBusy?"Checking…":"Apply"}
                  </button>
                </div>
                {promoError && <p className="text-xs text-rose-600 dark:text-rose-400 mt-2">{promoError}</p>}
              </div>
            )}
          </div>

          <div className="flex gap-3">
            <button onClick={onBack} className="h-12 px-5 rounded-xl border border-border text-sm font-bold text-foreground hover:bg-muted flex items-center gap-2"><ArrowLeft className="w-4 h-4"/>Back</button>
            {payError && (
              <div className="mb-3 flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3.5 py-3">
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5"/>
                <div className="flex-1">
                  <p className="text-xs text-rose-600 dark:text-rose-400 leading-relaxed">{payError}</p>
                  {takenSeat && onSeatTaken && (
                    <button onClick={onSeatTaken} className="mt-2 text-xs font-black text-foreground underline">
                      Pick a different seat
                    </button>
                  )}
                </div>
              </div>
            )}
            <button onClick={async()=>{
                setPayError(""); setTakenSeat(""); setLoading(true);
                try {
                  const hint = method==="card" ? card.number.replace(/\D/g,"").slice(-4) : mobile.replace(/\D/g,"").slice(-4);
                  await onPay(method, hint || undefined, applied?.code);
                } catch (err) {
                  const e = err as { message?:string; takenSeat?:string; fields?:Record<string,string> };
                  // A seat going while the traveller was on this screen is the
                  // one failure they can actually fix, so it gets its own path.
                  if (e?.takenSeat) { setTakenSeat(e.takenSeat); setPayError(e.message ?? ""); }
                  else setPayError(e?.message ?? "Payment could not be completed. Please try again.");
                } finally { setLoading(false); }
              }} disabled={loading}
              className="flex-1 h-12 rounded-xl text-white font-black text-base flex items-center justify-center gap-2.5 hover:opacity-90 hover:-translate-y-0.5 shadow-lg disabled:opacity-70 disabled:translate-y-0"
              style={{ background:"linear-gradient(135deg,#12244A 0%,#1FA65C 100%)", fontFamily:"'Poppins',sans-serif" }}>
              {loading?<><RefreshCw className="w-5 h-5 animate-spin"/>Processing…</>:<><Lock className="w-5 h-5"/>Pay ৳{total.toLocaleString()} Now</>}
            </button>
          </div>
        </div>
        <div className="lg:w-64 shrink-0">
          <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden sticky top-20">
            <div className="px-4 py-3 border-b border-border" style={{ background:"linear-gradient(135deg,#12244A,#0E3D26)" }}><p className="text-white font-black text-sm">Fare Breakdown</p></div>
            <div className="p-4 space-y-3 text-sm">
              <div className="flex justify-between text-muted-foreground"><span>Base fare × {seats}</span><span>৳{baseFare.toLocaleString()}</span></div>
              {applied && <div className="flex justify-between text-accent font-bold"><span>{applied.code}</span><span>−৳{discount.toLocaleString()}</span></div>}
              <div className="flex justify-between text-muted-foreground"><span>{isAir?"Taxes & fees":"Service fee"}</span><span>৳{svcFee}</span></div>
              <div className="flex justify-between text-muted-foreground"><span>Convenience fee</span><span>৳{convFee}</span></div>
              <div className="pt-3 border-t-2 border-dashed border-border flex justify-between font-black text-lg"><span>Total</span><span className="text-foreground">৳{total.toLocaleString()}</span></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const ConfirmationPage = ({
  booking, onHome
}: { booking:BookingState; onHome:()=>void }) => {
  const isTrain  = booking.mode==="train";
  const isLaunch = booking.mode==="launch";
  const stepLabels = isTrain?STEP_LABELS_TRAIN:isLaunch?STEP_LABELS_LAUNCH:STEP_LABELS_BUS;
  const perSeat = isTrain?(booking.trainClass?.price??0):isLaunch?(booking.launchCabin?.pricePerUnit??0):(booking.busTrip?.price??0);
  const qty = isLaunch ? booking.launchQty : booking.seats.length;
  // Bus and train went through the real API, so booking.receipt.total is the
  // server-confirmed amount actually charged — including any promo discount.
  // Air never lands on this page (it has its own BoardingPassPage); launch
  // isn't wired to a booking API yet, so it falls back to the same flat
  // estimate this page always used.
  const total = booking.receipt?.total ?? perSeat*qty+60;
  // Bus went through /api/bookings/bus, so the real route lives on
  // booking.busTrip — booking.bus is the pre-database mock and is never set
  // by that flow, which is why this branch used to render blank.
  const fromCode = isTrain?(booking.train?.fromCode??"—"):isLaunch?"SDG":(booking.busTrip?.from.slice(0,3).toUpperCase()??"—");
  const toCode   = isTrain?(booking.train?.toCode??"—"):isLaunch?"BRL":(booking.busTrip?.to.slice(0,3).toUpperCase()??"—");
  const fromName = isTrain?(booking.train?.fromStation.split(" (")[0]??"Kamalapur"):isLaunch?(booking.launch?.fromGhat.split(" (")[0]??"Sadarghat"):(booking.busTrip?.from??"—");
  const toName   = isTrain?(booking.train?.toStation??"Chattogram"):isLaunch?(booking.launch?.toGhat.split(" ")[0]??"Barishal"):(booking.busTrip?.to??"—");
  const dep = to12Hour(isTrain?booking.train?.departure:isLaunch?booking.launch?.departure:booking.busTrip?.departure);
  const arr = to12Hour(isTrain?booking.train?.arrival:isLaunch?booking.launch?.arrival:booking.busTrip?.arrival);
  const dur = isTrain?booking.train?.duration:isLaunch?booking.launch?.duration:booking.busTrip?.duration;
  const detailRows: [string, string][] = isTrain&&booking.train ? [
    ["Train",booking.train.name],["Train No.",`#${booking.train.number}`],["Class",booking.trainClass?.label??"—"],
    ["Date","18 Jul 2026"],["Departure",dep??"—"],["Arrival",arr??"—"],
    ["Seat/Berth",booking.seats.length>0?booking.seats[0]?.split(" (")[0]??"—":"—"],["Coach",booking.trainCoach||"B1"],
  ] : isLaunch&&booking.launch ? [
    ["Launch",booking.launch.name],["Operator",booking.launch.operator],
    ["Class",booking.launchCabin?.label??"—"],["Selection",booking.seats.join(", ")||"—"],
    ["Date",fmtDate(booking.launch.date)??"—"],["Departure",dep??"—"],["Arrival",arr??"—"],["Duration",dur??"—"],
  ] : booking.busTrip ? [
    ["Operator",booking.busTrip.operator],["Bus Type",booking.busTrip.type],["Date",fmtDate(booking.busTrip.date)??"—"],
    ["Departure",dep??"—"],["Arrival",arr??"—"],["Seats",booking.seats.join(", ")||"—"],
    ["Boarding",booking.boarding.split(" (")[0]],["Dropping",booking.dropping.split(" (")[0]],
  ] : [];
  if (booking.receipt?.offerCode) detailRows.push(["Promo Code", `${booking.receipt.offerCode} (−৳${booking.receipt.discount ?? 0})`]);
  const modeLabel = isTrain?"Train Ticket":isLaunch?"Launch Ticket":"Bus Ticket";
  const [downloading, setDownloading] = useState(false);
  /* The server draws the ticket — the same file the booking email attached —
     whenever there is a real booking to draw it from. The browser-side PDF
     remains only as a fallback for when the server can't be reached, so a
     traveller on a flaky connection still leaves with a ticket. */
  const drawLocalPdf = () => downloadTicketPdf({
    ticketId: booking.ticketId, modeLabel, fromCode, toCode, fromName, toName,
    dep, arr, dur, detailRows,
    passengerName: booking.passenger.name, passengerPhone: booking.passenger.phone,
    passengerEmail: booking.passenger.email, total,
  });
  const handleDownloadPdf = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      if (booking.receipt?.ref) await api.downloadTicket(booking.receipt.ref);
      else drawLocalPdf();
    } catch {
      drawLocalPdf();
    } finally { setDownloading(false); }
  };

  /* The booking response says what happened to the ticket email; this turns
     it into a row for the Notifications card. No row when mail isn't set up
     on the server — there is nothing useful to tell the traveller. */
  const mail = booking.receipt?.ticketEmail;
  const emailNotice =
    mail?.status === "sending"   ? { title:"E-ticket emailed",       sub: mail.to ?? "", ok:true }
    : mail?.status === "opted_out" ? { title:"E-ticket email is off", sub:"Turned off in Profile → Preferences", ok:false }
    : mail?.status === "failed"    ? { title:"E-ticket email failed", sub:"Resend it from My Trips", ok:false }
    : null;
  const handlePrint = () => window.print();
  return(
    <div className="min-h-screen bg-background">
      <style>{`
        @media print {
          body * { visibility: hidden; }
          #navora-ticket-card, #navora-ticket-card * { visibility: visible; }
          #navora-ticket-card { position: absolute; top: 0; left: 0; width: 100%; margin: 0; box-shadow: none; border: none; }
          @page { margin: 12mm; }
        }
      `}</style>
      <StepBar step={4} labels={stepLabels}/>
      <div className="bg-accent"><div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 py-5 flex flex-col sm:flex-row items-start sm:items-center gap-4"><div className="w-12 h-12 rounded-full bg-white/20 flex items-center justify-center shrink-0"><CircleCheckBig className="w-7 h-7 text-white"/></div><div className="flex-1"><h1 className="text-xl font-black text-white" style={{ fontFamily:"'Poppins',sans-serif" }}>Booking Confirmed!</h1><p className="text-white/80 text-sm">Your {isTrain?"train ticket":"ticket"} has been booked. Have a safe journey!</p></div><div className="flex items-center gap-2 text-white/80 text-xs bg-white/15 px-3 py-2 rounded-xl border border-white/20"><Send className="w-3.5 h-3.5 shrink-0"/><span>Sent to {emailNotice?.ok && mail?.to ? mail.to : booking.passenger.phone}</span></div></div></div>
      <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 py-6 flex flex-col lg:flex-row gap-6">
        <div className="flex-1 min-w-0">
          <div id="navora-ticket-card" className="bg-card rounded-2xl border border-border shadow-md overflow-hidden">
            <div className="flex items-center justify-between px-6 py-5 border-b border-border" style={{ background:"linear-gradient(135deg,#12244A 0%,#0E3D26 100%)" }}><Wordmark dark/><div className="text-right"><p className="text-white/60 text-xs">Ticket No.</p><p className="text-white font-black text-lg font-mono tracking-wider">{booking.ticketId}</p></div></div>
            <div className="flex flex-col sm:flex-row">
              <div className="flex-1 p-6 space-y-5">
                <div className="flex items-center gap-4"><div className="text-center"><p className="text-3xl font-black text-foreground" style={{ fontFamily:"'Poppins',sans-serif" }}>{fromCode}</p><p className="text-xs text-muted-foreground">{fromName}</p><p className="text-sm font-black">{dep}</p></div><div className="flex-1 flex flex-col items-center gap-1">{isTrain?<TrainIcon className="w-5 h-5 text-foreground"/>:isLaunch?<FerryIcon className="w-5 h-5 text-foreground"/>:<BusIcon className="w-5 h-5 text-foreground"/>}<div className="flex items-center gap-1 w-full"><div className="flex-1 h-px bg-border"/><Check className="w-3.5 h-3.5 text-muted-foreground shrink-0"/><div className="flex-1 h-px bg-border"/></div><p className="text-xs text-muted-foreground">{dur}</p></div><div className="text-center"><p className="text-3xl font-black text-foreground" style={{ fontFamily:"'Poppins',sans-serif" }}>{toCode}</p><p className="text-xs text-muted-foreground">{toName}</p><p className="text-sm font-black">{arr}</p></div></div>
                <div className="grid grid-cols-2 gap-3 pt-4 border-t border-dashed border-border"><div><p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Passenger</p><p className="text-sm font-bold mt-0.5">{booking.passenger.name||"—"}</p></div>{detailRows.map(([k,v])=><div key={k}><p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{k}</p><p className="text-sm font-bold mt-0.5 truncate">{v}</p></div>)}</div>
              </div>
              <div className="sm:w-44 shrink-0 relative"><div className="hidden sm:block absolute left-0 top-0 bottom-0 border-l-2 border-dashed border-border"/><div className="hidden sm:flex flex-col items-center absolute -left-3 top-0 bottom-0 justify-between py-6">{Array.from({length:8}).map((_,i)=><div key={i} className="w-6 h-6 rounded-full bg-background border border-border"/>)}</div><div className="p-6 flex flex-col items-center gap-4 h-full justify-center">
                <div className="group relative cursor-zoom-in w-32 h-32">
                  <QRCode value={booking.ticketId}/>
                  <div className="absolute inset-0 flex items-end justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-150 pb-1 pointer-events-none">
                    <span className="bg-primary/80 text-white text-[9px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap">Tap to enlarge</span>
                  </div>
                </div>
                <div className="text-center"><p className="text-[10px] text-muted-foreground">Total Paid</p><p className="text-xl font-black text-foreground" style={{ fontFamily:"'Poppins',sans-serif" }}>৳{total}</p></div>
              </div></div>
            </div>
            <div className="px-6 py-4 bg-emerald-50 dark:bg-emerald-500/10 border-t border-emerald-200 dark:border-emerald-500/30 flex items-center gap-3"><TicketCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"/><p className="text-xs text-emerald-800 dark:text-emerald-300">Show QR code or ticket number at boarding. Arrive at least <strong>{isTrain?"30":"20"} minutes</strong> before departure.</p></div>
          </div>
          <div className="mt-4 flex flex-col sm:flex-row gap-3">
            {/* Download PDF */}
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
            {/* Print Ticket */}
            <button onClick={handlePrint} className="group flex-1 h-11 rounded-xl border bg-card text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
              style={{ borderColor:"#e5e7eb", transition:"transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease, background 0.15s ease" }}
              onMouseEnter={e=>{ const b=e.currentTarget; b.style.transform="translateY(-1.5px)"; b.style.boxShadow="0 6px 18px rgba(18,36,74,0.10)"; b.style.borderColor="#12244A"; b.style.background="rgba(18,36,74,0.05)"; }}
              onMouseLeave={e=>{ const b=e.currentTarget; b.style.transform=""; b.style.boxShadow=""; b.style.borderColor="#e5e7eb"; b.style.background="white"; }}>
              <Printer className="w-4 h-4 text-foreground group-hover:text-accent transition-colors duration-150"/>
              <span className="text-foreground">Print Ticket</span>
            </button>
            {/* Back to Home */}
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
        <div className="lg:w-64 shrink-0 space-y-4">
          <div className="bg-card rounded-2xl border border-border shadow-sm p-4"><p className="text-xs font-black uppercase tracking-widest text-muted-foreground mb-3">Notifications</p><div className="space-y-2.5">{[{icon:<Phone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400"/>,bg:"bg-emerald-50 dark:bg-emerald-500/10",title:"SMS Confirmation",sub:booking.passenger.phone||"+880 1XX",ok:true},
                ...(emailNotice ? [{icon:<Mail className={`w-3.5 h-3.5 ${emailNotice.ok?"text-emerald-600 dark:text-emerald-400":"text-slate-500"}`}/>,bg:emailNotice.ok?"bg-emerald-50 dark:bg-emerald-500/10":"bg-slate-100 dark:bg-slate-500/15",...emailNotice}] : [])
              ].map((n,i)=><div key={i} className="flex items-center gap-2.5"><div className={`w-7 h-7 rounded-lg ${n.bg} flex items-center justify-center`}>{n.icon}</div><div className="flex-1 min-w-0"><p className="text-xs font-bold">{n.title}</p><p className="text-[10px] text-muted-foreground truncate">{n.sub}</p></div>{n.ok && <Check className="w-4 h-4 text-accent shrink-0"/>}</div>)}</div></div>
          <div className="bg-input-background rounded-2xl border border-border p-4 space-y-2">
            <p className="text-xs font-black text-foreground">Manage Booking</p>
            <p className="text-xs text-muted-foreground">View, modify or cancel from My Trips.</p>
            <button className="w-full h-8 rounded-lg border text-xs font-bold text-foreground cursor-pointer"
              style={{ borderColor:"rgba(18,36,74,0.25)", transition:"background 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease" }}
              onMouseEnter={e=>{ const b=e.currentTarget; b.style.background="#D6DFF0"; b.style.borderColor="#12244A"; b.style.boxShadow="0 2px 8px rgba(18,36,74,0.08)"; }}
              onMouseLeave={e=>{ const b=e.currentTarget; b.style.background=""; b.style.borderColor="rgba(18,36,74,0.25)"; b.style.boxShadow=""; }}>
              View My Trips
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
