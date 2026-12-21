import React, { useState, useMemo, useRef, useEffect } from "react";
import {
  Search, ChevronDown, RotateCcw, Download, Check,
  Clock, ChevronLeft, ChevronRight, AlertCircle, AlertTriangle, X, RefreshCw,
} from "lucide-react";
import { api, ApiError, type AdminPayment } from "@/app/api";

// ─── Types ────────────────────────────────────────────────────────────────────
type TxStatus     = AdminPayment["status"];
type StatusFilter = "all" | TxStatus;
type PayMethod    = AdminPayment["method"];

const TX_STATUS: Record<TxStatus, { bg:string; text:string; label:string }> = {
  success:  { bg:"#DCFCE7", text:"#15803D", label:"Success"  },
  pending:  { bg:"#FEF9C3", text:"#854D0E", label:"Pending"  },
  refunded: { bg:"#F1F5F9", text:"#475569", label:"Refunded" },
  failed:   { bg:"#FEE2E2", text:"#991B1B", label:"Failed"   },
};

const PAY_META: Record<PayMethod, { bg:string; fg:string; label:string }> = {
  card:   { bg:"#1A1F71", fg:"white", label:"Card"   },
  bkash:  { bg:"#E5007E", fg:"white", label:"bKash"  },
  nagad:  { bg:"#F7941D", fg:"white", label:"Nagad"  },
  rocket: { bg:"#7B2D8B", fg:"white", label:"Rocket" },
};

const STATUS_OPTS: { value:StatusFilter; label:string }[] = [
  { value:"all",      label:"All Statuses" },
  { value:"success",  label:"Success"      },
  { value:"pending",  label:"Pending"      },
  { value:"refunded", label:"Refunded"     },
  { value:"failed",   label:"Failed"       },
];

