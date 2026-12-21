import React, { useState, useMemo, useEffect } from "react";
import {
  Plus, Pencil, Trash2, MapPin, Clock, Users, Building2,
  X, Check, Search, ArrowRight, AlertTriangle, RefreshCw, Moon, Zap, Lock,
} from "lucide-react";
import {
  api, ApiError,
  type AdminBusRoute, type AdminBusRouteInput, type AdminBusOptions,
} from "@/app/api";
import { to12Hour } from "@/app/format";
import { TrainRoutesContent } from "@/app/pages/AdminTrainRoutes";
import { AirRoutesContent } from "@/app/pages/AdminAirRoutes";
import { LaunchRoutesContent } from "@/app/pages/AdminLaunchRoutes";
import { TrainIcon, FerryIcon } from "@/app/app-icons";
import { Plane } from "lucide-react";

// Bus, train, flight and launch are all backed by the database now, each
// with its own tab below — their timetables and fare shapes differ too much
// (a single fare vs up to five vs two cabins vs per-person/per-cabin, an
// operator per route vs a single national carrier, ...) for one shared form.

const BUS_TYPES = ["AC", "Non-AC", "AC Sleeper", "Semi-Sleeper"] as const;
const AMENITIES = ["WiFi", "Charging", "AC", "Snacks"] as const;
type StatusFilter = "all" | "active" | "inactive";

