import React from "react";
import { motion } from "motion/react";
import { useMotionOK } from "@/app/motion";

/**
 * The moving-bus scene along the bottom of the auth page's brand panel,
 * replacing the static Dhaka skyline that used to sit in its corner.
 *
 * The bus itself barely moves. Everything else does: two skyline layers slide
 * past at different speeds, the road markings stream underneath, and the body
 * jitters on its suspension while the wheels turn. That is what reads as
 * travel — a bus translated across the panel would only leave, and then the
 * panel would be empty until it looped.
 *
 * Every scrolling layer is its strip rendered twice side by side and animated
 * exactly one strip-width left. At the moment the copy reaches where the
 * original started, the animation resets to x:0 onto an identical pixel, so
 * the loop has no seam.
 */

/** Skyline furthest back: Dhaka's domes, minarets and towers, from the same
 *  vocabulary as the skyline this scene replaces. */
const FAR_W = 620;
const FarSkyline = () => (
  <svg width={FAR_W} height={150} viewBox="0 0 620 150" fill="rgba(255,255,255,0.14)" className="shrink-0">
    {/* Mosque: dome, drum and a pair of minarets */}
    <ellipse cx="90" cy="86" rx="26" ry="21"/>
    <rect x="81" y="86" width="18" height="64"/>
    <rect x="64" y="86" width="52" height="64"/>
    <rect x="56" y="62" width="6" height="88"/>
    <ellipse cx="59" cy="60" rx="5" ry="7"/>
    <rect x="118" y="62" width="6" height="88"/>
    <ellipse cx="121" cy="60" rx="5" ry="7"/>
    {/* Office towers */}
    <rect x="170" y="70" width="26" height="80"/>
    <rect x="202" y="46" width="20" height="104"/>
    <rect x="228" y="82" width="32" height="68"/>
    <rect x="300" y="58" width="22" height="92"/>
    <rect x="328" y="90" width="28" height="60"/>
    <rect x="392" y="66" width="24" height="84"/>
    <rect x="422" y="100" width="20" height="50"/>
    <rect x="486" y="54" width="18" height="96"/>
    <rect x="510" y="88" width="30" height="62"/>
    <rect x="560" y="74" width="24" height="76"/>
    {/* Lit windows — a few, so the towers read as inhabited rather than as blocks */}
    <g fill="rgba(39,201,111,0.55)">
      <rect x="207" y="56" width="4" height="6"/><rect x="214" y="70" width="4" height="6"/>
      <rect x="207" y="84" width="4" height="6"/><rect x="305" y="68" width="4" height="6"/>
      <rect x="312" y="86" width="4" height="6"/><rect x="397" y="78" width="4" height="6"/>
      <rect x="405" y="96" width="4" height="6"/><rect x="491" y="66" width="4" height="6"/>
      <rect x="491" y="88" width="4" height="6"/><rect x="565" y="90" width="4" height="6"/>
    </g>
  </svg>
);

/** Nearer layer: the river bridge and roadside trees, moving faster than the
 *  towers behind them so the two read as different distances. */
const NEAR_W = 520;
const NearScenery = () => (
  <svg width={NEAR_W} height={110} viewBox="0 0 520 110" fill="rgba(255,255,255,0.2)" className="shrink-0">
    {/* Bridge */}
    <path d="M12 96 Q44 54 76 96 Q108 54 140 96 Q172 54 204 96" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="5"/>
    <rect x="8" y="94" width="200" height="5"/>
    <rect x="73" y="94" width="6" height="16"/>
    <rect x="137" y="94" width="6" height="16"/>
    {/* Trees */}
    <g>
      <rect x="268" y="74" width="5" height="26"/><ellipse cx="270" cy="70" rx="18" ry="20"/>
      <rect x="326" y="80" width="4" height="20"/><ellipse cx="328" cy="76" rx="14" ry="16"/>
      <rect x="454" y="76" width="5" height="24"/><ellipse cx="456" cy="72" rx="16" ry="18"/>
    </g>
    {/* Street lamps */}
    <g fill="rgba(255,255,255,0.22)">
      <rect x="380" y="50" width="3" height="50"/><rect x="380" y="50" width="16" height="3"/>
      <circle cx="396" cy="54" r="3" fill="rgba(39,201,111,0.5)"/>
    </g>
  </svg>
);

/** The bus, drawn facing right in its own 220×96 box so the wheels can be
 *  rotated about their own centres. */
