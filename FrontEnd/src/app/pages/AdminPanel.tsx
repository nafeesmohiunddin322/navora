import React, { useState, useEffect } from "react";
import navoraLogo from "@/imports/ChatGPT_Image_Jul_24__2026__12_05_16_AM-4.png";
import { BookingsContent }   from "@/app/pages/AdminBookings";
import { RoutesContent }     from "@/app/pages/AdminRoutes";
import { OperatorsContent }  from "@/app/pages/AdminOperators";
import { OffersContent }     from "@/app/pages/AdminOffers";
import { TodaysOfferContent } from "@/app/pages/AdminTodaysOffer";
import { UsersContent }      from "@/app/pages/AdminUsers";
import { PaymentsContent }   from "@/app/pages/AdminPayments";
import { ReportsContent }    from "@/app/pages/AdminReports";
import { SettingsContent }   from "@/app/pages/AdminSettings";
import {
  api, ApiError, type AdminBooking, type AdminDashboardSummary, type AdminReport, type AdminNotification,
} from "@/app/api";
import {
  LayoutDashboard, Ticket, Map, Building2, Users, CreditCard,
  BarChart3, Settings, Bell, Search, ChevronDown, TrendingUp, TrendingDown,
  Plane, Anchor, Menu, ArrowUpRight, Download, RefreshCw, AlertTriangle,
  ChevronLeft, X, LogOut, User, ExternalLink, Check, Tag, Sparkles
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────
type NavId = "dashboard"|"bookings"|"routes"|"operators"|"offers"|"todaysOffer"|"users"|"payments"|"reports"|"settings";
type TMode = "bus"|"train"|"air"|"launch";
type TStatus = AdminBooking["status"];
type Period = "7d"|"30d";
type ModeFilter = "all"|TMode;

const initialsOf = (name: string) =>
  name.split(/\s+/).map(w => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
const AVATAR_PALETTE = ["#1FA65C","#3B82F6","#8B5CF6","#F59E0B","#EF4444","#0EA5E9","#10B981","#F97316","#6366F1","#14B8A6","#EC4899","#22C55E"];
const colorOf = (s: string) => {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_PALETTE[h % AVATAR_PALETTE.length];
};

// ─── Chart data ───────────────────────────────────────────────────────────────
// ─── Constants ────────────────────────────────────────────────────────────────
const NAV_ITEMS: { id: NavId; label: string; icon: React.ElementType }[] = [
  { id:"dashboard", label:"Dashboard",          icon:LayoutDashboard },
  { id:"bookings",  label:"Bookings",           icon:Ticket },
  { id:"routes",    label:"Routes & Schedules", icon:Map },
  { id:"operators", label:"Operators",          icon:Building2 },
  { id:"offers",    label:"Offers",             icon:Tag },
  { id:"todaysOffer", label:"Today's Offer",    icon:Sparkles },
  { id:"users",     label:"Users",              icon:Users },
  { id:"payments",  label:"Payments & Refunds", icon:CreditCard },
  { id:"reports",   label:"Reports",            icon:BarChart3 },
  { id:"settings",  label:"Settings",           icon:Settings },
];

const MODE_LABEL: Record<TMode, string> = { bus:"Bus", train:"Train", air:"Flight", launch:"Launch" };
const MODE_COLOR: Record<TMode, string> = { bus:"#12244A", train:"#4338CA", air:"#0369A1", launch:"#0F766E" };
const MODE_BG:    Record<TMode, string> = { bus:"#EDF1FA", train:"#EEF2FF", air:"#E0F2FE", launch:"#CCFBF1" };
const MODE_STROKE:Record<TMode, string> = { bus:"#12244A", train:"#6366F1", air:"#0EA5E9", launch:"#14B8A6" };

const STATUS_META: Record<TStatus, { bg: string; text: string; label: string }> = {
  confirmed: { bg:"#DCFCE7", text:"#15803D", label:"Confirmed" },
  pending:   { bg:"#FEF9C3", text:"#854D0E", label:"Pending" },
  cancelled: { bg:"#FEE2E2", text:"#991B1B", label:"Cancelled" },
  refunded:  { bg:"#F1F5F9", text:"#475569", label:"Refunded" },
};

const MODE_FILTERS: { id: ModeFilter; label: string }[] = [
  { id:"all",    label:"All Modes" },
  { id:"bus",    label:"Bus" },
  { id:"train",  label:"Train" },
  { id:"air", label:"Flight" },
  { id:"launch", label:"Launch" },
];

// ─── Inline transport icons (small) ──────────────────────────────────────────
const BusSmall = () => (
  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20"/>
    <circle cx="7" cy="17" r="1.2" fill="currentColor" stroke="none"/>
    <circle cx="17" cy="17" r="1.2" fill="currentColor" stroke="none"/>
  </svg>
);
const TrainSmall = () => (
  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="4" y="3" width="16" height="16" rx="4"/><path d="M4 10h16"/>
    <circle cx="9" cy="15" r="1.2" fill="currentColor" stroke="none"/>
    <circle cx="15" cy="15" r="1.2" fill="currentColor" stroke="none"/>
  </svg>
);

// ─── Custom SVG area chart (replaces recharts to avoid internal key bug) ───────
interface ChartPoint { d: string; bus: number; train: number; air: number; launch: number; }

const TrendChart = ({ data, period }: { data: ChartPoint[]; period: Period }) => {
  const VW = 800, VH = 230;
  const PL = 46, PR = 12, PT = 10, PB = 28;
  const cW = VW - PL - PR, cH = VH - PT - PB;

  const allVals = data.flatMap(d => [d.bus, d.train, d.air, d.launch]);
  const rawMax  = Math.max(...allVals);
  const maxV    = Math.ceil(rawMax / 100) * 100 || 1;

  const xp = (i: number) => PL + (data.length > 1 ? (i / (data.length - 1)) * cW : cW / 2);
  const yp = (v: number) => PT + cH - (v / maxV) * cH;

  const line = (key: keyof ChartPoint) =>
    data.map((d, i) => `${i === 0 ? "M" : "L"}${xp(i).toFixed(1)},${yp(d[key] as number).toFixed(1)}`).join(" ");

  const area = (key: keyof ChartPoint) => {
    const n = data.length - 1;
    return `${line(key)} L${xp(n).toFixed(1)},${yp(0).toFixed(1)} L${xp(0).toFixed(1)},${yp(0).toFixed(1)} Z`;
  };

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(f => ({ v: Math.round(maxV * f), y: yp(maxV * f) }));
  const xStep  = period === "30d" ? 5 : 1;

  return (
    <svg width="100%" height={VH} viewBox={`0 0 ${VW} ${VH}`} style={{ display:"block" }}>
      {/* Grid lines */}
      {yTicks.map((t, i) => (
        <g key={`yt${i}`}>
          <line x1={PL} y1={t.y} x2={VW - PR} y2={t.y} stroke="rgba(18,36,74,0.06)" strokeDasharray="4 3"/>
          <text x={PL - 6} y={t.y + 4} textAnchor="end" fontSize={11} fill="#9BAABF" fontFamily="Inter,sans-serif">{t.v}</text>
        </g>
      ))}
      {/* X labels */}
      {data.map((d, i) => i % xStep === 0 && (
        <text key={`xl${i}`} x={xp(i)} y={VH - 6} textAnchor="middle" fontSize={11} fill="#9BAABF" fontFamily="Inter,sans-serif">{d.d}</text>
      ))}
      {/* Areas — drawn back to front */}
      <path d={area("launch")} fill={MODE_STROKE.launch} fillOpacity={0.08}/>
      <path d={area("air")} fill={MODE_STROKE.air} fillOpacity={0.08}/>
      <path d={area("train")}  fill={MODE_STROKE.train}  fillOpacity={0.08}/>
      <path d={area("bus")}    fill={MODE_STROKE.bus}    fillOpacity={0.08}/>
      {/* Lines */}
      <path d={line("launch")} fill="none" stroke={MODE_STROKE.launch} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"/>
      <path d={line("air")} fill="none" stroke={MODE_STROKE.air} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"/>
      <path d={line("train")}  fill="none" stroke={MODE_STROKE.train}  strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"/>
      <path d={line("bus")}    fill="none" stroke={MODE_STROKE.bus}    strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
};

// ─── Main Component ───────────────────────────────────────────────────────────
export const AdminPanel = ({ admin, section, onSectionChange, onExit, onLogout }: {
  admin?: { fullName: string; email: string };
  section?: NavId; onSectionChange?: (s: NavId) => void;
  onExit?: () => void; onLogout?: () => void;
}) => {
  const [collapsed,     setCollapsed]     = useState(false);
  // When the panel is mounted on a route, the URL owns the active section and
  // the internal state is only a fallback for standalone use.
  const [internalNav,   setInternalNav]   = useState<NavId>("dashboard");
  const activeNav    = section ?? internalNav;
  const setActiveNav = onSectionChange ?? setInternalNav;

  // Whoever actually signed in, rather than a hardcoded "Super Admin".
  const adminName     = admin?.fullName ?? "Admin";
  const adminEmail    = admin?.email ?? "";
  const adminInitials = adminName.split(" ").map(w => w[0]).slice(0, 2).join("").toUpperCase();
  const [period,        setPeriod]        = useState<Period>("7d");
  const [modeFilter,    setModeFilter]    = useState<ModeFilter>("all");
  const [profileOpen,   setProfileOpen]   = useState(false);
  const [notifOpen,     setNotifOpen]     = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [prefOpen,      setPrefOpen]      = useState(false);

  // Preferences state
  const [prefDefaultView, setPrefDefaultView] = useState<"dashboard"|"bookings"|"reports">("dashboard");
  const [prefChartPeriod, setPrefChartPeriod] = useState<"7d"|"30d">("7d");
  const [prefDateFormat,  setPrefDateFormat]  = useState<"dmy"|"mdy">("dmy");
  const [prefCompact,     setPrefCompact]     = useState(false);
  const [prefEmailDigest, setPrefEmailDigest] = useState(true);
  const [prefSoundAlerts, setPrefSoundAlerts] = useState(false);

  // Dashboard data — only fetched while the dashboard is actually the
  // visible section, so switching to another admin page doesn't keep
  // polling these endpoints in the background.
  const [summary,      setSummary]      = useState<AdminDashboardSummary | null>(null);
  const [report,       setReport]       = useState<AdminReport | null>(null);
  const [recentBookings, setRecentBookings] = useState<AdminBooking[]>([]);
  const [dashLoading,  setDashLoading]  = useState(true);
  const [dashError,    setDashError]    = useState("");

  const loadDashboard = () => {
    setDashLoading(true); setDashError("");
    Promise.all([api.adminDashboard(), api.adminReports(period), api.adminBookings()])
      .then(([s, r, { bookings }]) => { setSummary(s); setReport(r); setRecentBookings(bookings); })
      .catch(err => setDashError(err instanceof ApiError ? err.message : "Couldn't load the dashboard."))
      .finally(() => setDashLoading(false));
  };
  useEffect(() => {
    if (activeNav !== "dashboard") return;
    loadDashboard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeNav, period]);

  // Notification bell — real events (bookings, payments, refunds), filtered
  // server-side by this admin's own Settings toggles. Loaded once on mount
  // and refreshed periodically so the bell stays current without the admin
  // needing to reopen it, independent of whichever section is active.
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [unreadCount,   setUnreadCount]   = useState(0);

  const loadNotifications = () => {
    api.adminNotifications()
      .then(({ notifications, unreadCount }) => { setNotifications(notifications); setUnreadCount(unreadCount); })
      .catch(() => {});
  };
  useEffect(() => {
    loadNotifications();
    const id = setInterval(loadNotifications, 45000);
    return () => clearInterval(id);
  }, []);

  const markNotificationsRead = () => {
    if (unreadCount === 0) return;
    api.markAdminNotificationsRead()
      .then(() => { setNotifications(ns => ns.map(n => ({ ...n, unread: false }))); setUnreadCount(0); })
      .catch(() => {});
  };

  const timeAgo = (iso: string) => {
    const secs = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (secs < 60) return "just now";
    if (secs < 3600) return `${Math.floor(secs / 60)} min ago`;
    if (secs < 86400) return `${Math.floor(secs / 3600)} hr ago`;
    return `${Math.floor(secs / 86400)}d ago`;
  };

  const NOTIF_DOT: Record<AdminNotification["type"], string> = {
    new_booking: "#1FA65C", payment: "#0EA5E9", refund: "#F59E0B", system: "#EF4444",
  };

  const bookingsBadge = notifications.filter(n => n.unread && n.type === "new_booking").length || undefined;
  const paymentsBadge = notifications.filter(n => n.unread && (n.type === "payment" || n.type === "refund")).length || undefined;

  const chartData = report?.daily ?? [];
  const filtered  = modeFilter === "all" ? recentBookings : recentBookings.filter(b => b.mode === modeFilter);
  const RECENT_COUNT = 10;
  const shown = filtered.slice(0, RECENT_COUNT);

  const pctChange = (cur: number, prior: number): number | null =>
    prior > 0 ? ((cur - prior) / prior) * 100 : cur > 0 ? null : 0;

  const csvCell = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const exportRecentCsv = () => {
    const header = ["Booking ID","Passenger","Mode","Operator","From","To","Date","Amount","Status"];
    const rows = shown.map(b => [b.id, b.passenger, MODE_LABEL[b.mode], b.operator, b.from, b.to, b.date, b.amount, STATUS_META[b.status].label]);
    const csv = [header, ...rows].map(row => row.map(csvCell).join(",")).join("\r\n");
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `navora-recent-bookings-${new Date().toISOString().slice(0,10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const SW = collapsed ? 68 : 240;

  return (
    <div style={{ display:"flex", height:"100vh", overflow:"hidden", background:"#F4F7FC", fontFamily:"Inter,sans-serif" }}
      onClick={() => { if (profileOpen) setProfileOpen(false); if (notifOpen) setNotifOpen(false); }}>

      {/* ── Sidebar ───────────────────────────────────────────────── */}
      <aside style={{ width:SW, flexShrink:0, background:"#0D1C3C", display:"flex", flexDirection:"column", transition:"width 0.22s cubic-bezier(.4,0,.2,1)", borderRight:"1px solid rgba(255,255,255,0.05)", overflow:"hidden" }}>

        {/* Logo */}
        <div style={{ height:64, display:"flex", alignItems:"center", justifyContent:collapsed?"center":"flex-start", padding:collapsed?"0":"0 18px", borderBottom:"1px solid rgba(255,255,255,0.06)", flexShrink:0 }}>
          <div style={{ display:"flex", alignItems:"center", gap:10, minWidth:0 }}>
            <div style={{ width:34, height:34, borderRadius:9, overflow:"hidden", flexShrink:0, background:"#0D1C3C" }}>
              <img src={navoraLogo} alt="Navora" style={{ width:"100%", height:"100%", objectFit:"cover", display:"block" }}/>
            </div>
            {!collapsed && (
              <div style={{ display:"flex", flexDirection:"column", gap:1, minWidth:0 }}>
                <span style={{ fontFamily:"Poppins,sans-serif", fontSize:17, fontWeight:800, letterSpacing:"0.01em", lineHeight:1, color:"white", whiteSpace:"nowrap" }}>
                  N<span style={{ color:"#1FA65C" }}>a</span>vor<span style={{ color:"#1FA65C" }}>a</span>
                </span>
                <span style={{ fontSize:9.5, fontWeight:700, letterSpacing:"0.12em", color:"#1FA65C", textTransform:"uppercase", opacity:0.8 }}>Admin Panel</span>
              </div>
            )}
          </div>
        </div>

        {/* Nav */}
        <nav style={{ flex:1, padding:"10px 0", overflowY:"auto", overflowX:"hidden" }}>
          {NAV_ITEMS.map(item => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            const badge = item.id === "bookings" ? bookingsBadge : item.id === "payments" ? paymentsBadge : undefined;
            return (
              <button key={item.id} onClick={() => setActiveNav(item.id)}
                title={collapsed ? item.label : undefined}
                style={{ width:"100%", display:"flex", alignItems:"center", gap:11, padding:collapsed?"11px 0":"9px 16px", justifyContent:collapsed?"center":"flex-start", background:active?"rgba(31,166,92,0.13)":"transparent", borderLeft:`3px solid ${active?"#1FA65C":"transparent"}`, borderRight:"none", borderTop:"none", borderBottom:"none", cursor:"pointer", transition:"all 0.14s ease", position:"relative", marginBottom:1 }}>
                <Icon style={{ width:18, height:18, color:active?"#1FA65C":"rgba(232,237,248,0.5)", flexShrink:0, transition:"color 0.14s ease" }}/>
                {!collapsed && (
                  <>
                    <span style={{ fontSize:13.5, fontWeight:active?700:500, color:active?"#E8EDF8":"rgba(232,237,248,0.6)", flex:1, textAlign:"left", whiteSpace:"nowrap", transition:"color 0.14s ease" }}>{item.label}</span>
                    {badge && (
                      <span style={{ fontSize:10.5, fontWeight:700, background:"#1FA65C", color:"white", padding:"2px 7px", borderRadius:20, flexShrink:0 }}>{badge}</span>
                    )}
                  </>
                )}
                {collapsed && badge && (
                  <span style={{ position:"absolute", top:8, right:14, width:7, height:7, borderRadius:"50%", background:"#1FA65C" }}/>
                )}
              </button>
            );
          })}
        </nav>

        {/* Sidebar footer */}
        <div style={{ borderTop:"1px solid rgba(255,255,255,0.06)", padding:collapsed?"12px 0":"12px 14px", flexShrink:0 }}>
          {onExit && (
            <button onClick={onExit} title={collapsed?"Customer Site":undefined}
              style={{ width:"100%", display:"flex", alignItems:"center", gap:9, padding:collapsed?"8px 0":"8px 6px", justifyContent:collapsed?"center":"flex-start", background:"transparent", border:"none", cursor:"pointer", borderRadius:8, transition:"background 0.14s ease" }}
              onMouseEnter={e=>(e.currentTarget.style.background="rgba(255,255,255,0.05)")}
              onMouseLeave={e=>(e.currentTarget.style.background="transparent")}>
              <ExternalLink style={{ width:15, height:15, color:"rgba(232,237,248,0.35)" }}/>
              {!collapsed && <span style={{ fontSize:12.5, color:"rgba(232,237,248,0.4)", fontWeight:500 }}>Customer Site</span>}
            </button>
          )}
        </div>
      </aside>

      {/* ── Right side ────────────────────────────────────────────── */}
      <div style={{ flex:1, display:"flex", flexDirection:"column", overflow:"hidden", minWidth:0 }}>

        {/* Topbar */}
        <header style={{ height:64, background:"white", borderBottom:"1px solid rgba(18,36,74,0.09)", display:"flex", alignItems:"center", paddingLeft:20, paddingRight:24, gap:14, flexShrink:0, zIndex:30 }}
          onClick={e=>e.stopPropagation()}>
          <button onClick={() => setCollapsed(c=>!c)}
            style={{ width:36, height:36, borderRadius:9, border:"1px solid rgba(18,36,74,0.10)", background:"transparent", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0, transition:"background 0.14s ease" }}
            onMouseEnter={e=>(e.currentTarget.style.background="#F4F7FC")}
            onMouseLeave={e=>(e.currentTarget.style.background="transparent")}>
            {collapsed
              ? <Menu style={{ width:16, height:16, color:"#12244A" }}/>
              : <ChevronLeft style={{ width:16, height:16, color:"#12244A" }}/>}
          </button>

          {/* Search */}
          <div style={{ position:"relative", width:340, flexShrink:0 }}>
            <Search style={{ position:"absolute", left:11, top:"50%", transform:"translateY(-50%)", width:15, height:15, color:"#6B7A99", pointerEvents:"none" }}/>
            <input placeholder="Search bookings, routes, users…"
              style={{ width:"100%", height:38, paddingLeft:34, paddingRight:14, borderRadius:10, border:`1.5px solid ${searchFocused?"#1FA65C":"rgba(18,36,74,0.11)"}`, background:"#F4F7FC", fontSize:13.5, color:"#12244A", outline:"none", fontFamily:"Inter,sans-serif", transition:"border-color 0.15s ease" }}
              onFocus={()=>setSearchFocused(true)}
              onBlur={()=>setSearchFocused(false)}/>
          </div>

          <div style={{ flex:1 }}/>

          {/* Date chip */}
          <div style={{ padding:"5px 12px", borderRadius:20, background:"#EDF1FA", display:"flex", alignItems:"center", gap:6 }}>
            <span style={{ fontSize:12, color:"#6B7A99", fontWeight:500 }}>
              {new Date().toLocaleDateString("en-GB", { weekday:"short", day:"2-digit", month:"short", year:"numeric" })}
            </span>
          </div>

          {/* Notifications */}
          <div style={{ position:"relative" }} onClick={e=>e.stopPropagation()}>
            <button onClick={()=>{ setNotifOpen(o=>!o); setProfileOpen(false); }}
              style={{ width:38, height:38, borderRadius:10, border:"1px solid rgba(18,36,74,0.10)", background:"white", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", position:"relative", transition:"background 0.14s ease" }}
              onMouseEnter={e=>(e.currentTarget.style.background="#F4F7FC")}
              onMouseLeave={e=>(e.currentTarget.style.background="white")}>
              <Bell style={{ width:17, height:17, color:"#12244A" }}/>
              {unreadCount > 0 && (
                <span style={{ position:"absolute", top:8, right:8, width:8, height:8, borderRadius:"50%", background:"#1FA65C", border:"2px solid white" }}/>
              )}
            </button>
            {notifOpen && (
              <div style={{ position:"absolute", top:46, right:0, width:320, maxHeight:420, display:"flex", flexDirection:"column", background:"white", borderRadius:14, border:"1px solid rgba(18,36,74,0.10)", boxShadow:"0 12px 40px rgba(18,36,74,0.15)", zIndex:50, overflow:"hidden" }}>
                <div style={{ padding:"14px 16px", borderBottom:"1px solid rgba(18,36,74,0.07)", display:"flex", justifyContent:"space-between", alignItems:"center", flexShrink:0 }}>
                  <span style={{ fontSize:13.5, fontWeight:700, color:"#12244A", fontFamily:"Poppins,sans-serif" }}>Notifications</span>
                  {unreadCount > 0 && (
                    <span style={{ fontSize:10.5, fontWeight:700, background:"#1FA65C", color:"white", padding:"2px 7px", borderRadius:20 }}>{unreadCount} new</span>
                  )}
                </div>
                <div style={{ overflowY:"auto" }}>
                  {notifications.length === 0 ? (
                    <div style={{ padding:"28px 16px", textAlign:"center" }}>
                      <p style={{ fontSize:12.5, color:"#9BAABF", margin:0 }}>You're all caught up.</p>
                    </div>
                  ) : notifications.map((n, i) => (
                    <div key={n.id} style={{ padding:"12px 16px", borderBottom:i<notifications.length-1?"1px solid rgba(18,36,74,0.05)":"none", display:"flex", gap:10, background:n.unread?"#F8FDF9":"transparent", transition:"background 0.1s ease" }}>
                      <div style={{ width:8, height:8, borderRadius:"50%", background:NOTIF_DOT[n.type], flexShrink:0, marginTop:5, opacity:n.unread?1:0.4 }}/>
                      <div style={{ flex:1, minWidth:0 }}>
                        <p style={{ fontSize:12.5, color:"#12244A", lineHeight:1.45, margin:0 }}>{n.message}</p>
                        <p style={{ fontSize:11, color:"#6B7A99", margin:"3px 0 0" }}>{timeAgo(n.createdAt)}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <div style={{ padding:"10px 16px", borderTop:"1px solid rgba(18,36,74,0.05)", flexShrink:0 }}>
                  <button onClick={markNotificationsRead} disabled={unreadCount===0}
                    style={{ fontSize:12.5, color: unreadCount===0 ? "#9BAABF" : "#1FA65C", fontWeight:600, background:"none", border:"none", cursor: unreadCount===0 ? "default" : "pointer" }}>
                    Mark all as read
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Profile */}
          <div style={{ position:"relative" }} onClick={e=>e.stopPropagation()}>
            <button onClick={()=>{ setProfileOpen(o=>!o); setNotifOpen(false); }}
              style={{ display:"flex", alignItems:"center", gap:9, padding:"5px 10px 5px 5px", borderRadius:11, border:"1px solid rgba(18,36,74,0.10)", background:"white", cursor:"pointer", transition:"background 0.14s ease" }}
              onMouseEnter={e=>(e.currentTarget.style.background="#F4F7FC")}
              onMouseLeave={e=>(e.currentTarget.style.background="white")}>
              <div style={{ width:30, height:30, borderRadius:"50%", background:"linear-gradient(135deg,#0D1C3C,#1FA65C)", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
                <span style={{ color:"white", fontSize:11, fontWeight:800, fontFamily:"Poppins,sans-serif" }}>{adminInitials}</span>
              </div>
              <div style={{ textAlign:"left" }}>
                <p style={{ fontSize:12.5, fontWeight:700, color:"#12244A", margin:0, lineHeight:1.3 }}>{adminName}</p>
                <p style={{ fontSize:11, color:"#6B7A99", margin:0, lineHeight:1.3 }}>{adminEmail}</p>
              </div>
              <ChevronDown style={{ width:14, height:14, color:"#6B7A99" }}/>
            </button>
            {profileOpen && (
              <div style={{ position:"absolute", top:50, right:0, width:210, background:"white", borderRadius:12, border:"1px solid rgba(18,36,74,0.10)", boxShadow:"0 8px 32px rgba(18,36,74,0.14)", zIndex:50, overflow:"hidden" }}>
                <div style={{ padding:"12px 14px", borderBottom:"1px solid rgba(18,36,74,0.06)" }}>
                  <p style={{ fontSize:12, fontWeight:700, color:"#12244A", margin:0 }}>{adminName}</p>
                  <p style={{ fontSize:11, color:"#6B7A99", margin:"2px 0 0" }}>{adminEmail}</p>
                </div>
                <button onClick={() => { setActiveNav("settings"); setProfileOpen(false); }}
                  style={{ width:"100%", padding:"10px 14px", display:"flex", gap:9, alignItems:"center", cursor:"pointer", background:"none", border:"none", textAlign:"left", transition:"background 0.1s ease" }}
                  onMouseEnter={e=>(e.currentTarget.style.background="#F4F7FC")}
                  onMouseLeave={e=>(e.currentTarget.style.background="transparent")}>
                  <span style={{ color:"#6B7A99", display:"flex" }}><User style={{ width:14, height:14 }}/></span>
                  <span style={{ fontSize:13, color:"#12244A" }}>Account Settings</span>
                </button>
                <button onClick={() => { setPrefOpen(true); setProfileOpen(false); }}
                  style={{ width:"100%", padding:"10px 14px", display:"flex", gap:9, alignItems:"center", cursor:"pointer", background:"none", border:"none", textAlign:"left", transition:"background 0.1s ease" }}
                  onMouseEnter={e=>(e.currentTarget.style.background="#F4F7FC")}
                  onMouseLeave={e=>(e.currentTarget.style.background="transparent")}>
                  <span style={{ color:"#6B7A99", display:"flex" }}><Settings style={{ width:14, height:14 }}/></span>
                  <span style={{ fontSize:13, color:"#12244A" }}>Preferences</span>
                </button>
                <div style={{ height:1, background:"rgba(18,36,74,0.06)" }}/>
                <button onClick={onLogout}
                  style={{ width:"100%", padding:"10px 14px", display:"flex", gap:9, alignItems:"center", cursor:"pointer", background:"none", border:"none", transition:"background 0.1s ease" }}
                  onMouseEnter={e=>(e.currentTarget.style.background="#FEF2F2")}
                  onMouseLeave={e=>(e.currentTarget.style.background="transparent")}>
                  <LogOut style={{ width:14, height:14, color:"#EF4444" }}/>
                  <span style={{ fontSize:13, color:"#EF4444" }}>Logout</span>
                </button>
              </div>
            )}
          </div>
        </header>

        {/* ── Main content ──────────────────────────────────────────── */}
        <main style={{ flex:1, overflowY:"auto", padding:"28px 28px 40px" }}>
          {activeNav === "bookings"   && <BookingsContent/>}
          {activeNav === "routes"     && <RoutesContent/>}
          {activeNav === "operators"  && <OperatorsContent/>}
          {activeNav === "offers"     && <OffersContent/>}
          {activeNav === "todaysOffer" && <TodaysOfferContent/>}
          {activeNav === "users"      && <UsersContent/>}
          {activeNav === "payments"   && <PaymentsContent/>}
          {activeNav === "reports"    && <ReportsContent/>}
          {activeNav === "settings"   && <SettingsContent/>}
          {/* The dashboard used to be "none of the other sections", spelled out as
              a chain of !== — which silently rendered underneath every section
              added later. It's the dashboard; say so. */}
          {activeNav === "dashboard" && (<>

          {/* Page heading */}
          <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", marginBottom:24 }}>
            <div>
              <h1 style={{ fontFamily:"Poppins,sans-serif", fontSize:23, fontWeight:800, color:"#12244A", margin:0, lineHeight:1.2 }}>Dashboard</h1>
              <p style={{ fontSize:13, color:"#6B7A99", margin:"5px 0 0" }}>
                {new Date().toLocaleDateString("en-GB", { weekday:"long", day:"numeric", month:"long", year:"numeric" })} · Real-time data
              </p>
            </div>
            <div style={{ display:"flex", gap:9 }}>
              <button onClick={loadDashboard} disabled={dashLoading}
                style={{ height:38, paddingLeft:14, paddingRight:14, borderRadius:10, border:"1px solid rgba(18,36,74,0.12)", background:"white", fontSize:13, fontWeight:600, color:"#12244A", cursor:dashLoading?"wait":"pointer", display:"flex", alignItems:"center", gap:6, transition:"background 0.14s ease", opacity:dashLoading?0.6:1 }}
                onMouseEnter={e=>(e.currentTarget.style.background="#F4F7FC")}
                onMouseLeave={e=>(e.currentTarget.style.background="white")}>
                <RefreshCw style={{ width:14, height:14 }} className={dashLoading?"animate-spin":""}/> Refresh
              </button>
            </div>
          </div>

          {dashLoading && !summary ? (
            <div style={{ background:"white", borderRadius:16, border:"1px solid rgba(18,36,74,0.08)", padding:"80px 20px", textAlign:"center", color:"#9BAABF", marginBottom:24 }}>
              <RefreshCw style={{ width:22, height:22, margin:"0 auto 12px", display:"block" }} className="animate-spin"/>Loading dashboard…
            </div>
          ) : dashError ? (
            <div style={{ background:"white", borderRadius:16, border:"1px solid rgba(18,36,74,0.08)", padding:"60px 20px", textAlign:"center", marginBottom:24 }}>
              <AlertTriangle style={{ width:24, height:24, color:"#DC2626", margin:"0 auto 12px", display:"block" }}/>
              <p style={{ fontSize:14, fontWeight:700, color:"#12244A", margin:"0 0 12px" }}>{dashError}</p>
              <button onClick={loadDashboard} style={{ height:38, padding:"0 18px", borderRadius:10, border:"none", background:"#12244A", color:"white", fontSize:13, fontWeight:700, cursor:"pointer" }}>Try again</button>
            </div>
          ) : summary && (() => {
            const bookingsPct = pctChange(summary.bookingsToday, summary.bookingsYesterday);
            const revenuePct  = pctChange(summary.revenueToday, summary.revenueYesterday);
            const cancelPct   = pctChange(summary.cancellationsToday, summary.cancellationsYesterday);
            const fmtPct = (p: number | null) => p===null ? "No data yesterday" : `${p>=0?"+":""}${p.toFixed(1)}% vs yesterday`;
            return (
          <>
          {/* KPI Cards */}
          <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:18, marginBottom:24 }}>
            {[
              { label:"Total Bookings Today", value:summary.bookingsToday.toLocaleString(), sub:fmtPct(bookingsPct), up:(bookingsPct??0)>=0, iconEl:<Ticket style={{ width:20, height:20, color:"#6366F1" }}/>, iconBg:"linear-gradient(135deg,#EEF2FF,#E0E7FF)" },
              { label:"Revenue Today",        value:`৳${summary.revenueToday.toLocaleString()}`, sub:fmtPct(revenuePct), up:(revenuePct??0)>=0, iconEl:<span style={{ fontSize:20, fontWeight:800, color:"#15803D", lineHeight:1 }}>৳</span>, iconBg:"linear-gradient(135deg,#DCFCE7,#BBF7D0)" },
              { label:"Active Users",         value:summary.activeUsers.toLocaleString(), sub:`of ${summary.totalUsers.toLocaleString()} registered`, up:null, iconEl:<Users style={{ width:20, height:20, color:"#0369A1" }}/>, iconBg:"linear-gradient(135deg,#E0F2FE,#BAE6FD)" },
              // Fewer cancellations is the good direction, so the up/down arrow
              // (and its color) is intentionally inverted from the other cards.
              { label:"Cancellations",        value:summary.cancellationsToday.toLocaleString(), sub:fmtPct(cancelPct), up:cancelPct===null?null:cancelPct<=0, iconEl:<X style={{ width:20, height:20, color:"#B91C1C" }}/>, iconBg:"linear-gradient(135deg,#FEF2F2,#FEE2E2)" },
            ].map((k, i) => (
              <div key={i} style={{ background:"white", borderRadius:16, border:"1px solid rgba(18,36,74,0.08)", padding:"20px 22px", boxShadow:"0 1px 4px rgba(18,36,74,0.05)", transition:"transform 0.15s ease, box-shadow 0.15s ease" }}
                onMouseEnter={e=>{ const el=e.currentTarget; el.style.transform="translateY(-2px)"; el.style.boxShadow="0 8px 24px rgba(18,36,74,0.10)"; }}
                onMouseLeave={e=>{ const el=e.currentTarget; el.style.transform=""; el.style.boxShadow="0 1px 4px rgba(18,36,74,0.05)"; }}>
                <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", marginBottom:16 }}>
                  <div style={{ width:44, height:44, borderRadius:12, background:k.iconBg, display:"flex", alignItems:"center", justifyContent:"center" }}>
                    {k.iconEl}
                  </div>
                  <ArrowUpRight style={{ width:15, height:15, color:"#6B7A99" }}/>
                </div>
                <p style={{ fontSize:11, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.07em", color:"#6B7A99", margin:"0 0 7px" }}>{k.label}</p>
                <p style={{ fontFamily:"Poppins,sans-serif", fontSize:27, fontWeight:800, color:"#12244A", lineHeight:1, margin:"0 0 10px" }}>{k.value}</p>
                <div style={{ display:"flex", alignItems:"center", gap:5 }}>
                  {k.up===null ? null : k.up
                    ? <TrendingUp style={{ width:13, height:13, color:"#15803D" }}/>
                    : <TrendingDown style={{ width:13, height:13, color:"#B91C1C" }}/>}
                  <span style={{ fontSize:12, color:k.up===null?"#6B7A99":k.up?"#15803D":"#B91C1C", fontWeight:600 }}>{k.sub}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Chart */}
          <div style={{ background:"white", borderRadius:16, border:"1px solid rgba(18,36,74,0.08)", padding:"24px 24px 16px", marginBottom:24, boxShadow:"0 1px 4px rgba(18,36,74,0.05)" }}>
            <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", marginBottom:20 }}>
              <div>
                <h2 style={{ fontFamily:"Poppins,sans-serif", fontSize:16, fontWeight:700, color:"#12244A", margin:0 }}>Booking Trends</h2>
                <p style={{ fontSize:12.5, color:"#6B7A99", margin:"4px 0 0" }}>Daily bookings across all transport modes</p>
              </div>
              <div style={{ display:"flex", alignItems:"center", gap:14 }}>
                {/* Mode legend */}
                <div style={{ display:"flex", gap:14 }}>
                  {(["bus","train","air","launch"] as TMode[]).map(m => (
                    <div key={m} style={{ display:"flex", alignItems:"center", gap:5 }}>
                      <div style={{ width:10, height:10, borderRadius:3, background:MODE_STROKE[m] }}/>
                      <span style={{ fontSize:12, color:"#6B7A99", fontWeight:500 }}>{MODE_LABEL[m]}</span>
                    </div>
                  ))}
                </div>
                {/* Period switcher */}
                <div style={{ display:"flex", gap:3, background:"#F4F7FC", borderRadius:10, padding:4 }}>
                  {(["7d","30d"] as Period[]).map(p => (
                    <button key={p} onClick={()=>setPeriod(p)}
                      style={{ padding:"5px 14px", borderRadius:7, fontSize:12.5, fontWeight:600, cursor:"pointer", border:"none", background:period===p?"white":"transparent", color:period===p?"#12244A":"#6B7A99", boxShadow:period===p?"0 1px 4px rgba(18,36,74,0.10)":"none", transition:"all 0.15s ease" }}>
                      {p === "7d" ? "7 Days" : "30 Days"}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <TrendChart data={chartData} period={period}/>
          </div>

          {/* Recent Bookings */}
          <div style={{ background:"white", borderRadius:16, border:"1px solid rgba(18,36,74,0.08)", boxShadow:"0 1px 4px rgba(18,36,74,0.05)" }}>
            {/* Table top bar */}
            <div style={{ padding:"20px 24px 0", borderBottom:"1px solid rgba(18,36,74,0.06)" }}>
              <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:16 }}>
                <div>
                  <h2 style={{ fontFamily:"Poppins,sans-serif", fontSize:16, fontWeight:700, color:"#12244A", margin:0 }}>Recent Bookings</h2>
                  <p style={{ fontSize:12.5, color:"#6B7A99", margin:"3px 0 0" }}>
                    {shown.length} of {filtered.length} shown
                    {modeFilter !== "all" && ` · Filtered: ${MODE_LABEL[modeFilter as TMode]}`}
                  </p>
                </div>
                <button onClick={exportRecentCsv} disabled={shown.length===0}
                  style={{ height:36, paddingLeft:13, paddingRight:13, borderRadius:9, border:"1px solid rgba(18,36,74,0.12)", background:"white", fontSize:12.5, fontWeight:600, color:"#12244A", cursor:shown.length===0?"not-allowed":"pointer", display:"flex", alignItems:"center", gap:6, transition:"background 0.14s ease", opacity:shown.length===0?0.5:1 }}
                  onMouseEnter={e=>{ if(shown.length) e.currentTarget.style.background="#F4F7FC"; }}
                  onMouseLeave={e=>(e.currentTarget.style.background="white")}>
                  <Download style={{ width:13, height:13 }}/> Export CSV
                </button>
              </div>
              {/* Mode filter pill tabs */}
              <div style={{ display:"flex", gap:6, paddingBottom:0 }}>
                {MODE_FILTERS.map(f => {
                  const active = modeFilter === f.id;
                  const mColor = f.id !== "all" ? MODE_COLOR[f.id as TMode] : undefined;
                  const mBg    = f.id !== "all" ? MODE_BG[f.id as TMode] : undefined;
                  return (
                    <button key={f.id} onClick={()=>setModeFilter(f.id)}
                      style={{ height:33, paddingLeft:15, paddingRight:15, borderRadius:20, fontSize:13, fontWeight:active?700:500, cursor:"pointer", border:active?"none":"1px solid rgba(18,36,74,0.10)", background:active?(f.id==="all"?"linear-gradient(135deg,#12244A,#1FA65C)":mBg):"white", color:active?(f.id==="all"?"white":mColor):"#6B7A99", transition:"all 0.15s ease", marginBottom:14 }}>
                      {f.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Table */}
            <div style={{ overflowX:"auto" }}>
              <table style={{ width:"100%", borderCollapse:"collapse", minWidth:800 }}>
                <thead>
                  <tr style={{ background:"#F8FAFC" }}>
                    {["Booking ID","Passenger","Mode","Route","Date","Status","Amount"].map(h => (
                      <th key={h} style={{ padding:"10px 18px", textAlign:"left", fontSize:10.5, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.07em", color:"#6B7A99", borderBottom:"1px solid rgba(18,36,74,0.06)", whiteSpace:"nowrap" }}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {shown.length===0 ? (
                    <tr><td colSpan={7} style={{ padding:"40px 20px", textAlign:"center", color:"#9BAABF", fontSize:13, fontStyle:"italic" }}>No bookings match.</td></tr>
                  ) : shown.map((b, i) => (
                    <tr key={b.id} style={{ borderBottom:i<shown.length-1?"1px solid rgba(18,36,74,0.045)":"none", transition:"background 0.1s ease" }}
                      onMouseEnter={e=>(e.currentTarget.style.background="#F8FAFC")}
                      onMouseLeave={e=>(e.currentTarget.style.background="transparent")}>

                      {/* Booking ID */}
                      <td style={{ padding:"13px 18px", whiteSpace:"nowrap" }}>
                        <span style={{ fontSize:12.5, fontWeight:700, color:"#12244A", fontFamily:"'Courier New',monospace", letterSpacing:"0.02em" }}>{b.id}</span>
                      </td>

                      {/* Passenger */}
                      <td style={{ padding:"13px 18px" }}>
                        <div style={{ display:"flex", alignItems:"center", gap:9 }}>
                          <div style={{ width:30, height:30, borderRadius:"50%", background:colorOf(b.passenger), display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
                            <span style={{ fontSize:10.5, fontWeight:800, color:"white", fontFamily:"Poppins,sans-serif" }}>{initialsOf(b.passenger)}</span>
                          </div>
                          <div>
                            <p style={{ fontSize:13, fontWeight:600, color:"#12244A", margin:0, whiteSpace:"nowrap" }}>{b.passenger}</p>
                            <p style={{ fontSize:11, color:"#6B7A99", margin:0 }}>{b.operator}</p>
                          </div>
                        </div>
                      </td>

                      {/* Mode */}
                      <td style={{ padding:"13px 18px" }}>
                        <span style={{ display:"inline-flex", alignItems:"center", gap:5, padding:"3px 10px", borderRadius:20, fontSize:11.5, fontWeight:700, background:MODE_BG[b.mode], color:MODE_COLOR[b.mode], whiteSpace:"nowrap" }}>
                          {b.mode === "bus"    && <BusSmall />}
                          {b.mode === "train"  && <TrainSmall />}
                          {b.mode === "air" && <Plane style={{ width:11, height:11 }}/>}
                          {b.mode === "launch" && <Anchor style={{ width:11, height:11 }}/>}
                          {MODE_LABEL[b.mode]}
                        </span>
                      </td>

                      {/* Route */}
                      <td style={{ padding:"13px 18px", fontSize:13, color:"#12244A", whiteSpace:"nowrap" }}>{b.from} → {b.to}</td>

                      {/* Date */}
                      <td style={{ padding:"13px 18px", fontSize:12.5, color:"#6B7A99", whiteSpace:"nowrap" }}>{b.date}</td>

                      {/* Status */}
                      <td style={{ padding:"13px 18px" }}>
                        <span style={{ display:"inline-flex", alignItems:"center", gap:5, padding:"3px 10px", borderRadius:20, fontSize:11.5, fontWeight:700, background:STATUS_META[b.status].bg, color:STATUS_META[b.status].text, whiteSpace:"nowrap" }}>
                          {b.status === "confirmed" && <Check style={{ width:10, height:10 }}/>}
                          {STATUS_META[b.status].label}
                        </span>
                      </td>

                      {/* Amount */}
                      <td style={{ padding:"13px 18px", fontSize:13.5, fontWeight:700, color:"#12244A", whiteSpace:"nowrap" }}>
                        ৳{b.amount.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Footer */}
            <div style={{ padding:"16px 24px", borderTop:"1px solid rgba(18,36,74,0.06)", display:"flex", alignItems:"center", justifyContent:"space-between" }}>
              <span style={{ fontSize:12.5, color:"#6B7A99" }}>
                Showing the {shown.length} most recent of {filtered.length} bookings
              </span>
              <button onClick={()=>setActiveNav("bookings")}
                style={{ height:32, padding:"0 14px", borderRadius:8, border:"1px solid rgba(18,36,74,0.10)", background:"white", cursor:"pointer", fontSize:12.5, fontWeight:600, color:"#12244A", transition:"background 0.1s" }}
                onMouseEnter={e=>(e.currentTarget.style.background="#F4F7FC")}
                onMouseLeave={e=>(e.currentTarget.style.background="white")}>
                View All Bookings
              </button>
            </div>
          </div>
          </>
            );
          })()}
          </>)}
        </main>
      </div>

      {/* ── Preferences Modal ─────────────────────────────────────── */}
      {prefOpen && (
        <div
          onClick={() => setPrefOpen(false)}
          style={{ position:"fixed", inset:0, background:"rgba(18,36,74,0.30)", zIndex:300, display:"flex", alignItems:"center", justifyContent:"center" }}>
          <div
            onClick={e => e.stopPropagation()}
            style={{ background:"white", borderRadius:20, width:500, maxHeight:"90vh", overflowY:"auto", boxShadow:"0 24px 60px rgba(18,36,74,0.22)", border:"1px solid rgba(18,36,74,0.08)" }}>

            {/* Header */}
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"22px 26px 18px", borderBottom:"1px solid rgba(18,36,74,0.07)" }}>
              <div style={{ display:"flex", alignItems:"center", gap:12 }}>
                <div style={{ width:36, height:36, borderRadius:10, background:"linear-gradient(135deg,#EDF1FA,#E0F2FE)", display:"flex", alignItems:"center", justifyContent:"center" }}>
                  <Settings style={{ width:17, height:17, color:"#12244A" }}/>
                </div>
                <div>
                  <h2 style={{ fontFamily:"Poppins,sans-serif", fontSize:15, fontWeight:700, color:"#12244A", margin:0, lineHeight:1.2 }}>Preferences</h2>
                  <p style={{ fontSize:12, color:"#6B7A99", margin:"3px 0 0" }}>Panel behaviour and display options</p>
                </div>
              </div>
              <button onClick={() => setPrefOpen(false)}
                style={{ width:32, height:32, borderRadius:9, border:"1px solid rgba(18,36,74,0.10)", background:"white", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", transition:"background 0.12s" }}
                onMouseEnter={e=>(e.currentTarget.style.background="#F4F7FC")}
                onMouseLeave={e=>(e.currentTarget.style.background="white")}>
                <X style={{ width:14, height:14, color:"#6B7A99" }}/>
              </button>
            </div>

            <div style={{ padding:"6px 0 8px" }}>

              {/* ── Section: Default view ── */}
              <div style={{ padding:"14px 26px", borderBottom:"1px solid rgba(18,36,74,0.05)" }}>
                <p style={{ fontSize:10.5, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.08em", color:"#9BAABF", margin:"0 0 12px" }}>Navigation</p>
                <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:6 }}>
                  <div>
                    <p style={{ fontSize:13.5, fontWeight:600, color:"#12244A", margin:0 }}>Default landing view</p>
                    <p style={{ fontSize:12, color:"#6B7A99", margin:"2px 0 0" }}>Which screen opens after sign-in</p>
                  </div>
                </div>
                <div style={{ display:"flex", gap:6, marginTop:10 }}>
                  {(["dashboard","bookings","reports"] as const).map(v => (
                    <button key={v} onClick={() => setPrefDefaultView(v)}
                      style={{ height:34, paddingLeft:16, paddingRight:16, borderRadius:20, fontSize:13, fontWeight:prefDefaultView===v?700:500, cursor:"pointer", border:prefDefaultView===v?"none":"1px solid rgba(18,36,74,0.12)", background:prefDefaultView===v?"#12244A":"white", color:prefDefaultView===v?"white":"#6B7A99", transition:"all 0.15s ease" }}>
                      {v.charAt(0).toUpperCase()+v.slice(1)}
                    </button>
                  ))}
                </div>
              </div>

              {/* ── Section: Chart period ── */}
              <div style={{ padding:"14px 26px", borderBottom:"1px solid rgba(18,36,74,0.05)" }}>
                <p style={{ fontSize:10.5, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.08em", color:"#9BAABF", margin:"0 0 12px" }}>Dashboard</p>
                <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between" }}>
                  <div>
                    <p style={{ fontSize:13.5, fontWeight:600, color:"#12244A", margin:0 }}>Default chart period</p>
                    <p style={{ fontSize:12, color:"#6B7A99", margin:"2px 0 0" }}>Trend chart range on the Dashboard</p>
                  </div>
                  <div style={{ display:"flex", gap:3, background:"#F4F7FC", borderRadius:10, padding:3 }}>
                    {(["7d","30d"] as const).map(v => (
                      <button key={v} onClick={() => setPrefChartPeriod(v)}
                        style={{ padding:"5px 14px", borderRadius:7, fontSize:12.5, fontWeight:600, cursor:"pointer", border:"none", background:prefChartPeriod===v?"white":"transparent", color:prefChartPeriod===v?"#12244A":"#6B7A99", boxShadow:prefChartPeriod===v?"0 1px 4px rgba(18,36,74,0.10)":"none", transition:"all 0.15s ease" }}>
                        {v === "7d" ? "7 Days" : "30 Days"}
                      </button>
                    ))}
                  </div>
                </div>
                {/* Compact mode */}
                <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginTop:16 }}>
                  <div>
                    <p style={{ fontSize:13.5, fontWeight:600, color:"#12244A", margin:0 }}>Compact table rows</p>
                    <p style={{ fontSize:12, color:"#6B7A99", margin:"2px 0 0" }}>Reduce row height in all data tables</p>
                  </div>
                  <button role="switch" aria-checked={prefCompact} onClick={() => setPrefCompact(v => !v)}
                    style={{ width:44, height:24, borderRadius:12, border:"none", cursor:"pointer", background:prefCompact?"#1FA65C":"#CBD5E1", padding:0, display:"flex", alignItems:"center", flexShrink:0, transition:"background 0.2s ease", position:"relative" }}>
                    <span style={{ width:18, height:18, borderRadius:"50%", background:"white", position:"absolute", left:prefCompact?23:3, boxShadow:"0 1px 3px rgba(0,0,0,0.18)", transition:"left 0.2s cubic-bezier(.4,0,.2,1)" }}/>
                  </button>
                </div>
              </div>

              {/* ── Section: Display ── */}
              <div style={{ padding:"14px 26px", borderBottom:"1px solid rgba(18,36,74,0.05)" }}>
                <p style={{ fontSize:10.5, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.08em", color:"#9BAABF", margin:"0 0 12px" }}>Display</p>
                <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:16 }}>
                  <div>
                    <p style={{ fontSize:13.5, fontWeight:600, color:"#12244A", margin:0 }}>Date format</p>
                    <p style={{ fontSize:12, color:"#6B7A99", margin:"2px 0 0" }}>How dates appear across the panel</p>
                  </div>
                  <div style={{ display:"flex", gap:3, background:"#F4F7FC", borderRadius:10, padding:3 }}>
                    {(["dmy","mdy"] as const).map(v => (
                      <button key={v} onClick={() => setPrefDateFormat(v)}
                        style={{ padding:"5px 14px", borderRadius:7, fontSize:12, fontWeight:600, cursor:"pointer", border:"none", background:prefDateFormat===v?"white":"transparent", color:prefDateFormat===v?"#12244A":"#6B7A99", boxShadow:prefDateFormat===v?"0 1px 4px rgba(18,36,74,0.10)":"none", transition:"all 0.15s ease", whiteSpace:"nowrap" }}>
                        {v === "dmy" ? "DD/MM/YYYY" : "MM/DD/YYYY"}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* ── Section: Notifications ── */}
              <div style={{ padding:"14px 26px" }}>
                <p style={{ fontSize:10.5, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.08em", color:"#9BAABF", margin:"0 0 12px" }}>Notifications</p>
                {[
                  { label:"Weekly email digest", sub:"Summary of platform activity every Monday", val:prefEmailDigest, set:setPrefEmailDigest },
                  { label:"Sound alerts",         sub:"Play a tone for critical system notifications", val:prefSoundAlerts, set:setPrefSoundAlerts },
                ].map((row, i) => (
                  <div key={i} style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:i===0?14:0 }}>
                    <div>
                      <p style={{ fontSize:13.5, fontWeight:600, color:"#12244A", margin:0 }}>{row.label}</p>
                      <p style={{ fontSize:12, color:"#6B7A99", margin:"2px 0 0" }}>{row.sub}</p>
                    </div>
                    <button role="switch" aria-checked={row.val} onClick={() => row.set(v => !v)}
                      style={{ width:44, height:24, borderRadius:12, border:"none", cursor:"pointer", background:row.val?"#1FA65C":"#CBD5E1", padding:0, display:"flex", alignItems:"center", flexShrink:0, transition:"background 0.2s ease", position:"relative" }}>
                      <span style={{ width:18, height:18, borderRadius:"50%", background:"white", position:"absolute", left:row.val?23:3, boxShadow:"0 1px 3px rgba(0,0,0,0.18)", transition:"left 0.2s cubic-bezier(.4,0,.2,1)" }}/>
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Footer */}
            <div style={{ padding:"16px 26px", borderTop:"1px solid rgba(18,36,74,0.07)", display:"flex", justifyContent:"flex-end", gap:10 }}>
              <button onClick={() => setPrefOpen(false)}
                style={{ height:38, paddingLeft:18, paddingRight:18, borderRadius:10, border:"1px solid rgba(18,36,74,0.12)", background:"white", fontSize:13, fontWeight:600, color:"#6B7A99", cursor:"pointer", transition:"background 0.12s" }}
                onMouseEnter={e=>(e.currentTarget.style.background="#F4F7FC")}
                onMouseLeave={e=>(e.currentTarget.style.background="white")}>
                Cancel
              </button>
              <button onClick={() => setPrefOpen(false)}
                style={{ height:38, paddingLeft:22, paddingRight:22, borderRadius:10, border:"none", background:"linear-gradient(135deg,#12244A,#1FA65C)", fontSize:13, fontWeight:700, color:"white", cursor:"pointer", boxShadow:"0 4px 14px rgba(18,36,74,0.20)", transition:"filter 0.12s" }}
                onMouseEnter={e=>(e.currentTarget.style.filter="brightness(1.1)")}
                onMouseLeave={e=>(e.currentTarget.style.filter="none")}>
                Save Preferences
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
