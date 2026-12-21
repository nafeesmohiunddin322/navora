import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  Plus, Pencil, Trash2, Search, X, RefreshCw, AlertTriangle,
  ShieldOff, ShieldCheck, Sparkles, ImagePlus, Tag,
} from "lucide-react";
import { api, ApiError, uploadSrc, type AdminTodaysOffer, type AdminTodaysOfferInput } from "@/app/api";

// ─── Constants ───────────────────────────────────────────────────────────────
const LABEL: React.CSSProperties = { fontSize:12, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.06em", color:"#6B7A99" };
const inputStyle = (error?: string): React.CSSProperties => ({
  height:42, padding:"0 14px", borderRadius:10, border:`1px solid ${error?"#DC2626":"rgba(18,36,74,0.14)"}`,
  fontSize:13.5, color:"#12244A", outline:"none", boxSizing:"border-box", width:"100%",
});

/** Renders the "YYYY-MM-DDTHH:MM" the API round-trips as something readable. */
const fmtWhen = (value: string | null) => {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? value
    : d.toLocaleString("en-GB", { day:"numeric", month:"short", year:"numeric", hour:"2-digit", minute:"2-digit" });
};

/** What the modal should do about the picture once the row itself is saved. */
type ImageAction =
  | { type: "keep" }
  | { type: "replace"; file: File }
  | { type: "remove" };

// ─── Edit / create modal ──────────────────────────────────────────────────────
const AnnouncementModal = ({ offer, onClose, onSave }: {
  offer: AdminTodaysOffer | null;
  onClose: () => void;
  onSave: (input: AdminTodaysOfferInput, image: ImageAction) => Promise<void>;
}) => {
  const [title, setTitle]       = useState(offer?.title ?? "");
  const [subtitle, setSubtitle] = useState(offer?.subtitle ?? "");
  const [code, setCode]         = useState(offer?.code ?? "");
  const [startsAt, setStartsAt] = useState(offer?.startsAt ?? "");
  const [endsAt, setEndsAt]     = useState(offer?.endsAt ?? "");
  const [active, setActive]     = useState(offer?.active ?? true);
  const [errors, setErrors]     = useState<Record<string,string>>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving]     = useState(false);

  /* The upload route needs a row to attach to, and a brand-new announcement
     doesn't have one yet. So the picked file is held here and sent in a second
     request after the row is saved; until then the preview is a local blob. */
  const [image, setImage] = useState<ImageAction>({ type:"keep" });
  const [preview, setPreview] = useState<string | undefined>(uploadSrc(offer?.imageUrl));
  const fileRef = useRef<HTMLInputElement>(null);

  // A blob URL stays allocated until it's revoked, so each one is released as
  // soon as it's replaced or the modal closes.
  useEffect(() => {
    if (image.type !== "replace") return;
    const url = URL.createObjectURL(image.file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);

  const pickImage = (file: File | undefined) => {
    if (!file) return;
    if (!["image/jpeg","image/png","image/webp"].includes(file.type)) {
      setErrors(e => ({ ...e, image:"Use a JPG, PNG or WEBP image" }));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrors(e => ({ ...e, image:"Choose an image under 5MB" }));
      return;
    }
    setErrors(e => { const n = { ...e }; delete n.image; return n; });
    setImage({ type:"replace", file });
  };

  const clearImage = () => {
    setImage({ type:"remove" });
    setPreview(undefined);
    if (fileRef.current) fileRef.current.value = "";
  };

  const validate = () => {
    const e: Record<string,string> = {};
    if (!title.trim()) e.title = "Required";
    else if (title.trim().length > 120) e.title = "At most 120 characters";
    if (subtitle.trim().length > 400) e.subtitle = "At most 400 characters";
    if (code.trim() && !/^[A-Za-z0-9]+$/.test(code.trim())) e.code = "Letters and numbers only";
    else if (code.trim() && code.trim().length < 3) e.code = "At least 3 characters";
    if (startsAt && endsAt && endsAt < startsAt) e.endsAt = "Must be after the start";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async () => {
    setFormError("");
    if (!validate()) return;
    setSaving(true);
    try {
      await onSave({
        title: title.trim(),
        subtitle: subtitle.trim() || null,
        code: code.trim() ? code.trim().toUpperCase() : null,
        startsAt: startsAt || null,
        endsAt: endsAt || null,
        active,
      }, image);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fields);
        if (!Object.keys(err.fields).length) setFormError(err.message);
      } else {
        setFormError("Couldn't save the announcement. Please try again.");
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
            {offer ? "Edit Announcement" : "New Announcement"}
          </h2>
          <button onClick={onClose} disabled={saving}
            style={{ width:32, height:32, borderRadius:9, border:"1px solid rgba(18,36,74,0.10)", background:"white", cursor:saving?"wait":"pointer", display:"flex", alignItems:"center", justifyContent:"center" }}>
            <X style={{ width:15, height:15, color:"#6B7A99" }}/>
          </button>
        </div>

        <div style={{ padding:"22px 28px", display:"flex", flexDirection:"column", gap:16 }}>
          {/* Banner */}
          <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
            <label style={LABEL}>Banner Image (optional)</label>
            <div style={{ position:"relative", borderRadius:12, border:`1px dashed ${errors.image?"#DC2626":"rgba(18,36,74,0.18)"}`, background:"#F8FAFC", overflow:"hidden", aspectRatio:"16 / 9", display:"flex", alignItems:"center", justifyContent:"center" }}>
              {preview ? (
                <img src={preview} alt="" style={{ width:"100%", height:"100%", objectFit:"cover" }}/>
              ) : (
                <div style={{ textAlign:"center", color:"#9BAABF" }}>
                  <ImagePlus style={{ width:22, height:22, margin:"0 auto 6px", display:"block" }}/>
                  <p style={{ fontSize:12.5, margin:0 }}>JPG, PNG or WEBP · under 5MB</p>
                </div>
              )}
            </div>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" style={{ display:"none" }}
              onChange={e => pickImage(e.target.files?.[0])}/>
            <div style={{ display:"flex", gap:8 }}>
              <button type="button" onClick={() => fileRef.current?.click()} disabled={saving}
                style={{ height:34, padding:"0 14px", borderRadius:9, border:"1px solid rgba(18,36,74,0.14)", background:"white", fontSize:12.5, fontWeight:700, color:"#12244A", cursor:"pointer" }}>
                {preview ? "Replace image" : "Choose image"}
              </button>
              {preview && (
                <button type="button" onClick={clearImage} disabled={saving}
                  style={{ height:34, padding:"0 14px", borderRadius:9, border:"1px solid rgba(18,36,74,0.14)", background:"white", fontSize:12.5, fontWeight:700, color:"#B91C1C", cursor:"pointer" }}>
                  Remove
                </button>
              )}
            </div>
            {errors.image && <p style={{ fontSize:11.5, color:"#DC2626", margin:0 }}>{errors.image}</p>}
          </div>

          <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
            <label style={LABEL}>Headline</label>
            <input value={title} onChange={e=>setTitle(e.target.value)} placeholder="Eid travel: ৳500 off every route" style={inputStyle(errors.title)}/>
            {errors.title && <p style={{ fontSize:11.5, color:"#DC2626", margin:0 }}>{errors.title}</p>}
          </div>

          <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
            <label style={LABEL}>Description (optional)</label>
            <textarea value={subtitle} onChange={e=>setSubtitle(e.target.value)} rows={3}
              placeholder="Book any bus, train, flight or launch before Friday and save on every seat."
              style={{ ...inputStyle(errors.subtitle), height:"auto", padding:"11px 14px", resize:"vertical", lineHeight:1.6, fontFamily:"inherit" }}/>
            {errors.subtitle && <p style={{ fontSize:11.5, color:"#DC2626", margin:0 }}>{errors.subtitle}</p>}
          </div>

          <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
            <label style={LABEL}>Promo Code to Show (optional)</label>
            <input value={code} onChange={e=>setCode(e.target.value.toUpperCase())} placeholder="EID500" style={inputStyle(errors.code)}/>
            <p style={{ fontSize:11.5, color:"#9BAABF", margin:0 }}>
              Displayed for the reader to copy. Create the code itself under Offers — this is text only.
            </p>
            {errors.code && <p style={{ fontSize:11.5, color:"#DC2626", margin:0 }}>{errors.code}</p>}
          </div>

          <div style={{ display:"flex", gap:14 }}>
            <div style={{ flex:1, display:"flex", flexDirection:"column", gap:6 }}>
              <label style={LABEL}>Starts (optional)</label>
              <input type="datetime-local" value={startsAt} onChange={e=>setStartsAt(e.target.value)} style={inputStyle(errors.startsAt)}/>
              {errors.startsAt && <p style={{ fontSize:11.5, color:"#DC2626", margin:0 }}>{errors.startsAt}</p>}
            </div>
            <div style={{ flex:1, display:"flex", flexDirection:"column", gap:6 }}>
              <label style={LABEL}>Ends (optional)</label>
              <input type="datetime-local" value={endsAt} onChange={e=>setEndsAt(e.target.value)} style={inputStyle(errors.endsAt)}/>
              {errors.endsAt && <p style={{ fontSize:11.5, color:"#DC2626", margin:0 }}>{errors.endsAt}</p>}
            </div>
          </div>

          <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between" }}>
            <div>
              <p style={{ fontSize:13.5, fontWeight:600, color:"#12244A", margin:0 }}>Switched on</p>
              <p style={{ fontSize:12, color:"#6B7A99", margin:"2px 0 0" }}>Shows in the visitor popup, alongside any others that are on</p>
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
            {saving ? "Saving…" : offer ? "Save Changes" : "Create Announcement"}
          </button>
        </div>
      </div>
    </div>
  );
};

// ─── Delete confirmation ──────────────────────────────────────────────────────
const DeleteAnnouncementModal = ({ offer, onClose, onConfirm }: {
  offer: AdminTodaysOffer; onClose: () => void; onConfirm: () => Promise<void>;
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
        <h3 style={{ fontFamily:"Poppins,sans-serif", fontSize:17, fontWeight:800, color:"#12244A", margin:"0 0 8px" }}>Delete this announcement?</h3>
        <p style={{ fontSize:13.5, color:"#6B7A99", margin:"0 0 22px", lineHeight:1.6 }}>
          <strong style={{ color:"#12244A" }}>{offer.title}</strong> will stop appearing immediately, and its banner image is deleted too. This can't be undone.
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

// ─── TodaysOfferContent ───────────────────────────────────────────────────────
export const TodaysOfferContent = () => {
  const [offers, setOffers]       = useState<AdminTodaysOffer[]>([]);
  const [loading, setLoading]     = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch]       = useState("");
  const [pending, setPending]     = useState<Set<string>>(new Set());
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing]     = useState<AdminTodaysOffer | null>(null);
  const [deleting, setDeleting]   = useState<AdminTodaysOffer | null>(null);
  const [notice, setNotice]       = useState<{ ok:boolean; text:string } | null>(null);

  const load = () => {
    setLoading(true); setLoadError("");
    api.adminTodaysOffers()
      .then(({ offers }) => setOffers(offers))
      .catch(err => setLoadError(err instanceof ApiError ? err.message : "Couldn't load announcements."))
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  const openAdd  = () => { setEditing(null); setModalOpen(true); };
  const openEdit = (o: AdminTodaysOffer) => { setEditing(o); setModalOpen(true); };
  const closeModal = () => { setModalOpen(false); setEditing(null); };

  /* The row is saved first, then the picture: the upload route needs an id to
     attach to, which a new announcement only has once it exists. */
  const applyImage = async (id: string, image: ImageAction, saved: AdminTodaysOffer) => {
    if (image.type === "replace") return (await api.adminUploadTodaysOfferImage(id, image.file)).offer;
    if (image.type === "remove" && saved.imageUrl) return (await api.adminDeleteTodaysOfferImage(id)).offer;
    return saved;
  };

  const saveAnnouncement = async (input: AdminTodaysOfferInput, image: ImageAction) => {
    if (editing) {
      const { offer } = await api.adminUpdateTodaysOffer(editing.id, input);
      const final = await applyImage(offer.id, image, offer);
      setOffers(prev => prev.map(o => o.id === final.id ? final : o));
      setNotice({ ok:true, text: `"${final.title}" updated.` });
    } else {
      const { offer } = await api.adminCreateTodaysOffer(input);
      const final = await applyImage(offer.id, image, offer);
      setOffers(prev => [final, ...prev]);
      setNotice({ ok:true, text: `"${final.title}" created.` });
    }
    closeModal();
  };

  const toggleActive = async (o: AdminTodaysOffer) => {
    setPending(p => new Set(p).add(o.id));
    try {
      const { offer } = await api.adminSetTodaysOfferActive(o.id, !o.active);
      setOffers(prev => prev.map(x => x.id === offer.id ? offer : x));
      setNotice({ ok:true, text: `"${offer.title}" is now ${offer.active ? "on" : "off"}.` });
    } catch (err) {
      setNotice({ ok:false, text: err instanceof ApiError ? err.message : "Couldn't update that announcement." });
    } finally {
      setPending(p => { const n = new Set(p); n.delete(o.id); return n; });
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    await api.adminDeleteTodaysOffer(deleting.id);
    setOffers(prev => prev.filter(o => o.id !== deleting.id));
    setNotice({ ok:true, text: `"${deleting.title}" deleted.` });
    setDeleting(null);
  };

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return offers.filter(o => !q
      || o.title.toLowerCase().includes(q)
      || (o.subtitle ?? "").toLowerCase().includes(q)
      || (o.code ?? "").toLowerCase().includes(q));
  }, [offers, search]);

  const liveCount = offers.filter(o => o.live).length;

  return (
    <div>
      <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", marginBottom:24, flexWrap:"wrap", gap:16 }}>
        <div>
          <h1 style={{ fontFamily:"Poppins,sans-serif", fontSize:23, fontWeight:800, color:"#12244A", margin:0, lineHeight:1.2 }}>Today's Offer</h1>
          <p style={{ fontSize:13, color:"#6B7A99", margin:"5px 0 0" }}>
            {loading
              ? "Loading…"
              : `${offers.length} announcement${offers.length!==1?"s":""} · ${liveCount} showing to visitors`}
          </p>
        </div>
        <button onClick={openAdd}
          style={{ height:38, paddingLeft:16, paddingRight:16, borderRadius:10, background:"linear-gradient(135deg,#12244A 0%,#1FA65C 100%)", fontSize:13, fontWeight:700, color:"white", cursor:"pointer", border:"none", display:"flex", alignItems:"center", gap:6 }}>
          <Plus style={{ width:14, height:14 }}/> New Announcement
        </button>
      </div>

      <div style={{ display:"flex", gap:9, alignItems:"flex-start", marginBottom:16, padding:"12px 16px", borderRadius:12, background:"#EEF4FF", border:"1px solid rgba(18,36,74,0.08)" }}>
        <Sparkles style={{ width:14, height:14, color:"#1FA65C", flexShrink:0, marginTop:2 }}/>
        <p style={{ fontSize:12.5, color:"#12244A", margin:0, lineHeight:1.6 }}>
          Whatever is switched on — and inside its dates — pops up the first time someone opens the home page in a browser
          session, and stays behind the "Today's Offer" link in the navbar. Several can run at once; visitors page through
          them newest first, in the order below.
        </p>
      </div>

      {notice && (
        <div style={{ marginBottom:16, padding:"11px 16px", borderRadius:12, fontSize:13, fontWeight:600, background:notice.ok?"#DCFCE7":"#FEF2F2", color:notice.ok?"#15803D":"#B91C1C", border:`1px solid ${notice.ok?"rgba(21,128,61,0.2)":"rgba(220,38,38,0.2)"}` }}>
          {notice.text}
        </div>
      )}

      <div style={{ background:"white", borderRadius:16, border:"1px solid rgba(18,36,74,0.08)", padding:"16px 20px", marginBottom:16, boxShadow:"0 1px 4px rgba(18,36,74,0.05)" }}>
        <div style={{ position:"relative", maxWidth:320 }}>
          <Search style={{ position:"absolute", left:11, top:"50%", transform:"translateY(-50%)", width:14, height:14, color:"#9BAABF", pointerEvents:"none" }}/>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search headline or code…"
            style={{ width:"100%", height:36, paddingLeft:34, paddingRight:12, borderRadius:10, border:"1px solid rgba(18,36,74,0.12)", fontSize:13, color:"#12244A", outline:"none", background:"#F8FAFC", boxSizing:"border-box" }}/>
        </div>
      </div>

      <div style={{ background:"white", borderRadius:16, border:"1px solid rgba(18,36,74,0.08)", boxShadow:"0 1px 4px rgba(18,36,74,0.05)" }}>
        <div style={{ overflowX:"auto" }}>
          <table style={{ width:"100%", borderCollapse:"collapse", minWidth:860 }}>
            <thead>
              <tr>
                {["Banner","Announcement","Code","Starts","Ends","Status",""].map((h,i) => (
                  <th key={i} style={{ padding:"11px 16px", textAlign:"left", fontSize:10.5, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.07em", color:"#6B7A99", borderBottom:"1px solid rgba(18,36,74,0.06)", whiteSpace:"nowrap", background:"#F8FAFC" }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} style={{ padding:"52px 20px", textAlign:"center", color:"#9BAABF", fontSize:14 }}>
                  <RefreshCw style={{ width:20, height:20, margin:"0 auto 10px", display:"block" }} className="animate-spin"/>Loading announcements…
                </td></tr>
              ) : loadError ? (
                <tr><td colSpan={7} style={{ padding:"52px 20px", textAlign:"center" }}>
                  <AlertTriangle style={{ width:22, height:22, color:"#DC2626", margin:"0 auto 10px", display:"block" }}/>
                  <p style={{ fontSize:13.5, fontWeight:700, color:"#12244A", margin:"0 0 4px" }}>{loadError}</p>
                  <button onClick={load} style={{ height:36, padding:"0 18px", borderRadius:10, border:"none", background:"#12244A", color:"white", fontSize:12.5, fontWeight:700, cursor:"pointer" }}>Try again</button>
                </td></tr>
              ) : filtered.length===0 ? (
                <tr><td colSpan={7} style={{ padding:"52px 20px", textAlign:"center", color:"#9BAABF", fontSize:14, fontStyle:"italic" }}>
                  {offers.length===0 ? "No announcements yet — create one to greet your visitors." : "No announcements match your search."}
                </td></tr>
              ) : filtered.map((o, i) => {
                const busy = pending.has(o.id);
                // Switched on isn't the same as showing: the dates can exclude it.
                const scheduledOff = o.active && !o.live;
                const thumb = uploadSrc(o.imageUrl);
                return (
                <tr key={o.id}
                  style={{ borderBottom:i<filtered.length-1?"1px solid rgba(18,36,74,0.05)":"none", background:i%2===0?"white":"#FAFBFE" }}
                  onMouseEnter={e=>(e.currentTarget.style.background="#EEF4FF")}
                  onMouseLeave={e=>(e.currentTarget.style.background=i%2===0?"white":"#FAFBFE")}>

                  <td style={{ padding:"14px 16px" }}>
                    <div style={{ width:72, height:41, borderRadius:7, overflow:"hidden", background:"#F1F5F9", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
                      {thumb
                        ? <img src={thumb} alt="" style={{ width:"100%", height:"100%", objectFit:"cover" }}/>
                        : <ImagePlus style={{ width:14, height:14, color:"#CBD5E1" }}/>}
                    </div>
                  </td>
                  <td style={{ padding:"14px 16px", maxWidth:300 }}>
                    <p style={{ fontSize:13, fontWeight:700, color:"#12244A", margin:0, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{o.title}</p>
                    {o.subtitle && <p style={{ fontSize:11.5, color:"#9BAABF", margin:"2px 0 0", whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{o.subtitle}</p>}
                  </td>
                  <td style={{ padding:"14px 16px", whiteSpace:"nowrap" }}>
                    {o.code ? (
                      <span style={{ display:"inline-flex", alignItems:"center", gap:6 }}>
                        <Tag style={{ width:12, height:12, color:o.live?"#1FA65C":"#CBD5E1" }}/>
                        <span style={{ fontFamily:"'Courier New',monospace", fontSize:12.5, fontWeight:800, color:"#12244A" }}>{o.code}</span>
                      </span>
                    ) : <span style={{ fontSize:12.5, color:"#9BAABF" }}>—</span>}
                  </td>
                  <td style={{ padding:"14px 16px", fontSize:12.5, color:"#6B7A99", whiteSpace:"nowrap" }}>{fmtWhen(o.startsAt)}</td>
                  <td style={{ padding:"14px 16px", fontSize:12.5, whiteSpace:"nowrap", color:scheduledOff?"#B45309":"#6B7A99", fontWeight:scheduledOff?700:400 }}>{fmtWhen(o.endsAt)}</td>
                  <td style={{ padding:"14px 16px" }}>
                    <span style={{ display:"inline-flex", alignItems:"center", gap:5, padding:"4px 12px", borderRadius:20, fontSize:11.5, fontWeight:700, whiteSpace:"nowrap",
                      background:o.live?"#DCFCE7":scheduledOff?"#FFFBEB":"#F1F5F9",
                      color:o.live?"#15803D":scheduledOff?"#B45309":"#6B7A99" }}>
                      <span style={{ width:6, height:6, borderRadius:"50%", display:"inline-block", flexShrink:0,
                        background:o.live?"#15803D":scheduledOff?"#D97706":"#9BAABF" }}/>
                      {o.live ? "Showing" : scheduledOff ? "On, outside dates" : "Off"}
                    </span>
                  </td>
                  <td style={{ padding:"14px 16px" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                      <button title="Edit announcement" onClick={() => openEdit(o)}
                        style={{ width:30, height:30, borderRadius:9, border:"1px solid rgba(18,36,74,0.10)", background:"white", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center" }}
                        onMouseEnter={e=>{e.currentTarget.style.background="#FFFBEB";e.currentTarget.style.borderColor="#D97706";(e.currentTarget.querySelector("svg") as SVGElement).style.color="#D97706";}}
                        onMouseLeave={e=>{e.currentTarget.style.background="white";e.currentTarget.style.borderColor="rgba(18,36,74,0.10)";(e.currentTarget.querySelector("svg") as SVGElement).style.color="#9BAABF";}}>
                        <Pencil style={{ width:12, height:12, color:"#9BAABF" }}/>
                      </button>
                      <button onClick={() => toggleActive(o)} disabled={busy} title={o.active?"Switch off":"Switch on"}
                        style={{ width:30, height:30, borderRadius:9, border:`1px solid ${o.active?"rgba(185,28,28,0.2)":"rgba(21,128,61,0.2)"}`, background:o.active?"#FEF2F2":"#F0FDF4", cursor:busy?"wait":"pointer", display:"flex", alignItems:"center", justifyContent:"center", opacity:busy?0.6:1 }}>
                        {busy
                          ? <RefreshCw style={{ width:12, height:12 }} className="animate-spin"/>
                          : o.active ? <ShieldOff style={{ width:12, height:12, color:"#DC2626" }}/> : <ShieldCheck style={{ width:12, height:12, color:"#15803D" }}/>}
                      </button>
                      <button title="Delete announcement" onClick={() => setDeleting(o)}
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
            <span style={{ fontSize:12.5, color:"#6B7A99" }}>{filtered.length} announcement{filtered.length!==1?"s":""} shown</span>
          </div>
        )}
      </div>

      {modalOpen && <AnnouncementModal offer={editing} onClose={closeModal} onSave={saveAnnouncement}/>}
      {deleting && <DeleteAnnouncementModal offer={deleting} onClose={() => setDeleting(null)} onConfirm={confirmDelete}/>}
    </div>
  );
};
