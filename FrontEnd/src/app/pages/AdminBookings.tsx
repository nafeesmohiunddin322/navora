import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  Search, ChevronDown, ChevronUp, ChevronsUpDown, ChevronLeft, ChevronRight,
  Plane, Anchor, XCircle, Calendar, ArrowRight, RefreshCw, AlertTriangle, Download,
} from "lucide-react";
import { api, ApiError, type AdminBooking } from "@/app/api";
import { to12Hour } from "@/app/format";

// ─── Types ────────────────────────────────────────────────────────────────────
type TMode      = AdminBooking["mode"];
type TStatus    = AdminBooking["status"];
type ModeFilter = "all" | TMode;
type SortField  = "id" | "passenger" | "operator" | "date" | "amount" | "status";

// ─── Constants ───────────────────────────────────────────────────────────────
const MODE_LABEL: Record<TMode, string> = { bus:"Bus", train:"Train", air:"Flight", launch:"Launch" };
const MODE_COLOR: Record<TMode, string> = { bus:"#12244A", train:"#4338CA", air:"#0369A1", launch:"#0F766E" };
const MODE_BG:    Record<TMode, string> = { bus:"#EDF1FA", train:"#EEF2FF", air:"#E0F2FE", launch:"#CCFBF1" };

const STATUS_META: Record<TStatus, { bg:string; text:string; label:string }> = {
  confirmed: { bg:"#DCFCE7", text:"#15803D", label:"Confirmed" },
  pending:   { bg:"#FEF9C3", text:"#854D0E", label:"Pending"   },
  cancelled: { bg:"#FEE2E2", text:"#991B1B", label:"Cancelled" },
  refunded:  { bg:"#F1F5F9", text:"#475569", label:"Refunded"  },
};

const ALL_MODES: ModeFilter[] = ["all", "bus", "train", "air", "launch"];
const STATUS_OPTS: { value:""|TStatus; label:string }[] = [
  { value:"",          label:"All Statuses" },
  { value:"confirmed", label:"Confirmed"    },
  { value:"pending",   label:"Pending"      },
  { value:"cancelled", label:"Cancelled"    },
  { value:"refunded",  label:"Refunded"     },
];