const initialsOf = (name: string) =>
  name.split(/\s+/).map(w => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();

/** One stop per line, trimmed and de-duplicated. */
const lines = (s: string) => [...new Set(s.split("\n").map(x => x.trim()).filter(Boolean))];

// ─── Small building blocks ────────────────────────────────────────────────────
const BusSmall = () => (
  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20"/>
    <circle cx="7"  cy="17" r="1.2" fill="currentColor" stroke="none"/>
    <circle cx="17" cy="17" r="1.2" fill="currentColor" stroke="none"/>
  </svg>
);

const ToggleSwitch = ({ active, onChange, disabled }: { active:boolean; onChange:()=>void; disabled?:boolean }) => (
  <button onClick={e => { e.stopPropagation(); if (!disabled) onChange(); }} disabled={disabled}
    title={active ? "Active — click to deactivate" : "Inactive — click to activate"}
    style={{ width:44, height:24, borderRadius:12, background:active?"#1FA65C":"#CBD5E1", position:"relative", border:"none", cursor:disabled?"wait":"pointer", flexShrink:0, transition:"background 0.22s ease", opacity:disabled?0.6:1 }}>
    <div style={{ width:18, height:18, borderRadius:"50%", background:"white", position:"absolute", top:3, left:active?23:3, transition:"left 0.22s ease", boxShadow:"0 1px 4px rgba(0,0,0,0.22)" }}/>
  </button>
);

const LABEL: React.CSSProperties = { fontSize:12, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.06em", color:"#6B7A99" };
const ErrorText = ({ text }: { text?: string }) =>
  text ? <p style={{ fontSize:11.5, color:"#DC2626", margin:"5px 0 0" }}>{text}</p> : null;

interface FieldProps {
  icon?: React.ReactNode; prefix?: string; label: string; value: string;
  onChange: (v:string) => void; placeholder?: string; type?: string;
  error?: string; list?: string; disabled?: boolean; hint?: string;
}
const Field = ({ icon, prefix, label, value, onChange, placeholder, type="text", error, list, disabled, hint }: FieldProps) => {
  const [focus, setFocus] = useState(false);
  const borderColor = error ? "#DC2626" : focus ? "#1FA65C" : "rgba(18,36,74,0.14)";
  return (
    <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
      <label style={LABEL}>{label}</label>
      <div style={{ position:"relative" }}>
        {icon && (
          <span style={{ position:"absolute", left:13, top:"50%", transform:"translateY(-50%)", display:"flex", alignItems:"center", color:focus?"#1FA65C":"#9BAABF", transition:"color 0.15s", pointerEvents:"none" }}>
            {icon}
          </span>
        )}
        {prefix && (
          <span style={{ position:"absolute", left:14, top:"50%", transform:"translateY(-50%)", fontSize:15, fontWeight:700, color:focus?"#1FA65C":"#9BAABF", pointerEvents:"none", transition:"color 0.15s" }}>{prefix}</span>
        )}
        <input type={type} value={value} list={list} disabled={disabled}
          onChange={e => onChange(e.target.value)} placeholder={placeholder}
          onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
          style={{ width:"100%", height:46, paddingLeft:icon?40:prefix?30:14, paddingRight:disabled?36:14, borderRadius:12, border:`1.5px solid ${borderColor}`, fontSize:14, color:disabled?"#9BAABF":"#12244A", outline:"none", background:disabled?"#F4F7FC":"white", boxSizing:"border-box", transition:"border-color 0.15s", fontFamily:"Inter,sans-serif", cursor:disabled?"not-allowed":"text" }}
        />
        {disabled && (
          <span style={{ position:"absolute", right:13, top:"50%", transform:"translateY(-50%)", color:"#9BAABF", display:"flex" }}>
            <Lock style={{ width:13, height:13 }}/>
          </span>
        )}
      </div>
      {error ? <ErrorText text={error}/> : hint ? <p style={{ fontSize:11.5, color:"#9BAABF", margin:0 }}>{hint}</p> : null}
    </div>
  );
};

const Segmented = <T extends string>({ label, options, value, onChange, error }: {
  label: string; options: readonly T[]; value: T; onChange: (v:T) => void; error?: string;
}) => (
  <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
    <label style={LABEL}>{label}</label>
    <div style={{ display:"flex", gap:6, flexWrap:"wrap" }}>
      {options.map(o => {
        const on = o === value;
        return (
          <button key={o} type="button" onClick={() => onChange(o)}
            style={{ height:36, padding:"0 14px", borderRadius:10, fontSize:13, fontWeight:on?700:500, cursor:"pointer", border:on?"none":"1.5px solid rgba(18,36,74,0.12)", background:on?"#12244A":"white", color:on?"white":"#6B7A99", transition:"all 0.15s" }}>
            {o}
          </button>
        );
      })}
    </div>
    <ErrorText text={error}/>
  </div>
);

const StopsBox = ({ label, value, onChange, error, placeholder }: {
  label: string; value: string; onChange: (v:string) => void; error?: string; placeholder: string;
}) => (
  <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
    <label style={LABEL}>{label}</label>
    <textarea value={value} onChange={e => onChange(e.target.value)} rows={4} placeholder={placeholder}
      style={{ width:"100%", padding:"10px 14px", borderRadius:12, border:`1.5px solid ${error?"#DC2626":"rgba(18,36,74,0.14)"}`, fontSize:13, color:"#12244A", outline:"none", resize:"vertical", boxSizing:"border-box", fontFamily:"Inter,sans-serif", lineHeight:1.55 }}/>
    {error ? <ErrorText text={error}/> : <p style={{ fontSize:11.5, color:"#9BAABF", margin:0 }}>One stop per line</p>}
  </div>
);

// ─── Add/Edit modal ───────────────────────────────────────────────────────────
interface FormState {
  operator: string; from: string; to: string;
  departure: string; arrival: string;
  type: (typeof BUS_TYPES)[number]; price: string;
  layout: "2+2" | "2+1"; rows: string;
  amenities: string[]; express: boolean;
  boarding: string; dropping: string;
  active: boolean;
}

const toForm = (r: AdminBusRoute | null): FormState => r ? {
  operator: r.operator, from: r.from, to: r.to,
  departure: r.departure, arrival: r.arrival,
  type: (BUS_TYPES as readonly string[]).includes(r.type) ? r.type as FormState["type"] : "AC",
  price: String(r.price), layout: r.layout, rows: String(r.rows),
  amenities: r.amenities, express: r.express,
  boarding: r.boardingPoints.join("\n"), dropping: r.droppingPoints.join("\n"),
  active: r.active,
} : {
  operator: "", from: "", to: "", departure: "", arrival: "",
  type: "AC", price: "", layout: "2+2", rows: "8",
  amenities: [], express: false, boarding: "", dropping: "", active: true,
};

// The API names these two fields differently from the form.
const FIELD_ALIAS: Record<string, string> = { boardingPoints: "boarding", droppingPoints: "dropping" };

const RouteModal = ({ editRoute, options, onClose, onSave }: {
  editRoute: AdminBusRoute | null;
  options: AdminBusOptions;
  onClose: () => void;
  onSave: (input: AdminBusRouteInput) => Promise<void>;
}) => {
  const [f, setF] = useState<FormState>(() => toForm(editRoute));
  // Stops are pre-filled from the chosen city until the admin edits them by hand.
  const [touched, setTouched] = useState({ boarding: !!editRoute, dropping: !!editRoute, layout: !!editRoute });
  const [errors, setErrors] = useState<Record<string,string>>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF(p => ({ ...p, [k]: v }));

  // Routes with tickets on record can't change operator or cities (the server
  // refuses), so lock those inputs rather than let the admin hit that wall.
  const identityLocked = !!editRoute && editRoute.totalBookings > 0;

  const stopsFor = (city: string) => {
    const key = Object.keys(options.stops).find(k => k.toLowerCase() === city.trim().toLowerCase());
    return key ? options.stops[key] : [];
  };

  useEffect(() => {
    if (!touched.boarding) setF(p => ({ ...p, boarding: stopsFor(p.from).join("\n") }));
  }, [f.from, options]);
  useEffect(() => {
    if (!touched.dropping) setF(p => ({ ...p, dropping: stopsFor(p.to).join("\n") }));
  }, [f.to, options]);
  // Sleepers are usually 2+1; follow the bus type until the layout is picked by hand.
  useEffect(() => {
    if (!touched.layout) setF(p => ({ ...p, layout: p.type === "AC Sleeper" ? "2+1" : "2+2" }));
  }, [f.type]);

  const cols = f.layout === "2+1" ? 3 : 4;
  const rowsN = Number(f.rows);
  const capacity = Number.isInteger(rowsN) && rowsN > 0 ? rowsN * cols : 0;
  const overnight = !!f.departure && !!f.arrival && f.arrival <= f.departure && f.arrival !== f.departure;

  const validate = () => {
    const e: Record<string,string> = {};
    if (f.operator.trim().length < 2) e.operator = "Operator is required";
    if (f.from.trim().length < 2) e.from = "Origin city is required";
    if (f.to.trim().length < 2) e.to = "Destination city is required";
    else if (f.from.trim().toLowerCase() === f.to.trim().toLowerCase()) e.to = "Destination must differ from origin";
    if (!f.departure) e.departure = "Choose a time";
    if (!f.arrival) e.arrival = "Choose a time";
    else if (f.arrival === f.departure) e.arrival = "Arrival can't be the same as departure";
    if (!(Number(f.price) > 0)) e.price = "Enter a fare above ৳0";
    if (!Number.isInteger(rowsN) || rowsN < 4 || rowsN > 15) e.rows = "Between 4 and 15 rows";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async () => {
    setFormError("");
    if (!validate()) return;
    setSaving(true);
    try {
      await onSave({
        operator: f.operator.trim(), from: f.from.trim(), to: f.to.trim(),
        departure: f.departure, arrival: f.arrival,
        type: f.type, price: Number(f.price),
        layout: f.layout, rows: rowsN,
        amenities: f.amenities, express: f.express,
        boardingPoints: lines(f.boarding), droppingPoints: lines(f.dropping),
        active: f.active,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        const mapped: Record<string,string> = {};
        for (const [k, v] of Object.entries(err.fields)) mapped[FIELD_ALIAS[k] ?? k] = v;
        setErrors(mapped);
        if (!Object.keys(mapped).length || err.status === 409) setFormError(err.message);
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
      <div style={{ background:"white", borderRadius:24, width:640, maxWidth:"100%", maxHeight:"92vh", overflowY:"auto", boxShadow:"0 32px 80px rgba(13,28,60,0.22)", animation:"fadeIn 0.18s ease" }}>
        {/* Header */}
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"26px 28px 0" }}>
          <div>
            <h2 style={{ fontFamily:"Poppins,sans-serif", fontSize:19, fontWeight:800, color:"#12244A", margin:0 }}>
              {editRoute ? "Edit Bus Route" : "Add New Bus Route"}
            </h2>
            <p style={{ fontSize:12.5, color:"#6B7A99", margin:"4px 0 0" }}>
              {editRoute
                ? "Changes apply to future sales. Existing tickets keep the price they were bought at."
                : "Active routes appear in passenger bus search as soon as you save."}
            </p>
          </div>
          <button onClick={onClose} disabled={saving}
            style={{ width:36, height:36, borderRadius:10, border:"1px solid rgba(18,36,74,0.10)", background:"white", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center" }}>
            <X style={{ width:15, height:15, color:"#6B7A99" }}/>
          </button>
        </div>

        <div style={{ padding:"22px 28px 28px", display:"flex", flexDirection:"column", gap:20 }}>
          {formError && (
            <div style={{ display:"flex", gap:9, alignItems:"flex-start", padding:"11px 14px", borderRadius:12, background:"#FEF2F2", border:"1px solid #FECACA" }}>
              <AlertTriangle style={{ width:15, height:15, color:"#DC2626", flexShrink:0, marginTop:1 }}/>
              <p style={{ fontSize:12.5, color:"#B91C1C", margin:0, lineHeight:1.5 }}>{formError}</p>
            </div>
          )}

          {identityLocked && (
            <div style={{ display:"flex", gap:9, alignItems:"flex-start", padding:"11px 14px", borderRadius:12, background:"#FFFBEB", border:"1px solid #FDE68A" }}>
              <Lock style={{ width:14, height:14, color:"#B45309", flexShrink:0, marginTop:2 }}/>
              <p style={{ fontSize:12.5, color:"#92400E", margin:0, lineHeight:1.5 }}>
                This route has {editRoute!.totalBookings} booking{editRoute!.totalBookings===1?"":"s"} on record, so its operator and cities are locked.
                To run a different route, deactivate this one and add a new route.
              </p>
            </div>
          )}

          {/* Operator */}
          <Field label="Operator" icon={<Building2 style={{ width:16, height:16 }}/>}
            value={f.operator} onChange={v => set("operator", v)} list="bus-operators"
            placeholder="e.g. Green Line — or type a new operator" error={errors.operator} disabled={identityLocked}/>

          {/* From / To */}
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:14 }}>
            <Field label="From" icon={<MapPin style={{ width:16, height:16 }}/>} value={f.from}
              onChange={v => set("from", v)} list="bus-cities" placeholder="Origin city" error={errors.from} disabled={identityLocked}/>
            <Field label="To" icon={<MapPin style={{ width:16, height:16 }}/>} value={f.to}
              onChange={v => set("to", v)} list="bus-cities" placeholder="Destination city" error={errors.to} disabled={identityLocked}/>
          </div>

          {/* Schedule */}
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:14 }}>
            <Field label="Departure" icon={<Clock style={{ width:16, height:16 }}/>} type="time"
              value={f.departure} onChange={v => set("departure", v)} error={errors.departure}/>
            <Field label="Arrival" icon={<Clock style={{ width:16, height:16 }}/>} type="time"
              value={f.arrival} onChange={v => set("arrival", v)} error={errors.arrival}
              hint={overnight ? "Arrives the next day (+1)" : undefined}/>
            <Field label="Fare per seat" prefix="৳" type="number" placeholder="0"
              value={f.price} onChange={v => set("price", v)} error={errors.price}/>
          </div>

          <div style={{ height:1, background:"rgba(18,36,74,0.07)" }}/>

          {/* Coach */}
          <Segmented label="Bus Type" options={BUS_TYPES} value={f.type} onChange={v => set("type", v)} error={errors.type}/>

          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:14, alignItems:"start" }}>
            <Segmented label="Seat Layout" options={["2+2","2+1"] as const} value={f.layout}
              onChange={v => { setTouched(t => ({ ...t, layout:true })); set("layout", v); }} error={errors.layout}/>
            <Field label="Rows" icon={<Users style={{ width:16, height:16 }}/>} type="number"
              value={f.rows} onChange={v => set("rows", v)} error={errors.rows}
              hint={capacity ? `${capacity} seats (${f.rows} rows × ${cols} across)` : undefined}/>
          </div>

          <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
            <label style={LABEL}>Amenities</label>
            <div style={{ display:"flex", gap:6, flexWrap:"wrap", alignItems:"center" }}>
              {AMENITIES.map(a => {
                const on = f.amenities.includes(a);
                return (
                  <button key={a} type="button"
                    onClick={() => set("amenities", on ? f.amenities.filter(x => x !== a) : [...f.amenities, a])}
                    style={{ height:34, padding:"0 13px", borderRadius:18, fontSize:12.5, fontWeight:on?700:500, cursor:"pointer", border:on?"1.5px solid #1FA65C":"1.5px solid rgba(18,36,74,0.12)", background:on?"#ECFDF5":"white", color:on?"#15803D":"#6B7A99", display:"flex", alignItems:"center", gap:5 }}>
                    {on && <Check style={{ width:12, height:12 }}/>}{a}
                  </button>
                );
              })}
              <button type="button" onClick={() => set("express", !f.express)}
                style={{ height:34, padding:"0 13px", borderRadius:18, fontSize:12.5, fontWeight:f.express?700:500, cursor:"pointer", border:f.express?"1.5px solid #D97706":"1.5px solid rgba(18,36,74,0.12)", background:f.express?"#FFFBEB":"white", color:f.express?"#B45309":"#6B7A99", display:"flex", alignItems:"center", gap:5, marginLeft:6 }}>
                <Zap style={{ width:12, height:12 }}/>Express
              </button>
            </div>
          </div>

          <div style={{ height:1, background:"rgba(18,36,74,0.07)" }}/>

          {/* Stops */}
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:14 }}>
            <StopsBox label="Boarding Points" value={f.boarding} error={errors.boarding}
              placeholder={f.from ? `${f.from.trim()} Bus Terminal` : "Choose an origin first"}
              onChange={v => { setTouched(t => ({ ...t, boarding:true })); set("boarding", v); }}/>
            <StopsBox label="Dropping Points" value={f.dropping} error={errors.dropping}
              placeholder={f.to ? `${f.to.trim()} Bus Terminal` : "Choose a destination first"}
              onChange={v => { setTouched(t => ({ ...t, dropping:true })); set("dropping", v); }}/>
          </div>

          <div style={{ height:1, background:"rgba(18,36,74,0.07)" }}/>

          {/* Status */}
          <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between" }}>
            <div>
              <p style={{ fontSize:13.5, fontWeight:600, color:"#12244A", margin:0 }}>Route Status</p>
              <p style={{ fontSize:12, color:"#6B7A99", margin:"2px 0 0" }}>
                {f.active ? "Live in passenger search and accepting bookings." : "Hidden from passengers."}
              </p>
            </div>
            <div style={{ display:"flex", alignItems:"center", gap:10 }}>
              <span style={{ fontSize:13, fontWeight:600, color:f.active?"#15803D":"#9BAABF" }}>{f.active?"Active":"Inactive"}</span>
              <ToggleSwitch active={f.active} onChange={() => set("active", !f.active)}/>
            </div>
          </div>

          {/* Buttons */}
          <div style={{ display:"flex", gap:10, justifyContent:"flex-end", paddingTop:4 }}>
            <button onClick={onClose} disabled={saving}
              style={{ height:42, padding:"0 20px", borderRadius:11, border:"1.5px solid rgba(18,36,74,0.14)", background:"white", fontSize:14, fontWeight:600, color:"#12244A", cursor:"pointer" }}>
              Cancel
            </button>
            <button onClick={handleSubmit} disabled={saving}
              style={{ height:42, padding:"0 24px", borderRadius:11, background:"linear-gradient(135deg,#12244A 0%,#1FA65C 100%)", fontSize:14, fontWeight:700, color:"white", cursor:saving?"wait":"pointer", border:"none", display:"flex", alignItems:"center", gap:7, opacity:saving?0.75:1 }}>
              {saving
                ? <><RefreshCw style={{ width:15, height:15 }} className="animate-spin"/> Saving…</>
                : <><Check style={{ width:15, height:15 }}/> {editRoute ? "Save Changes" : "Add Route"}</>}
            </button>
          </div>
        </div>

        <datalist id="bus-operators">{options.operators.map(o => <option key={o.name} value={o.name}/>)}</datalist>
        <datalist id="bus-cities">{options.cities.map(c => <option key={c} value={c}/>)}</datalist>
      </div>
      <style>{`@keyframes fadeIn{from{opacity:0;transform:scale(0.97)}to{opacity:1;transform:scale(1)}}`}</style>
    </div>
  );
};

