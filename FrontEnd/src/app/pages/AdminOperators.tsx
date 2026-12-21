import React, { useState, useMemo, useEffect } from "react";
import {
  Pencil, Search, Plane, Anchor, ShieldOff, ShieldCheck, X, RefreshCw, AlertTriangle, Trash2, Lock,
  ChevronDown, ChevronRight, ArrowRight, Clock,
} from "lucide-react";
import {
  api, ApiError, type AdminOperator, type AdminOperatorInput,
  type AdminTrainRoute, type AdminBusRoute,
} from "@/app/api";
import { to12Hour } from "@/app/format";

// ─── Types ────────────────────────────────────────────────────────────────────
type TMode      = AdminOperator["mode"];
type ModeFilter = "all" | TMode;

const MODE_LABEL: Record<TMode, string> = { bus:"Bus", train:"Train", air:"Flight", launch:"Launch" };
const MODE_COLOR: Record<TMode, string> = { bus:"#12244A", train:"#4338CA", air:"#0369A1", launch:"#0F766E" };
const MODE_BG:   Record<TMode, string>  = { bus:"#EDF1FA", train:"#EEF2FF", air:"#E0F2FE", launch:"#CCFBF1" };
const ALL_MODES: ModeFilter[]           = ["all", "bus", "train", "air", "launch"];

