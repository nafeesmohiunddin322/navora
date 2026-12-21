import React, { useState, useMemo, useRef, useEffect } from "react";
import {
  Search, Eye, UserX, UserCheck, ChevronDown,
  ChevronLeft, ChevronRight, Phone, Mail, RefreshCw, AlertTriangle,
} from "lucide-react";
import { api, ApiError, type AdminAppUser } from "@/app/api";

// ─── Types ────────────────────────────────────────────────────────────────────
type StatusFilter = "all" | "active" | "suspended";

const STATUS_META = {
  active:    { bg:"#DCFCE7", text:"#15803D", dot:"#1FA65C",  label:"Active"    },
  suspended: { bg:"#FEE2E2", text:"#991B1B", dot:"#DC2626",  label:"Suspended" },
} as const;
const STATUS_OPTS: { value:StatusFilter; label:string }[] = [
  { value:"all",       label:"All Users"  },
  { value:"active",    label:"Active"     },
  { value:"suspended", label:"Suspended"  },
];

const PER_PAGE = 10;

const initialsOf = (name: string) =>
  name.split(/\s+/).map(w => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();

const PALETTE = ["#1FA65C","#3B82F6","#8B5CF6","#F59E0B","#EF4444","#0EA5E9","#10B981","#F97316","#6366F1","#14B8A6","#EC4899","#22C55E"];
const colorOf = (id: string) => {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
};

const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso
    : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

// ─── UsersContent ─────────────────────────────────────────────────────────────
export const UsersContent = () => {
  const [users,       setUsers]       = useState<AdminAppUser[]>([]);
  const [loading,     setLoading]     = useState(true);
  const [loadError,   setLoadError]   = useState("");
  const [search,       setSearch]       = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [statusOpen,   setStatusOpen]   = useState(false);
  const [page,         setPage]         = useState(1);
  const [pending,      setPending]      = useState<Set<string>>(new Set());
  const [notice,       setNotice]       = useState<{ ok:boolean; text:string } | null>(null);
  const statusRef = useRef<HTMLDivElement>(null);

  const load = () => {
    setLoading(true); setLoadError("");
    api.adminUsers()
      .then(({ users }) => setUsers(users))
      .catch(err => setLoadError(err instanceof ApiError ? err.message : "Couldn't load users."))
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  // Close dropdown on outside click
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (statusRef.current && !statusRef.current.contains(e.target as Node)) setStatusOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const toggleStatus = async (u: AdminAppUser) => {
    setPending(p => new Set(p).add(u.id));
    try {
      const { user } = await api.adminSetUserActive(u.id, !u.active);
      setUsers(prev => prev.map(x => x.id === user.id ? user : x));
      setNotice({ ok:true, text: `${user.name} is now ${user.active ? "active" : "suspended"}.` });
    } catch (err) {
      setNotice({ ok:false, text: err instanceof ApiError ? err.message : "Couldn't update that user." });
    } finally {
      setPending(p => { const n = new Set(p); n.delete(u.id); return n; });
    }
  };

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return users
      .filter(u => statusFilter==="all" || (statusFilter==="active") === u.active)
      .filter(u => !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || (u.phone ?? "").includes(q));
  }, [users, search, statusFilter]);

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

  const activeCount    = users.filter(u => u.active).length;
  const suspendedCount = users.filter(u => !u.active).length;

  return (
    <div>
      {/* ── Page heading ───────────────────────────────────────────── */}
      <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", marginBottom:24, flexWrap:"wrap", gap:16 }}>
        <div>
          <h1 style={{ fontFamily:"Poppins,sans-serif", fontSize:23, fontWeight:800, color:"#12244A", margin:0, lineHeight:1.2 }}>Users</h1>
          <p style={{ fontSize:13, color:"#6B7A99", margin:"5px 0 0" }}>
            {loading ? "Loading…" : `${users.length.toLocaleString()} registered customer${users.length!==1?"s":""}`}
          </p>
        </div>
        {/* KPI strip */}
        {!loading && !loadError && (
          <div style={{ display:"flex", gap:12 }}>
            {[
              { label:"Total Users",  value:users.length,  color:"#12244A", bg:"#EDF1FA" },
              { label:"Active",       value:activeCount,    color:"#15803D", bg:"#DCFCE7" },
              { label:"Suspended",    value:suspendedCount, color:"#991B1B", bg:"#FEE2E2" },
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

      {/* ── Filter card ─────────────────────────────────────────────── */}
      <div style={{ background:"white", borderRadius:16, border:"1px solid rgba(18,36,74,0.08)", padding:"16px 20px", marginBottom:16, boxShadow:"0 1px 4px rgba(18,36,74,0.05)", display:"flex", alignItems:"center", gap:12, flexWrap:"wrap" }}>
        {/* Search */}
        <div style={{ position:"relative", flex:"1 1 240px", minWidth:180 }}>
          <Search style={{ position:"absolute", left:11, top:"50%", transform:"translateY(-50%)", width:14, height:14, color:"#9BAABF", pointerEvents:"none" }}/>
          <input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search name, email, or phone…"
            style={{ width:"100%", height:38, paddingLeft:34, paddingRight:12, borderRadius:10, border:"1px solid rgba(18,36,74,0.12)", fontSize:13, color:"#12244A", outline:"none", background:"#F8FAFC", boxSizing:"border-box" }}
            onFocus={e=>(e.currentTarget.style.borderColor="#1FA65C")}
            onBlur={e=>(e.currentTarget.style.borderColor="rgba(18,36,74,0.12)")}
          />
        </div>

        {/* Status dropdown */}
        <div ref={statusRef} style={{ position:"relative", flex:"0 0 160px" }}>
          <button onClick={() => setStatusOpen(o => !o)}
            style={{ width:"100%", height:38, paddingLeft:12, paddingRight:10, borderRadius:10, border:"1px solid rgba(18,36,74,0.12)", background: statusFilter!=="all" ? STATUS_META[statusFilter].bg : "#F8FAFC", fontSize:13, fontWeight:statusFilter!=="all"?600:400, color: statusFilter!=="all" ? STATUS_META[statusFilter].text : "#9BAABF", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"space-between", gap:6 }}>
            <span>{statusFilter==="all" ? "All Statuses" : STATUS_META[statusFilter].label}</span>
            <ChevronDown style={{ width:14, height:14, flexShrink:0, transition:"transform 0.15s", transform:statusOpen?"rotate(180deg)":"none" }}/>
          </button>
          {statusOpen && (
            <div style={{ position:"absolute", top:"calc(100% + 6px)", left:0, right:0, background:"white", borderRadius:12, border:"1px solid rgba(18,36,74,0.10)", boxShadow:"0 8px 24px rgba(18,36,74,0.12)", zIndex:50, overflow:"hidden" }}>
              {STATUS_OPTS.map(s => (
                <button key={s.value} onClick={() => { setStatusFilter(s.value); setStatusOpen(false); setPage(1); }}
                  style={{ width:"100%", padding:"9px 14px", textAlign:"left", fontSize:13, fontWeight:s.value===statusFilter?700:400, color:s.value===statusFilter?"#12244A":"#6B7A99", cursor:"pointer", background:s.value===statusFilter?"#F4F7FC":"white", border:"none", transition:"background 0.1s", display:"flex", alignItems:"center", gap:8 }}
                  onMouseEnter={e=>{ if(s.value!==statusFilter) e.currentTarget.style.background="#F8FAFC"; }}
                  onMouseLeave={e=>{ if(s.value!==statusFilter) e.currentTarget.style.background="white"; }}>
                  {s.value!=="all"
                    ? <span style={{ width:7, height:7, borderRadius:"50%", background:STATUS_META[s.value].dot, flexShrink:0, display:"inline-block" }}/>
                    : <span style={{ width:7, height:7, flexShrink:0, display:"inline-block" }}/>
                  }
                  {s.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Result count */}
        {(search || statusFilter!=="all") && (
          <div style={{ display:"flex", alignItems:"center", gap:8 }}>
            <span style={{ fontSize:13, color:"#6B7A99" }}>{filtered.length} result{filtered.length!==1?"s":""}</span>
            <button onClick={() => { setSearch(""); setStatusFilter("all"); setPage(1); }}
              style={{ height:30, paddingLeft:10, paddingRight:10, borderRadius:8, border:"1px solid rgba(239,68,68,0.25)", background:"#FEF2F2", color:"#DC2626", cursor:"pointer", fontSize:12, fontWeight:600 }}>
              Clear
            </button>
          </div>
        )}
      </div>

      {/* ── Table card ──────────────────────────────────────────────── */}
      <div style={{ background:"white", borderRadius:16, border:"1px solid rgba(18,36,74,0.08)", boxShadow:"0 1px 4px rgba(18,36,74,0.05)" }}>
        <div style={{ overflowX:"auto" }}>
          <table style={{ width:"100%", borderCollapse:"collapse", minWidth:860 }}>
            <thead>
              <tr>
                {["User","Contact","Bookings","Joined","Status",""].map((h,i) => (
                  <th key={i} style={{ padding:"11px 18px", textAlign:"left", fontSize:10.5, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.07em", color:"#6B7A99", borderBottom:"1px solid rgba(18,36,74,0.06)", whiteSpace:"nowrap", background:"#F8FAFC" }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} style={{ padding:"52px 20px", textAlign:"center", color:"#9BAABF", fontSize:14 }}>
                    <RefreshCw style={{ width:20, height:20, margin:"0 auto 10px", display:"block" }} className="animate-spin"/>
                    Loading users…
                  </td>
                </tr>
              ) : loadError ? (
                <tr>
                  <td colSpan={6} style={{ padding:"52px 20px", textAlign:"center" }}>
                    <AlertTriangle style={{ width:22, height:22, color:"#DC2626", margin:"0 auto 10px", display:"block" }}/>
                    <p style={{ fontSize:13.5, fontWeight:700, color:"#12244A", margin:"0 0 4px" }}>{loadError}</p>
                    <p style={{ fontSize:12, color:"#9BAABF", margin:"0 0 14px" }}>Please check your connection and try again.</p>
                    <button onClick={load} style={{ height:36, padding:"0 18px", borderRadius:10, border:"none", background:"#12244A", color:"white", fontSize:12.5, fontWeight:700, cursor:"pointer" }}>Try again</button>
                  </td>
                </tr>
              ) : paged.length===0 ? (
                <tr>
                  <td colSpan={6} style={{ padding:"52px 20px", textAlign:"center", color:"#9BAABF", fontSize:14, fontStyle:"italic" }}>
                    No users match your search.
                  </td>
                </tr>
              ) : paged.map((u, i) => {
                const busy = pending.has(u.id);
                const status: keyof typeof STATUS_META = u.active ? "active" : "suspended";
                return (
                <tr key={u.id}
                  style={{ borderBottom:i<paged.length-1?"1px solid rgba(18,36,74,0.05)":"none", background:i%2===0?"white":"#FAFBFE", transition:"background 0.1s" }}
                  onMouseEnter={e=>(e.currentTarget.style.background="#EEF4FF")}
                  onMouseLeave={e=>(e.currentTarget.style.background=i%2===0?"white":"#FAFBFE")}>

                  {/* User */}
                  <td style={{ padding:"14px 18px" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:11 }}>
                      <div style={{ width:38, height:38, borderRadius:"50%", background:u.active?colorOf(u.id):"#CBD5E1", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0, transition:"background 0.2s" }}>
                        <span style={{ fontSize:12, fontWeight:800, color:"white", fontFamily:"Poppins,sans-serif" }}>{initialsOf(u.name)}</span>
                      </div>
                      <div>
                        <p style={{ fontSize:13.5, fontWeight:700, color:"#12244A", margin:0, whiteSpace:"nowrap" }}>{u.name}</p>
                        <p style={{ fontSize:11, color:"#9BAABF", margin:"2px 0 0", fontFamily:"'Courier New',monospace" }}>U-{u.id}</p>
                      </div>
                    </div>
                  </td>

                  {/* Contact */}
                  <td style={{ padding:"14px 18px" }}>
                    <div style={{ display:"flex", flexDirection:"column", gap:4 }}>
                      <div style={{ display:"flex", alignItems:"center", gap:5 }}>
                        <Phone style={{ width:11, height:11, color:"#9BAABF", flexShrink:0 }}/>
                        <span style={{ fontSize:12.5, fontWeight:600, color:"#12244A", fontFamily:"'Courier New',monospace", letterSpacing:"0.01em", whiteSpace:"nowrap" }}>{u.phone || "—"}</span>
                      </div>
                      <div style={{ display:"flex", alignItems:"center", gap:5 }}>
                        <Mail style={{ width:11, height:11, color:"#9BAABF", flexShrink:0 }}/>
                        <span style={{ fontSize:12, color:"#6B7A99", whiteSpace:"nowrap" }}>{u.email}</span>
                      </div>
                    </div>
                  </td>

                  {/* Total Bookings */}
                  <td style={{ padding:"14px 18px" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                      <div style={{ minWidth:32, height:28, borderRadius:8, background: u.totalBookings>=20?"#EDF1FA":u.totalBookings>=10?"#EEF2FF":"#F8FAFC", display:"flex", alignItems:"center", justifyContent:"center", padding:"0 8px" }}>
                        <span style={{ fontSize:13, fontWeight:800, color:u.totalBookings>=20?"#12244A":u.totalBookings>=10?"#4338CA":"#9BAABF", fontFamily:"Poppins,sans-serif" }}>{u.totalBookings}</span>
                      </div>
                      <span style={{ fontSize:12, color:"#9BAABF" }}>trip{u.totalBookings!==1?"s":""}</span>
                    </div>
                  </td>

                  {/* Join Date */}
                  <td style={{ padding:"14px 18px", fontSize:12.5, color:"#6B7A99", whiteSpace:"nowrap", fontWeight:500 }}>
                    {fmtDate(u.joinDate)}
                  </td>

                  {/* Status badge */}
                  <td style={{ padding:"14px 18px" }}>
                    <span style={{ display:"inline-flex", alignItems:"center", gap:5, padding:"4px 12px", borderRadius:20, fontSize:11.5, fontWeight:700, background:STATUS_META[status].bg, color:STATUS_META[status].text, whiteSpace:"nowrap" }}>
                      <span style={{ width:6, height:6, borderRadius:"50%", background:STATUS_META[status].dot, display:"inline-block", flexShrink:0 }}/>
                      {STATUS_META[status].label}
                    </span>
                  </td>

                  {/* Actions */}
                  <td style={{ padding:"14px 18px" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                      {/* View */}
                      <button title="View profile"
                        style={{ width:32, height:32, borderRadius:9, border:"1px solid rgba(18,36,74,0.10)", background:"white", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", transition:"all 0.15s" }}
                        onMouseEnter={e=>{e.currentTarget.style.background="#12244A";e.currentTarget.style.borderColor="#12244A";(e.currentTarget.querySelector("svg") as SVGElement).style.color="white";}}
                        onMouseLeave={e=>{e.currentTarget.style.background="white";e.currentTarget.style.borderColor="rgba(18,36,74,0.10)";(e.currentTarget.querySelector("svg") as SVGElement).style.color="#9BAABF";}}>
                        <Eye style={{ width:13, height:13, color:"#9BAABF" }}/>
                      </button>
                      {/* Suspend / Reinstate */}
                      <button onClick={() => toggleStatus(u)} disabled={busy}
                        title={u.active ? "Suspend user" : "Reinstate user"}
                        style={{ height:32, paddingLeft:11, paddingRight:11, borderRadius:9, border:`1px solid ${u.active?"rgba(185,28,28,0.2)":"rgba(21,128,61,0.2)"}`, background:u.active?"#FEF2F2":"#F0FDF4", cursor:busy?"wait":"pointer", fontSize:12, fontWeight:700, color:u.active?"#DC2626":"#15803D", display:"flex", alignItems:"center", gap:5, transition:"all 0.15s", whiteSpace:"nowrap", opacity:busy?0.6:1 }}
                        onMouseEnter={e=>{if(!busy)e.currentTarget.style.background=u.active?"#FEE2E2":"#DCFCE7";}}
                        onMouseLeave={e=>{e.currentTarget.style.background=u.active?"#FEF2F2":"#F0FDF4";}}>
                        {busy
                          ? <RefreshCw style={{ width:12, height:12 }} className="animate-spin"/>
                          : u.active
                            ? <><UserX    style={{ width:12, height:12 }}/> Suspend</>
                            : <><UserCheck style={{ width:12, height:12 }}/> Reinstate</>}
                      </button>
                    </div>
                  </td>
                </tr>
              );})}
            </tbody>
          </table>
        </div>

        {/* ── Pagination ──────────────────────────────────────────── */}
        {!loading && !loadError && (
          <div style={{ padding:"16px 20px", borderTop:"1px solid rgba(18,36,74,0.06)", display:"flex", alignItems:"center", justifyContent:"space-between" }}>
            <span style={{ fontSize:12.5, color:"#6B7A99" }}>
              {filtered.length===0
                ? "No results"
                : `Showing ${(currentPage-1)*PER_PAGE+1}–${Math.min(currentPage*PER_PAGE, filtered.length)} of ${filtered.length} users`}
            </span>
            <div style={{ display:"flex", gap:4, alignItems:"center" }}>
              <button disabled={currentPage===1} onClick={() => setPage(p => p-1)}
                style={{ width:32, height:32, borderRadius:8, border:"1px solid rgba(18,36,74,0.10)", background:"white", cursor:currentPage===1?"not-allowed":"pointer", display:"flex", alignItems:"center", justifyContent:"center", opacity:currentPage===1?0.4:1 }}
                onMouseEnter={e=>{ if(currentPage!==1) e.currentTarget.style.background="#F4F7FC"; }}
                onMouseLeave={e=>(e.currentTarget.style.background="white")}>
                <ChevronLeft style={{ width:14, height:14, color:"#6B7A99" }}/>
              </button>
              {pageNums().map((n, i) => (
                <button key={i} onClick={() => typeof n==="number" && setPage(n)}
                  style={{ width:32, height:32, borderRadius:8, border:n===currentPage?"none":"1px solid rgba(18,36,74,0.10)", background:n===currentPage?"#12244A":"white", cursor:n==="…"?"default":"pointer", fontSize:12.5, fontWeight:600, color:n===currentPage?"white":n==="…"?"#9BAABF":"#12244A", transition:"all 0.1s" }}
                  onMouseEnter={e=>{ if(n!==currentPage&&n!=="…") e.currentTarget.style.background="#F4F7FC"; }}
                  onMouseLeave={e=>{ if(n!==currentPage&&n!=="…") e.currentTarget.style.background="white"; }}>
                  {n}
                </button>
              ))}
              <button disabled={currentPage===totalPages} onClick={() => setPage(p => p+1)}
                style={{ width:32, height:32, borderRadius:8, border:"1px solid rgba(18,36,74,0.10)", background:"white", cursor:currentPage===totalPages?"not-allowed":"pointer", display:"flex", alignItems:"center", justifyContent:"center", opacity:currentPage===totalPages?0.4:1 }}
                onMouseEnter={e=>{ if(currentPage!==totalPages) e.currentTarget.style.background="#F4F7FC"; }}
                onMouseLeave={e=>(e.currentTarget.style.background="white")}>
                <ChevronRight style={{ width:14, height:14, color:"#6B7A99" }}/>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