// ─── Delete confirm modal ─────────────────────────────────────────────────────
const DeleteModal = ({ route, onClose, onConfirm, onDeactivate }: {
  route: AdminBusRoute; onClose: () => void;
  onConfirm: () => Promise<void>; onDeactivate: () => Promise<void>;
}) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Routes with tickets can't be deleted (the server refuses); offer the
  // action that actually stops sales instead of a button that will fail.
  const blocked = route.totalBookings > 0;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError("");
    try { await fn(); }
    catch (err) { setError(err instanceof ApiError ? err.message : "Something went wrong."); setBusy(false); }
  };

  return (
    <div style={{ position:"fixed", inset:0, background:"rgba(13,28,60,0.55)", display:"flex", alignItems:"center", justifyContent:"center", zIndex:200, padding:16 }}
      onClick={e => e.target===e.currentTarget && !busy && onClose()}>
      <div style={{ background:"white", borderRadius:20, width:440, maxWidth:"100%", padding:"32px", boxShadow:"0 32px 80px rgba(13,28,60,0.22)", animation:"fadeIn 0.15s ease" }}>
        <div style={{ width:48, height:48, borderRadius:14, background:blocked?"#FFFBEB":"#FEF2F2", display:"flex", alignItems:"center", justifyContent:"center", marginBottom:18 }}>
          {blocked ? <Lock style={{ width:22, height:22, color:"#B45309" }}/> : <Trash2 style={{ width:22, height:22, color:"#DC2626" }}/>}
        </div>
        <h3 style={{ fontFamily:"Poppins,sans-serif", fontSize:17, fontWeight:800, color:"#12244A", margin:"0 0 8px" }}>
          {blocked ? "This route can't be deleted" : "Delete Route?"}
        </h3>
        <p style={{ fontSize:13.5, color:"#6B7A99", margin:"0 0 6px", lineHeight:1.6 }}>
          <strong style={{ color:"#12244A" }}>{route.from} → {route.to}</strong> at {to12Hour(route.departure)}, operated by{" "}
          <strong style={{ color:"#12244A" }}>{route.operator}</strong>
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
      <style>{`@keyframes fadeIn{from{opacity:0;transform:scale(0.97)}to{opacity:1;transform:scale(1)}}`}</style>
    </div>
  );
};

