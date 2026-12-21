import React, { useState, useMemo, useEffect } from "react";
import {
  Plus, Pencil, Trash2, Search, X, RefreshCw, AlertTriangle,
  ShieldOff, ShieldCheck, Tag,
} from "lucide-react";
import { api, ApiError, type AdminOffer, type AdminOfferInput } from "@/app/api";

// ─── Constants ───────────────────────────────────────────────────────────────
const MODES = ["bus", "train", "air", "launch"] as const;
const MODE_LABEL: Record<string, string> = { bus:"Bus", train:"Train", air:"Flight", launch:"Launch" };
const METHODS = ["card", "bkash", "nagad", "rocket"] as const;
const METHOD_LABEL: Record<string, string> = { card:"Card", bkash:"bKash", nagad:"Nagad", rocket:"Rocket" };

const LABEL: React.CSSProperties = { fontSize:12, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.06em", color:"#6B7A99" };
const inputStyle = (error?: string): React.CSSProperties => ({
  height:42, padding:"0 14px", borderRadius:10, border:`1px solid ${error?"#DC2626":"rgba(18,36,74,0.14)"}`,
  fontSize:13.5, color:"#12244A", outline:"none", boxSizing:"border-box", width:"100%",
});

const fmtDate = (iso: string | null) => {
  if (!iso) return "—";
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-GB", { day:"numeric", month:"short", year:"numeric" });
};

const discountText = (o: Pick<AdminOffer,"discountType"|"discountValue"|"maxDiscount">) =>
  o.discountType === "percent"
    ? `${o.discountValue}%${o.maxDiscount ? ` (up to ৳${o.maxDiscount.toLocaleString()})` : ""}`
    : `৳${o.discountValue.toLocaleString()} flat`;

const isExpired = (o: AdminOffer) => {
  if (!o.validUntil) return false;
  return o.validUntil < new Date().toISOString().slice(0,10);
};

// ─── Edit / create modal ──────────────────────────────────────────────────────
const OfferModal = ({ offer, onClose, onSave }: {
  offer: AdminOffer | null;
  onClose: () => void;
  onSave: (input: AdminOfferInput) => Promise<void>;
}) => {
  const [code, setCode]                 = useState(offer?.code ?? "");
  const [badgeLabel, setBadgeLabel]     = useState(offer?.badgeLabel ?? "");
  const [title, setTitle]               = useState(offer?.title ?? "");
  const [mode, setMode]                 = useState<string>(offer?.mode ?? "");
  const [paymentMethod, setPaymentMethod] = useState<string>(offer?.paymentMethod ?? "");
  const [discountType, setDiscountType] = useState<"flat"|"percent">(offer?.discountType ?? "flat");
  const [discountValue, setDiscountValue] = useState(offer ? String(offer.discountValue) : "");
  const [maxDiscount, setMaxDiscount]   = useState(offer?.maxDiscount ? String(offer.maxDiscount) : "");
  const [minAmount, setMinAmount]       = useState(offer ? String(offer.minAmount) : "0");
  const [validFrom, setValidFrom]       = useState(offer?.validFrom ?? "");
  const [validUntil, setValidUntil]     = useState(offer?.validUntil ?? "");
  const [active, setActive]             = useState(offer?.active ?? true);
  const [errors, setErrors]             = useState<Record<string,string>>({});
  const [formError, setFormError]       = useState("");
  const [saving, setSaving]             = useState(false);

  const validate = () => {
    const e: Record<string,string> = {};
    if (code.trim().length < 3) e.code = "At least 3 characters";
    else if (!/^[A-Za-z0-9]+$/.test(code.trim())) e.code = "Letters and numbers only";
    if (!badgeLabel.trim()) e.badgeLabel = "Required";
    if (!title.trim()) e.title = "Required";
    const dv = Number(discountValue);
    if (!(dv > 0)) e.discountValue = "Must be more than 0";
    else if (discountType === "percent" && dv > 100) e.discountValue = "Can't exceed 100";
    if (maxDiscount && !(Number(maxDiscount) > 0)) e.maxDiscount = "Must be more than 0";
    if (minAmount && Number(minAmount) < 0) e.minAmount = "Can't be negative";
    if (validFrom && validUntil && validUntil < validFrom) e.validUntil = "Must be on or after the start date";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async () => {
    setFormError("");
    if (!validate()) return;
    setSaving(true);
    try {
      await onSave({
        code: code.trim().toUpperCase(), badgeLabel: badgeLabel.trim(), title: title.trim(),
        mode: (mode || null) as AdminOfferInput["mode"],
        paymentMethod: (paymentMethod || null) as AdminOfferInput["paymentMethod"],
        discountType, discountValue: Number(discountValue),
        maxDiscount: maxDiscount ? Number(maxDiscount) : null,
        minAmount: minAmount ? Number(minAmount) : 0,
        validFrom: validFrom || null, validUntil: validUntil || null,
        active,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fields);
        if (!Object.keys(err.fields).length) setFormError(err.message);
      } else {
        setFormError("Couldn't save the offer. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ position:"fixed", inset:0, background:"rgba(13,28,60,0.55)", display:"flex", alignItems:"center", justifyContent:"center", zIndex:200, padding:16 }}
      onClick={e => e.target === e.currentTarget && !saving && onClose()}>
      <div style={{ background:"white", borderRadius:24, width:560, maxWidth:"100%", maxHeight:"92vh", overflowY:"auto", boxShadow:"0 32px 80px rgba(13,28,60,0.22)" }}>
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"26px 28px 0" }}>
          <h2 style={{ fontFamily:"Poppins,sans-serif", fontSize:19, fontWeight:800, color:"#12244A", margin:0 }}>
            {offer ? "Edit Offer" : "New Offer"}
          </h2>
          <button onClick={onClose} disabled={saving}
            style={{ width:32, height:32, borderRadius:9, border:"1px solid rgba(18,36,74,0.10)", background:"white", cursor:saving?"wait":"pointer", display:"flex", alignItems:"center", justifyContent:"center" }}>
            <X style={{ width:15, height:15, color:"#6B7A99" }}/>
          </button>
        </div>

        <div style={{ padding:"22px 28px", display:"flex", flexDirection:"column", gap:16 }}>
          <div style={{ display:"flex", gap:14 }}>
            <div style={{ flex:1, display:"flex", flexDirection:"column", gap:6 }}>
              <label style={LABEL}>Promo Code</label>
              <input value={code} onChange={e=>setCode(e.target.value.toUpperCase())} placeholder="MONSOON200" style={inputStyle(errors.code)}/>
              {errors.code && <p style={{ fontSize:11.5, color:"#DC2626", margin:0 }}>{errors.code}</p>}
            </div>
            <div style={{ flex:1, display:"flex", flexDirection:"column", gap:6 }}>
              <label style={LABEL}>Badge Label</label>
              <input value={badgeLabel} onChange={e=>setBadgeLabel(e.target.value)} placeholder="Bus" style={inputStyle(errors.badgeLabel)}/>
              {errors.badgeLabel && <p style={{ fontSize:11.5, color:"#DC2626", margin:0 }}>{errors.badgeLabel}</p>}
            </div>
          </div>

          <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
            <label style={LABEL}>Title (shown on the homepage card)</label>
            <input value={title} onChange={e=>setTitle(e.target.value)} placeholder="Save up to ৳200 on AC coach tickets" style={inputStyle(errors.title)}/>
            {errors.title && <p style={{ fontSize:11.5, color:"#DC2626", margin:0 }}>{errors.title}</p>}
          </div>

          <div style={{ display:"flex", gap:14 }}>
            <div style={{ flex:1, display:"flex", flexDirection:"column", gap:6 }}>
              <label style={LABEL}>Applies to Mode</label>
              <select value={mode} onChange={e=>setMode(e.target.value)} style={inputStyle()}>
                <option value="">Any mode</option>
                {MODES.map(m => <option key={m} value={m}>{MODE_LABEL[m]}</option>)}
              </select>
            </div>
            <div style={{ flex:1, display:"flex", flexDirection:"column", gap:6 }}>
              <label style={LABEL}>Payment Method</label>
              <select value={paymentMethod} onChange={e=>setPaymentMethod(e.target.value)} style={inputStyle()}>
                <option value="">Any method</option>
                {METHODS.map(m => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
              </select>
            </div>
          </div>

          <div style={{ display:"flex", gap:14 }}>
            <div style={{ flex:1, display:"flex", flexDirection:"column", gap:6 }}>
              <label style={LABEL}>Discount Type</label>
              <div style={{ display:"flex", gap:6, background:"#F4F7FC", borderRadius:10, padding:3 }}>
                {(["flat","percent"] as const).map(v => (
                  <button key={v} type="button" onClick={()=>setDiscountType(v)}
                    style={{ flex:1, padding:"9px 0", borderRadius:7, fontSize:12.5, fontWeight:600, cursor:"pointer", border:"none", background:discountType===v?"white":"transparent", color:discountType===v?"#12244A":"#6B7A99", boxShadow:discountType===v?"0 1px 4px rgba(18,36,74,0.10)":"none" }}>
                    {v==="flat"?"Flat ৳":"Percent %"}
                  </button>
                ))}
              </div>
            </div>
            <div style={{ flex:1, display:"flex", flexDirection:"column", gap:6 }}>
              <label style={LABEL}>{discountType==="flat"?"Discount (৳)":"Discount (%)"}</label>
              <input value={discountValue} onChange={e=>setDiscountValue(e.target.value)} placeholder={discountType==="flat"?"200":"10"} inputMode="decimal" style={inputStyle(errors.discountValue)}/>
              {errors.discountValue && <p style={{ fontSize:11.5, color:"#DC2626", margin:0 }}>{errors.discountValue}</p>}
            </div>
          </div>

          <div style={{ display:"flex", gap:14 }}>
            {discountType==="percent" && (
              <div style={{ flex:1, display:"flex", flexDirection:"column", gap:6 }}>
                <label style={LABEL}>Max Discount (৳, optional)</label>
                <input value={maxDiscount} onChange={e=>setMaxDiscount(e.target.value)} placeholder="No cap" inputMode="decimal" style={inputStyle(errors.maxDiscount)}/>
                {errors.maxDiscount && <p style={{ fontSize:11.5, color:"#DC2626", margin:0 }}>{errors.maxDiscount}</p>}
              </div>
            )}
            <div style={{ flex:1, display:"flex", flexDirection:"column", gap:6 }}>
              <label style={LABEL}>Minimum Fare (৳)</label>
              <input value={minAmount} onChange={e=>setMinAmount(e.target.value)} placeholder="0" inputMode="decimal" style={inputStyle(errors.minAmount)}/>
              {errors.minAmount && <p style={{ fontSize:11.5, color:"#DC2626", margin:0 }}>{errors.minAmount}</p>}
            </div>
          </div>

          <div style={{ display:"flex", gap:14 }}>
            <div style={{ flex:1, display:"flex", flexDirection:"column", gap:6 }}>
              <label style={LABEL}>Valid From (optional)</label>
              <input type="date" value={validFrom} onChange={e=>setValidFrom(e.target.value)} style={inputStyle()}/>
            </div>
            <div style={{ flex:1, display:"flex", flexDirection:"column", gap:6 }}>
              <label style={LABEL}>Valid Until (optional)</label>
              <input type="date" value={validUntil} onChange={e=>setValidUntil(e.target.value)} style={inputStyle(errors.validUntil)}/>
              {errors.validUntil && <p style={{ fontSize:11.5, color:"#DC2626", margin:0 }}>{errors.validUntil}</p>}
            </div>
          </div>

          <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between" }}>
            <div>
              <p style={{ fontSize:13.5, fontWeight:600, color:"#12244A", margin:0 }}>Active</p>
              <p style={{ fontSize:12, color:"#6B7A99", margin:"2px 0 0" }}>Redeemable and shown on the homepage</p>
            </div>
            <button role="switch" aria-checked={active} onClick={()=>setActive(v=>!v)}
              style={{ width:44, height:24, borderRadius:12, border:"none", cursor:"pointer", background:active?"#1FA65C":"#CBD5E1", padding:0, position:"relative", flexShrink:0 }}>
              <span style={{ width:18, height:18, borderRadius:"50%", background:"white", position:"absolute", left:active?23:3, top:3, boxShadow:"0 1px 3px rgba(0,0,0,0.18)", transition:"left 0.2s" }}/>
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
            {saving ? "Saving…" : offer ? "Save Changes" : "Create Offer"}
          </button>
        </div>
      </div>
    </div>
  );
};

// ─── Delete confirmation ──────────────────────────────────────────────────────
const DeleteOfferModal = ({ offer, onClose, onConfirm }: {
  offer: AdminOffer; onClose: () => void; onConfirm: () => Promise<void>;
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
          <Trash2 style={{ width:22, height:22, color:"#DC2626" }}/>
        </div>
        <h3 style={{ fontFamily:"Poppins,sans-serif", fontSize:17, fontWeight:800, color:"#12244A", margin:"0 0 8px" }}>Delete this offer?</h3>
        <p style={{ fontSize:13.5, color:"#6B7A99", margin:"0 0 22px", lineHeight:1.6 }}>
          <strong style={{ color:"#12244A" }}>{offer.code}</strong> will stop being redeemable immediately.
          {offer.timesUsed > 0 && <> It's been used on {offer.timesUsed} booking{offer.timesUsed===1?"":"s"} — those records keep their discount, this only removes the code itself.</>}
        </p>
        {error && <p style={{ fontSize:12.5, color:"#B91C1C", background:"#FEF2F2", border:"1px solid #FECACA", borderRadius:10, padding:"9px 12px", margin:"0 0 16px" }}>{error}</p>}
        <div style={{ display:"flex", gap:10, justifyContent:"flex-end" }}>
          <button onClick={onClose} disabled={busy}
            style={{ height:40, padding:"0 18px", borderRadius:10, border:"1.5px solid rgba(18,36,74,0.14)", background:"white", fontSize:13.5, fontWeight:600, color:"#12244A", cursor:"pointer" }}>
            Cancel
          </button>
          <button onClick={run} disabled={busy}
            style={{ height:40, padding:"0 18px", borderRadius:10, background:"linear-gradient(135deg,#DC2626,#991B1B)", fontSize:13.5, fontWeight:700, color:"white", cursor:"pointer", border:"none", display:"flex", alignItems:"center", gap:6 }}>
            <Trash2 style={{ width:14, height:14 }}/> {busy ? "Deleting…" : "Delete"}
          </button>
        </div>
      </div>
    </div>
  );
};

// ─── OffersContent ─────────────────────────────────────────────────────────────
export const OffersContent = () => {
  const [offers, setOffers]     = useState<AdminOffer[]>([]);
  const [loading, setLoading]   = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch]     = useState("");
  const [pending, setPending]   = useState<Set<string>>(new Set());
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing]   = useState<AdminOffer | null>(null);
  const [deleting, setDeleting] = useState<AdminOffer | null>(null);
  const [notice, setNotice]     = useState<{ ok:boolean; text:string } | null>(null);

  const load = () => {
    setLoading(true); setLoadError("");
    api.adminOffers()
      .then(({ offers }) => setOffers(offers))
      .catch(err => setLoadError(err instanceof ApiError ? err.message : "Couldn't load offers."))
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  const openAdd  = () => { setEditing(null); setModalOpen(true); };
  const openEdit = (o: AdminOffer) => { setEditing(o); setModalOpen(true); };
  const closeModal = () => { setModalOpen(false); setEditing(null); };

  const saveOffer = async (input: AdminOfferInput) => {
    if (editing) {
      const { offer } = await api.adminUpdateOffer(editing.id, input);
      setOffers(prev => prev.map(o => o.id === offer.id ? offer : o));
      setNotice({ ok:true, text: `${offer.code} updated.` });
    } else {
      const { offer } = await api.adminCreateOffer(input);
      setOffers(prev => [offer, ...prev]);
      setNotice({ ok:true, text: `${offer.code} created.` });
    }
    closeModal();
  };

  const toggleActive = async (o: AdminOffer) => {
    setPending(p => new Set(p).add(o.id));
    try {
      const { offer } = await api.adminSetOfferActive(o.id, !o.active);
      setOffers(prev => prev.map(x => x.id === offer.id ? offer : x));
      setNotice({ ok:true, text: `${offer.code} is now ${offer.active ? "active" : "inactive"}.` });
    } catch (err) {
      setNotice({ ok:false, text: err instanceof ApiError ? err.message : "Couldn't update that offer." });
    } finally {
      setPending(p => { const n = new Set(p); n.delete(o.id); return n; });
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    await api.adminDeleteOffer(deleting.id);
    setOffers(prev => prev.filter(o => o.id !== deleting.id));
    setNotice({ ok:true, text: `${deleting.code} deleted.` });
    setDeleting(null);
  };

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return offers.filter(o => !q || o.code.toLowerCase().includes(q) || o.title.toLowerCase().includes(q));
  }, [offers, search]);

  const activeCount = offers.filter(o => o.active && !isExpired(o)).length;

  return (
    <div>
      <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", marginBottom:24, flexWrap:"wrap", gap:16 }}>
        <div>
          <h1 style={{ fontFamily:"Poppins,sans-serif", fontSize:23, fontWeight:800, color:"#12244A", margin:0, lineHeight:1.2 }}>Offers</h1>
          <p style={{ fontSize:13, color:"#6B7A99", margin:"5px 0 0" }}>
            {loading ? "Loading…" : `${offers.length} offer${offers.length!==1?"s":""} · ${activeCount} live on the homepage`}
          </p>
        </div>
        <button onClick={openAdd}
          style={{ height:38, paddingLeft:16, paddingRight:16, borderRadius:10, background:"linear-gradient(135deg,#12244A 0%,#1FA65C 100%)", fontSize:13, fontWeight:700, color:"white", cursor:"pointer", border:"none", display:"flex", alignItems:"center", gap:6 }}>
          <Plus style={{ width:14, height:14 }}/> New Offer
        </button>
      </div>

      {notice && (
        <div style={{ marginBottom:16, padding:"11px 16px", borderRadius:12, fontSize:13, fontWeight:600, background:notice.ok?"#DCFCE7":"#FEF2F2", color:notice.ok?"#15803D":"#B91C1C", border:`1px solid ${notice.ok?"rgba(21,128,61,0.2)":"rgba(220,38,38,0.2)"}` }}>
          {notice.text}
        </div>
      )}

      <div style={{ background:"white", borderRadius:16, border:"1px solid rgba(18,36,74,0.08)", padding:"16px 20px", marginBottom:16, boxShadow:"0 1px 4px rgba(18,36,74,0.05)" }}>
        <div style={{ position:"relative", maxWidth:320 }}>
          <Search style={{ position:"absolute", left:11, top:"50%", transform:"translateY(-50%)", width:14, height:14, color:"#9BAABF", pointerEvents:"none" }}/>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search code or title…"
            style={{ width:"100%", height:36, paddingLeft:34, paddingRight:12, borderRadius:10, border:"1px solid rgba(18,36,74,0.12)", fontSize:13, color:"#12244A", outline:"none", background:"#F8FAFC", boxSizing:"border-box" }}/>
        </div>
      </div>

      <div style={{ background:"white", borderRadius:16, border:"1px solid rgba(18,36,74,0.08)", boxShadow:"0 1px 4px rgba(18,36,74,0.05)" }}>
        <div style={{ overflowX:"auto" }}>
          <table style={{ width:"100%", borderCollapse:"collapse", minWidth:900 }}>
            <thead>
              <tr>
                {["Code","Title","Mode","Discount","Min Fare","Valid Until","Used","Status",""].map((h,i) => (
                  <th key={i} style={{ padding:"11px 16px", textAlign:"left", fontSize:10.5, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.07em", color:"#6B7A99", borderBottom:"1px solid rgba(18,36,74,0.06)", whiteSpace:"nowrap", background:"#F8FAFC" }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={9} style={{ padding:"52px 20px", textAlign:"center", color:"#9BAABF", fontSize:14 }}>
                  <RefreshCw style={{ width:20, height:20, margin:"0 auto 10px", display:"block" }} className="animate-spin"/>Loading offers…
                </td></tr>
              ) : loadError ? (
                <tr><td colSpan={9} style={{ padding:"52px 20px", textAlign:"center" }}>
                  <AlertTriangle style={{ width:22, height:22, color:"#DC2626", margin:"0 auto 10px", display:"block" }}/>
                  <p style={{ fontSize:13.5, fontWeight:700, color:"#12244A", margin:"0 0 4px" }}>{loadError}</p>
                  <button onClick={load} style={{ height:36, padding:"0 18px", borderRadius:10, border:"none", background:"#12244A", color:"white", fontSize:12.5, fontWeight:700, cursor:"pointer" }}>Try again</button>
                </td></tr>
              ) : filtered.length===0 ? (
                <tr><td colSpan={9} style={{ padding:"52px 20px", textAlign:"center", color:"#9BAABF", fontSize:14, fontStyle:"italic" }}>
                  No offers match your search.
                </td></tr>
              ) : filtered.map((o, i) => {
                const busy = pending.has(o.id);
                const expired = isExpired(o);
                const effectivelyLive = o.active && !expired;
                return (
                <tr key={o.id}
                  style={{ borderBottom:i<filtered.length-1?"1px solid rgba(18,36,74,0.05)":"none", background:i%2===0?"white":"#FAFBFE" }}
                  onMouseEnter={e=>(e.currentTarget.style.background="#EEF4FF")}
                  onMouseLeave={e=>(e.currentTarget.style.background=i%2===0?"white":"#FAFBFE")}>

                  <td style={{ padding:"14px 16px" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:7 }}>
                      <Tag style={{ width:13, height:13, color:effectivelyLive?"#1FA65C":"#CBD5E1", flexShrink:0 }}/>
                      <span style={{ fontFamily:"'Courier New',monospace", fontSize:13, fontWeight:800, color:"#12244A" }}>{o.code}</span>
                    </div>
                  </td>
                  <td style={{ padding:"14px 16px", maxWidth:220 }}>
                    <p style={{ fontSize:12.5, color:"#12244A", margin:0, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{o.title}</p>
                    <p style={{ fontSize:11, color:"#9BAABF", margin:"2px 0 0" }}>{o.badgeLabel}{o.paymentMethod?` · ${METHOD_LABEL[o.paymentMethod]} only`:""}</p>
                  </td>
                  <td style={{ padding:"14px 16px", fontSize:12.5, color:"#12244A", whiteSpace:"nowrap" }}>{o.mode ? MODE_LABEL[o.mode] : "Any mode"}</td>
                  <td style={{ padding:"14px 16px", fontSize:13, fontWeight:700, color:"#12244A", whiteSpace:"nowrap" }}>{discountText(o)}</td>
                  <td style={{ padding:"14px 16px", fontSize:12.5, color:"#6B7A99", whiteSpace:"nowrap" }}>{o.minAmount>0?`৳${o.minAmount.toLocaleString()}`:"—"}</td>
                  <td style={{ padding:"14px 16px", fontSize:12.5, whiteSpace:"nowrap", color:expired?"#DC2626":"#6B7A99", fontWeight:expired?700:400 }}>{fmtDate(o.validUntil)}</td>
                  <td style={{ padding:"14px 16px", fontSize:13, fontWeight:700, color:"#12244A" }}>{o.timesUsed}</td>
                  <td style={{ padding:"14px 16px" }}>
                    <span style={{ display:"inline-flex", alignItems:"center", gap:5, padding:"4px 12px", borderRadius:20, fontSize:11.5, fontWeight:700, background:effectivelyLive?"#DCFCE7":expired?"#FEF2F2":"#F1F5F9", color:effectivelyLive?"#15803D":expired?"#991B1B":"#6B7A99", whiteSpace:"nowrap" }}>
                      <span style={{ width:6, height:6, borderRadius:"50%", background:effectivelyLive?"#15803D":expired?"#DC2626":"#9BAABF", display:"inline-block", flexShrink:0 }}/>
                      {expired ? "Expired" : o.active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td style={{ padding:"14px 16px" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                      <button title="Edit offer" onClick={() => openEdit(o)}
                        style={{ width:30, height:30, borderRadius:9, border:"1px solid rgba(18,36,74,0.10)", background:"white", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center" }}
                        onMouseEnter={e=>{e.currentTarget.style.background="#FFFBEB";e.currentTarget.style.borderColor="#D97706";(e.currentTarget.querySelector("svg") as SVGElement).style.color="#D97706";}}
                        onMouseLeave={e=>{e.currentTarget.style.background="white";e.currentTarget.style.borderColor="rgba(18,36,74,0.10)";(e.currentTarget.querySelector("svg") as SVGElement).style.color="#9BAABF";}}>
                        <Pencil style={{ width:12, height:12, color:"#9BAABF" }}/>
                      </button>
                      <button onClick={() => toggleActive(o)} disabled={busy} title={o.active?"Deactivate":"Activate"}
                        style={{ width:30, height:30, borderRadius:9, border:`1px solid ${o.active?"rgba(185,28,28,0.2)":"rgba(21,128,61,0.2)"}`, background:o.active?"#FEF2F2":"#F0FDF4", cursor:busy?"wait":"pointer", display:"flex", alignItems:"center", justifyContent:"center", opacity:busy?0.6:1 }}>
                        {busy
                          ? <RefreshCw style={{ width:12, height:12 }} className="animate-spin"/>
                          : o.active ? <ShieldOff style={{ width:12, height:12, color:"#DC2626" }}/> : <ShieldCheck style={{ width:12, height:12, color:"#15803D" }}/>}
                      </button>
                      <button title="Delete offer" onClick={() => setDeleting(o)}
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
            <span style={{ fontSize:12.5, color:"#6B7A99" }}>{filtered.length} offer{filtered.length!==1?"s":""} shown</span>
          </div>
        )}
      </div>

      {modalOpen && <OfferModal offer={editing} onClose={closeModal} onSave={saveOffer}/>}
      {deleting && <DeleteOfferModal offer={deleting} onClose={() => setDeleting(null)} onConfirm={confirmDelete}/>}
    </div>
  );
};
