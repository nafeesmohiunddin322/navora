import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Tag, Check, Copy, Sparkles, ArrowLeft, ArrowRight } from "lucide-react";
import { api, uploadSrc, type PublicTodaysOffer } from "@/app/api";
import { useLang, fmt } from "@/app/i18n";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/app/components/ui/dialog";
import {
  Carousel, CarouselContent, CarouselItem, type CarouselApi,
} from "@/app/components/ui/carousel";

/**
 * The "Today's Offer" announcements staff write in the admin panel.
 *
 * App.tsx fetches them once and provides them here, and mounts the dialog a
 * single time, so the homepage can pop it up on arrival and every navbar can
 * re-open it without either of them owning the data or the open/closed state.
 *
 * Purely informational: the popup shows a picture, a headline, some words and
 * maybe a code to note down. The only thing to click is the close icon.
 */

interface TodaysOfferValue {
  offers: PublicTodaysOffer[];
  isOpen: boolean;
  openOffer: () => void;
  closeOffer: () => void;
}

const TodaysOfferContext = createContext<TodaysOfferValue>({
  offers: [], isOpen: false, openOffer: () => {}, closeOffer: () => {},
});

export const useTodaysOffer = () => useContext(TodaysOfferContext);

/* ── "Have we already shown this?" ───────────────────────────────────────────
   Per browser session, not per device: closing the tab and coming back should
   surface the day's announcements again, while a reload or a wander through
   the booking flow should not.

   The stored value fingerprints the whole live set rather than a single id, so
   staff switching an announcement on or off brings the popup back even to
   someone who already dismissed it in this session — otherwise the first
   version of the day would suppress every later edit. Storage can be
   unavailable (private windows, blocked site data), so every access is
   guarded, and an unreadable store simply means the popup shows. */

const STORAGE_KEY = "navora_todays_offer_seen";

const fingerprint = (offers: PublicTodaysOffer[]) => offers.map((o) => o.id).join(",");

export const hasSeenTodaysOffer = (offers: PublicTodaysOffer[]): boolean => {
  try {
    return sessionStorage.getItem(STORAGE_KEY) === fingerprint(offers);
  } catch {
    return false;
  }
};

export const markTodaysOfferSeen = (offers: PublicTodaysOffer[]) => {
  try { sessionStorage.setItem(STORAGE_KEY, fingerprint(offers)); } catch { /* unavailable — fine */ }
};

/* ── Provider ─────────────────────────────────────────────────────────────── */

export const TodaysOfferProvider = ({ children }: { children: React.ReactNode }) => {
  const [offers, setOffers] = useState<PublicTodaysOffer[]>([]);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api.todaysOffer()
      .then(({ offers }) => { if (!cancelled) setOffers(offers); })
      // An announcement is decoration. If this endpoint is down the home page
      // must still load, so the failure is swallowed rather than surfaced.
      .catch(() => {/* nothing to announce */});
    return () => { cancelled = true; };
  }, []);

  const openOffer  = useCallback(() => setIsOpen(true), []);
  const closeOffer = useCallback(() => setIsOpen(false), []);

  const value = useMemo(
    () => ({ offers, isOpen, openOffer, closeOffer }),
    [offers, isOpen, openOffer, closeOffer]
  );

  return <TodaysOfferContext.Provider value={value}>{children}</TodaysOfferContext.Provider>;
};

/* ── One announcement ─────────────────────────────────────────────────────── */

const CodeChip = ({ code }: { code: string }) => {
  const { t } = useLang();
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // Clipboard access can be refused (older browsers, some privacy
      // settings). Selecting the code still lets the reader copy it by hand.
      const sel = window.getSelection();
      const node = ref.current?.querySelector("[data-code]");
      if (sel && node) {
        const r = document.createRange();
        r.selectNodeContents(node);
        sel.removeAllRanges();
        sel.addRange(r);
      }
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div ref={ref} className="flex items-center gap-3 rounded-xl border border-accent/30 bg-accent/5 px-4 py-3">
      <Tag className="w-4 h-4 text-accent shrink-0"/>
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{t.todaysOfferCode}</p>
        <p data-code className="text-sm font-black tracking-wider text-foreground truncate">{code}</p>
      </div>
      <button type="button" onClick={copy}
        className="shrink-0 flex items-center gap-1.5 h-8 px-3 rounded-lg border border-border text-xs font-bold text-foreground hover:bg-muted transition-colors">
        {copied ? <><Check className="w-3.5 h-3.5 text-accent"/>{t.todaysOfferCopied}</>
                : <><Copy className="w-3.5 h-3.5"/>{t.todaysOfferCopy}</>}
      </button>
    </div>
  );
};