// ─── RoutesContent ────────────────────────────────────────────────────────────
const BusRoutesContent = () => {
  const [routes, setRoutes]   = useState<AdminBusRoute[]>([]);
  const [options, setOptions] = useState<AdminBusOptions>({ operators:[], cities:[], stops:{} });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice]   = useState<{ ok:boolean; text:string } | null>(null);
  const [pending, setPending] = useState<Set<string>>(new Set());

  const [status, setStatus]   = useState<StatusFilter>("all");
  const [search, setSearch]   = useState("");
  const [modalOpen, setModalOpen]     = useState(false);
  const [editRoute, setEditRoute]     = useState<AdminBusRoute | null>(null);
  const [deleteRoute, setDeleteRoute] = useState<AdminBusRoute | null>(null);

  const flash = (text: string, ok = true) => {
    setNotice({ ok, text });
    window.setTimeout(() => setNotice(n => (n?.text === text ? null : n)), 6000);
  };

  const load = async () => {
    setLoading(true); setLoadError("");
    try {
      const [opts, list] = await Promise.all([api.adminBusOptions(), api.adminBusRoutes()]);
      setOptions(opts); setRoutes(list.routes);
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : "Couldn't load routes.");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  // A new operator, city or stop should be suggested the next time the form opens.
  const refreshOptions = () => api.adminBusOptions().then(setOptions).catch(() => {});

  const openAdd  = () => { setEditRoute(null); setModalOpen(true); };
  const openEdit = (r: AdminBusRoute) => { setEditRoute(r); setModalOpen(true); };
  const closeModal = () => { setModalOpen(false); setEditRoute(null); };

  const replace = (route: AdminBusRoute) => setRoutes(prev => prev.map(r => r.id === route.id ? route : r));

  const handleSave = async (input: AdminBusRouteInput) => {
    if (editRoute) {
      const { route } = await api.adminUpdateBusRoute(editRoute.id, input);
      replace(route);
      flash(`Saved ${route.operator} · ${route.from} → ${route.to}.`);
    } else {
      const { route } = await api.adminCreateBusRoute(input);
      setRoutes(prev => [route, ...prev]);
      flash(route.active
        ? `Added ${route.operator} · ${route.from} → ${route.to} at ${to12Hour(route.departure)}. It's live in passenger search now.`
        : `Added ${route.operator} · ${route.from} → ${route.to}. It's inactive, so passengers won't see it yet.`);
    }
    closeModal();
    refreshOptions();
  };

  const setActive = async (r: AdminBusRoute, active: boolean) => {
    setPending(p => new Set(p).add(r.id));
    replace({ ...r, active });                       // optimistic
    try {
      const { route } = await api.adminSetBusRouteActive(r.id, active);
      replace(route);
      flash(active ? `${route.from} → ${route.to} (${route.operator}) is live again.`
                   : `${route.from} → ${route.to} (${route.operator}) is hidden from passenger search.`);
    } catch (err) {
      replace(r);                                     // put it back
      flash(err instanceof ApiError ? err.message : "Couldn't change the route's status.", false);
      throw err;
    } finally {
      setPending(p => { const n = new Set(p); n.delete(r.id); return n; });
    }
  };

  const handleDelete = async () => {
    if (!deleteRoute) return;
    await api.adminDeleteBusRoute(deleteRoute.id);
    setRoutes(prev => prev.filter(r => r.id !== deleteRoute.id));
    flash(`Deleted ${deleteRoute.from} → ${deleteRoute.to} (${deleteRoute.operator}).`);
    setDeleteRoute(null);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return routes
      .filter(r => status === "all" || (status === "active" ? r.active : !r.active))
      .filter(r => !q || r.operator.toLowerCase().includes(q) || `${r.from} ${r.to}`.toLowerCase().includes(q));
  }, [routes, status, search]);

  const activeTotal = routes.filter(r => r.active).length;

  return (
    <div>
      {/* ── Page heading ──────────────────────────────────────────────── */}
      <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", marginBottom:24, gap:16, flexWrap:"wrap" }}>
        <div>
          <div style={{ display:"flex", alignItems:"center", gap:10 }}>
            <h1 style={{ fontFamily:"Poppins,sans-serif", fontSize:23, fontWeight:800, color:"#12244A", margin:0, lineHeight:1.2 }}>Routes & Schedules</h1>
            <span style={{ display:"inline-flex", alignItems:"center", gap:5, padding:"4px 11px", borderRadius:20, fontSize:11.5, fontWeight:700, background:"#EDF1FA", color:"#12244A" }}>
              <BusSmall/> Bus
            </span>
          </div>
          <p style={{ fontSize:13, color:"#6B7A99", margin:"5px 0 0" }}>
            {loading ? "Loading…" : `${routes.length} route${routes.length!==1?"s":""} · ${activeTotal} live in passenger search, ${routes.length-activeTotal} inactive`}
          </p>
        </div>
        <button onClick={openAdd} disabled={loading || !!loadError}
          style={{ height:42, padding:"0 18px", borderRadius:11, background:"linear-gradient(135deg,#12244A 0%,#1FA65C 100%)", fontSize:14, fontWeight:700, color:"white", cursor:"pointer", border:"none", display:"flex", alignItems:"center", gap:8, boxShadow:"0 4px 16px rgba(31,166,92,0.28)", opacity:loading||loadError?0.6:1 }}>
          <Plus style={{ width:16, height:16 }}/> Add New Route
        </button>
      </div>

      {notice && (
        <div style={{ display:"flex", alignItems:"center", gap:9, padding:"11px 16px", borderRadius:12, marginBottom:14, background:notice.ok?"#ECFDF5":"#FEF2F2", border:`1px solid ${notice.ok?"#A7F3D0":"#FECACA"}` }}>
          {notice.ok ? <Check style={{ width:15, height:15, color:"#15803D" }}/> : <AlertTriangle style={{ width:15, height:15, color:"#DC2626" }}/>}
          <p style={{ fontSize:13, color:notice.ok?"#166534":"#B91C1C", margin:0, flex:1 }}>{notice.text}</p>
          <button onClick={() => setNotice(null)} style={{ background:"none", border:"none", cursor:"pointer", display:"flex" }}>
            <X style={{ width:14, height:14, color:"#6B7A99" }}/>
          </button>
        </div>
      )}

      {/* ── Filter bar ────────────────────────────────────────────────── */}
      <div style={{ background:"white", borderRadius:16, border:"1px solid rgba(18,36,74,0.08)", padding:"16px 20px", marginBottom:16, boxShadow:"0 1px 4px rgba(18,36,74,0.05)", display:"flex", alignItems:"center", gap:16, flexWrap:"wrap" }}>
        <div style={{ display:"flex", gap:6 }}>
          {(["all","active","inactive"] as StatusFilter[]).map(s => {
            const on = status === s;
            return (
              <button key={s} onClick={() => setStatus(s)}
                style={{ height:34, padding:"0 16px", borderRadius:20, fontSize:13, fontWeight:on?700:500, cursor:"pointer", border:on?"none":"1px solid rgba(18,36,74,0.10)", background:on?"linear-gradient(135deg,#12244A,#1FA65C)":"white", color:on?"white":"#6B7A99", textTransform:"capitalize" }}>
                {s === "all" ? "All Routes" : s}
              </button>
            );
          })}
        </div>
        <div style={{ position:"relative", flex:"1 1 200px", minWidth:160, marginLeft:"auto" }}>
          <Search style={{ position:"absolute", left:11, top:"50%", transform:"translateY(-50%)", width:14, height:14, color:"#9BAABF", pointerEvents:"none" }}/>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search operator or city…"
            style={{ width:"100%", height:36, paddingLeft:34, paddingRight:12, borderRadius:10, border:"1px solid rgba(18,36,74,0.12)", fontSize:13, color:"#12244A", outline:"none", background:"#F8FAFC", boxSizing:"border-box" }}/>
        </div>
      </div>

      {/* ── Routes table ──────────────────────────────────────────────── */}
      <div style={{ background:"white", borderRadius:16, border:"1px solid rgba(18,36,74,0.08)", boxShadow:"0 1px 4px rgba(18,36,74,0.05)" }}>
        <div style={{ overflowX:"auto" }}>
          <table style={{ width:"100%", borderCollapse:"collapse", minWidth:940 }}>
            <thead>
              <tr>
                {["Operator","Route","Schedule","Type","Fare","Seats","Upcoming","Status",""].map((h,i) => (
                  <th key={i} style={{ padding:"11px 16px", textAlign:"left", fontSize:10.5, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.07em", color:"#6B7A99", borderBottom:"1px solid rgba(18,36,74,0.06)", whiteSpace:"nowrap", background:"#F8FAFC" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={9} style={{ padding:"52px 20px", textAlign:"center", color:"#9BAABF", fontSize:14 }}>
                  <RefreshCw style={{ width:18, height:18, display:"inline", marginRight:8, verticalAlign:"-3px" }} className="animate-spin"/>Loading routes…
                </td></tr>
              ) : loadError ? (
                <tr><td colSpan={9} style={{ padding:"44px 20px", textAlign:"center" }}>
                  <p style={{ fontSize:14, fontWeight:700, color:"#12244A", margin:"0 0 4px" }}>{loadError}</p>
                  <p style={{ fontSize:12.5, color:"#6B7A99", margin:"0 0 14px" }}>Check that the API is running on port 4000, or sign in again.</p>
                  <button onClick={load} style={{ height:36, padding:"0 16px", borderRadius:10, background:"#12244A", color:"white", border:"none", fontWeight:700, fontSize:13, cursor:"pointer" }}>Try again</button>
                </td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={9} style={{ padding:"52px 20px", textAlign:"center", color:"#9BAABF", fontSize:14, fontStyle:"italic" }}>
                  {routes.length ? "No routes match your filters." : "No bus routes yet — add the first one."}
                </td></tr>
              ) : filtered.map((r, i) => (
                <tr key={r.id}
                  style={{ borderBottom:i<filtered.length-1?"1px solid rgba(18,36,74,0.05)":"none", background:i%2===0?"white":"#FAFBFE", opacity:r.active?1:0.72 }}>
                  <td style={{ padding:"14px 16px" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                      <div style={{ width:34, height:34, borderRadius:"50%", background:r.color, display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
                        <span style={{ fontSize:11, fontWeight:800, color:"white", fontFamily:"Poppins,sans-serif" }}>{initialsOf(r.operator)}</span>
                      </div>
                      <div>
                        <span style={{ fontSize:13.5, fontWeight:600, color:"#12244A", whiteSpace:"nowrap", display:"block" }}>{r.operator}</span>
                        {r.express && <span style={{ fontSize:10, fontWeight:800, color:"#B45309", letterSpacing:"0.05em" }}>EXPRESS</span>}
                      </div>
                    </div>
                  </td>
                  <td style={{ padding:"14px 16px", whiteSpace:"nowrap" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:7 }}>
                      <span style={{ fontSize:13.5, fontWeight:700, color:"#12244A" }}>{r.from}</span>
                      <ArrowRight style={{ width:13, height:13, color:"#9BAABF", flexShrink:0 }}/>
                      <span style={{ fontSize:13.5, fontWeight:700, color:"#12244A" }}>{r.to}</span>
                    </div>
                    <span style={{ fontSize:11.5, color:"#9BAABF", fontFamily:"'Courier New',monospace" }}>RT-{r.id.padStart(3,"0")}</span>
                  </td>
                  <td style={{ padding:"14px 16px", whiteSpace:"nowrap" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                      <Clock style={{ width:13, height:13, color:"#9BAABF" }}/>
                      <span style={{ fontSize:13.5, fontWeight:700, color:"#12244A", fontFamily:"'Courier New',monospace" }}>{to12Hour(r.departure)} → {to12Hour(r.arrival)}</span>
                      {r.overnight && <span title="Arrives next day" style={{ display:"inline-flex", alignItems:"center", gap:2, fontSize:10, fontWeight:800, color:"#4338CA", background:"#EEF2FF", padding:"1px 6px", borderRadius:8 }}><Moon style={{ width:9, height:9 }}/>+1</span>}
                    </div>
                    <span style={{ fontSize:11.5, color:"#9BAABF" }}>{r.duration} · daily</span>
                  </td>
                  <td style={{ padding:"14px 16px", whiteSpace:"nowrap" }}>
                    <span style={{ fontSize:12, fontWeight:700, color:"#12244A", background:"#EDF1FA", padding:"3px 9px", borderRadius:8 }}>{r.type}</span>
                  </td>
                  <td style={{ padding:"14px 16px", whiteSpace:"nowrap" }}>
                    <span style={{ fontSize:14, fontWeight:700, color:"#12244A" }}>৳{r.price.toLocaleString()}</span>
                  </td>
                  <td style={{ padding:"14px 16px", whiteSpace:"nowrap" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                      <Users style={{ width:13, height:13, color:"#9BAABF" }}/>
                      <span style={{ fontSize:13.5, fontWeight:600, color:"#12244A" }}>{r.capacity}</span>
                      <span style={{ fontSize:11, color:"#9BAABF" }}>{r.layout}</span>
                    </div>
                  </td>
                  <td style={{ padding:"14px 16px", whiteSpace:"nowrap" }}>
                    <span style={{ fontSize:13.5, fontWeight:600, color:r.upcomingBookings?"#12244A":"#9BAABF" }}>
                      {r.upcomingBookings} booking{r.upcomingBookings===1?"":"s"}
                    </span>
                  </td>
                  <td style={{ padding:"14px 16px" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:9 }}>
                      <ToggleSwitch active={r.active} disabled={pending.has(r.id)} onChange={() => setActive(r, !r.active).catch(() => {})}/>
                      <span style={{ fontSize:12.5, fontWeight:600, color:r.active?"#15803D":"#9BAABF" }}>{r.active ? "Active" : "Inactive"}</span>
                    </div>
                  </td>
                  <td style={{ padding:"14px 16px" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:5 }}>
                      <button title="Edit" onClick={() => openEdit(r)}
                        style={{ width:32, height:32, borderRadius:9, border:"1px solid rgba(18,36,74,0.10)", background:"white", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center" }}>
                        <Pencil style={{ width:13, height:13, color:"#6B7A99" }}/>
                      </button>
                      <button title="Delete" onClick={() => setDeleteRoute(r)}
                        style={{ width:32, height:32, borderRadius:9, border:"1px solid rgba(18,36,74,0.10)", background:"white", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center" }}>
                        <Trash2 style={{ width:13, height:13, color:"#6B7A99" }}/>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div style={{ padding:"13px 20px", borderTop:"1px solid rgba(18,36,74,0.06)", display:"flex", alignItems:"center", gap:20, flexWrap:"wrap" }}>
          <span style={{ fontSize:12.5, color:"#6B7A99" }}>{filtered.length} route{filtered.length!==1?"s":""} shown</span>
          <div style={{ display:"flex", gap:14 }}>
            <div style={{ display:"flex", alignItems:"center", gap:5 }}>
              <div style={{ width:8, height:8, borderRadius:"50%", background:"#1FA65C" }}/>
              <span style={{ fontSize:12, color:"#6B7A99" }}>{filtered.filter(r=>r.active).length} active</span>
            </div>
            <div style={{ display:"flex", alignItems:"center", gap:5 }}>
              <div style={{ width:8, height:8, borderRadius:"50%", background:"#CBD5E1" }}/>
              <span style={{ fontSize:12, color:"#6B7A99" }}>{filtered.filter(r=>!r.active).length} inactive</span>
            </div>
          </div>
        </div>
      </div>

      {modalOpen && <RouteModal editRoute={editRoute} options={options} onClose={closeModal} onSave={handleSave}/>}
      {deleteRoute && (
        <DeleteModal route={deleteRoute}
          onClose={() => setDeleteRoute(null)}
          onConfirm={handleDelete}
          onDeactivate={async () => { await setActive(deleteRoute, false); setDeleteRoute(null); }}/>
      )}
    </div>
  );
};

// ─── RoutesContent ────────────────────────────────────────────────────────────
// One page, four modes — bus, train, flight and launch each have their own
// real timetable in the database, so each gets its own tab rather than a
// shared form that would have to paper over how different their schedules
// actually are (a single fare vs up to five vs two cabins vs per-person/
// per-cabin, boarding/dropping stops vs none, an operator per route vs a
// single national carrier, ...).
type RoutesMode = "bus" | "train" | "air" | "launch";

export const RoutesContent = () => {
  const [mode, setMode] = useState<RoutesMode>("bus");

  return (
    <div>
      <div style={{ display:"flex", gap:6, marginBottom:20 }}>
        {([
          ["bus", "Bus", <BusSmall key="i"/>],
          ["train", "Train", <TrainIcon key="i" className="w-3.5 h-3.5"/>],
          ["air", "Flight", <Plane key="i" style={{ width:14, height:14 }}/>],
          ["launch", "Launch", <FerryIcon key="i" className="w-3.5 h-3.5"/>],
        ] as const).map(([id, label, icon]) => {
          const active = mode === id;
          return (
            <button key={id} onClick={() => setMode(id)}
              style={{ height:36, paddingLeft:16, paddingRight:16, borderRadius:20, fontSize:13, fontWeight:active?700:500, cursor:"pointer", border:active?"none":"1px solid rgba(18,36,74,0.10)", background:active?"linear-gradient(135deg,#12244A,#1FA65C)":"white", color:active?"white":"#6B7A99", display:"flex", alignItems:"center", gap:7, transition:"all 0.15s ease" }}>
              {icon}{label}
            </button>
          );
        })}
      </div>
      {mode === "bus" ? <BusRoutesContent/> : mode === "train" ? <TrainRoutesContent/> : mode === "air" ? <AirRoutesContent/> : <LaunchRoutesContent/>}
    </div>
  );
};
