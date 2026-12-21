import React from "react";
import { IMG_NAVORA } from "@/app/app-images";

export const BusIcon = ({ className = "" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20"/>
    <path d="M7 5V3M17 5V3"/><path d="M7 19v2M17 19v2"/>
    <circle cx="7" cy="15" r="1.3" fill="currentColor" stroke="none"/>
    <circle cx="17" cy="15" r="1.3" fill="currentColor" stroke="none"/>
  </svg>
);
export const TrainIcon = ({ className = "" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="4" y="3" width="16" height="16" rx="4"/>
    <path d="M4 10h16"/><path d="M9 3v7M15 3v7"/>
    <path d="M8 19l-2 2M16 19l2 2"/>
    <circle cx="9" cy="14.5" r="1.3" fill="currentColor" stroke="none"/>
    <circle cx="15" cy="14.5" r="1.3" fill="currentColor" stroke="none"/>
  </svg>
);
export const AirIcon = ({ className = "" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 16.5L14.5 11.5L16 4.5C16 3.4 15.1 2.5 14 2.5C13.6 2.5 13.2 2.6 12.9 2.9L7.5 7.5L3 6C2.4 5.8 1.8 6.2 1.6 6.8C1.5 7 1.5 7.2 1.5 7.5L2.5 10C2.7 10.6 3.2 11 3.8 11L7.5 10.5L4.5 15L2.5 15.5V17.5L5.5 17L7 20.5H9L10 17.5L22 16.5Z"/>
  </svg>
);
export const WindowIcon = ({ className = "" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="2" y="2" width="12" height="12" rx="2"/><path d="M2 8h12M8 2v12"/></svg>
);
export const AisleIcon = ({ className = "" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M8 2v12M5 5l-3 3 3 3M11 5l3 3-3 3"/></svg>
);
export const FerryIcon = ({ className = "" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 18h20M4 18l2-7h12l2 7"/>
    <path d="M8 11V7h8v4"/>
    <path d="M12 7V4"/>
    <path d="M10 4h4"/>
    <path d="M6 21c1-1.5 2-1.5 3 0s2 1.5 3 0 2-1.5 3 0"/>
  </svg>
);

export const NavoraMark = ({ size = 36 }: { size?: number }) => (
  <img
    src={IMG_NAVORA}
    alt="Navora"
    width={size}
    height={size}
    style={{ width: size, height: size, objectFit: "contain", display: "block" }}
  />
);
export const CompassA = ({ s = 17 }: { s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 20 20" fill="none">
    <circle cx="10" cy="10" r="8.5" stroke="#1FA65C" strokeWidth="1.5"/>
    <path d="M10 3l2.8 8.2L10 12.5l-2.8-1.3L10 3z" fill="#1FA65C"/>
    <path d="M10 17l-2.8-8.2L10 7.5l2.8 1.3L10 17z" fill="#1FA65C" opacity="0.3"/>
    <circle cx="10" cy="10" r="1.5" fill="#1FA65C"/>
  </svg>
);
/** `dark` forces the white lettering used on the permanently dark surfaces
 *  (hero nav, ticket header). Left off, the lettering follows the theme, so
 *  it stays readable on a card that turns dark. */
export const Wordmark = ({ dark = false }: { dark?: boolean }) => {
  const ink = dark ? "#fff" : "var(--foreground)";
  return (
    <div className="flex items-center gap-2">
      <NavoraMark size={34}/>
      <span style={{ fontFamily:"'Poppins',sans-serif", fontSize:20, fontWeight:800, letterSpacing:"0.01em", lineHeight:1 }}>
        <span style={{ color: ink }}>N</span>
        <span style={{ color:"#1FA65C" }}>a</span>
        <span style={{ color: ink }}>vor</span>
        <span style={{ color:"#1FA65C" }}>a</span>
      </span>
    </div>
  );
};