const initialsOf = (name: string) =>
  name.split(/\s+/).map(w => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();

const PALETTE = ["#1FA65C","#3B82F6","#8B5CF6","#F59E0B","#EF4444","#0EA5E9","#10B981","#F97316","#6366F1","#14B8A6","#EC4899","#22C55E"];
const colorOf = (s: string) => {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
};

// ─── Inline SVG transport icons ───────────────────────────────────────────────
const BusSmall = () => (
  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20"/>
    <circle cx="7"  cy="17" r="1.2" fill="currentColor" stroke="none"/>
    <circle cx="17" cy="17" r="1.2" fill="currentColor" stroke="none"/>
  </svg>
);
const TrainSmall = () => (
  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="4" y="3" width="16" height="16" rx="4"/><path d="M4 10h16"/>
    <circle cx="9"  cy="15" r="1.2" fill="currentColor" stroke="none"/>
    <circle cx="15" cy="15" r="1.2" fill="currentColor" stroke="none"/>
  </svg>
);

// ─── Cancel confirmation modal ────────────────────────────────────────────────
const CancelBookingModal = ({ booking, onClose, onConfirm }: {
  booking: AdminBooking; onClose: () => void; onConfirm: () => Promise<void>;
}) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async () => {
    setBusy(true); setError("");
    try { await onConfirm(); }
    catch (err) { setError(err instanceof ApiError ? err.message : "Something went wrong."); setBusy(false); }
  };

  return (
    <div style={{ position:"fixed", inset:0, background:"rgba(13,28,60,0.55)", display:"flex", alignItems:"center", justifyContent:"center", zIndex:200, padding:16 }}
      onClick={e => e.target===e.currentTarget && !busy && onClose()}>
      <div style={{ background:"white", borderRadius:20, width:420, maxWidth:"100%", padding:"32px", boxShadow:"0 32px 80px rgba(13,28,60,0.22)" }}>
        <div style={{ width:48, height:48, borderRadius:14, background:"#FEF2F2", display:"flex", alignItems:"center", justifyContent:"center", marginBottom:18 }}>
          <XCircle style={{ width:22, height:22, color:"#DC2626" }}/>
        </div>
        <h3 style={{ fontFamily:"Poppins,sans-serif", fontSize:17, fontWeight:800, color:"#12244A", margin:"0 0 8px" }}>Cancel this booking?</h3>
        <p style={{ fontSize:13.5, color:"#6B7A99", margin:"0 0 22px", lineHeight:1.6 }}>
          <strong style={{ color:"#12244A" }}>{booking.id}</strong> — {booking.passenger}'s {MODE_LABEL[booking.mode].toLowerCase()} trip{" "}
          <strong style={{ color:"#12244A" }}>{booking.from} → {booking.to}</strong> on {booking.date} will be marked cancelled and its seat released for resale.
          This doesn't process a refund automatically.
        </p>
        {error && <p style={{ fontSize:12.5, color:"#B91C1C", background:"#FEF2F2", border:"1px solid #FECACA", borderRadius:10, padding:"9px 12px", margin:"0 0 16px" }}>{error}</p>}
        <div style={{ display:"flex", gap:10, justifyContent:"flex-end" }}>
          <button onClick={onClose} disabled={busy}
            style={{ height:40, padding:"0 18px", borderRadius:10, border:"1.5px solid rgba(18,36,74,0.14)", background:"white", fontSize:13.5, fontWeight:600, color:"#12244A", cursor:"pointer" }}>
            Keep Booking
          </button>
          <button onClick={run} disabled={busy}
            style={{ height:40, padding:"0 18px", borderRadius:10, background:"linear-gradient(135deg,#DC2626,#991B1B)", fontSize:13.5, fontWeight:700, color:"white", cursor:"pointer", border:"none", display:"flex", alignItems:"center", gap:6 }}>
            <XCircle style={{ width:14, height:14 }}/> {busy ? "Cancelling…" : "Cancel Booking"}
          </button>
        </div>
      </div>
    </div>
  );
};