const Bus = ({ animate }: { animate: boolean }) => {
  const wheelSpin = animate
    ? { animate: { rotate: 360 }, transition: { duration: 0.9, repeat: Infinity, ease: "linear" as const } }
    : {};
  /* The tyre is lifted well off the panel's own navy so the wheel reads as a
     wheel rather than as a hole, and the hub is bright enough that its spokes
     are legible at this size — without visible spokes the rotation is
     invisible and the bus looks like it is gliding. */
  const Wheel = ({ cx }: { cx: number }) => (
    <g>
      <circle cx={cx} cy="76" r="13" fill="#24344F"/>
      <circle cx={cx} cy="76" r="13" fill="none" stroke="#46587A" strokeWidth="1.5"/>
      <motion.g style={{ originX: `${cx}px`, originY: "76px" }} {...wheelSpin}>
        <circle cx={cx} cy="76" r="7" fill="#E8EEF8"/>
        <rect x={cx - 1} y="68.5" width="2" height="15" fill="#7C8FB0"/>
        <rect x={cx - 7.5} y="75" width="15" height="2" fill="#7C8FB0"/>
      </motion.g>
      <circle cx={cx} cy="76" r="2" fill="#46587A"/>
    </g>
  );
  return (
    <svg width="220" height="96" viewBox="0 0 220 96" fill="none">
      {/* Body */}
      <rect x="14" y="16" width="182" height="52" rx="11" fill="#F4F7FC"/>
      {/* Brand stripe and skirt */}
      <rect x="14" y="52" width="182" height="8" fill="#27C96F"/>
      <rect x="14" y="60" width="182" height="8" rx="4" fill="#12244A"/>
      {/* Windows */}
      <g fill="#12244A">
        <rect x="26" y="24" width="30" height="20" rx="4"/>
        <rect x="62" y="24" width="30" height="20" rx="4"/>
        <rect x="98" y="24" width="30" height="20" rx="4"/>
        <rect x="134" y="24" width="24" height="20" rx="4"/>
      </g>
      {/* Windscreen */}
      <path d="M166 24 h18 a8 8 0 0 1 8 8 v12 h-26 z" fill="#1E3A6B"/>
      {/* Destination blind above the windows */}
      <rect x="150" y="19" width="34" height="4" rx="2" fill="#27C96F"/>
      {/* Door seam */}
      <rect x="128" y="44" width="2" height="16" fill="#C9D6EA"/>
      {/* Headlight and tail light. The headlight gets a soft bloom instead of
          the hard beam wedge that used to sit here — at this scale the wedge
          read as a stray shape snagged on the bumper, not as light. */}
      <circle cx="191" cy="63" r="8" fill="rgba(255,236,168,0.16)"/>
      <circle cx="191" cy="63" r="3.4" fill="#FFECA8"/>
      <circle cx="19" cy="63" r="2.6" fill="#FF7A7A"/>
      <Wheel cx={56}/>
      <Wheel cx={158}/>
    </svg>
  );
};

export const AuthBusScene = () => {
  const ok = useMotionOK();

  /* One strip-width of travel per cycle, linear, forever. Linear matters:
     any easing would make the world visibly slow down and speed up at the
     loop point, which is exactly where the seam must be invisible. */
  const scroll = (width: number, duration: number) =>
    ok ? { animate: { x: [0, -width] }, transition: { duration, repeat: Infinity, ease: "linear" as const } } : {};

  /* The scene is tall enough to hold a skyline, which means its upper reaches
     sit behind the panel's trust copy. Rather than shrink the buildings into
     stumps, the whole thing fades out towards its top, so the towers dissolve
     before they ever reach the text. The bus and road live in the bottom
     third, below the fade, and stay at full strength. */
  const fade = "linear-gradient(to top, #000 0%, #000 42%, rgba(0,0,0,0.35) 72%, transparent 100%)";

  return (
    <div className="absolute inset-x-0 bottom-0 h-[250px] pointer-events-none select-none overflow-hidden"
      style={{ maskImage: fade, WebkitMaskImage: fade }}
      aria-hidden="true">
      {/* Horizon glow, so the skyline sits in air rather than on a flat panel */}
      <div className="absolute inset-x-0 bottom-[86px] h-36"
        style={{ background: "radial-gradient(120% 100% at 50% 100%, rgba(39,201,111,0.14) 0%, transparent 70%)" }}/>

      {/* Far skyline */}
      <motion.div className="absolute bottom-[86px] left-0 flex" style={{ opacity: 0.55 }} {...scroll(FAR_W, 46)}>
        <FarSkyline/><FarSkyline/><FarSkyline/>
      </motion.div>

      {/* Nearer bridge and trees */}
      <motion.div className="absolute bottom-[82px] left-0 flex" style={{ opacity: 0.75 }} {...scroll(NEAR_W, 24)}>
        <NearScenery/><NearScenery/><NearScenery/>
      </motion.div>

      {/* Road. Its far kerb sits above the top of the wheels — at a shallower
          height the horizon line cut straight through them and the bus looked
          sunk into the tarmac rather than driving on it. */}
      <div className="absolute inset-x-0 bottom-0 h-[86px]"
        style={{ background: "linear-gradient(180deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0.045) 45%, transparent 100%)" }}/>
      <div className="absolute inset-x-0 bottom-[85px] h-px" style={{ background: "rgba(255,255,255,0.26)" }}/>

      {/* The bus, sitting on the road with its wheels clear of the panel edge.
          It holds its place and jitters on its springs while the world slides
          past behind it. */}
      <motion.div className="absolute left-[9%] bottom-[22px]"
        animate={ok ? { y: [0, -1.5, 0, -1, 0] } : undefined}
        transition={ok ? { duration: 0.55, repeat: Infinity, ease: "easeInOut" } : undefined}>
        <Bus animate={ok}/>
      </motion.div>

      {/* Lane markings, in the nearer lane below the bus so the road reads as
          having depth. The dash pattern repeats every 56px, so travelling
          exactly 56px lands the next dash where the last one was. */}
      <div className="absolute inset-x-0 bottom-[12px] h-[3px] overflow-hidden">
        <motion.div className="h-full w-[200%]"
          style={{ background: "repeating-linear-gradient(to right, rgba(255,255,255,0.32) 0 28px, transparent 28px 56px)" }}
          {...(ok ? { animate: { x: [0, -56] }, transition: { duration: 0.75, repeat: Infinity, ease: "linear" as const } } : {})}/>
      </div>
    </div>
  );
};
