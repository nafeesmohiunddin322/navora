import React, { useEffect, useRef } from "react";
import { motion, type Variants } from "motion/react";
import Lenis from "lenis";

/**
 * Buttery inertia scrolling for the homepage, in the style of the
 * GSAP+Lenis marketing sites this was modeled on. Scoped to whichever page
 * mounts it (HomePage only) rather than wired in at the app root — the
 * booking flow, admin panel and dashboards all lean on native, predictable
 * scroll for tables/forms, where inertia scrolling fights the user rather
 * than helping.
 */
export const useSmoothScroll = () => {
  useEffect(() => {
    const lenis = new Lenis({ duration: 1.1, smoothWheel: true });
    let rafId: number;
    const raf = (time: number) => { lenis.raf(time); rafId = requestAnimationFrame(raf); };
    rafId = requestAnimationFrame(raf);
    return () => { cancelAnimationFrame(rafId); lenis.destroy(); };
  }, []);
};

/**
 * A heading that reveals word-by-word as it scrolls into view — the
 * Farm-Minerals-style effect, built by hand instead of with GSAP's paid
 * SplitText: each word sits in its own overflow-hidden span so it can slide
 * up from underneath its own mask, staggered by index.
 */
const wordContainer: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06 } },
};
const wordItem: Variants = {
  hidden: { y: "100%", opacity: 0 },
  show: { y: "0%", opacity: 1, transition: { duration: 0.6, ease: [0.21, 0.86, 0.34, 1] } },
};

export const RevealWords = ({
  text, as: Tag = "h2", className, style,
}: { text: string; as?: "h1" | "h2" | "h3" | "p"; className?: string; style?: React.CSSProperties }) => {
  const words = text.split(" ");
  return (
    <Tag className={className} style={{ ...style, display: "block" }}>
      <motion.span
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, margin: "0px 0px -10% 0px" }}
        variants={wordContainer}
        style={{ display: "inline" }}
      >
        {words.map((w, i) => (
          <span key={i} style={{ display: "inline-block", overflow: "hidden", verticalAlign: "top" }}>
            <motion.span variants={wordItem} style={{ display: "inline-block" }}>
              {w}{i < words.length - 1 ? " " : ""}
            </motion.span>
          </span>
        ))}
      </motion.span>
    </Tag>
  );
};

/** Fades + rises a grid of children into place, staggered, as the group
 *  scrolls into view once — used for route/offer/feature card grids. */
const staggerContainer: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.08 } },
};
const staggerItem: Variants = {
  hidden: { opacity: 0, y: 24 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.21, 0.86, 0.34, 1] } },
};

export const RevealStagger = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <motion.div
    className={className}
    initial="hidden"
    whileInView="show"
    viewport={{ once: true, margin: "0px 0px -10% 0px" }}
    variants={staggerContainer}
  >
    {children}
  </motion.div>
);

export const RevealItem = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <motion.div className={className} variants={staggerItem}>
    {children}
  </motion.div>
);