const initialsOf = (name: string) =>
  name.split(/\s+/).map(w => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();

const PALETTE = ["#1FA65C","#3B82F6","#8B5CF6","#F59E0B","#EF4444","#0EA5E9","#10B981","#F97316","#6366F1","#14B8A6","#EC4899","#22C55E"];
const colorOf = (s: string) => {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
};

const PER_PAGE = 10;

// ─── PayBadge ─────────────────────────────────────────────────────────────────
const PayBadge = ({ method }: { method:PayMethod }) => {
  const m = PAY_META[method];
  return (
    <span style={{ display:"inline-flex", alignItems:"center", padding:"3px 10px", borderRadius:8, background:m.bg, fontSize:11.5, fontWeight:800, color:m.fg, fontFamily:"Poppins,sans-serif", letterSpacing:"-0.01em", whiteSpace:"nowrap" }}>
      {m.label}
    </span>
  );
};

// ─── StatusBadge ─────────────────────────────────────────────────────────────
const TxBadge = ({ status }: { status:TxStatus }) => {
  const s = TX_STATUS[status];
  return (
    <span style={{ display:"inline-flex", alignItems:"center", gap:5, padding:"4px 11px", borderRadius:20, fontSize:11.5, fontWeight:700, background:s.bg, color:s.text, whiteSpace:"nowrap" }}>
      {status==="success"  && <Check        style={{ width:10, height:10 }}/>}
      {status==="pending"  && <Clock        style={{ width:10, height:10 }}/>}
      {status==="refunded" && <RotateCcw    style={{ width:10, height:10 }}/>}
      {status==="failed"   && <AlertCircle  style={{ width:10, height:10 }}/>}
      {s.label}
    </span>
  );
};

// ─── Refund confirmation ──────────────────────────────────────────────────────
const RefundModal = ({ txn, onClose, onConfirm }: {
  txn: AdminPayment; onClose: () => void; onConfirm: () => Promise<void>;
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
        <div style={{ width:48, height:48, borderRadius:14, background:"#FFFBEB", display:"flex", alignItems:"center", justifyContent:"center", marginBottom:18 }}>
          <RotateCcw style={{ width:22, height:22, color:"#B45309" }}/>
        </div>
        <h3 style={{ fontFamily:"Poppins,sans-serif", fontSize:17, fontWeight:800, color:"#12244A", margin:"0 0 8px" }}>Issue Refund?</h3>
        <p style={{ fontSize:13.5, color:"#6B7A99", margin:"0 0 22px", lineHeight:1.6 }}>
          This cancels booking <strong style={{ color:"#12244A" }}>{txn.bookingRef}</strong> and marks transaction{" "}
          <strong style={{ color:"#12244A" }}>{txn.txnRef}</strong> (৳{txn.amount.toLocaleString()}) as refunded. This action cannot be undone.
        </p>
        {error && <p style={{ fontSize:12.5, color:"#B91C1C", background:"#FEF2F2", border:"1px solid #FECACA", borderRadius:10, padding:"9px 12px", margin:"0 0 16px" }}>{error}</p>}
        <div style={{ display:"flex", gap:10, justifyContent:"flex-end" }}>
          <button onClick={onClose} disabled={busy}
            style={{ height:40, padding:"0 18px", borderRadius:10, border:"1.5px solid rgba(18,36,74,0.14)", background:"white", fontSize:13.5, fontWeight:600, color:"#12244A", cursor:"pointer" }}>
            Cancel
          </button>
          <button onClick={run} disabled={busy}
            style={{ height:40, padding:"0 18px", borderRadius:10, background:"#12244A", fontSize:13.5, fontWeight:700, color:"white", cursor:"pointer", border:"none", display:"flex", alignItems:"center", gap:6 }}>
            {busy && <RefreshCw style={{ width:13, height:13 }} className="animate-spin"/>}
            {busy ? "Processing…" : "Issue Refund"}
          </button>
        </div>
      </div>
    </div>
  );
};

// ─── PaymentsContent ──────────────────────────────────────────────────────────
export const PaymentsContent = () => {
  const [txns,         setTxns]         = useState<AdminPayment[]>([]);
  const [loading,       setLoading]      = useState(true);
  const [loadError,     setLoadError]    = useState("");
  const [notice,        setNotice]       = useState<{ ok:boolean; text:string } | null>(null);
  const [refunding,     setRefunding]    = useState<AdminPayment | null>(null);
  const [search,       setSearch]       = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [statusOpen,   setStatusOpen]   = useState(false);
  const [page,         setPage]         = useState(1);
  const statusRef = useRef<HTMLDivElement>(null);

  const load = () => {
    setLoading(true); setLoadError("");
    api.adminPayments()
      .then(({ payments }) => setTxns(payments))
      .catch(err => setLoadError(err instanceof ApiError ? err.message : "Couldn't load payments."))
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

  const confirmRefund = async () => {
    if (!refunding) return;
    await api.adminCancelBooking(refunding.bookingRef);
    setTxns(prev => prev.map(t => t.bookingRef === refunding.bookingRef ? { ...t, status:"refunded" as TxStatus } : t));
    setNotice({ ok:true, text: `${refunding.txnRef} was refunded.` });
    setRefunding(null);
  };

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return txns
      .filter(t => statusFilter==="all" || t.status===statusFilter)
      .filter(t => !q || t.txnRef.toLowerCase().includes(q) || t.bookingRef.toLowerCase().includes(q) || t.passenger.toLowerCase().includes(q));
  }, [txns, search, statusFilter]);

  const totalPages  = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const currentPage = Math.min(page, totalPages);
  const paged       = filtered.slice((currentPage-1)*PER_PAGE, currentPage*PER_PAGE);

  const pageNums = (): (number|"…")[] => {
    if (totalPages<=7) return Array.from({ length:totalPages }, (_,i) => i+1);
    const out: (number|"…")[] = [1];
    if (currentPage>3) out.push("…");
    for (let i=Math.max(2,currentPage-1); i<=Math.min(totalPages-1,currentPage+1); i++) out.push(i);
    if (currentPage<totalPages-2) out.push("…");
    out.push(totalPages);
    return out;
  };

  // Quote any field containing a comma, quote, or newline.
  const csvCell = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const exportCsv = () => {
    const header = ["Transaction ID","Booking ID","Passenger","Method","Amount","Status","Date","Time"];
    const rows = filtered.map(t => [
      t.txnRef, t.bookingRef, t.passenger, PAY_META[t.method].label,
      t.amount, TX_STATUS[t.status].label, t.date, t.time,
    ]);
    const csv = [header, ...rows].map(row => row.map(csvCell).join(",")).join("\r\n");

    // Leading BOM so Excel opens the file as UTF-8 instead of guessing wrong.
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `navora-payments-${stamp}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // Computed KPIs
  const totalRevenue   = txns.filter(t => t.status==="success").reduce((s,t)=>s+t.amount, 0);
  const pendingAmount  = txns.filter(t => t.status==="pending").reduce((s,t)=>s+t.amount, 0);
  const pendingCount   = txns.filter(t => t.status==="pending").length;
  const refundedAmount = txns.filter(t => t.status==="refunded").reduce((s,t)=>s+t.amount, 0);
  const failedCount    = txns.filter(t => t.status==="failed").length;

  const KPI = [
    { label:"Total Revenue",      value:`৳${totalRevenue.toLocaleString()}`,   sub:`${txns.filter(t=>t.status==="success").length} successful`, gradFrom:"#DCFCE7", gradTo:"#BBF7D0", valColor:"#14532D" },
    { label:"Pending Clearance",  value:`৳${pendingAmount.toLocaleString()}`,  sub:`${pendingCount} awaiting confirmation`,                      gradFrom:"#FEF9C3", gradTo:"#FDE68A", valColor:"#78350F" },
    { label:"Total Refunded",     value:`৳${refundedAmount.toLocaleString()}`, sub:`${txns.filter(t=>t.status==="refunded").length} transactions`,gradFrom:"#F1F5F9", gradTo:"#E2E8F0", valColor:"#334155" },
    { label:"Failed Transactions",value:String(failedCount),                   sub:"Require manual review",                                       gradFrom:"#FEE2E2", gradTo:"#FECACA", valColor:"#7F1D1D" },
  ];

  const today = new Date().toLocaleDateString("en-GB", { weekday:"long", day:"numeric", month:"long", year:"numeric" });

  return (
    <div>
      {/* ── Page heading ───────────────────────────────────────────── */}
      <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", marginBottom:24, gap:16, flexWrap:"wrap" }}>
        <div>
          <h1 style={{ fontFamily:"Poppins,sans-serif", fontSize:23, fontWeight:800, color:"#12244A", margin:0, lineHeight:1.2 }}>Payments & Refunds</h1>
          <p style={{ fontSize:13, color:"#6B7A99", margin:"5px 0 0" }}>{loading ? "Loading…" : `${txns.length} transactions`} · {today}</p>
        </div>
        <button onClick={exportCsv} disabled={filtered.length===0}
          style={{ height:38, paddingLeft:14, paddingRight:14, borderRadius:10, border:"1px solid rgba(18,36,74,0.12)", background:"white", fontSize:13, fontWeight:600, color:"#12244A", cursor:filtered.length===0?"not-allowed":"pointer", display:"flex", alignItems:"center", gap:6, transition:"background 0.14s", opacity:filtered.length===0?0.5:1 }}
          onMouseEnter={e=>{ if(filtered.length) e.currentTarget.style.background="#F4F7FC"; }}
          onMouseLeave={e=>(e.currentTarget.style.background="white")}>
          <Download style={{ width:14, height:14 }}/> Export CSV
        </button>
      </div>

      {notice && (
        <div style={{ marginBottom:16, padding:"11px 16px", borderRadius:12, fontSize:13, fontWeight:600, background:notice.ok?"#DCFCE7":"#FEF2F2", color:notice.ok?"#15803D":"#B91C1C", border:`1px solid ${notice.ok?"rgba(21,128,61,0.2)":"rgba(220,38,38,0.2)"}` }}>
          {notice.text}
        </div>
      )}

      {/* ── KPI strip ─────────────────────────────────────────────── */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:14, marginBottom:20 }}>
        {KPI.map(k => (
          <div key={k.label}
            style={{ background:`linear-gradient(135deg,${k.gradFrom},${k.gradTo})`, borderRadius:16, padding:"18px 20px", border:"1px solid rgba(18,36,74,0.06)", transition:"transform 0.15s ease, box-shadow 0.15s ease", cursor:"default" }}
            onMouseEnter={e=>{e.currentTarget.style.transform="translateY(-2px)";e.currentTarget.style.boxShadow="0 8px 24px rgba(18,36,74,0.10)";}}
            onMouseLeave={e=>{e.currentTarget.style.transform="";e.currentTarget.style.boxShadow="";}}>
            <p style={{ fontSize:10.5, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.07em", color:k.valColor, margin:"0 0 8px", opacity:0.7 }}>{k.label}</p>
            <p style={{ fontFamily:"Poppins,sans-serif", fontSize:24, fontWeight:800, color:k.valColor, margin:"0 0 5px", lineHeight:1 }}>{k.value}</p>
            <p style={{ fontSize:11.5, color:k.valColor, margin:0, opacity:0.65 }}>{k.sub}</p>
          </div>
        ))}
      </div>

      {/* ── Filter bar ────────────────────────────────────────────── */}
      <div style={{ background:"white", borderRadius:16, border:"1px solid rgba(18,36,74,0.08)", padding:"14px 18px", marginBottom:16, boxShadow:"0 1px 4px rgba(18,36,74,0.05)", display:"flex", alignItems:"center", gap:12, flexWrap:"wrap" }}>
        <div style={{ position:"relative", flex:"1 1 220px" }}>
          <Search style={{ position:"absolute", left:11, top:"50%", transform:"translateY(-50%)", width:14, height:14, color:"#9BAABF", pointerEvents:"none" }}/>
          <input value={search} onChange={e=>{ setSearch(e.target.value); setPage(1); }} placeholder="Search TXN ID, booking ID, or passenger…"
            style={{ width:"100%", height:38, paddingLeft:34, paddingRight:12, borderRadius:10, border:"1px solid rgba(18,36,74,0.12)", fontSize:13, color:"#12244A", outline:"none", background:"#F8FAFC", boxSizing:"border-box" }}
            onFocus={e=>(e.currentTarget.style.borderColor="#1FA65C")}
            onBlur={e=>(e.currentTarget.style.borderColor="rgba(18,36,74,0.12)")}
          />
        </div>

        <div ref={statusRef} style={{ position:"relative", flex:"0 0 158px" }}>
          <button onClick={() => setStatusOpen(o=>!o)}
            style={{ width:"100%", height:38, paddingLeft:12, paddingRight:10, borderRadius:10, border:"1px solid rgba(18,36,74,0.12)", background:statusFilter!=="all"?TX_STATUS[statusFilter].bg:"#F8FAFC", fontSize:13, fontWeight:statusFilter!=="all"?600:400, color:statusFilter!=="all"?TX_STATUS[statusFilter].text:"#9BAABF", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"space-between", gap:6 }}>
            <span>{statusFilter==="all" ? "All Statuses" : TX_STATUS[statusFilter].label}</span>
            <ChevronDown style={{ width:14, height:14, flexShrink:0, transition:"transform 0.15s", transform:statusOpen?"rotate(180deg)":"none" }}/>
          </button>
          {statusOpen && (
            <div style={{ position:"absolute", top:"calc(100% + 6px)", left:0, right:0, background:"white", borderRadius:12, border:"1px solid rgba(18,36,74,0.10)", boxShadow:"0 8px 24px rgba(18,36,74,0.12)", zIndex:50, overflow:"hidden" }}>
              {STATUS_OPTS.map(s => (
                <button key={s.value} onClick={() => { setStatusFilter(s.value); setStatusOpen(false); setPage(1); }}
                  style={{ width:"100%", padding:"9px 14px", textAlign:"left", fontSize:13, fontWeight:s.value===statusFilter?700:400, color:s.value===statusFilter?"#12244A":"#6B7A99", cursor:"pointer", background:s.value===statusFilter?"#F4F7FC":"white", border:"none", transition:"background 0.1s" }}
                  onMouseEnter={e=>{ if(s.value!==statusFilter) e.currentTarget.style.background="#F8FAFC"; }}
                  onMouseLeave={e=>{ if(s.value!==statusFilter) e.currentTarget.style.background="white"; }}>
                  {s.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {(search || statusFilter!=="all") && (
          <button onClick={() => { setSearch(""); setStatusFilter("all"); setPage(1); }}
            style={{ height:38, paddingLeft:12, paddingRight:12, borderRadius:10, border:"1px solid rgba(239,68,68,0.25)", background:"#FEF2F2", color:"#DC2626", cursor:"pointer", fontSize:12.5, fontWeight:600, display:"flex", alignItems:"center", gap:5 }}>
            <X style={{ width:12, height:12 }}/> Clear
          </button>
        )}
      </div>

      {/* ── Table card ────────────────────────────────────────────── */}
      <div style={{ background:"white", borderRadius:16, border:"1px solid rgba(18,36,74,0.08)", boxShadow:"0 1px 4px rgba(18,36,74,0.05)" }}>
        <div style={{ overflowX:"auto" }}>
          <table style={{ width:"100%", borderCollapse:"collapse", minWidth:980 }}>
            <thead>
              <tr>
                {["Transaction ID","Booking ID","Passenger","Method","Amount","Status","Date / Time",""].map((h,i) => (
                  <th key={i} style={{ padding:"11px 18px", textAlign:"left", fontSize:10.5, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.07em", color:"#6B7A99", borderBottom:"1px solid rgba(18,36,74,0.06)", background:"#F8FAFC", whiteSpace:"nowrap" }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} style={{ padding:"52px 20px", textAlign:"center", color:"#9BAABF", fontSize:14 }}>
                  <RefreshCw style={{ width:20, height:20, margin:"0 auto 10px", display:"block" }} className="animate-spin"/>Loading payments…
                </td></tr>
              ) : loadError ? (
                <tr><td colSpan={8} style={{ padding:"52px 20px", textAlign:"center" }}>
                  <AlertTriangle style={{ width:22, height:22, color:"#DC2626", margin:"0 auto 10px", display:"block" }}/>
                  <p style={{ fontSize:13.5, fontWeight:700, color:"#12244A", margin:"0 0 4px" }}>{loadError}</p>
                  <button onClick={load} style={{ height:36, padding:"0 18px", borderRadius:10, border:"none", background:"#12244A", color:"white", fontSize:12.5, fontWeight:700, cursor:"pointer" }}>Try again</button>
                </td></tr>
              ) : paged.length===0 ? (
                <tr><td colSpan={8} style={{ padding:"52px 20px", textAlign:"center", color:"#9BAABF", fontSize:14, fontStyle:"italic" }}>No transactions match.</td></tr>
              ) : paged.map((t, i) => (
                <tr key={t.id}
                  style={{ borderBottom:i<paged.length-1?"1px solid rgba(18,36,74,0.05)":"none", background:i%2===0?"white":"#FAFBFE", transition:"background 0.1s" }}
                  onMouseEnter={e=>(e.currentTarget.style.background="#EEF4FF")}
                  onMouseLeave={e=>(e.currentTarget.style.background=i%2===0?"white":"#FAFBFE")}>

                  {/* TXN ID */}
                  <td style={{ padding:"14px 18px", whiteSpace:"nowrap" }}>
                    <span style={{ fontFamily:"'Courier New',monospace", fontSize:11.5, fontWeight:700, color:"#12244A", letterSpacing:"0.02em" }}>{t.txnRef}</span>
                  </td>

                  {/* Booking ID */}
                  <td style={{ padding:"14px 18px", whiteSpace:"nowrap" }}>
                    <span style={{ fontFamily:"'Courier New',monospace", fontSize:11.5, color:"#6B7A99" }}>{t.bookingRef}</span>
                  </td>

                  {/* Passenger */}
                  <td style={{ padding:"14px 18px" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:9 }}>
                      <div style={{ width:30, height:30, borderRadius:"50%", background:colorOf(t.passenger), display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
                        <span style={{ fontSize:10, fontWeight:800, color:"white", fontFamily:"Poppins,sans-serif" }}>{initialsOf(t.passenger)}</span>
                      </div>
                      <span style={{ fontSize:13, fontWeight:600, color:"#12244A", whiteSpace:"nowrap" }}>{t.passenger}</span>
                    </div>
                  </td>

                  {/* Method */}
                  <td style={{ padding:"14px 18px" }}><PayBadge method={t.method}/></td>

                  {/* Amount */}
                  <td style={{ padding:"14px 18px", whiteSpace:"nowrap" }}>
                    <span style={{ fontSize:14, fontWeight:700, color:"#12244A" }}>৳{t.amount.toLocaleString()}</span>
                  </td>

                  {/* Status */}
                  <td style={{ padding:"14px 18px" }}><TxBadge status={t.status}/></td>

                  {/* Date / Time */}
                  <td style={{ padding:"14px 18px", whiteSpace:"nowrap" }}>
                    <p style={{ fontSize:12.5, fontWeight:600, color:"#12244A", margin:0 }}>{t.date}</p>
                    <p style={{ fontSize:11.5, color:"#6B7A99", margin:"2px 0 0" }}>{t.time}</p>
                  </td>

                  {/* Action */}
                  <td style={{ padding:"14px 18px" }}>
                    {t.status==="success" && (
                      <button onClick={() => setRefunding(t)}
                        style={{ height:30, paddingLeft:11, paddingRight:11, borderRadius:8, border:"1px solid rgba(18,36,74,0.12)", background:"white", fontSize:12, fontWeight:700, color:"#12244A", cursor:"pointer", display:"flex", alignItems:"center", gap:5, whiteSpace:"nowrap", transition:"all 0.15s" }}
                        onMouseEnter={e=>{ e.currentTarget.style.background="#FEF9C3"; e.currentTarget.style.borderColor="#D97706"; e.currentTarget.style.color="#92400E"; }}
                        onMouseLeave={e=>{ e.currentTarget.style.background="white"; e.currentTarget.style.borderColor="rgba(18,36,74,0.12)"; e.currentTarget.style.color="#12244A"; }}>
                        <RotateCcw style={{ width:11, height:11 }}/> Refund
                      </button>
                    )}
                    {t.status==="failed" && (
                      <span style={{ fontSize:12, color:"#DC2626", fontWeight:600 }}>Review</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {!loading && !loadError && (
          <div style={{ padding:"16px 20px", borderTop:"1px solid rgba(18,36,74,0.06)", display:"flex", alignItems:"center", justifyContent:"space-between" }}>
            <span style={{ fontSize:12.5, color:"#6B7A99" }}>
              {filtered.length===0?"No results":`Showing ${(currentPage-1)*PER_PAGE+1}–${Math.min(currentPage*PER_PAGE,filtered.length)} of ${filtered.length} transactions`}
            </span>
            <div style={{ display:"flex", gap:4, alignItems:"center" }}>
              <button disabled={currentPage===1} onClick={() => setPage(p=>p-1)}
                style={{ width:32, height:32, borderRadius:8, border:"1px solid rgba(18,36,74,0.10)", background:"white", cursor:currentPage===1?"not-allowed":"pointer", display:"flex", alignItems:"center", justifyContent:"center", opacity:currentPage===1?0.4:1 }}
                onMouseEnter={e=>{ if(currentPage!==1) e.currentTarget.style.background="#F4F7FC"; }}
                onMouseLeave={e=>(e.currentTarget.style.background="white")}>
                <ChevronLeft style={{ width:14, height:14, color:"#6B7A99" }}/>
              </button>
              {pageNums().map((n,i) => (
                <button key={i} onClick={() => typeof n==="number" && setPage(n)}
                  style={{ width:32, height:32, borderRadius:8, border:n===currentPage?"none":"1px solid rgba(18,36,74,0.10)", background:n===currentPage?"#12244A":"white", cursor:n==="…"?"default":"pointer", fontSize:12.5, fontWeight:600, color:n===currentPage?"white":n==="…"?"#9BAABF":"#12244A", transition:"all 0.1s" }}
                  onMouseEnter={e=>{ if(n!==currentPage&&n!=="…") e.currentTarget.style.background="#F4F7FC"; }}
                  onMouseLeave={e=>{ if(n!==currentPage&&n!=="…") e.currentTarget.style.background="white"; }}>
                  {n}
                </button>
              ))}
              <button disabled={currentPage===totalPages} onClick={() => setPage(p=>p+1)}
                style={{ width:32, height:32, borderRadius:8, border:"1px solid rgba(18,36,74,0.10)", background:"white", cursor:currentPage===totalPages?"not-allowed":"pointer", display:"flex", alignItems:"center", justifyContent:"center", opacity:currentPage===totalPages?0.4:1 }}
                onMouseEnter={e=>{ if(currentPage!==totalPages) e.currentTarget.style.background="#F4F7FC"; }}
                onMouseLeave={e=>(e.currentTarget.style.background="white")}>
                <ChevronRight style={{ width:14, height:14, color:"#6B7A99" }}/>
              </button>
            </div>
          </div>
        )}
      </div>

      {refunding && (
        <RefundModal txn={refunding} onClose={() => setRefunding(null)} onConfirm={confirmRefund}/>
      )}
    </div>
  );
};
