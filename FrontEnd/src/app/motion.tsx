import React, { useEffect, useState } from "react";
import {
  motion, AnimatePresence, animate, useMotionValue, useReducedMotion,
  type Variants, type Transition,
} from "motion/react";

/**
 * The app's shared motion vocabulary.
 *
 * Every animated surface pulls its easing, durations and entrance variants
 * from here rather than hand-tuning them per component, so a card on the bus
 * results page and a chip in its filter panel move with the same hand. The
 * curve is the one scroll-reveal.tsx already uses on the homepage — this file
 * generalises it to the rest of the app instead of introducing a second feel.
 *
 * Everything here is gated on prefers-reduced-motion: when the traveller has
 * asked their OS for less movement, the helpers collapse to the final state
 * instantly rather than animating to it.
 */

/** The house curve — a soft overshoot-free ease-out, shared with the homepage. */
export const EASE = [0.21, 0.86, 0.34, 1] as const;

export const DUR = { xs: 0.18, sm: 0.28, md: 0.45, lg: 0.6 };

/** Springs for things the traveller is directly pushing on: cards lifting under
 *  the cursor, chips toggling, list items sliding to a new sort position. */
export const SPRING: Transition       = { type: "spring", stiffness: 420, damping: 34, mass: 0.7 };
export const SPRING_SOFT: Transition  = { type: "spring", stiffness: 260, damping: 30 };

/** How far apart consecutive list items enter, and the index past which that
 *  delay stops growing — without the cap the twentieth search result would sit
 *  blank for a full second after the first one has landed. */
export const STAGGER_STEP = 0.05;
export const STAGGER_CAP  = 7;

/** True when we're allowed to animate. Hooks rules apply — call it at the top
 *  of a component, not inside a branch. */
export const useMotionOK = () => !useReducedMotion();

/* ── Entrance primitives ────────────────────────────────────────────────── */

export const fadeUpVariants: Variants = {
  hidden: { opacity: 0, y: 24 },
  show: (i: number = 0) => ({
    opacity: 1, y: 0,
    transition: { duration: DUR.md, ease: EASE, delay: Math.min(i, STAGGER_CAP) * STAGGER_STEP },
  }),
  exit: { opacity: 0, scale: 0.97, transition: { duration: DUR.xs, ease: EASE } },
};

/** A block that fades and rises into place on mount. */
export const FadeUp = ({
  children, className, delay = 0, style,
}: { children: React.ReactNode; className?: string; delay?: number; style?: React.CSSProperties }) => {
  const ok = useMotionOK();
  if (!ok) return <div className={className} style={style}>{children}</div>;
  return (
    <motion.div
      className={className} style={style}
      initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: DUR.md, ease: EASE, delay }}
    >
      {children}
    </motion.div>
  );
};

/**
 * One row of an animated list. Enters staggered by `index`, leaves by scaling
 * out under AnimatePresence, and — crucially for the results pages — carries
 * `layout` so that re-sorting or filtering slides it to its new position
 * instead of snapping. `layout="position"` rather than plain `layout`: the
 * cards change place but not shape, and position-only layout animation leaves
 * their text undistorted while it travels.
 */
export const StaggerChild = ({
  children, index = 0, className, layout = true,
}: { children: React.ReactNode; index?: number; className?: string; layout?: boolean }) => {
  const ok = useMotionOK();
  if (!ok) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      layout={layout ? "position" : false}
      custom={index}
      variants={fadeUpVariants}
      initial="hidden" animate="show" exit="exit"
      transition={SPRING_SOFT}
    >
      {children}
    </motion.div>
  );
};

/* ── Interaction primitives ─────────────────────────────────────────────── */

/**
 * Hover/press feedback for buttons and chips. Returned as props rather than a
 * wrapper component so callers keep their own element, classes and handlers —
 * spread it onto a `motion.button`.
 */
export const usePress = (enabled = true) => {
  const ok = useMotionOK();
  if (!ok || !enabled) return {};
  return { whileHover: { scale: 1.03 }, whileTap: { scale: 0.96 }, transition: SPRING };
};

/** The lift a card gets under the cursor — a spring rise, replacing the flat
 *  CSS translate the cards used to do on hover. */
export const useCardHover = (enabled = true) => {
  const ok = useMotionOK();
  if (!ok || !enabled) return {};
  return { whileHover: { y: -4 }, transition: SPRING };
};

/* ── Numbers ───────────────────────────────────────────────────────────── */

/**
 * A number that counts to its new value instead of jumping — used for the
 * results tally and the price-filter readout, both of which change while the
 * traveller is watching them.
 */
export const AnimatedNumber = ({
  value, className, style, format,
}: { value: number; className?: string; style?: React.CSSProperties; format?: (n: number) => string }) => {
  const ok = useMotionOK();
  const mv = useMotionValue(value);
  const [shown, setShown] = useState(value);

  useEffect(() => {
    if (!ok) { setShown(value); return; }
    const unsub = mv.on("change", v => setShown(Math.round(v)));
    const controls = animate(mv, value, { duration: DUR.sm, ease: EASE });
    return () => { controls.stop(); unsub(); };
  }, [value, ok, mv]);

  return <span className={className} style={style}>{format ? format(shown) : shown}</span>;
};

/* ── Small drawn marks ─────────────────────────────────────────────────── */

/** A check mark that draws itself on, for checkboxes that toggle under the
 *  cursor. Falls back to a static tick when motion is off. */
export const DrawCheck = ({ className = "w-3 h-3 text-white" }: { className?: string }) => {
  const ok = useMotionOK();
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round">
      <motion.path
        d="M20 6 9 17l-5-5"
        initial={ok ? { pathLength: 0, opacity: 0 } : false}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: DUR.sm, ease: EASE }}
      />
    </svg>
  );
};

/**
 * One filter checkbox: the box pulses as it toggles and its tick draws on.
 *
 * Module-level on purpose. Every results page needs several of these, and the
 * obvious place to put one is inside the page next to the filter state it
 * reads — but a component declared in a render body gets a new identity on
 * every render, so React unmounts and remounts it each time any filter moves,
 * which restarts the draw and makes the exit animation never play. Declared
 * out here its identity is stable, and callers pass the state in.
 */
export const CheckRow = ({
  on, label, onToggle,
}: { on: boolean; label: string; onToggle: () => void }) => {
  const ok = useMotionOK();
  return (
    <label onClick={onToggle} className="flex items-center gap-2.5 cursor-pointer">
      <motion.div
        className={`w-4 h-4 rounded border-2 flex items-center justify-center shrink-0 ${on ? "bg-primary border-foreground" : "border-border bg-card"}`}
        animate={ok ? { scale: on ? [1, 1.18, 1] : 1 } : undefined}
        transition={{ duration: DUR.sm, ease: EASE }}>
        <AnimatePresence initial={false}>
          {on && (
            <motion.span key="tick" className="flex"
              initial={ok ? { opacity: 0 } : false} animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.1 } }}>
              <DrawCheck/>
            </motion.span>
          )}
        </AnimatePresence>
      </motion.div>
      <span className="text-sm text-foreground">{label}</span>
    </label>
  );
};
