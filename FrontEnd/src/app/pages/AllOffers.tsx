import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence } from "motion/react";
import {
  ArrowLeft, Tag, Copy, Check, AlertCircle, Plane, Calendar, Wallet, Ticket, BadgePercent,
} from "lucide-react";
import type { HPage } from "@/app/app-types";
import { BusIcon, TrainIcon, FerryIcon } from "@/app/app-icons";
import { api, ApiError, type PublicOffer } from "@/app/api";
import { StaggerChild } from "@/app/motion";

/**
 * "All offers" — reached from View more in the homepage's Offers section.
 *
 * The homepage shows at most four offers so the section keeps its shape as
 * the admin adds more; this page lists every active one, and spells out the
 * terms the homepage cards leave off (minimum fare, payment method, cap), so a
 * traveller knows whether a code will work before reaching the payment page.
 */

type Filter = "all" | HPage;

const FILTERS: { id: Filter; label: string; icon: React.ReactNode }[] = [
  { id: "all",    label: "All",    icon: <Tag className="w-4 h-4"/> },
  { id: "bus",    label: "Bus",    icon: <BusIcon className="w-4 h-4"/> },
  { id: "train",  label: "Train",  icon: <TrainIcon className="w-4 h-4"/> },
  { id: "air",    label: "Flight", icon: <Plane className="w-4 h-4"/> },
  { id: "launch", label: "Launch", icon: <FerryIcon className="w-4 h-4"/> },
];

const MODE_LABEL: Record<HPage, string> = { bus: "Bus", train: "Train", air: "Flight", launch: "Launch" };
const PAY_LABEL = { card: "Card", bkash: "bKash", nagad: "Nagad", rocket: "Rocket" } as const;

const money = (n: number) => `৳${n.toLocaleString("en-US")}`;

/** "৳200 off", or "15% off, up to ৳150". Percentages are stored as whole numbers. */
const discountText = (o: PublicOffer) =>
  o.discountType === "flat"
    ? `${money(o.discountValue)} off`
    : `${o.discountValue}% off${o.maxDiscount ? `, up to ${money(o.maxDiscount)}` : ""}`;

/** Valid-until dates are calendar days; shown the same way the homepage shows them. */
const validText = (o: PublicOffer) =>
  o.validUntil
    ? `Valid till ${new Date(o.validUntil).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`
    : "No expiry date";

/** An offer with no mode applies to every mode, so it shows under every tab. */
const matches = (o: PublicOffer, f: Filter) => f === "all" || o.mode === null || o.mode === f;

