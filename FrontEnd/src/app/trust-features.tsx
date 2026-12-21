import React from "react";
import { ShieldCheck, MapPin, RefreshCw, Clock, Check, type LucideIcon } from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/app/components/ui/dialog";

/**
 * The four cards in the homepage's "Travel with more confidence" section, and
 * the "Know more" dialog behind each.
 *
 * Only Easy Cancellation exists today, so it is the only card that describes
 * how something works. The other three are labelled "Coming soon" — the
 * section used to present them as live features, and a traveller who chose a
 * bus for "Live Bus Tracking" would find none.
 */

export interface TrustFeature {
  id: string;
  Icon: LucideIcon;
  color: string;
  title: string;
  /** The line on the homepage card. */
  body: string;
  available: boolean;
  /** One-paragraph explanation at the top of the dialog. */
  intro: string;
  /** Short points under the intro. */
  points: string[];
  /** Cancellation only: what comes back, per mode. */
  refundTable?: { mode: string; back: string; fee: string }[];
  /** Shown under the points, for things a traveller should know first. */
  note?: string;
}

export const TRUST_FEATURES: TrustFeature[] = [
  {
    id: "cancellation",
    Icon: ShieldCheck, color: "#27C96F", available: true,
    title: "Easy Cancellation",
    body: "Cancel online from My Trips and get most of your fare back",
    intro: "Plans change. You can cancel a booking yourself, online, without calling anyone — and part of your fare comes back.",
    points: [
      "Open My Trips, find the booking under Upcoming, and press Cancel.",
      "You see exactly what you'll get back before you confirm.",
      "Your refund is the ticket fare minus the cancellation fee for that kind of trip.",
      "Booking fees aren't refunded, and a promo discount is taken off before the fee is worked out.",
    ],
    refundTable: [
      { mode: "Bus",    back: "75%", fee: "25% fee" },
      { mode: "Train",  back: "70%", fee: "30% fee" },
      { mode: "Flight", back: "80%", fee: "20% fee" },
      { mode: "Launch", back: "75%", fee: "25% fee" },
    ],
    note: "Some tickets are non-refundable. That is shown on the ticket and in the cancel window before you confirm.",
  },
  {
    id: "tracking",
    Icon: MapPin, color: "#27C96F", available: false,
    title: "Live Bus Tracking",
    body: "Track your bus in real-time on the map",
    intro: "See where your bus is on a map while you travel, so you know when to head to the stop.",
    points: [
      "This isn't available yet.",
      "Your ticket shows the scheduled departure and arrival times in the meantime.",
    ],
  },
  {
    id: "flexi",
    Icon: RefreshCw, color: "#27C96F", available: false,
    title: "FlexiTicket",
    body: "Get amazing benefits on date change & cancellation",
    intro: "Move your journey to another date without cancelling and booking again.",
    points: [
      "This isn't available yet.",
      "For now, you can cancel from My Trips and book a new ticket for the date you want.",
    ],
  },
  {
    id: "assurance",
    Icon: ShieldCheck, color: "#F0B26B", available: false,
    title: "Assurance Program",
    body: "Insure your trip against cancellations and accidents",
    intro: "Optional cover you could add to a booking for cancellations and accidents.",
    points: [
      "This isn't available yet, and no cover applies to bookings today.",
      "Nothing is added to your fare unless you choose it.",
    ],
  },
];

export const TrustFeatureDialog = ({
  feature, onClose, onPrimary, primaryLabel,
}: {
  feature: TrustFeature | null;
  onClose: () => void;
  /** Cancellation's action: take the traveller to My Trips (or to sign in). */
  onPrimary?: () => void;
  primaryLabel?: string;
}) => (
  <Dialog open={feature !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent className="max-w-md">
      {feature && (
        <>
          <DialogHeader>
            <div className="flex items-center gap-3 mb-1">
              <span className="w-11 h-11 rounded-full flex items-center justify-center bg-primary/[0.06] shrink-0">
                <feature.Icon className="w-5 h-5" style={{ color: feature.available ? "#1FA65C" : "#B8863F" }}/>
              </span>
              <div>
                <DialogTitle className="text-xl text-foreground" style={{ fontFamily: "'Poppins',sans-serif" }}>{feature.title}</DialogTitle>
                {!feature.available && (
                  <span className="inline-flex items-center gap-1 mt-1.5 text-[10px] font-black uppercase tracking-widest text-[#B8863F] dark:text-[#E0B872] bg-[#F0B26B]/20 px-2 py-0.5 rounded-full">
                    <Clock className="w-3 h-3"/>Coming soon
                  </span>
                )}
              </div>
            </div>
            <DialogDescription className="text-sm leading-relaxed text-muted-foreground">{feature.intro}</DialogDescription>
          </DialogHeader>

          <ul className="space-y-2.5">
            {feature.points.map(p => (
              <li key={p} className="flex items-start gap-2.5 text-sm text-foreground">
                <Check className="w-4 h-4 mt-0.5 shrink-0" style={{ color: feature.available ? "#1FA65C" : "#9AA3B5" }}/>{p}
              </li>
            ))}
          </ul>

          {feature.refundTable && (
            <div className="rounded-xl border border-border overflow-hidden">
              <div className="grid grid-cols-[1fr_auto_auto] text-[10px] font-black uppercase tracking-widest text-muted-foreground bg-background px-4 py-2 gap-4">
                <span>Trip</span><span>You get back</span><span className="text-right">Fee</span>
              </div>
              {feature.refundTable.map(r => (
                <div key={r.mode} className="grid grid-cols-[1fr_auto_auto] px-4 py-2.5 gap-4 text-sm border-t border-border">
                  <span className="font-bold text-foreground">{r.mode}</span>
                  <span className="font-black text-accent">{r.back}</span>
                  <span className="text-muted-foreground text-right">{r.fee}</span>
                </div>
              ))}
            </div>
          )}

          {feature.note && <p className="text-xs text-muted-foreground leading-relaxed">{feature.note}</p>}

          <div className="flex gap-2 pt-1">
            {onPrimary && primaryLabel && (
              <button type="button" onClick={onPrimary}
                className="flex-1 h-11 rounded-xl bg-primary text-white text-sm font-black hover:bg-primary-hover transition-colors">
                {primaryLabel}
              </button>
            )}
            <button type="button" onClick={onClose}
              className={`h-11 rounded-xl border border-border text-sm font-bold text-foreground hover:bg-muted transition-colors ${onPrimary ? "px-6" : "flex-1"}`}>
              {onPrimary ? "Close" : "Got it"}
            </button>
          </div>
        </>
      )}
    </DialogContent>
  </Dialog>
);
