import React from "react";
import type { SeatStatus } from "@/app/app-types";

/**
 * A photoreal, top-down seat map: an empty vehicle render (the "shell") with
 * one seat render per seat laid over its floor. Shared by the coach and the
 * aircraft cabins.
 *
 * Geometry is given in the shell image's own pixels and converted to
 * percentages, so the map scales with its box. The vehicle faces right: rows
 * run from the front (right) toward the rear, columns before the aisle sit in
 * the top lane and the rest in the bottom lane. On phones the vehicle is
 * turned upright (front at the top) so seats stay large enough to tap.
 */
export interface SeatMapShell {
  src: string;
  width: number;
  height: number;
  /** y-range of the seat lane above the aisle, and of the one below it. */
  top: readonly [number, number];
  bottom: readonly [number, number];
  /** Floor spans the rows are spread over, front → rear. A cabin with an
   *  exit-row gap uses two blocks; the last block takes the remaining rows. */
  blocks: readonly { front: number; rear: number; rows?: number }[];
  /** Seat body length : width in the seat renders. */
  seatRatio: number;
  sprites: Record<SeatStatus, string>;
  /** Where the seat-number badge sits along a seat render (over the cushion). */
  badgeX?: string;
  /** Width of the upright map (on phones in "auto", always in "upright"). */
  mobileWidth?: string;
  /** "auto" (default): sideways, turned upright on phones.
   *  "horizontal": always sideways as in the render; scrolls sideways when narrow.
   *  "upright": always turned upright (front at the top). */
  orientation?: "auto" | "horizontal" | "upright";
  /** Width (px) below which a sideways map scrolls instead of shrinking. */
  minWidth?: number;
}

export interface MapSeat { id: string; label: string; status: SeatStatus }

const SPRITE_PAD = 1.24;   // every seat render carries a 12% margin each side for shadow/glow
const pct = (v: number, of: number) => `${(v / of) * 100}%`;