const initialsOf = (name: string) =>
  name.split(/\s+/).map(w => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();

// ─── Inline transport icons ───────────────────────────────────────────────────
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

// ─── Star rating display ─────────────────────────────────────────────────────
const StarRating = ({ rating }: { rating: number }) => {
  const full  = Math.floor(rating);
  const empty = 5 - Math.ceil(rating);
  const half  = 5 - full - empty; // 0 or 1
  const Star = ({ filled, half: isHalf }: { filled?: boolean; half?: boolean }) => (
    <svg width="13" height="13" viewBox="0 0 24 24" style={{ flexShrink:0 }}>
      {isHalf ? (
        <>
          <defs>
            <linearGradient id="half-star-g">
              <stop offset="50%" stopColor="#F59E0B"/>
              <stop offset="50%" stopColor="#E2E8F0"/>
            </linearGradient>
          </defs>
          <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" fill="url(#half-star-g)"/>
        </>
      ) : (
        <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" fill={filled ? "#F59E0B" : "#E2E8F0"}/>
      )}
    </svg>
  );
  return (
    <div style={{ display:"flex", alignItems:"center", gap:2 }}>
      {Array.from({ length:full  }).map((_, i) => <Star key={`f${i}`} filled />)}
      {Array.from({ length:half  }).map((_, i) => <Star key={`h${i}`} half   />)}
      {Array.from({ length:empty }).map((_, i) => <Star key={`e${i}`}         />)}
      <span style={{ fontSize:12.5, fontWeight:700, color:"#6B7A99", marginLeft:5, letterSpacing:"-0.01em" }}>{rating.toFixed(1)}</span>
    </div>
  );
};

// ─── Edit modal ───────────────────────────────────────────────────────────────
const LABEL: React.CSSProperties = { fontSize:12, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.06em", color:"#6B7A99" };

const OperatorModal = ({ operator, onClose, onSave }: {
  operator: AdminOperator;
  onClose: () => void;
  onSave: (input: AdminOperatorInput) => Promise<void>;
}) => {
  const [name, setName]     = useState(operator.name);
  const [rating, setRating] = useState(String(operator.rating || ""));
  const [color, setColor]   = useState(operator.color);
  const [errors, setErrors] = useState<Record<string,string>>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const validate = () => {
    const e: Record<string,string> = {};
    if (name.trim().length < 2) e.name = "Name is required";
    const r = Number(rating);
    if (rating && (Number.isNaN(r) || r < 0 || r > 5)) e.rating = "Rating must be 0-5";
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) e.color = "Use a hex color like #12244A";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async () => {
    setFormError("");
    if (!validate()) return;
    setSaving(true);
    try {
      await onSave({ name: name.trim(), rating: rating ? Number(rating) : 0, color });
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fields);
        if (!Object.keys(err.fields).length) setFormError(err.message);
      } else {
        setFormError("Couldn't save the operator. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ position:"fixed", inset:0, background:"rgba(13,28,60,0.55)", display:"flex", alignItems:"center", justifyContent:"center", zIndex:200, padding:16 }}
      onClick={e => e.target === e.currentTarget && !saving && onClose()}>
      <div style={{ background:"white", borderRadius:24, width:440, maxWidth:"100%", boxShadow:"0 32px 80px rgba(13,28,60,0.22)" }}>
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"26px 28px 0" }}>
          <div>
            <h2 style={{ fontFamily:"Poppins,sans-serif", fontSize:19, fontWeight:800, color:"#12244A", margin:0 }}>Edit Operator</h2>
            <p style={{ fontSize:12.5, color:"#9BAABF", margin:"4px 0 0" }}>{MODE_LABEL[operator.mode]} · {operator.id}</p>
          </div>
          <button onClick={onClose} disabled={saving}
            style={{ width:32, height:32, borderRadius:9, border:"1px solid rgba(18,36,74,0.10)", background:"white", cursor:saving?"wait":"pointer", display:"flex", alignItems:"center", justifyContent:"center" }}>
            <X style={{ width:15, height:15, color:"#6B7A99" }}/>
          </button>
        </div>

        <div style={{ padding:"22px 28px", display:"flex", flexDirection:"column", gap:16 }}>
          <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
            <label style={LABEL}>Operator Name</label>
            <input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Green Line"
              style={{ height:42, padding:"0 14px", borderRadius:10, border:`1px solid ${errors.name?"#DC2626":"rgba(18,36,74,0.14)"}`, fontSize:13.5, color:"#12244A", outline:"none", boxSizing:"border-box" }}/>
            {errors.name && <p style={{ fontSize:11.5, color:"#DC2626", margin:0 }}>{errors.name}</p>}
          </div>

          <div style={{ display:"flex", gap:14 }}>
            <div style={{ flex:1, display:"flex", flexDirection:"column", gap:6 }}>
              <label style={LABEL}>Rating (0-5)</label>
              <input value={rating} onChange={e => setRating(e.target.value)} placeholder="4.5" inputMode="decimal"
                style={{ height:42, padding:"0 14px", borderRadius:10, border:`1px solid ${errors.rating?"#DC2626":"rgba(18,36,74,0.14)"}`, fontSize:13.5, color:"#12244A", outline:"none", boxSizing:"border-box" }}/>
              {errors.rating && <p style={{ fontSize:11.5, color:"#DC2626", margin:0 }}>{errors.rating}</p>}
            </div>
            <div style={{ flex:1, display:"flex", flexDirection:"column", gap:6 }}>
              <label style={LABEL}>Brand Color</label>
              <div style={{ display:"flex", gap:8, alignItems:"center" }}>
                <input type="color" value={/^#[0-9a-fA-F]{6}$/.test(color) ? color : "#12244A"}
                  onChange={e => setColor(e.target.value)}
                  style={{ width:42, height:42, borderRadius:10, border:"1px solid rgba(18,36,74,0.14)", padding:2, cursor:"pointer" }}/>
                <input value={color} onChange={e => setColor(e.target.value)} placeholder="#12244A"
                  style={{ flex:1, height:42, padding:"0 12px", borderRadius:10, border:`1px solid ${errors.color?"#DC2626":"rgba(18,36,74,0.14)"}`, fontSize:13, color:"#12244A", outline:"none", boxSizing:"border-box", fontFamily:"'Courier New',monospace" }}/>
              </div>
              {errors.color && <p style={{ fontSize:11.5, color:"#DC2626", margin:0 }}>{errors.color}</p>}
            </div>
          </div>

          {formError && (
            <div style={{ display:"flex", gap:8, alignItems:"flex-start", padding:"10px 12px", borderRadius:10, background:"#FEF2F2", border:"1px solid rgba(220,38,38,0.2)" }}>
              <AlertTriangle style={{ width:14, height:14, color:"#DC2626", flexShrink:0, marginTop:1 }}/>
              <p style={{ fontSize:12.5, color:"#B91C1C", margin:0 }}>{formError}</p>
            </div>
          )}
        </div>

        <div style={{ display:"flex", gap:10, padding:"0 28px 26px" }}>
          <button onClick={onClose} disabled={saving}
            style={{ flex:1, height:44, borderRadius:11, border:"1px solid rgba(18,36,74,0.14)", background:"white", color:"#6B7A99", fontSize:13.5, fontWeight:700, cursor:saving?"wait":"pointer" }}>
            Cancel
          </button>
          <button onClick={handleSubmit} disabled={saving}
            style={{ flex:1, height:44, borderRadius:11, border:"none", background:"linear-gradient(135deg,#12244A,#1FA65C)", color:"white", fontSize:13.5, fontWeight:700, cursor:saving?"wait":"pointer", display:"flex", alignItems:"center", justifyContent:"center", gap:8 }}>
            {saving && <RefreshCw style={{ width:14, height:14 }} className="animate-spin"/>}
            {saving ? "Saving…" : "Save Changes"}
          </button>
        </div>
      </div>
    </div>
  );
};

// ─── Delete confirmation modal ────────────────────────────────────────────────
const DeleteOperatorModal = ({ operator, onClose, onConfirm, onDeactivate }: {
  operator: AdminOperator;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  onDeactivate: () => Promise<void>;
}) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // The server refuses to delete an operator with bookings on record, so this
  // offers deactivation instead of a delete button that would just fail.
  const blocked = operator.totalBookings > 0;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError("");
    try { await fn(); }
    catch (err) { setError(err instanceof ApiError ? err.message : "Something went wrong."); setBusy(false); }
  };

  return (
    <div style={{ position:"fixed", inset:0, background:"rgba(13,28,60,0.55)", display:"flex", alignItems:"center", justifyContent:"center", zIndex:200, padding:16 }}
      onClick={e => e.target===e.currentTarget && !busy && onClose()}>
      <div style={{ background:"white", borderRadius:20, width:440, maxWidth:"100%", padding:"32px", boxShadow:"0 32px 80px rgba(13,28,60,0.22)" }}>
        <div style={{ width:48, height:48, borderRadius:14, background:blocked?"#FFFBEB":"#FEF2F2", display:"flex", alignItems:"center", justifyContent:"center", marginBottom:18 }}>
          {blocked ? <Lock style={{ width:22, height:22, color:"#B45309" }}/> : <Trash2 style={{ width:22, height:22, color:"#DC2626" }}/>}
        </div>
        <h3 style={{ fontFamily:"Poppins,sans-serif", fontSize:17, fontWeight:800, color:"#12244A", margin:"0 0 8px" }}>
          {blocked ? "This operator can't be deleted" : "Delete Operator?"}
        </h3>
        <p style={{ fontSize:13.5, color:"#6B7A99", margin:"0 0 6px", lineHeight:1.6 }}>
          <strong style={{ color:"#12244A" }}>{operator.name}</strong>
          {blocked
            ? <> has {operator.totalBookings} booking{operator.totalBookings===1?"":"s"} on record across its routes. Deleting it would erase those passengers' trip history.</>
            : operator.activeRoutes > 0
              ? <> runs {operator.activeRoutes} active route{operator.activeRoutes===1?"":"s"}. Deleting it also deletes every one of its routes and schedules — none of them have bookings, so nothing else is affected.</>
              : <> has no routes or bookings, so nothing else is affected.</>}
        </p>
        <p style={{ fontSize:12.5, color:blocked?"#6B7A99":"#DC2626", margin:"0 0 22px" }}>
          {blocked
            ? (operator.active ? "Deactivate it instead: its routes disappear from passenger search, and existing tickets stay valid." : "It's already inactive, so passengers can't book its routes.")
            : "This permanently deletes the operator, its routes, fare classes and any still-empty schedules. This action cannot be undone."}
        </p>
        {error && <p style={{ fontSize:12.5, color:"#B91C1C", background:"#FEF2F2", border:"1px solid #FECACA", borderRadius:10, padding:"9px 12px", margin:"0 0 16px" }}>{error}</p>}
        <div style={{ display:"flex", gap:10, justifyContent:"flex-end" }}>
          <button onClick={onClose} disabled={busy}
            style={{ height:40, padding:"0 18px", borderRadius:10, border:"1.5px solid rgba(18,36,74,0.14)", background:"white", fontSize:13.5, fontWeight:600, color:"#12244A", cursor:"pointer" }}>
            {blocked && !operator.active ? "Close" : "Cancel"}
          </button>
          {blocked ? (operator.active && (
            <button onClick={() => run(onDeactivate)} disabled={busy}
              style={{ height:40, padding:"0 18px", borderRadius:10, background:"#12244A", fontSize:13.5, fontWeight:700, color:"white", cursor:"pointer", border:"none" }}>
              {busy ? "Deactivating…" : "Deactivate Instead"}
            </button>
          )) : (
            <button onClick={() => run(onConfirm)} disabled={busy}
              style={{ height:40, padding:"0 18px", borderRadius:10, background:"linear-gradient(135deg,#DC2626,#991B1B)", fontSize:13.5, fontWeight:700, color:"white", cursor:"pointer", border:"none", display:"flex", alignItems:"center", gap:6 }}>
              <Trash2 style={{ width:14, height:14 }}/> {busy ? "Deleting…" : "Delete"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

// ─── OperatorsContent ─────────────────────────────────────────────────────────
export const OperatorsContent = () => {
  const [operators,  setOperators]  = useState<AdminOperator[]>([]);
  const [loading,     setLoading]   = useState(true);
  const [loadError,   setLoadError] = useState("");
  const [modeFilter, setModeFilter] = useState<ModeFilter>("all");
  const [search,     setSearch]     = useState("");
  const [pending,    setPending]    = useState<Set<string>>(new Set());
  const [editing,    setEditing]    = useState<AdminOperator | null>(null);
  const [deleting,   setDeleting]   = useState<AdminOperator | null>(null);
  const [notice,     setNotice]     = useState<{ ok:boolean; text:string } | null>(null);

  // Every operator's individual routes/trains, fetched lazily the first time
  // its row is expanded and cached from then on (a route can only belong to
  // one operator, so nothing here goes stale while this page is open).
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [routesByOp, setRoutesByOp] = useState<Record<string, { loading:boolean; error:string; rows:(AdminTrainRoute|AdminBusRoute)[] }>>({});

  const toggleExpand = (op: AdminOperator) => {
    setExpanded(prev => {
      const next = new Set(prev);
      if (next.has(op.id)) { next.delete(op.id); return next; }
      next.add(op.id);
      return next;
    });
    if (routesByOp[op.id] || (op.mode !== "bus" && op.mode !== "train")) return;
    setRoutesByOp(prev => ({ ...prev, [op.id]: { loading:true, error:"", rows:[] } }));
    const request = op.mode === "train" ? api.adminTrainRoutes() : api.adminBusRoutes();
    request
      .then(({ routes }) => {
        const rows = op.mode === "train"
          ? routes as AdminTrainRoute[]                                    // one national operator — every train is its
          : (routes as AdminBusRoute[]).filter(r => r.operator === op.name); // bus has many, so filter to this one
        setRoutesByOp(prev => ({ ...prev, [op.id]: { loading:false, error:"", rows } }));
      })
      .catch(err => setRoutesByOp(prev => ({ ...prev, [op.id]: { loading:false, error: err instanceof ApiError ? err.message : "Couldn't load routes.", rows:[] } })));
  };

  const load = () => {
    setLoading(true); setLoadError("");
    api.adminOperators()
      .then(({ operators }) => setOperators(operators))
      .catch(err => setLoadError(err instanceof ApiError ? err.message : "Couldn't load operators."))
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  const toggleActive = async (op: AdminOperator) => {
    setPending(p => new Set(p).add(op.id));
    try {
      const { operator } = await api.adminSetOperatorActive(op.id, !op.active);
      setOperators(prev => prev.map(o => o.id === operator.id ? operator : o));
      setNotice({ ok:true, text: `${operator.name} is now ${operator.active ? "active" : "inactive"}.` });
    } catch (err) {
      setNotice({ ok:false, text: err instanceof ApiError ? err.message : "Couldn't update that operator." });
    } finally {
      setPending(p => { const n = new Set(p); n.delete(op.id); return n; });
    }
  };

  const saveEdit = async (input: AdminOperatorInput) => {
    if (!editing) return;
    const { operator } = await api.adminUpdateOperator(editing.id, input);
    setOperators(prev => prev.map(o => o.id === operator.id ? operator : o));
    setNotice({ ok:true, text: `${operator.name} updated.` });
    setEditing(null);
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    await api.adminDeleteOperator(deleting.id);
    setOperators(prev => prev.filter(o => o.id !== deleting.id));
    setNotice({ ok:true, text: `${deleting.name} and its routes were deleted.` });
    setDeleting(null);
  };

  const deactivateInstead = async () => {
    if (!deleting) return;
    const { operator } = await api.adminSetOperatorActive(deleting.id, false);
    setOperators(prev => prev.map(o => o.id === operator.id ? operator : o));
    setNotice({ ok:true, text: `${operator.name} is now inactive.` });
    setDeleting(null);
  };

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return operators
      .filter(op => modeFilter==="all" || op.mode===modeFilter)
      .filter(op => !q || op.name.toLowerCase().includes(q));
  }, [operators, modeFilter, search]);

  const activeCount = filtered.filter(op => op.active).length;

  return (
    <div>
      {/* ── Page heading ───────────────────────────────────────────── */}
      <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", marginBottom:24, flexWrap:"wrap", gap:16 }}>
        <div>
          <h1 style={{ fontFamily:"Poppins,sans-serif", fontSize:23, fontWeight:800, color:"#12244A", margin:0, lineHeight:1.2 }}>Operators</h1>
          <p style={{ fontSize:13, color:"#6B7A99", margin:"5px 0 0" }}>
            {loading ? "Loading…" : `${filtered.length} operator${filtered.length!==1?"s":""} · ${activeCount} active`}
          </p>
        </div>
        {/* KPI strip */}
        {!loading && !loadError && (
          <div style={{ display:"flex", gap:12 }}>
            {[
              { label:"Total Operators", value:operators.length, color:"#12244A", bg:"#EDF1FA" },
              { label:"Active",          value:operators.filter(o=>o.active).length,  color:"#15803D", bg:"#DCFCE7" },
              { label:"Inactive",        value:operators.filter(o=>!o.active).length, color:"#991B1B", bg:"#FEE2E2" },
            ].map(k => (
              <div key={k.label} style={{ background:k.bg, borderRadius:12, padding:"10px 18px", minWidth:90, textAlign:"center" }}>
                <p style={{ fontFamily:"Poppins,sans-serif", fontSize:20, fontWeight:800, color:k.color, margin:0 }}>{k.value}</p>
                <p style={{ fontSize:11, fontWeight:600, color:k.color, margin:"2px 0 0", opacity:0.7 }}>{k.label}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Notice ─────────────────────────────────────────────────── */}
      {notice && (
        <div style={{ marginBottom:16, padding:"11px 16px", borderRadius:12, fontSize:13, fontWeight:600, background:notice.ok?"#DCFCE7":"#FEF2F2", color:notice.ok?"#15803D":"#B91C1C", border:`1px solid ${notice.ok?"rgba(21,128,61,0.2)":"rgba(220,38,38,0.2)"}` }}>
          {notice.text}
        </div>
      )}

      {/* ── Filter bar ─────────────────────────────────────────────── */}
      <div style={{ background:"white", borderRadius:16, border:"1px solid rgba(18,36,74,0.08)", padding:"16px 20px", marginBottom:16, boxShadow:"0 1px 4px rgba(18,36,74,0.05)", display:"flex", alignItems:"center", gap:16, flexWrap:"wrap" }}>
        {ALL_MODES.map(m => {
          const active = modeFilter===m;
          return (
            <button key={m} onClick={() => setModeFilter(m)}
              style={{ height:34, paddingLeft:16, paddingRight:16, borderRadius:20, fontSize:13, fontWeight:active?700:500, cursor:"pointer", border:active?"none":"1px solid rgba(18,36,74,0.10)", background:active?(m==="all"?"linear-gradient(135deg,#12244A,#1FA65C)":MODE_BG[m as TMode]):"white", color:active?(m==="all"?"white":MODE_COLOR[m as TMode]):"#6B7A99", transition:"all 0.15s ease" }}>
              {m==="all" ? "All Modes" : MODE_LABEL[m as TMode]}
            </button>
          );
        })}
        <div style={{ position:"relative", flex:"1 1 180px", minWidth:150, marginLeft:"auto" }}>
          <Search style={{ position:"absolute", left:11, top:"50%", transform:"translateY(-50%)", width:14, height:14, color:"#9BAABF", pointerEvents:"none" }}/>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search operators…"
            style={{ width:"100%", height:36, paddingLeft:34, paddingRight:12, borderRadius:10, border:"1px solid rgba(18,36,74,0.12)", fontSize:13, color:"#12244A", outline:"none", background:"#F8FAFC", boxSizing:"border-box" }}
            onFocus={e=>(e.currentTarget.style.borderColor="#1FA65C")}
            onBlur={e=>(e.currentTarget.style.borderColor="rgba(18,36,74,0.12)")}
          />
        </div>
      </div>

      {/* ── Table ──────────────────────────────────────────────────── */}
      <div style={{ background:"white", borderRadius:16, border:"1px solid rgba(18,36,74,0.08)", boxShadow:"0 1px 4px rgba(18,36,74,0.05)" }}>
        <div style={{ overflowX:"auto" }}>
          <table style={{ width:"100%", borderCollapse:"collapse", minWidth:820 }}>
            <thead>
              <tr>
                {["","Operator","Mode","Active Routes","Total Bookings","Rating","Status",""].map((h,i) => (
                  <th key={i} style={{ padding:"11px 18px", textAlign:"left", fontSize:10.5, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.07em", color:"#6B7A99", borderBottom:"1px solid rgba(18,36,74,0.06)", whiteSpace:"nowrap", background:"#F8FAFC" }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} style={{ padding:"52px 20px", textAlign:"center", color:"#9BAABF", fontSize:14 }}>
                    <RefreshCw style={{ width:20, height:20, margin:"0 auto 10px", display:"block" }} className="animate-spin"/>
                    Loading operators…
                  </td>
                </tr>
              ) : loadError ? (
                <tr>
                  <td colSpan={8} style={{ padding:"52px 20px", textAlign:"center" }}>
                    <AlertTriangle style={{ width:22, height:22, color:"#DC2626", margin:"0 auto 10px", display:"block" }}/>
                    <p style={{ fontSize:13.5, fontWeight:700, color:"#12244A", margin:"0 0 4px" }}>{loadError}</p>
                    <p style={{ fontSize:12, color:"#9BAABF", margin:"0 0 14px" }}>Please check your connection and try again.</p>
                    <button onClick={load} style={{ height:36, padding:"0 18px", borderRadius:10, border:"none", background:"#12244A", color:"white", fontSize:12.5, fontWeight:700, cursor:"pointer" }}>Try again</button>
                  </td>
                </tr>
              ) : filtered.length===0 ? (
                <tr>
                  <td colSpan={8} style={{ padding:"52px 20px", textAlign:"center", color:"#9BAABF", fontSize:14, fontStyle:"italic" }}>
                    No operators match your filters.
                  </td>
                </tr>
              ) : filtered.map((op, i) => {
                const busy = pending.has(op.id);
                const initials = initialsOf(op.name);
                const isOpen = expanded.has(op.id);
                const canDrillDown = op.mode === "bus" || op.mode === "train";
                const entry = routesByOp[op.id];
                return (
                <React.Fragment key={op.id}>
                <tr
                  style={{ borderBottom:isOpen?"none":(i<filtered.length-1?"1px solid rgba(18,36,74,0.05)":"none"), background:i%2===0?"white":"#FAFBFE", transition:"background 0.1s" }}
                  onMouseEnter={e=>(e.currentTarget.style.background="#EEF4FF")}
                  onMouseLeave={e=>(e.currentTarget.style.background=i%2===0?"white":"#FAFBFE")}>

                  {/* Expand toggle */}
                  <td style={{ padding:"14px 6px 14px 18px", width:28 }}>
                    <button onClick={() => canDrillDown && toggleExpand(op)} disabled={!canDrillDown}
                      title={canDrillDown ? (isOpen ? "Hide routes" : "Show individual routes") : "Route drill-down isn't available for this mode yet"}
                      style={{ width:24, height:24, borderRadius:7, border:"none", background:"transparent", cursor:canDrillDown?"pointer":"default", display:"flex", alignItems:"center", justifyContent:"center", opacity:canDrillDown?1:0.25 }}>
                      {isOpen ? <ChevronDown style={{ width:15, height:15, color:"#6B7A99" }}/> : <ChevronRight style={{ width:15, height:15, color:"#6B7A99" }}/>}
                    </button>
                  </td>

                  {/* Operator */}
                  <td style={{ padding:"14px 18px" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:11 }}>
                      <div style={{ width:38, height:38, borderRadius:"50%", background:op.active?op.color:"#CBD5E1", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0, transition:"background 0.2s" }}>
                        <span style={{ fontSize:12, fontWeight:800, color:"white", fontFamily:"Poppins,sans-serif" }}>{initials}</span>
                      </div>
                      <div>
                        <p style={{ fontSize:13.5, fontWeight:700, color:op.active?"#12244A":"#9BAABF", margin:0, whiteSpace:"nowrap", transition:"color 0.2s" }}>{op.name}</p>
                        <p style={{ fontSize:11, color:"#9BAABF", margin:"2px 0 0", fontFamily:"'Courier New',monospace" }}>OP-{op.id}</p>
                      </div>
                    </div>
                  </td>

                  {/* Mode */}
                  <td style={{ padding:"14px 18px" }}>
                    <span style={{ display:"inline-flex", alignItems:"center", gap:5, padding:"4px 11px", borderRadius:20, fontSize:11.5, fontWeight:700, background:MODE_BG[op.mode], color:MODE_COLOR[op.mode], whiteSpace:"nowrap" }}>
                      {op.mode==="bus"    && <BusSmall/>}
                      {op.mode==="train"  && <TrainSmall/>}
                      {op.mode==="air"    && <Plane  style={{ width:10, height:10 }}/>}
                      {op.mode==="launch" && <Anchor style={{ width:10, height:10 }}/>}
                      {MODE_LABEL[op.mode]}
                    </span>
                  </td>

                  {/* Active Routes */}
                  <td style={{ padding:"14px 18px" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:7 }}>
                      <div style={{ width:28, height:28, borderRadius:8, background:op.activeRoutes>0?"#EDF1FA":"#F8FAFC", display:"flex", alignItems:"center", justifyContent:"center" }}>
                        <span style={{ fontSize:13, fontWeight:800, color:op.activeRoutes>0?"#12244A":"#9BAABF", fontFamily:"Poppins,sans-serif" }}>{op.activeRoutes}</span>
                      </div>
                      <span style={{ fontSize:12.5, color:"#6B7A99" }}>routes</span>
                    </div>
                  </td>

                  {/* Total Bookings */}
                  <td style={{ padding:"14px 18px", fontSize:13.5, fontWeight:700, color:"#12244A", whiteSpace:"nowrap" }}>
                    {op.totalBookings.toLocaleString()}
                  </td>

                  {/* Rating */}
                  <td style={{ padding:"14px 18px" }}>
                    <StarRating rating={op.rating}/>
                  </td>

                  {/* Status */}
                  <td style={{ padding:"14px 18px" }}>
                    <span style={{ display:"inline-flex", alignItems:"center", gap:5, padding:"4px 12px", borderRadius:20, fontSize:11.5, fontWeight:700, background:op.active?"#DCFCE7":"#F1F5F9", color:op.active?"#15803D":"#6B7A99", whiteSpace:"nowrap" }}>
                      <span style={{ width:6, height:6, borderRadius:"50%", background:op.active?"#15803D":"#9BAABF", display:"inline-block", flexShrink:0 }}/>
                      {op.active ? "Active" : "Inactive"}
                    </span>
                  </td>

                  {/* Actions */}
                  <td style={{ padding:"14px 18px" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                      {/* Edit */}
                      <button title="Edit operator" onClick={() => setEditing(op)}
                        style={{ width:32, height:32, borderRadius:9, border:"1px solid rgba(18,36,74,0.10)", background:"white", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", transition:"all 0.15s" }}
                        onMouseEnter={e=>{e.currentTarget.style.background="#FFFBEB";e.currentTarget.style.borderColor="#D97706";(e.currentTarget.querySelector("svg") as SVGElement).style.color="#D97706";}}
                        onMouseLeave={e=>{e.currentTarget.style.background="white";e.currentTarget.style.borderColor="rgba(18,36,74,0.10)";(e.currentTarget.querySelector("svg") as SVGElement).style.color="#9BAABF";}}>
                        <Pencil style={{ width:13, height:13, color:"#9BAABF" }}/>
                      </button>
                      {/* Deactivate / Activate */}
                      <button onClick={() => toggleActive(op)} disabled={busy}
                        title={op.active ? "Deactivate operator" : "Activate operator"}
                        style={{ height:32, paddingLeft:12, paddingRight:12, borderRadius:9, border:`1px solid ${op.active?"rgba(185,28,28,0.2)":"rgba(21,128,61,0.2)"}`, background:op.active?"#FEF2F2":"#F0FDF4", cursor:busy?"wait":"pointer", fontSize:12, fontWeight:700, color:op.active?"#DC2626":"#15803D", display:"flex", alignItems:"center", gap:5, transition:"all 0.15s", whiteSpace:"nowrap", opacity:busy?0.6:1 }}
                        onMouseEnter={e=>{if(!busy)e.currentTarget.style.background=op.active?"#FEE2E2":"#DCFCE7";}}
                        onMouseLeave={e=>{e.currentTarget.style.background=op.active?"#FEF2F2":"#F0FDF4";}}>
                        {busy
                          ? <RefreshCw style={{ width:12, height:12 }} className="animate-spin"/>
                          : op.active
                            ? <><ShieldOff  style={{ width:12, height:12 }}/> Deactivate</>
                            : <><ShieldCheck style={{ width:12, height:12 }}/> Activate</>}
                      </button>
                      {/* Delete */}
                      <button title="Delete operator" onClick={() => setDeleting(op)}
                        style={{ width:32, height:32, borderRadius:9, border:"1px solid rgba(18,36,74,0.10)", background:"white", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", transition:"all 0.15s" }}
                        onMouseEnter={e=>{e.currentTarget.style.background="#FEF2F2";e.currentTarget.style.borderColor="#DC2626";(e.currentTarget.querySelector("svg") as SVGElement).style.color="#DC2626";}}
                        onMouseLeave={e=>{e.currentTarget.style.background="white";e.currentTarget.style.borderColor="rgba(18,36,74,0.10)";(e.currentTarget.querySelector("svg") as SVGElement).style.color="#9BAABF";}}>
                        <Trash2 style={{ width:13, height:13, color:"#9BAABF" }}/>
                      </button>
                    </div>
                  </td>
                </tr>

                {isOpen && (
                  <tr style={{ borderBottom:i<filtered.length-1?"1px solid rgba(18,36,74,0.05)":"none", background:"#F8FAFC" }}>
                    <td/>
                    <td colSpan={7} style={{ padding:"4px 18px 18px" }}>
                      {!entry || entry.loading ? (
                        <div style={{ display:"flex", alignItems:"center", gap:8, padding:"14px 4px", color:"#9BAABF", fontSize:12.5 }}>
                          <RefreshCw style={{ width:14, height:14 }} className="animate-spin"/> Loading {op.mode} routes…
                        </div>
                      ) : entry.error ? (
                        <p style={{ padding:"10px 4px", color:"#DC2626", fontSize:12.5, margin:0 }}>{entry.error}</p>
                      ) : entry.rows.length === 0 ? (
                        <p style={{ padding:"10px 4px", color:"#9BAABF", fontSize:12.5, fontStyle:"italic", margin:0 }}>
                          {op.name} has no routes yet. Add one from Routes &amp; Schedules.
                        </p>
                      ) : (
                        <div style={{ background:"white", borderRadius:12, border:"1px solid rgba(18,36,74,0.08)", overflow:"hidden" }}>
                          <table style={{ width:"100%", borderCollapse:"collapse" }}>
                            <thead>
                              <tr>
                                {(op.mode === "train" ? ["Train","Route","Schedule","Classes"] : ["Route","Type","Fare","Status"]).map(h => (
                                  <th key={h} style={{ padding:"8px 14px", textAlign:"left", fontSize:10, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.06em", color:"#9BAABF", background:"#F8FAFC", borderBottom:"1px solid rgba(18,36,74,0.06)" }}>{h}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {op.mode === "train" ? (entry.rows as AdminTrainRoute[]).map((r, ri, arr) => (
                                <tr key={r.id} style={{ borderBottom: ri<arr.length-1 ? "1px solid rgba(18,36,74,0.05)" : "none" }}>
                                  <td style={{ padding:"9px 14px" }}>
                                    <p style={{ fontSize:12.5, fontWeight:700, color:"#12244A", margin:0 }}>{r.name}</p>
                                    <p style={{ fontSize:10.5, color:"#9BAABF", margin:"1px 0 0", fontFamily:"'Courier New',monospace" }}>#{r.number}</p>
                                  </td>
                                  <td style={{ padding:"9px 14px", whiteSpace:"nowrap" }}>
                                    <div style={{ display:"flex", alignItems:"center", gap:5, fontSize:12, color:"#12244A" }}>
                                      {r.from}<ArrowRight style={{ width:10, height:10, color:"#9BAABF" }}/>{r.to}
                                    </div>
                                  </td>
                                  <td style={{ padding:"9px 14px", whiteSpace:"nowrap", fontSize:12, color:"#6B7A99" }}>
                                    <Clock style={{ width:10, height:10, display:"inline", marginRight:4, verticalAlign:"-1px" }}/>
                                    {to12Hour(r.departure)} → {to12Hour(r.arrival)} · {r.operatingDays}
                                  </td>
                                  <td style={{ padding:"9px 14px" }}>
                                    <div style={{ display:"flex", flexWrap:"wrap", gap:4 }}>
                                      {r.classes.map(c => (
                                        <span key={c.id} style={{ fontSize:10, fontWeight:700, padding:"1px 7px", borderRadius:9, background:"#EEF2FF", color:"#4338CA", whiteSpace:"nowrap" }}>{c.label} ৳{c.price}</span>
                                      ))}
                                    </div>
                                  </td>
                                </tr>
                              )) : (entry.rows as AdminBusRoute[]).map((r, ri, arr) => (
                                <tr key={r.id} style={{ borderBottom: ri<arr.length-1 ? "1px solid rgba(18,36,74,0.05)" : "none" }}>
                                  <td style={{ padding:"9px 14px", whiteSpace:"nowrap" }}>
                                    <div style={{ display:"flex", alignItems:"center", gap:5, fontSize:12, color:"#12244A" }}>
                                      {r.from}<ArrowRight style={{ width:10, height:10, color:"#9BAABF" }}/>{r.to}
                                    </div>
                                    <p style={{ fontSize:10.5, color:"#9BAABF", margin:"2px 0 0" }}>{to12Hour(r.departure)} → {to12Hour(r.arrival)}</p>
                                  </td>
                                  <td style={{ padding:"9px 14px", fontSize:12, color:"#6B7A99" }}>{r.type}</td>
                                  <td style={{ padding:"9px 14px", fontSize:12.5, fontWeight:700, color:"#12244A" }}>৳{r.price}</td>
                                  <td style={{ padding:"9px 14px" }}>
                                    <span style={{ fontSize:10.5, fontWeight:700, padding:"2px 9px", borderRadius:10, background:r.active?"#DCFCE7":"#F1F5F9", color:r.active?"#15803D":"#6B7A99" }}>{r.active?"Active":"Inactive"}</span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </td>
                  </tr>
                )}
                </React.Fragment>
              );})}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        {!loading && !loadError && (
          <div style={{ padding:"13px 20px", borderTop:"1px solid rgba(18,36,74,0.06)", display:"flex", alignItems:"center", gap:20 }}>
            <span style={{ fontSize:12.5, color:"#6B7A99" }}>{filtered.length} operator{filtered.length!==1?"s":""} shown</span>
            <div style={{ display:"flex", gap:14 }}>
              <div style={{ display:"flex", alignItems:"center", gap:5 }}>
                <div style={{ width:8, height:8, borderRadius:"50%", background:"#1FA65C" }}/>
                <span style={{ fontSize:12, color:"#6B7A99" }}>{activeCount} active</span>
              </div>
              <div style={{ display:"flex", alignItems:"center", gap:5 }}>
                <div style={{ width:8, height:8, borderRadius:"50%", background:"#CBD5E1" }}/>
                <span style={{ fontSize:12, color:"#6B7A99" }}>{filtered.length-activeCount} inactive</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {editing && (
        <OperatorModal operator={editing} onClose={() => setEditing(null)} onSave={saveEdit}/>
      )}
      {deleting && (
        <DeleteOperatorModal operator={deleting} onClose={() => setDeleting(null)}
          onConfirm={confirmDelete} onDeactivate={deactivateInstead}/>
      )}
    </div>
  );
};