// ─── BookingsContent ──────────────────────────────────────────────────────────
export const BookingsContent = () => {
  const [bookings,   setBookings]   = useState<AdminBooking[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [loadError,  setLoadError]  = useState("");
  const [notice,     setNotice]     = useState<{ ok:boolean; text:string } | null>(null);
  const [cancelling, setCancelling] = useState<AdminBooking | null>(null);

  const [modeFilter,    setModeFilter]    = useState<ModeFilter>("all");
  const [search,        setSearch]        = useState("");
  const [statusFilter,  setStatusFilter]  = useState<""|TStatus>("");
  const [dateFrom,      setDateFrom]      = useState("");
  const [dateTo,        setDateTo]        = useState("");
  const [sortField,     setSortField]     = useState<SortField>("id");
  const [sortDir,       setSortDir]       = useState<"asc"|"desc">("desc");
  const [page,          setPage]          = useState(1);
  const [statusOpen,    setStatusOpen]    = useState(false);
  const statusRef = useRef<HTMLDivElement>(null);
  const PER_PAGE  = 10;

  const load = () => {
    setLoading(true); setLoadError("");
    api.adminBookings()
      .then(({ bookings }) => setBookings(bookings))
      .catch(err => setLoadError(err instanceof ApiError ? err.message : "Couldn't load bookings."))
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (statusRef.current && !statusRef.current.contains(e.target as Node)) setStatusOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const handleSort = (field: SortField) => {
    if (sortField === field) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortField(field); setSortDir("desc"); }
    setPage(1);
  };

  const confirmCancel = async () => {
    if (!cancelling) return;
    const { booking } = await api.adminCancelBooking(cancelling.id);
    setBookings(prev => prev.map(b => b.id === booking.id ? booking : b));
    setNotice({ ok:true, text: `${booking.id} was cancelled.` });
    setCancelling(null);
  };

  const dateKey = (d: string) => {
    // "15 Sep 2026" -> "2026-09-15", so it compares against <input type=date>.
    const parsed = new Date(d);
    if (Number.isNaN(parsed.getTime())) return "";
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${parsed.getFullYear()}-${pad(parsed.getMonth()+1)}-${pad(parsed.getDate())}`;
  };

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return bookings
      .filter(b => modeFilter === "all" || b.mode === modeFilter)
      .filter(b => !statusFilter || b.status === statusFilter)
      .filter(b => !dateFrom || dateKey(b.date) >= dateFrom)
      .filter(b => !dateTo || dateKey(b.date) <= dateTo)
      .filter(b => !q ||
        b.id.toLowerCase().includes(q) ||
        b.passenger.toLowerCase().includes(q) ||
        b.operator.toLowerCase().includes(q) ||
        `${b.from} ${b.to}`.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        let av: string|number = "", bv: string|number = "";
        if (sortField === "id")        { av = a.id;        bv = b.id; }
        if (sortField === "passenger") { av = a.passenger; bv = b.passenger; }
        if (sortField === "operator")  { av = a.operator;  bv = b.operator; }
        if (sortField === "date")      { av = `${dateKey(a.date)} ${a.time}`; bv = `${dateKey(b.date)} ${b.time}`; }
        if (sortField === "amount")    { av = a.amount;    bv = b.amount; }
        if (sortField === "status")    { av = a.status;    bv = b.status; }
        const cmp = av < bv ? -1 : av > bv ? 1 : 0;
        return sortDir === "asc" ? cmp : -cmp;
      });
  }, [bookings, modeFilter, statusFilter, search, dateFrom, dateTo, sortField, sortDir]);

  const totalPages  = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const currentPage = Math.min(page, totalPages);
  const paged       = filtered.slice((currentPage - 1) * PER_PAGE, currentPage * PER_PAGE);
  const anyFilter   = modeFilter !== "all" || !!statusFilter || !!search || !!dateFrom || !!dateTo;

  // Quote any field containing a comma, quote, or newline — seat lists in
  // particular ("S1 1A, S1 1B") would otherwise split across CSV columns.
  const csvCell = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const exportCsv = () => {
    const header = ["Booking ID","Passenger","Mode","Operator","From","To","Date","Time","Class","Seats","Amount","Status"];
    const rows = filtered.map(b => [
      b.id, b.passenger, MODE_LABEL[b.mode], b.operator, b.from, b.to,
      b.date, to12Hour(b.time), b.class, b.seatClass, b.amount, STATUS_META[b.status].label,
    ]);
    const csv = [header, ...rows].map(row => row.map(csvCell).join(",")).join("\r\n");

    // Leading BOM so Excel opens the file as UTF-8 instead of guessing wrong.
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `navora-bookings-${stamp}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return <ChevronsUpDown style={{ width:12, height:12, color:"#CBD5E1" }}/>;
    return sortDir === "asc"
      ? <ChevronUp   style={{ width:12, height:12, color:"#12244A" }}/>
      : <ChevronDown style={{ width:12, height:12, color:"#12244A" }}/>;
  };

  const SortTh = ({ label, field }: { label:string; field:SortField }) => (
    <th onClick={() => handleSort(field)}
      style={{ padding:"11px 16px", textAlign:"left", fontSize:10.5, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.07em", color:"#6B7A99", borderBottom:"1px solid rgba(18,36,74,0.06)", whiteSpace:"nowrap", cursor:"pointer", userSelect:"none", background:sortField===field?"#EEF3FF":"#F8FAFC", transition:"background 0.1s" }}>
      <div style={{ display:"flex", alignItems:"center", gap:4 }}>
        {label}<SortIcon field={field}/>
      </div>
    </th>
  );

  const StaticTh = ({ label }: { label:string }) => (
    <th style={{ padding:"11px 16px", textAlign:"left", fontSize:10.5, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.07em", color:"#6B7A99", borderBottom:"1px solid rgba(18,36,74,0.06)", whiteSpace:"nowrap", background:"#F8FAFC" }}>
      {label}
    </th>
  );

  const pageNums = (): (number|"…")[] => {
    if (totalPages <= 7) return Array.from({ length:totalPages }, (_,i) => i+1);
    const out: (number|"…")[] = [1];
    if (currentPage > 3) out.push("…");
    for (let i = Math.max(2, currentPage-1); i <= Math.min(totalPages-1, currentPage+1); i++) out.push(i);
    if (currentPage < totalPages-2) out.push("…");
    out.push(totalPages);
    return out;
  };

  const inputBase: React.CSSProperties = {
    height:38, borderRadius:10, border:"1px solid rgba(18,36,74,0.12)",
    fontSize:13, color:"#12244A", outline:"none", background:"#F8FAFC",
    boxSizing:"border-box",
  };

  return (
    <div>
      {/* ── Page heading ───────────────────────────────────────────────── */}
      <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", marginBottom:24, flexWrap:"wrap", gap:16 }}>
        <div>
          <h1 style={{ fontFamily:"Poppins,sans-serif", fontSize:23, fontWeight:800, color:"#12244A", margin:0, lineHeight:1.2 }}>Bookings Management</h1>
          <p style={{ fontSize:13, color:"#6B7A99", margin:"5px 0 0" }}>
            {loading ? "Loading…" : `${filtered.length} of ${bookings.length} bookings`}
          </p>
        </div>
        {!loading && !loadError && (
          <button onClick={exportCsv} disabled={filtered.length === 0}
            title={filtered.length === 0 ? "No bookings to export" : `Export ${filtered.length} booking${filtered.length!==1?"s":""} as CSV`}
            style={{ height:38, paddingLeft:14, paddingRight:14, borderRadius:10, border:"1px solid rgba(18,36,74,0.12)", background:"white", fontSize:13, fontWeight:600, color:filtered.length===0?"#9BAABF":"#12244A", cursor:filtered.length===0?"not-allowed":"pointer", display:"flex", alignItems:"center", gap:6, transition:"background 0.14s", opacity:filtered.length===0?0.6:1 }}
            onMouseEnter={e=>{ if (filtered.length) e.currentTarget.style.background="#F4F7FC"; }}
            onMouseLeave={e=>(e.currentTarget.style.background="white")}>
            <Download style={{ width:14, height:14 }}/> Export CSV
          </button>
        )}
      </div>

      {/* ── Notice ─────────────────────────────────────────────────────── */}
      {notice && (
        <div style={{ marginBottom:16, padding:"11px 16px", borderRadius:12, fontSize:13, fontWeight:600, background:notice.ok?"#DCFCE7":"#FEF2F2", color:notice.ok?"#15803D":"#B91C1C", border:`1px solid ${notice.ok?"rgba(21,128,61,0.2)":"rgba(220,38,38,0.2)"}` }}>
          {notice.text}
        </div>
      )}

      {/* ── Filter card ─────────────────────────────────────────────────── */}
      <div style={{ background:"white", borderRadius:16, border:"1px solid rgba(18,36,74,0.08)", padding:"18px 20px", marginBottom:16, boxShadow:"0 1px 4px rgba(18,36,74,0.05)" }}>
        {/* Mode tabs */}
        <div style={{ display:"flex", gap:6, marginBottom:14, alignItems:"center", flexWrap:"wrap" }}>
          {ALL_MODES.map(m => {
            const active = modeFilter === m;
            return (
              <button key={m} onClick={() => { setModeFilter(m); setPage(1); }}
                style={{
                  height:34, paddingLeft:16, paddingRight:16, borderRadius:20, fontSize:13,
                  fontWeight:active?700:500, cursor:"pointer",
                  border:active?"none":"1px solid rgba(18,36,74,0.10)",
                  background:active?(m==="all"?"linear-gradient(135deg,#12244A,#1FA65C)":MODE_BG[m as TMode]):"white",
                  color:active?(m==="all"?"white":MODE_COLOR[m as TMode]):"#6B7A99",
                  transition:"all 0.15s ease",
                }}>
                {m === "all" ? "All Modes" : MODE_LABEL[m as TMode]}
              </button>
            );
          })}
          {anyFilter && (
            <button onClick={() => { setModeFilter("all"); setStatusFilter(""); setSearch(""); setDateFrom(""); setDateTo(""); setPage(1); }}
              style={{ height:34, paddingLeft:14, paddingRight:14, borderRadius:20, fontSize:12.5, fontWeight:600, cursor:"pointer", border:"1px solid rgba(239,68,68,0.25)", background:"#FEF2F2", color:"#DC2626", marginLeft:"auto" }}>
              Clear filters
            </button>
          )}
        </div>

        {/* Search + date range + status dropdown */}
        <div style={{ display:"flex", gap:10, alignItems:"center", flexWrap:"wrap" }}>
          {/* Search */}
          <div style={{ position:"relative", flex:"1 1 220px", minWidth:180 }}>
            <Search style={{ position:"absolute", left:11, top:"50%", transform:"translateY(-50%)", width:14, height:14, color:"#9BAABF", pointerEvents:"none" }}/>
            <input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }}
              placeholder="Search by ID, passenger, route…"
              style={{ ...inputBase, width:"100%", paddingLeft:34, paddingRight:12 }}
              onFocus={e=>(e.currentTarget.style.borderColor="#1FA65C")}
              onBlur={e=>(e.currentTarget.style.borderColor="rgba(18,36,74,0.12)")}
            />
          </div>

          {/* Date from */}
          <div style={{ position:"relative", flex:"0 0 150px" }}>
            <Calendar style={{ position:"absolute", left:10, top:"50%", transform:"translateY(-50%)", width:13, height:13, color:"#9BAABF", pointerEvents:"none" }}/>
            <input type="date" value={dateFrom} onChange={e => { setDateFrom(e.target.value); setPage(1); }}
              style={{ ...inputBase, width:"100%", paddingLeft:30, paddingRight:8, color:dateFrom?"#12244A":"#9BAABF", cursor:"pointer" }}
              onFocus={e=>(e.currentTarget.style.borderColor="#1FA65C")}
              onBlur={e=>(e.currentTarget.style.borderColor="rgba(18,36,74,0.12)")}
            />
          </div>
          <span style={{ color:"#9BAABF", fontSize:13, flexShrink:0 }}>—</span>
          {/* Date to */}
          <div style={{ position:"relative", flex:"0 0 150px" }}>
            <Calendar style={{ position:"absolute", left:10, top:"50%", transform:"translateY(-50%)", width:13, height:13, color:"#9BAABF", pointerEvents:"none" }}/>
            <input type="date" value={dateTo} onChange={e => { setDateTo(e.target.value); setPage(1); }}
              style={{ ...inputBase, width:"100%", paddingLeft:30, paddingRight:8, color:dateTo?"#12244A":"#9BAABF", cursor:"pointer" }}
              onFocus={e=>(e.currentTarget.style.borderColor="#1FA65C")}
              onBlur={e=>(e.currentTarget.style.borderColor="rgba(18,36,74,0.12)")}
            />
          </div>

          {/* Status dropdown */}
          <div ref={statusRef} style={{ position:"relative", flex:"0 0 162px" }}>
            <button onClick={() => setStatusOpen(o => !o)}
              style={{ width:"100%", height:38, paddingLeft:12, paddingRight:10, borderRadius:10, border:"1px solid rgba(18,36,74,0.12)", background:statusFilter?STATUS_META[statusFilter].bg:"#F8FAFC", fontSize:13, fontWeight:statusFilter?600:400, color:statusFilter?STATUS_META[statusFilter].text:"#9BAABF", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"space-between", gap:6 }}>
              <span>{statusFilter ? STATUS_META[statusFilter].label : "All Statuses"}</span>
              <ChevronDown style={{ width:14, height:14, flexShrink:0, transition:"transform 0.15s", transform:statusOpen?"rotate(180deg)":"none" }}/>
            </button>
            {statusOpen && (
              <div style={{ position:"absolute", top:"calc(100% + 6px)", left:0, right:0, background:"white", borderRadius:12, border:"1px solid rgba(18,36,74,0.10)", boxShadow:"0 8px 24px rgba(18,36,74,0.12)", zIndex:50, overflow:"hidden" }}>
                {STATUS_OPTS.map(s => (
                  <button key={s.value} onClick={() => { setStatusFilter(s.value); setStatusOpen(false); setPage(1); }}
                    style={{ width:"100%", padding:"9px 14px", textAlign:"left", fontSize:13, fontWeight:s.value===statusFilter?700:400, color:s.value===statusFilter?"#12244A":"#6B7A99", cursor:"pointer", background:s.value===statusFilter?"#F4F7FC":"white", border:"none", transition:"background 0.1s", display:"flex", alignItems:"center", gap:8 }}
                    onMouseEnter={e=>{ if(s.value!==statusFilter) e.currentTarget.style.background="#F8FAFC"; }}
                    onMouseLeave={e=>{ if(s.value!==statusFilter) e.currentTarget.style.background="white"; }}>
                    {s.value
                      ? <span style={{ width:7, height:7, borderRadius:"50%", background:STATUS_META[s.value].text, flexShrink:0, display:"inline-block" }}/>
                      : <span style={{ width:7, height:7, flexShrink:0, display:"inline-block" }}/>
                    }
                    {s.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Table card ──────────────────────────────────────────────────── */}
      <div style={{ background:"white", borderRadius:16, border:"1px solid rgba(18,36,74,0.08)", boxShadow:"0 1px 4px rgba(18,36,74,0.05)" }}>
        <div style={{ overflowX:"auto" }}>
          <table style={{ width:"100%", borderCollapse:"collapse", minWidth:1020 }}>
            <thead>
              <tr>
                <SortTh   label="Booking ID"  field="id"/>
                <SortTh   label="Passenger"   field="passenger"/>
                <SortTh   label="Operator"    field="operator"/>
                <StaticTh label="Route"/>
                <SortTh   label="Date / Time" field="date"/>
                <StaticTh label="Seat / Class"/>
                <SortTh   label="Amount"      field="amount"/>
                <SortTh   label="Status"      field="status"/>
                <th style={{ padding:"11px 16px", background:"#F8FAFC", borderBottom:"1px solid rgba(18,36,74,0.06)", width:80 }}/>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} style={{ padding:"52px 20px", textAlign:"center", color:"#9BAABF", fontSize:14 }}>
                    <RefreshCw style={{ width:20, height:20, margin:"0 auto 10px", display:"block" }} className="animate-spin"/>
                    Loading bookings…
                  </td>
                </tr>
              ) : loadError ? (
                <tr>
                  <td colSpan={9} style={{ padding:"52px 20px", textAlign:"center" }}>
                    <AlertTriangle style={{ width:22, height:22, color:"#DC2626", margin:"0 auto 10px", display:"block" }}/>
                    <p style={{ fontSize:13.5, fontWeight:700, color:"#12244A", margin:"0 0 4px" }}>{loadError}</p>
                    <p style={{ fontSize:12, color:"#9BAABF", margin:"0 0 14px" }}>Check that the API is running on port 4000.</p>
                    <button onClick={load} style={{ height:36, padding:"0 18px", borderRadius:10, border:"none", background:"#12244A", color:"white", fontSize:12.5, fontWeight:700, cursor:"pointer" }}>Try again</button>
                  </td>
                </tr>
              ) : paged.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ padding:"52px 20px", textAlign:"center", color:"#9BAABF", fontSize:14, fontStyle:"italic" }}>
                    No bookings match your current filters.
                  </td>
                </tr>
              ) : paged.map((b, i) => (
                <tr key={b.id}
                  style={{ borderBottom:i<paged.length-1?"1px solid rgba(18,36,74,0.05)":"none", background:i%2===0?"white":"#FAFBFE", transition:"background 0.1s ease" }}
                  onMouseEnter={e=>(e.currentTarget.style.background="#EEF4FF")}
                  onMouseLeave={e=>(e.currentTarget.style.background=i%2===0?"white":"#FAFBFE")}>

                  {/* Booking ID */}
                  <td style={{ padding:"13px 16px", whiteSpace:"nowrap" }}>
                    <span style={{ fontFamily:"'Courier New',monospace", fontSize:12, fontWeight:700, color:"#12244A", letterSpacing:"0.02em" }}>{b.id}</span>
                  </td>

                  {/* Passenger */}
                  <td style={{ padding:"13px 16px" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:9 }}>
                      <div style={{ width:32, height:32, borderRadius:"50%", background:colorOf(b.passenger), display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
                        <span style={{ fontSize:11, fontWeight:800, color:"white", fontFamily:"Poppins,sans-serif" }}>{initialsOf(b.passenger)}</span>
                      </div>
                      <span style={{ fontSize:13, fontWeight:600, color:"#12244A", whiteSpace:"nowrap" }}>{b.passenger}</span>
                    </div>
                  </td>

                  {/* Operator */}
                  <td style={{ padding:"13px 16px" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                      <div style={{ width:28, height:28, borderRadius:"50%", background:colorOf(b.operator), display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
                        <span style={{ fontSize:9, fontWeight:800, color:"white", fontFamily:"Poppins,sans-serif" }}>{initialsOf(b.operator)}</span>
                      </div>
                      <div>
                        <p style={{ fontSize:12.5, fontWeight:600, color:"#12244A", margin:0, whiteSpace:"nowrap" }}>{b.operator}</p>
                        <span style={{ display:"inline-flex", alignItems:"center", gap:4, fontSize:10, fontWeight:700, color:MODE_COLOR[b.mode], background:MODE_BG[b.mode], padding:"1px 7px", borderRadius:10, marginTop:2 }}>
                          {b.mode==="bus"    && <BusSmall/>}
                          {b.mode==="train"  && <TrainSmall/>}
                          {b.mode==="air"    && <Plane  style={{ width:9, height:9 }}/>}
                          {b.mode==="launch" && <Anchor style={{ width:9, height:9 }}/>}
                          {MODE_LABEL[b.mode]}
                        </span>
                      </div>
                    </div>
                  </td>

                  {/* Route */}
                  <td style={{ padding:"13px 16px", whiteSpace:"nowrap" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                      <span style={{ fontSize:13, fontWeight:600, color:"#12244A" }}>{b.from}</span>
                      <ArrowRight style={{ width:13, height:13, color:"#9BAABF", flexShrink:0 }}/>
                      <span style={{ fontSize:13, fontWeight:600, color:"#12244A" }}>{b.to}</span>
                    </div>
                  </td>

                  {/* Date/Time */}
                  <td style={{ padding:"13px 16px", whiteSpace:"nowrap" }}>
                    <p style={{ fontSize:12.5, fontWeight:600, color:"#12244A", margin:0 }}>{b.date}</p>
                    <p style={{ fontSize:11.5, color:"#6B7A99", margin:"2px 0 0" }}>{to12Hour(b.time)}</p>
                  </td>

                  {/* Seat/Class */}
                  <td style={{ padding:"13px 16px", fontSize:12.5, color:"#12244A", fontWeight:500, whiteSpace:"nowrap" }}>
                    {b.seatClass}
                  </td>

                  {/* Amount */}
                  <td style={{ padding:"13px 16px", whiteSpace:"nowrap" }}>
                    <span style={{ fontSize:13.5, fontWeight:700, color:"#12244A" }}>৳{b.amount.toLocaleString()}</span>
                  </td>

                  {/* Status */}
                  <td style={{ padding:"13px 16px" }}>
                    <span style={{ display:"inline-flex", alignItems:"center", gap:5, padding:"4px 10px", borderRadius:20, fontSize:11.5, fontWeight:700, background:STATUS_META[b.status].bg, color:STATUS_META[b.status].text, whiteSpace:"nowrap" }}>
                      {STATUS_META[b.status].label}
                    </span>
                  </td>

                  {/* Actions */}
                  <td style={{ padding:"13px 16px" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:4 }}>
                      {/* Cancel (hidden for already-cancelled/refunded) */}
                      {b.status !== "cancelled" && b.status !== "refunded" && (
                        <button title="Cancel booking" onClick={() => setCancelling(b)}
                          style={{ width:30, height:30, borderRadius:8, border:"1px solid rgba(18,36,74,0.10)", background:"white", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", transition:"all 0.15s" }}
                          onMouseEnter={e=>{ e.currentTarget.style.background="#FEF2F2"; e.currentTarget.style.borderColor="#DC2626"; (e.currentTarget.querySelector("svg") as SVGElement).style.color="#DC2626"; }}
                          onMouseLeave={e=>{ e.currentTarget.style.background="white"; e.currentTarget.style.borderColor="rgba(18,36,74,0.10)"; (e.currentTarget.querySelector("svg") as SVGElement).style.color="#9BAABF"; }}>
                          <XCircle style={{ width:13, height:13, color:"#9BAABF" }}/>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* ── Pagination ──────────────────────────────────────────────── */}
        {!loading && !loadError && (
          <div style={{ padding:"16px 20px", borderTop:"1px solid rgba(18,36,74,0.06)", display:"flex", alignItems:"center", justifyContent:"space-between" }}>
            <span style={{ fontSize:12.5, color:"#6B7A99" }}>
              {filtered.length === 0
                ? "No results"
                : `Showing ${(currentPage-1)*PER_PAGE+1}–${Math.min(currentPage*PER_PAGE, filtered.length)} of ${filtered.length} bookings`
              }
            </span>
            <div style={{ display:"flex", gap:4, alignItems:"center" }}>
              <button disabled={currentPage===1} onClick={() => setPage(p => p-1)}
                style={{ width:32, height:32, borderRadius:8, border:"1px solid rgba(18,36,74,0.10)", background:"white", cursor:currentPage===1?"not-allowed":"pointer", display:"flex", alignItems:"center", justifyContent:"center", opacity:currentPage===1?0.4:1, transition:"background 0.1s" }}
                onMouseEnter={e=>{ if(currentPage!==1) e.currentTarget.style.background="#F4F7FC"; }}
                onMouseLeave={e=>(e.currentTarget.style.background="white")}>
                <ChevronLeft style={{ width:14, height:14, color:"#6B7A99" }}/>
              </button>
              {pageNums().map((n, i) => (
                <button key={i} onClick={() => typeof n==="number" && setPage(n)}
                  style={{ width:32, height:32, borderRadius:8, border:n===currentPage?"none":"1px solid rgba(18,36,74,0.10)", background:n===currentPage?"#12244A":"white", cursor:n==="…"?"default":"pointer", fontSize:12.5, fontWeight:600, color:n===currentPage?"white":n==="…"?"#9BAABF":"#12244A", transition:"all 0.1s ease" }}
                  onMouseEnter={e=>{ if(n!==currentPage&&n!=="…") e.currentTarget.style.background="#F4F7FC"; }}
                  onMouseLeave={e=>{ if(n!==currentPage&&n!=="…") e.currentTarget.style.background="white"; }}>
                  {n}
                </button>
              ))}
              <button disabled={currentPage===totalPages} onClick={() => setPage(p => p+1)}
                style={{ width:32, height:32, borderRadius:8, border:"1px solid rgba(18,36,74,0.10)", background:"white", cursor:currentPage===totalPages?"not-allowed":"pointer", display:"flex", alignItems:"center", justifyContent:"center", opacity:currentPage===totalPages?0.4:1, transition:"background 0.1s" }}
                onMouseEnter={e=>{ if(currentPage!==totalPages) e.currentTarget.style.background="#F4F7FC"; }}
                onMouseLeave={e=>(e.currentTarget.style.background="white")}>
                <ChevronRight style={{ width:14, height:14, color:"#6B7A99" }}/>
              </button>
            </div>
          </div>
        )}
      </div>

      {cancelling && (
        <CancelBookingModal booking={cancelling} onClose={() => setCancelling(null)} onConfirm={confirmCancel}/>
      )}
    </div>
  );
};