export const PhotoSeatMap = <S extends MapSeat>({ shell, rows, cols, aisleAfter, atLimit, onToggle, describe }: {
  shell: SeatMapShell;
  /** Seats grouped by row (front row first), each row ordered by column. */
  rows: S[][];
  /** Columns per full row. Defaults to each row's own length; pass it when the
   *  last row can be partly filled, so its seats keep their full-row size. */
  cols?: number;
  /** How many columns sit before the aisle. */
  aisleAfter: number;
  /** True once the passenger count is reached — remaining free seats dim. */
  atLimit: boolean;
  onToggle: (id: string) => void;
  /** Extra words for a seat's accessible label, e.g. "window". */
  describe?: (seat: S) => string | undefined;
}) => {
  const { width: W, height: H } = shell;
  const mode = shell.orientation ?? "auto";

  // Give every row an x-centre from its block; size seats by the tightest
  // pitch so they all come out the same size.
  const centres: number[] = [];
  let minPitch = Infinity;
  let remaining = rows.length;
  shell.blocks.forEach((b, bi) => {
    const n = bi === shell.blocks.length - 1 ? remaining : Math.min(b.rows ?? remaining, remaining);
    if (n <= 0) return;
    const pitch = (b.front - b.rear) / n;
    minPitch = Math.min(minPitch, pitch);
    for (let i = 0; i < n; i++) centres.push(b.front - pitch * (i + 0.5));
    remaining -= n;
  });

  const vars = {
    "--ar": `${W} / ${H}`,
    "--ar-m": `${H} / ${W}`,
    "--mw": shell.mobileWidth ?? "100%",
    "--rw": `${(W / H) * 100}%`,
    "--rh": `${(H / W) * 100}%`,
    "--minw": shell.minWidth ? `${shell.minWidth}px` : "0px",
  } as React.CSSProperties;

  return (
    <div className={mode === "upright" ? "" : mode === "horizontal" ? "overflow-x-auto" : "sm:overflow-x-auto"}>
      <div style={vars}
        className={
          mode === "upright"    ? "relative mx-auto w-[var(--mw)] aspect-[var(--ar-m)]"
          : mode === "horizontal" ? "relative w-full aspect-[var(--ar)] min-w-[var(--minw)]"
          : "relative w-full aspect-[var(--ar)] sm:min-w-[var(--minw)] max-sm:w-[var(--mw)] max-sm:mx-auto max-sm:aspect-[var(--ar-m)]"}>
        <div className={
          mode === "upright"    ? "absolute left-1/2 top-1/2 w-[var(--rw)] h-[var(--rh)] -translate-x-1/2 -translate-y-1/2 -rotate-90"
          : mode === "horizontal" ? "absolute inset-0"
          : "absolute sm:inset-0 max-sm:left-1/2 max-sm:top-1/2 max-sm:w-[var(--rw)] max-sm:h-[var(--rh)] max-sm:-translate-x-1/2 max-sm:-translate-y-1/2 max-sm:-rotate-90"}>
          <img src={shell.src} alt="" draggable={false} className="absolute inset-0 w-full h-full select-none pointer-events-none"/>
          {rows.map((row, ri) => row.map((seat, ci) => {
            const cx = centres[ri];
            if (cx === undefined) return null;
            const upper = ci < aisleAfter;
            const lane  = upper ? shell.top : shell.bottom;
            const n     = upper ? aisleAfter : (cols ?? row.length) - aisleAfter;
            const laneW = (lane[1] - lane[0]) / Math.max(n, 1);
            const w     = Math.min(laneW * 0.92, (minPitch * 0.8) / shell.seatRatio);
            const len   = w * shell.seatRatio;
            const cy    = lane[0] + laneW * ((upper ? ci : ci - aisleAfter) + 0.5);
            const boxW  = len * SPRITE_PAD, boxH = w * SPRITE_PAD;
            const blocked = seat.status === "available" && atLimit;
            const extra = describe?.(seat);
            return (
              <button key={seat.id} type="button"
                disabled={seat.status === "reserved"}
                aria-disabled={blocked || undefined}
                aria-pressed={seat.status === "selected"}
                aria-label={`Seat ${seat.label}${extra ? `, ${extra}` : ""}, ${seat.status === "reserved" ? "taken" : seat.status}`}
                title={`Seat ${seat.label}${extra ? ` · ${extra}` : ""}`}
                onClick={() => onToggle(seat.id)}
                className={`group absolute rounded-lg outline-none transition-[transform,filter,opacity] duration-200 focus-visible:drop-shadow-[0_0_6px_rgba(39,201,111,1)] ${
                  seat.status === "reserved" ? "cursor-not-allowed"
                  : blocked ? "opacity-55 cursor-not-allowed"
                  : "cursor-pointer hover:scale-[1.07] hover:drop-shadow-[0_0_8px_rgba(39,201,111,0.85)]"
                }`}
                style={{ left: pct(cx - boxW / 2, W), top: pct(cy - boxH / 2, H), width: pct(boxW, W), height: pct(boxH, H) }}>
                <img src={shell.sprites[seat.status]} alt="" draggable={false} className="w-full h-full object-contain select-none pointer-events-none"/>
                {seat.status !== "reserved" && (
                  <span style={{ left: shell.badgeX ?? "63%" }}
                    className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 ${mode === "upright" ? "rotate-90" : mode === "horizontal" ? "" : "max-sm:rotate-90"} rounded-[4px] px-[0.35em] py-[0.1em] font-semibold leading-none whitespace-nowrap text-[clamp(6px,0.72vw,11px)] shadow-sm ${
                      seat.status === "selected" ? "bg-accent text-white" : "bg-white/90 text-foreground"
                    }`}>
                    {seat.label}
                  </span>
                )}
              </button>
            );
          }))}
        </div>
      </div>
    </div>
  );
};