const Slide = ({ offer }: { offer: PublicTodaysOffer }) => {
  const { t } = useLang();
  const img = uploadSrc(offer.imageUrl);

  return (
    <div className="flex flex-col">
      {/* Every slide gets a banner of the same shape, picture or not: the
          carousel sizes all slides to the tallest, so a bannerless one would
          otherwise sit in a column of empty space next to its neighbours. */}
      <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl bg-muted">
        {img ? (
          <img src={img} alt="" className="w-full h-full object-cover"/>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-white"
            style={{ background:"linear-gradient(135deg,#12244A 0%,#0E3D26 100%)" }}>
            <Sparkles className="w-7 h-7 opacity-90"/>
            <p className="text-[10px] font-black uppercase tracking-widest opacity-80">{t.todaysOfferEyebrow}</p>
          </div>
        )}
      </div>

      <DialogHeader className="mt-4">
        <DialogTitle className="text-xl leading-snug text-foreground" style={{ fontFamily:"'Poppins',sans-serif" }}>
          {offer.title}
        </DialogTitle>
        {offer.subtitle && (
          <DialogDescription className="text-sm leading-relaxed text-muted-foreground">
            {offer.subtitle}
          </DialogDescription>
        )}
      </DialogHeader>

      {offer.code && <div className="mt-4"><CodeChip code={offer.code}/></div>}
    </div>
  );
};

/* ── The popup ────────────────────────────────────────────────────────────── */

export const TodaysOfferDialog = () => {
  const { t, num } = useLang();
  const { offers, isOpen, closeOffer } = useTodaysOffer();
  const [api_, setApi] = useState<CarouselApi>();
  const [current, setCurrent] = useState(0);

  // Embla only reports the selected slide through its own event, so the dots
  // need this subscription to stay in step with arrow clicks and swipes.
  useEffect(() => {
    if (!api_) return;
    const sync = () => setCurrent(api_.selectedScrollSnap());
    sync();
    api_.on("select", sync);
    return () => { api_.off("select", sync); };
  }, [api_]);

  if (offers.length === 0) return null;
  const many = offers.length > 1;

  // The carousel gets min-w-0 because DialogContent is a grid, whose items
  // default to min-width:auto — without it the slides' basis-full resolves
  // against their own content and pushes the dialog out of shape.

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) closeOffer(); }}>
      <DialogContent
        className="max-w-lg p-5 sm:p-6 [&>button]:z-20 [&>button]:rounded-full [&>button]:bg-background/80 [&>button]:p-1.5 [&>button]:backdrop-blur-sm [&>button]:opacity-100"
        aria-label={t.todaysOfferEyebrow}>
        {many ? (
          <Carousel setApi={setApi} opts={{ loop: true }} className="w-full min-w-0">
            <CarouselContent>
              {offers.map((o) => (
                <CarouselItem key={o.id}><Slide offer={o}/></CarouselItem>
              ))}
            </CarouselContent>

            {/* Hand-rolled arrows rather than CarouselPrevious/Next: those are
                absolutely positioned 48px outside the carousel, which puts them
                beyond the edge of a dialog rather than inside its footer. */}
            <div className="mt-5 flex items-center justify-between gap-3">
              <button type="button" onClick={() => api_?.scrollPrev()} aria-label="Previous"
                className="shrink-0 w-8 h-8 rounded-full border border-border flex items-center justify-center text-foreground hover:bg-muted transition-colors">
                <ArrowLeft className="w-4 h-4"/>
              </button>
              <div className="flex items-center gap-1.5" role="tablist" aria-label={t.todaysOfferEyebrow}>
                {offers.map((o, i) => (
                  <button key={o.id} type="button" role="tab" aria-selected={i === current}
                    aria-label={fmt(t.todaysOfferCount, { n: num(i + 1), total: num(offers.length) })}
                    onClick={() => api_?.scrollTo(i)}
                    className={`h-2 rounded-full transition-all ${i === current ? "w-5 bg-accent" : "w-2 bg-border hover:bg-muted-foreground/40"}`}/>
                ))}
              </div>
              <button type="button" onClick={() => api_?.scrollNext()} aria-label="Next"
                className="shrink-0 w-8 h-8 rounded-full border border-border flex items-center justify-center text-foreground hover:bg-muted transition-colors">
                <ArrowRight className="w-4 h-4"/>
              </button>
            </div>
          </Carousel>
        ) : (
          <Slide offer={offers[0]}/>
        )}
      </DialogContent>
    </Dialog>
  );
};