const OfferCard = ({ offer, highlighted }: { offer: PublicOffer; highlighted: boolean }) => {
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Arriving from a homepage card: bring that offer into view once it renders.
  useEffect(() => {
    if (highlighted) ref.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlighted]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(offer.code);
    } catch {
      // Clipboard access can be refused (older browsers, some privacy
      // settings). Selecting the code still lets the traveller copy it by hand.
      const sel = window.getSelection();
      const node = ref.current?.querySelector("[data-code]");
      if (sel && node) { const r = document.createRange(); r.selectNodeContents(node); sel.removeAllRanges(); sel.addRange(r); }
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const ModeIcon = offer.mode === "train" ? TrainIcon : offer.mode === "air" ? Plane : offer.mode === "launch" ? FerryIcon : BusIcon;
  const terms: [React.ReactNode, string][] = [
    [<Ticket className="w-3.5 h-3.5"/>, offer.mode ? `${MODE_LABEL[offer.mode]} tickets only` : "Bus, train, flight & launch"],
    [<Wallet className="w-3.5 h-3.5"/>, offer.paymentMethod ? `Pay with ${PAY_LABEL[offer.paymentMethod]} only` : "Any payment method"],
    [<BadgePercent className="w-3.5 h-3.5"/>, offer.minAmount > 0 ? `Minimum fare ${money(offer.minAmount)}` : "No minimum fare"],
    [<Calendar className="w-3.5 h-3.5"/>, validText(offer)],
  ];

  return (
    <div ref={ref} id={`offer-${offer.code}`}
      className={`bg-card rounded-2xl border p-5 shadow-sm h-full flex flex-col transition-shadow ${
        highlighted ? "border-accent ring-4 ring-accent/15 shadow-md" : "border-border hover:shadow-md"}`}>
      <div className="flex items-start gap-3 mb-3">
        <div className="w-10 h-10 rounded-xl bg-input-background text-foreground flex items-center justify-center shrink-0">
          <ModeIcon className="w-5 h-5"/>
        </div>
        <div className="min-w-0 flex-1">
          <span className="text-[10px] font-black uppercase tracking-widest text-accent">{offer.badgeLabel}</span>
          <p className="font-black text-foreground leading-snug" style={{ fontFamily:"'Poppins',sans-serif" }}>{offer.title}</p>
        </div>
      </div>

      <p className="text-2xl font-black text-foreground mb-3" style={{ fontFamily:"'Poppins',sans-serif" }}>{discountText(offer)}</p>

      <ul className="space-y-1.5 mb-5">
        {terms.map(([icon, text]) => (
          <li key={text} className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="shrink-0 text-foreground/60">{icon}</span>{text}
          </li>
        ))}
      </ul>

      {/* The code and its copy button sit together, so the thing to copy and
          the way to copy it can't be mistaken for each other. */}
      <div className="mt-auto flex items-center gap-2 rounded-xl border border-dashed border-foreground/25 bg-background p-1.5 pl-3">
        <Tag className="w-3.5 h-3.5 text-accent shrink-0"/>
        <span data-code className="font-mono font-black text-sm tracking-wider text-foreground flex-1 select-all">{offer.code}</span>
        <button type="button" onClick={copy}
          className={`h-8 px-3 rounded-lg text-xs font-black flex items-center gap-1.5 transition-colors ${
            copied ? "bg-accent text-white" : "bg-primary text-white hover:bg-primary-hover"}`}>
          {copied ? <><Check className="w-3.5 h-3.5"/>Copied</> : <><Copy className="w-3.5 h-3.5"/>Copy</>}
        </button>
      </div>
    </div>
  );
};

export const AllOffersPage = ({
  initialMode, highlightCode, onBack,
}: {
  initialMode?: HPage;
  highlightCode?: string;
  onBack: () => void;
}) => {
  const [offers, setOffers] = useState<PublicOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>(initialMode ?? "all");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError("");
    api.offers()
      .then(({ offers }) => { if (!cancelled) setOffers(offers); })
      .catch(err => { if (!cancelled) setError(err instanceof ApiError ? err.message : "Couldn't load offers."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [attempt]);

  const shown = offers.filter(o => matches(o, filter));
  const countFor = (f: Filter) => offers.filter(o => matches(o, f)).length;

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border bg-card">
        <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 py-4">
          <button onClick={onBack} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-3">
            <ArrowLeft className="w-4 h-4"/>Back to Home
          </button>
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <h1 className="text-xl font-black text-foreground" style={{ fontFamily:"'Poppins',sans-serif" }}>All Offers</h1>
              <p className="text-xs text-muted-foreground mt-0.5">Copy a code and enter it on the payment page.</p>
            </div>
            <div className="flex gap-1.5 flex-wrap">
              {FILTERS.map(f => {
                const on = f.id === filter;
                const n = countFor(f.id);
                return (
                  <button key={f.id} onClick={() => setFilter(f.id)}
                    className={`h-9 px-3.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-colors border ${
                      on ? "bg-primary text-white border-foreground" : "bg-card text-muted-foreground border-border hover:border-foreground/40"}`}>
                    {f.icon}{f.label}
                    {!loading && <span className={`text-[10px] ${on ? "text-white/70" : "text-muted-foreground/70"}`}>{n}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 py-6">
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {[0,1,2,3].map(i => (
              <div key={i} className="bg-card rounded-2xl border border-border p-5 shadow-sm animate-pulse h-64">
                <div className="h-10 w-10 bg-muted rounded-xl mb-3"/>
                <div className="h-4 w-40 bg-muted rounded mb-3"/>
                <div className="h-6 w-24 bg-muted rounded mb-4"/>
                <div className="space-y-2"><div className="h-3 w-32 bg-muted rounded"/><div className="h-3 w-28 bg-muted rounded"/></div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="bg-card rounded-2xl border border-rose-200 dark:border-rose-500/30 p-10 text-center shadow-sm">
            <AlertCircle className="w-8 h-8 text-rose-400 mx-auto mb-3"/>
            <p className="text-sm font-bold text-foreground mb-1">{error}</p>
            <p className="text-xs text-muted-foreground mb-5">Please check your connection and try again.</p>
            <button onClick={() => setAttempt(a => a + 1)} className="h-10 px-6 rounded-xl bg-primary text-white text-sm font-black">Try again</button>
          </div>
        ) : shown.length === 0 ? (
          <div className="bg-card rounded-2xl border border-border p-12 text-center shadow-sm">
            <Tag className="w-10 h-10 text-muted-foreground/30 mx-auto mb-4"/>
            <h3 className="text-lg font-black text-foreground mb-2">No offers here right now</h3>
            <p className="text-sm text-muted-foreground mb-5">
              {filter === "all" ? "Check back soon — new offers are added regularly." : `There are no ${FILTERS.find(f => f.id === filter)!.label.toLowerCase()} offers at the moment.`}
            </p>
            {filter !== "all" && (
              <button onClick={() => setFilter("all")} className="h-10 px-6 rounded-xl bg-primary text-white text-sm font-black">See all offers</button>
            )}
          </div>
        ) : (
          <>
            <p className="text-xs text-muted-foreground mb-3">
              <span className="font-black text-foreground">{shown.length}</span> offer{shown.length !== 1 ? "s" : ""}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              <AnimatePresence initial={false}>
                {shown.map((o, i) => (
                  <StaggerChild key={o.id} index={i} className="h-full">
                    <OfferCard offer={o} highlighted={o.code === highlightCode}/>
                  </StaggerChild>
                ))}
              </AnimatePresence>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default AllOffersPage;
