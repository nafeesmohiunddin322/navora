import React, { useState, useMemo, useEffect } from "react";
import {
  Plus, Pencil, Trash2, Search, X, RefreshCw, AlertTriangle, Lock,
  ShieldOff, ShieldCheck, ArrowRight, Clock,
} from "lucide-react";
import {
  api, ApiError,
  type AdminLaunchRoute, type AdminLaunchRouteInput, type AdminLaunchOptions,
} from "@/app/api";
import { to12Hour } from "@/app/format";

type StatusFilter = "all" | "active" | "inactive";

const LABEL: React.CSSProperties = { fontSize:12, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.06em", color:"#6B7A99" };
const inputStyle = (error?: string): React.CSSProperties => ({
  height:42, padding:"0 14px", borderRadius:10, border:`1px solid ${error?"#DC2626":"rgba(18,36,74,0.14)"}`,
  fontSize:13.5, color:"#12244A", outline:"none", boxSizing:"border-box", width:"100%",
});
const ErrorText = ({ text }: { text?: string }) =>
  text ? <p style={{ fontSize:11.5, color:"#DC2626", margin:"4px 0 0" }}>{text}</p> : null;

// ─── Add/Edit modal ────────────────────────────────────────────────────────────
interface FormState {
  operator: string; name: string; from: string; to: string;
  departure: string; arrival: string; operatingDays: string;
  prices: Record<string, string>; capacities: Record<string, string>;
  descriptions: Record<string, string>; amenities: Record<string, string>;
  checked: Record<string, boolean>;
  active: boolean;
}

const toForm = (r: AdminLaunchRoute | null, classDefs: { code:string; label:string }[]): FormState => {
  const prices: Record<string,string> = {};
  const capacities: Record<string,string> = {};
  const descriptions: Record<string,string> = {};
  const amenities: Record<string,string> = {};
  const checked: Record<string,boolean> = {};
  for (const c of classDefs) {
    const existing = r?.classes.find(x => x.code === c.code);
    prices[c.code] = existing ? String(existing.price) : "";
    capacities[c.code] = existing ? String(existing.capacity) : "";
    descriptions[c.code] = existing?.description ?? "";
    amenities[c.code] = existing?.amenities.join(", ") ?? "";
    checked[c.code] = !!existing;
  }
  return {
    operator: r?.operator ?? "", name: r?.name ?? "",
    from: r?.from ?? "", to: r?.to ?? "",
    departure: r?.departure ?? "", arrival: r?.arrival ?? "",
    operatingDays: r?.operatingDays ?? "Daily",
    prices, capacities, descriptions, amenities, checked,
    active: r?.active ?? true,
  };
};

const LaunchRouteModal = ({ editRoute, options, onClose, onSave }: {
  editRoute: AdminLaunchRoute | null;
  options: AdminLaunchOptions;
  onClose: () => void;
  onSave: (input: AdminLaunchRouteInput) => Promise<void>;
}) => {
  const [f, setF] = useState<FormState>(() => toForm(editRoute, options.classes));
  const [errors, setErrors] = useState<Record<string,string>>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF(p => ({ ...p, [k]: v }));

  // Routes with tickets on record can't change operator, ghats or vessel —
  // the server refuses, and dropping a class that's already been sold is
  // refused too.
  const identityLocked = !!editRoute && editRoute.totalBookings > 0;
  const overnight = !!f.departure && !!f.arrival && f.arrival <= f.departure && f.arrival !== f.departure;

  const validate = () => {
    const e: Record<string,string> = {};
    if (f.operator.trim().length < 2) e.operator = "Operator is required";
    if (f.name.trim().length < 2) e.name = "Vessel name is required";
    if (f.from.trim().length < 2) e.from = "Origin ghat is required";
    if (f.to.trim().length < 2) e.to = "Destination ghat is required";
    else if (f.from.trim().toLowerCase() === f.to.trim().toLowerCase()) e.to = "Destination must differ from origin";
    if (!f.departure) e.departure = "Choose a time";
    if (!f.arrival) e.arrival = "Choose a time";
    else if (f.arrival === f.departure) e.arrival = "Arrival can't be the same as departure";
    if (!f.operatingDays.trim()) e.operatingDays = "Required";
    const anyChecked = options.classes.some(c => f.checked[c.code]);
    if (!anyChecked) e.classes = "Add at least one class";
    for (const c of options.classes) {
      if (f.checked[c.code]) {
        if (!(Number(f.prices[c.code]) > 0)) e.classes = `Enter a fare for ${c.label}`;
        if (!(Number(f.capacities[c.code]) > 0)) e.classes = `Enter a capacity for ${c.label}`;
      }
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async () => {
    setFormError("");
    if (!validate()) return;
    setSaving(true);
    try {
      await onSave({
        operator: f.operator.trim(), name: f.name.trim(),
        from: f.from.trim(), to: f.to.trim(),
        departure: f.departure, arrival: f.arrival,
        operatingDays: f.operatingDays.trim(),
        classes: options.classes
          .filter(c => f.checked[c.code])
          .map(c => ({
            code: c.code, price: Number(f.prices[c.code]), capacity: Number(f.capacities[c.code]),
            description: f.descriptions[c.code]?.trim() ?? "",
            amenities: (f.amenities[c.code] ?? "").split(",").map(a => a.trim()).filter(Boolean),
          })),
        active: f.active,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(prev => ({ ...prev, ...err.fields }));
        if (!Object.keys(err.fields).length) setFormError(err.message);
      } else {
        setFormError("Couldn't save the route. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ position:"fixed", inset:0, background:"rgba(13,28,60,0.55)", display:"flex", alignItems:"center", justifyContent:"center", zIndex:200, padding:16 }}
      onClick={e => e.target === e.currentTarget && !saving && onClose()}>
      <div style={{ background:"white", borderRadius:24, width:660, maxWidth:"100%", maxHeight:"92vh", overflowY:"auto", boxShadow:"0 32px 80px rgba(13,28,60,0.22)" }}>
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"26px 28px 0" }}>
          <div>
            <h2 style={{ fontFamily:"Poppins,sans-serif", fontSize:19, fontWeight:800, color:"#12244A", margin:0 }}>
              {editRoute ? "Edit Launch Route" : "New Launch Route"}
            </h2>
            {identityLocked && (
              <p style={{ fontSize:12, color:"#B45309", margin:"4px 0 0", display:"flex", alignItems:"center", gap:5 }}>
                <Lock style={{ width:11, height:11 }}/> Has bookings — operator, ghat and vessel fields are locked
              </p>
            )}
          </div>
          <button onClick={onClose} disabled={saving}
            style={{ width:32, height:32, borderRadius:9, border:"1px solid rgba(18,36,74,0.10)", background:"white", cursor:saving?"wait":"pointer", display:"flex", alignItems:"center", justifyContent:"center" }}>
            <X style={{ width:15, height:15, color:"#6B7A99" }}/>
          </button>
        </div>

        <div style={{ padding:"22px 28px", display:"flex", flexDirection:"column", gap:16 }}>
          <div style={{ display:"flex", gap:14 }}>
            <div style={{ flex:1, display:"flex", flexDirection:"column", gap:6 }}>
              <label style={LABEL}>Operator</label>
              <input value={f.operator} onChange={e=>set("operator", e.target.value)} placeholder="BIWTC"
                list="launch-operators" disabled={identityLocked} style={{ ...inputStyle(errors.operator), opacity:identityLocked?0.6:1 }}/>
              <ErrorText text={errors.operator}/>
            </div>
            <div style={{ flex:1, display:"flex", flexDirection:"column", gap:6 }}>
              <label style={LABEL}>Vessel Name</label>
              <input value={f.name} onChange={e=>set("name", e.target.value)} placeholder="MV Kirtankhola-1"
                disabled={identityLocked} style={{ ...inputStyle(errors.name), opacity:identityLocked?0.6:1 }}/>
              <ErrorText text={errors.name}/>
            </div>
            <datalist id="launch-operators">
              {options.operators.map(o => <option key={o.name} value={o.name}/>)}
            </datalist>
          </div>

          <div style={{ display:"flex", gap:14 }}>
            <div style={{ flex:1, display:"flex", flexDirection:"column", gap:6 }}>
              <label style={LABEL}>From Ghat</label>
              <input value={f.from} onChange={e=>set("from", e.target.value)} placeholder="Sadarghat (Dhaka)"
                list="launch-ghats" disabled={identityLocked} style={{ ...inputStyle(errors.from), opacity:identityLocked?0.6:1 }}/>
              <ErrorText text={errors.from}/>
            </div>
            <div style={{ flex:1, display:"flex", flexDirection:"column", gap:6 }}>
              <label style={LABEL}>To Ghat</label>
              <input value={f.to} onChange={e=>set("to", e.target.value)} placeholder="Barishal Ghat"
                list="launch-ghats" disabled={identityLocked} style={{ ...inputStyle(errors.to), opacity:identityLocked?0.6:1 }}/>
              <ErrorText text={errors.to}/>
            </div>
            <datalist id="launch-ghats">
              {options.ghats.map(g => <option key={g} value={g}/>)}
            </datalist>
          </div>

          <div style={{ display:"flex", gap:14 }}>
            <div style={{ flex:1, display:"flex", flexDirection:"column", gap:6 }}>
              <label style={LABEL}>Departure</label>
              <input type="time" value={f.departure} onChange={e=>set("departure", e.target.value)} style={inputStyle(errors.departure)}/>
              <ErrorText text={errors.departure}/>
            </div>
            <div style={{ flex:1, display:"flex", flexDirection:"column", gap:6 }}>
              <label style={LABEL}>Arrival {overnight && <span style={{ color:"#4338CA", textTransform:"none", fontWeight:600 }}>(next day)</span>}</label>
              <input type="time" value={f.arrival} onChange={e=>set("arrival", e.target.value)} style={inputStyle(errors.arrival)}/>
              <ErrorText text={errors.arrival}/>
            </div>
            <div style={{ flex:1, display:"flex", flexDirection:"column", gap:6 }}>
              <label style={LABEL}>Operating Days</label>
              <input value={f.operatingDays} onChange={e=>set("operatingDays", e.target.value)} placeholder="Daily / Wed, Sat" style={inputStyle(errors.operatingDays)}/>
              <ErrorText text={errors.operatingDays}/>
            </div>
          </div>

          <div>
            <label style={{ ...LABEL, display:"block", marginBottom:8 }}>Classes</label>
            <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
              {options.classes.map(c => {
                const bookedClass = editRoute?.classes.find(x => x.code === c.code) && identityLocked;
                return (
                  <div key={c.code} style={{ padding:"10px 12px", borderRadius:10, border:"1px solid rgba(18,36,74,0.10)", background:f.checked[c.code]?"#F4F9F6":"white" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:10, flexWrap:"wrap" }}>
                      <input type="checkbox" checked={!!f.checked[c.code]}
                        disabled={!!bookedClass}
                        onChange={e=>setF(p=>({ ...p, checked:{ ...p.checked, [c.code]: e.target.checked } }))}
                        style={{ width:16, height:16, cursor:bookedClass?"not-allowed":"pointer", flexShrink:0 }}/>
                      <span style={{ fontSize:13.5, fontWeight:600, color:"#12244A", width:110, flexShrink:0 }}>{c.label}</span>
                      <span style={{ color:"#9BAABF", fontSize:13 }}>৳</span>
                      <input value={f.prices[c.code] ?? ""} onChange={e=>setF(p=>({ ...p, prices:{ ...p.prices, [c.code]: e.target.value } }))}
                        disabled={!f.checked[c.code]} placeholder="Price" inputMode="decimal"
                        style={{ height:34, padding:"0 10px", borderRadius:8, border:"1px solid rgba(18,36,74,0.12)", fontSize:13, width:90, outline:"none", opacity:f.checked[c.code]?1:0.5, boxSizing:"border-box" }}/>
                      <input value={f.capacities[c.code] ?? ""} onChange={e=>setF(p=>({ ...p, capacities:{ ...p.capacities, [c.code]: e.target.value } }))}
                        disabled={!f.checked[c.code]} placeholder="Capacity" inputMode="numeric"
                        style={{ height:34, padding:"0 10px", borderRadius:8, border:"1px solid rgba(18,36,74,0.12)", fontSize:13, width:90, outline:"none", opacity:f.checked[c.code]?1:0.5, boxSizing:"border-box" }}/>
                      {bookedClass && <span style={{ fontSize:11, color:"#B45309", marginLeft:"auto" }}>Has bookings — can't remove</span>}
                    </div>
                    {f.checked[c.code] && (
                      <div style={{ display:"flex", gap:10, marginTop:8 }}>
                        <input value={f.descriptions[c.code] ?? ""} onChange={e=>setF(p=>({ ...p, descriptions:{ ...p.descriptions, [c.code]: e.target.value } }))}
                          placeholder="Description shown to passengers"
                          style={{ flex:1, height:34, padding:"0 10px", borderRadius:8, border:"1px solid rgba(18,36,74,0.12)", fontSize:12.5, outline:"none", boxSizing:"border-box" }}/>
                        <input value={f.amenities[c.code] ?? ""} onChange={e=>setF(p=>({ ...p, amenities:{ ...p.amenities, [c.code]: e.target.value } }))}
                          placeholder="Amenities, comma separated"
                          style={{ flex:1, height:34, padding:"0 10px", borderRadius:8, border:"1px solid rgba(18,36,74,0.12)", fontSize:12.5, outline:"none", boxSizing:"border-box" }}/>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <ErrorText text={errors.classes}/>
          </div>

          <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between" }}>
            <div>
              <p style={{ fontSize:13.5, fontWeight:600, color:"#12244A", margin:0 }}>Active</p>
              <p style={{ fontSize:12, color:"#6B7A99", margin:"2px 0 0" }}>Bookable in passenger search</p>
            </div>
            <button role="switch" aria-checked={f.active} onClick={()=>set("active", !f.active)}
              style={{ width:44, height:24, borderRadius:12, border:"none", cursor:"pointer", background:f.active?"#1FA65C":"#CBD5E1", padding:0, position:"relative", flexShrink:0 }}>
              <span style={{ width:18, height:18, borderRadius:"50%", background:"white", position:"absolute", left:f.active?23:3, top:3, boxShadow:"0 1px 3px rgba(0,0,0,0.18)", transition:"left 0.2s" }}/>
            </button>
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
            {saving ? "Saving…" : editRoute ? "Save Changes" : "Create Route"}
          </button>
        </div>
      </div>
    </div>
  );
};

// ─── Delete confirmation ──────────────────────────────────────────────────────
const DeleteRouteModal = ({ route, onClose, onConfirm, onDeactivate }: {
  route: AdminLaunchRoute; onClose: () => void;
  onConfirm: () => Promise<void>; onDeactivate: () => Promise<void>;
}) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const blocked = route.totalBookings > 0;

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
          {blocked ? "This route can't be deleted" : "Delete Launch Route?"}
        </h3>
        <p style={{ fontSize:13.5, color:"#6B7A99", margin:"0 0 6px", lineHeight:1.6 }}>
          <strong style={{ color:"#12244A" }}>{route.name}</strong> ({route.from} → {route.to} at {to12Hour(route.departure)})
          {blocked
            ? <> has {route.totalBookings} booking{route.totalBookings===1?"":"s"} on record. Deleting it would erase those passengers' trip history.</>
            : <>. It has no bookings, so nothing else is affected.</>}
        </p>
        <p style={{ fontSize:12.5, color:blocked?"#6B7A99":"#DC2626", margin:"0 0 22px" }}>
          {blocked
            ? (route.active ? "Deactivate it instead: it disappears from passenger search, and existing tickets stay valid." : "It's already inactive, so passengers can't book it.")
            : "This action cannot be undone."}
        </p>
        {error && <p style={{ fontSize:12.5, color:"#B91C1C", background:"#FEF2F2", border:"1px solid #FECACA", borderRadius:10, padding:"9px 12px", margin:"0 0 16px" }}>{error}</p>}
        <div style={{ display:"flex", gap:10, justifyContent:"flex-end" }}>
          <button onClick={onClose} disabled={busy}
            style={{ height:40, padding:"0 18px", borderRadius:10, border:"1.5px solid rgba(18,36,74,0.14)", background:"white", fontSize:13.5, fontWeight:600, color:"#12244A", cursor:"pointer" }}>
            {blocked && !route.active ? "Close" : "Cancel"}
          </button>
          {blocked ? (route.active && (
            <button onClick={() => run(onDeactivate)} disabled={busy}
              style={{ height:40, padding:"0 18px", borderRadius:10, background:"#12244A", fontSize:13.5, fontWeight:700, color:"white", cursor:"pointer", border:"none" }}>
              {busy ? "Deactivating…" : "Deactivate Route"}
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

// ─── LaunchRoutesContent ────────────────────────────────────────────────────────
export const LaunchRoutesContent = () => {
  const [routes, setRoutes]     = useState<AdminLaunchRoute[]>([]);
  const [options, setOptions]   = useState<AdminLaunchOptions>({ operators:[], ghats:[], classes:[] });
  const [loading, setLoading]   = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice]     = useState<{ ok:boolean; text:string } | null>(null);
  const [pending, setPending]   = useState<Set<string>>(new Set());

  const [status, setStatus]     = useState<StatusFilter>("all");
  const [search, setSearch]     = useState("");
  const [modalOpen, setModalOpen]     = useState(false);
  const [editRoute, setEditRoute]     = useState<AdminLaunchRoute | null>(null);
  const [deleteRoute, setDeleteRoute] = useState<AdminLaunchRoute | null>(null);

  const flash = (text: string, ok = true) => {
    setNotice({ ok, text });
    window.setTimeout(() => setNotice(n => (n?.text === text ? null : n)), 6000);
  };

  const load = async () => {
    setLoading(true); setLoadError("");
    try {
      const [opts, list] = await Promise.all([api.adminLaunchOptions(), api.adminLaunchRoutes()]);
      setOptions(opts); setRoutes(list.routes);
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : "Couldn't load launch routes.");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const refreshOptions = () => api.adminLaunchOptions().then(setOptions).catch(() => {});

  const openAdd  = () => { setEditRoute(null); setModalOpen(true); };
  const openEdit = (r: AdminLaunchRoute) => { setEditRoute(r); setModalOpen(true); };
  const closeModal = () => { setModalOpen(false); setEditRoute(null); };

  const replace = (route: AdminLaunchRoute) => setRoutes(prev => prev.map(r => r.id === route.id ? route : r));

  const handleSave = async (input: AdminLaunchRouteInput) => {
    if (editRoute) {
      const { route } = await api.adminUpdateLaunchRoute(editRoute.id, input);
      replace(route);
      flash(`Saved ${route.name} · ${route.from} → ${route.to}.`);
    } else {
      const { route } = await api.adminCreateLaunchRoute(input);
      setRoutes(prev => [route, ...prev]);
      flash(route.active
        ? `Added ${route.name} · ${route.from} → ${route.to} at ${to12Hour(route.departure)}. It's live in passenger search now.`
        : `Added ${route.name} · ${route.from} → ${route.to}. It's inactive, so passengers won't see it yet.`);
    }
    closeModal();
    refreshOptions();
  };

  const setActive = async (r: AdminLaunchRoute, active: boolean) => {
    setPending(p => new Set(p).add(r.id));
    replace({ ...r, active });
    try {
      const { route } = await api.adminSetLaunchRouteActive(r.id, active);
      replace(route);
      flash(active ? `${route.name} (${route.from} → ${route.to}) is live again.`
                   : `${route.name} (${route.from} → ${route.to}) is hidden from passenger search.`);
    } catch (err) {
      replace(r);
      flash(err instanceof ApiError ? err.message : "Couldn't change the route's status.", false);
      throw err;
    } finally {
      setPending(p => { const n = new Set(p); n.delete(r.id); return n; });
    }
  };

  const handleDelete = async () => {
    if (!deleteRoute) return;
    await api.adminDeleteLaunchRoute(deleteRoute.id);
    setRoutes(prev => prev.filter(r => r.id !== deleteRoute.id));
    flash(`Deleted ${deleteRoute.name} (${deleteRoute.from} → ${deleteRoute.to}).`);
    setDeleteRoute(null);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return routes
      .filter(r => status === "all" || (status === "active" ? r.active : !r.active))
      .filter(r => !q || r.name.toLowerCase().includes(q) || r.operator.toLowerCase().includes(q) || `${r.from} ${r.to}`.toLowerCase().includes(q));
  }, [routes, status, search]);

  const activeTotal = routes.filter(r => r.active).length;

  return (
    <div>
      <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", marginBottom:20, gap:16, flexWrap:"wrap" }}>
        <div>
          <div style={{ display:"flex", alignItems:"center", gap:10 }}>
            <h1 style={{ fontFamily:"Poppins,sans-serif", fontSize:23, fontWeight:800, color:"#12244A", margin:0, lineHeight:1.2 }}>Routes & Schedules</h1>
            <span style={{ display:"inline-flex", alignItems:"center", gap:5, padding:"4px 11px", borderRadius:20, fontSize:11.5, fontWeight:700, background:"#EEF2FF", color:"#4338CA" }}>
              Launch
            </span>
          </div>
          <p style={{ fontSize:13, color:"#6B7A99", margin:"5px 0 0" }}>
            {loading ? "Loading…" : `${routes.length} route${routes.length!==1?"s":""} · ${activeTotal} live in passenger search, ${routes.length-activeTotal} inactive`}
          </p>
        </div>
        <button onClick={openAdd} disabled={loading || !!loadError}
          style={{ height:42, padding:"0 18px", borderRadius:11, background:"linear-gradient(135deg,#12244A 0%,#1FA65C 100%)", fontSize:14, fontWeight:700, color:"white", cursor:"pointer", border:"none", display:"flex", alignItems:"center", gap:8, boxShadow:"0 4px 16px rgba(31,166,92,0.28)", opacity:loading||loadError?0.6:1 }}>
          <Plus style={{ width:16, height:16 }}/> Add Launch Route
        </button>
      </div>

      {notice && (
        <div style={{ display:"flex", alignItems:"center", gap:9, padding:"11px 16px", borderRadius:12, marginBottom:14, background:notice.ok?"#ECFDF5":"#FEF2F2", border:`1px solid ${notice.ok?"#A7F3D0":"#FECACA"}` }}>
          <p style={{ fontSize:13, color:notice.ok?"#166534":"#B91C1C", margin:0, flex:1 }}>{notice.text}</p>
          <button onClick={() => setNotice(null)} style={{ background:"none", border:"none", cursor:"pointer", display:"flex" }}>
            <X style={{ width:14, height:14, color:"#6B7A99" }}/>
          </button>
        </div>
      )}

      <div style={{ background:"white", borderRadius:16, border:"1px solid rgba(18,36,74,0.08)", padding:"16px 20px", marginBottom:16, boxShadow:"0 1px 4px rgba(18,36,74,0.05)", display:"flex", alignItems:"center", gap:12, flexWrap:"wrap" }}>
        {(["all","active","inactive"] as StatusFilter[]).map(s => {
          const active = status === s;
          return (
            <button key={s} onClick={() => setStatus(s)}
              style={{ height:34, paddingLeft:16, paddingRight:16, borderRadius:20, fontSize:13, fontWeight:active?700:500, cursor:"pointer", border:active?"none":"1px solid rgba(18,36,74,0.10)", background:active?"linear-gradient(135deg,#12244A,#1FA65C)":"white", color:active?"white":"#6B7A99" }}>
              {s === "all" ? "All" : s === "active" ? "Active" : "Inactive"}
            </button>
          );
        })}
        <div style={{ position:"relative", flex:"1 1 220px", minWidth:180, marginLeft:"auto" }}>
          <Search style={{ position:"absolute", left:11, top:"50%", transform:"translateY(-50%)", width:14, height:14, color:"#9BAABF", pointerEvents:"none" }}/>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search vessel, operator, ghat…"
            style={{ width:"100%", height:36, paddingLeft:34, paddingRight:12, borderRadius:10, border:"1px solid rgba(18,36,74,0.12)", fontSize:13, color:"#12244A", outline:"none", background:"#F8FAFC", boxSizing:"border-box" }}/>
        </div>
      </div>

      <div style={{ background:"white", borderRadius:16, border:"1px solid rgba(18,36,74,0.08)", boxShadow:"0 1px 4px rgba(18,36,74,0.05)" }}>
        <div style={{ overflowX:"auto" }}>
          <table style={{ width:"100%", borderCollapse:"collapse", minWidth:960 }}>
            <thead>
              <tr>
                {["Vessel","Route","Schedule","Classes","Bookings","Status",""].map((h,i) => (
                  <th key={i} style={{ padding:"11px 16px", textAlign:"left", fontSize:10.5, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.07em", color:"#6B7A99", borderBottom:"1px solid rgba(18,36,74,0.06)", whiteSpace:"nowrap", background:"#F8FAFC" }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} style={{ padding:"52px 20px", textAlign:"center", color:"#9BAABF", fontSize:14 }}>
                  <RefreshCw style={{ width:20, height:20, margin:"0 auto 10px", display:"block" }} className="animate-spin"/>Loading launch routes…
                </td></tr>
              ) : loadError ? (
                <tr><td colSpan={7} style={{ padding:"52px 20px", textAlign:"center" }}>
                  <AlertTriangle style={{ width:22, height:22, color:"#DC2626", margin:"0 auto 10px", display:"block" }}/>
                  <p style={{ fontSize:13.5, fontWeight:700, color:"#12244A", margin:"0 0 4px" }}>{loadError}</p>
                  <button onClick={load} style={{ height:36, padding:"0 18px", borderRadius:10, border:"none", background:"#12244A", color:"white", fontSize:12.5, fontWeight:700, cursor:"pointer" }}>Try again</button>
                </td></tr>
              ) : filtered.length===0 ? (
                <tr><td colSpan={7} style={{ padding:"52px 20px", textAlign:"center", color:"#9BAABF", fontSize:14, fontStyle:"italic" }}>
                  No launch routes match your filters.
                </td></tr>
              ) : filtered.map((r, i) => {
                const busy = pending.has(r.id);
                return (
                <tr key={r.id}
                  style={{ borderBottom:i<filtered.length-1?"1px solid rgba(18,36,74,0.05)":"none", background:i%2===0?"white":"#FAFBFE" }}
                  onMouseEnter={e=>(e.currentTarget.style.background="#EEF4FF")}
                  onMouseLeave={e=>(e.currentTarget.style.background=i%2===0?"white":"#FAFBFE")}>

                  <td style={{ padding:"14px 16px" }}>
                    <p style={{ fontSize:13.5, fontWeight:700, color:"#12244A", margin:0, whiteSpace:"nowrap" }}>{r.name}</p>
                    <p style={{ fontSize:11, color:"#9BAABF", margin:"2px 0 0" }}>{r.operator}</p>
                  </td>

                  <td style={{ padding:"14px 16px", whiteSpace:"nowrap" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                      <span style={{ fontSize:13, fontWeight:600, color:"#12244A" }}>{r.from}</span>
                      <ArrowRight style={{ width:12, height:12, color:"#9BAABF" }}/>
                      <span style={{ fontSize:13, fontWeight:600, color:"#12244A" }}>{r.to}</span>
                    </div>
                  </td>

                  <td style={{ padding:"14px 16px", whiteSpace:"nowrap" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:5, fontSize:12.5, color:"#12244A", fontWeight:600 }}>
                      <Clock style={{ width:11, height:11, color:"#9BAABF" }}/>
                      {to12Hour(r.departure)} → {to12Hour(r.arrival)}{r.overnight && <span style={{ color:"#4338CA", fontWeight:700 }}>+1</span>}
                    </div>
                    <p style={{ fontSize:11, color:"#9BAABF", margin:"2px 0 0" }}>{r.operatingDays} · {r.duration}</p>
                  </td>

                  <td style={{ padding:"14px 16px" }}>
                    <div style={{ display:"flex", flexWrap:"wrap", gap:4, maxWidth:220 }}>
                      {r.classes.map(c => (
                        <span key={c.id} style={{ fontSize:10.5, fontWeight:700, padding:"2px 8px", borderRadius:10, background:"#EEF2FF", color:"#4338CA", whiteSpace:"nowrap" }}>
                          {c.label} ৳{c.price}
                        </span>
                      ))}
                    </div>
                  </td>

                  <td style={{ padding:"14px 16px", fontSize:12.5, color:"#6B7A99", whiteSpace:"nowrap" }}>
                    <span style={{ fontWeight:700, color:"#12244A" }}>{r.upcomingBookings}</span> upcoming · {r.totalBookings} total
                  </td>

                  <td style={{ padding:"14px 16px" }}>
                    <span style={{ display:"inline-flex", alignItems:"center", gap:5, padding:"4px 12px", borderRadius:20, fontSize:11.5, fontWeight:700, background:r.active?"#DCFCE7":"#F1F5F9", color:r.active?"#15803D":"#6B7A99", whiteSpace:"nowrap" }}>
                      <span style={{ width:6, height:6, borderRadius:"50%", background:r.active?"#15803D":"#9BAABF", display:"inline-block" }}/>
                      {r.active ? "Active" : "Inactive"}
                    </span>
                  </td>

                  <td style={{ padding:"14px 16px" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                      <button title="Edit route" onClick={() => openEdit(r)}
                        style={{ width:30, height:30, borderRadius:9, border:"1px solid rgba(18,36,74,0.10)", background:"white", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center" }}
                        onMouseEnter={e=>{e.currentTarget.style.background="#FFFBEB";e.currentTarget.style.borderColor="#D97706";(e.currentTarget.querySelector("svg") as SVGElement).style.color="#D97706";}}
                        onMouseLeave={e=>{e.currentTarget.style.background="white";e.currentTarget.style.borderColor="rgba(18,36,74,0.10)";(e.currentTarget.querySelector("svg") as SVGElement).style.color="#9BAABF";}}>
                        <Pencil style={{ width:12, height:12, color:"#9BAABF" }}/>
                      </button>
                      <button onClick={() => setActive(r, !r.active)} disabled={busy}
                        title={r.active ? "Deactivate" : "Activate"}
                        style={{ width:30, height:30, borderRadius:9, border:`1px solid ${r.active?"rgba(185,28,28,0.2)":"rgba(21,128,61,0.2)"}`, background:r.active?"#FEF2F2":"#F0FDF4", cursor:busy?"wait":"pointer", display:"flex", alignItems:"center", justifyContent:"center", opacity:busy?0.6:1 }}>
                        {busy
                          ? <RefreshCw style={{ width:12, height:12 }} className="animate-spin"/>
                          : r.active ? <ShieldOff style={{ width:12, height:12, color:"#DC2626" }}/> : <ShieldCheck style={{ width:12, height:12, color:"#15803D" }}/>}
                      </button>
                      <button title="Delete route" onClick={() => setDeleteRoute(r)}
                        style={{ width:30, height:30, borderRadius:9, border:"1px solid rgba(18,36,74,0.10)", background:"white", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center" }}
                        onMouseEnter={e=>{e.currentTarget.style.background="#FEF2F2";e.currentTarget.style.borderColor="#DC2626";(e.currentTarget.querySelector("svg") as SVGElement).style.color="#DC2626";}}
                        onMouseLeave={e=>{e.currentTarget.style.background="white";e.currentTarget.style.borderColor="rgba(18,36,74,0.10)";(e.currentTarget.querySelector("svg") as SVGElement).style.color="#9BAABF";}}>
                        <Trash2 style={{ width:12, height:12, color:"#9BAABF" }}/>
                      </button>
                    </div>
                  </td>
                </tr>
              );})}
            </tbody>
          </table>
        </div>
        {!loading && !loadError && (
          <div style={{ padding:"13px 20px", borderTop:"1px solid rgba(18,36,74,0.06)" }}>
            <span style={{ fontSize:12.5, color:"#6B7A99" }}>{filtered.length} route{filtered.length!==1?"s":""} shown</span>
          </div>
        )}
      </div>

      {modalOpen && (
        <LaunchRouteModal editRoute={editRoute} options={options} onClose={closeModal} onSave={handleSave}/>
      )}
      {deleteRoute && (
        <DeleteRouteModal route={deleteRoute} onClose={() => setDeleteRoute(null)}
          onConfirm={handleDelete} onDeactivate={() => setActive(deleteRoute, false).then(() => setDeleteRoute(null))}/>
      )}
    </div>
  );
};
