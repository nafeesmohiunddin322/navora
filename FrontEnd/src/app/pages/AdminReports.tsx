import React, { useState, useEffect } from "react";
import { Download, TrendingUp, TrendingDown, Plane, Anchor, ArrowRight, RefreshCw, AlertTriangle } from "lucide-react";
import { api, ApiError, type AdminReport, type ModeTally } from "@/app/api";
import { downloadReportPdf } from "@/app/report-pdf";

// ─── Types & constants ────────────────────────────────────────────────────────
type TMode  = keyof ModeTally;
type Period = AdminReport["period"];

const MODE_LABEL: Record<TMode, string> = { bus:"Bus",   train:"Train",  air:"Flight", launch:"Launch" };
const MODE_COLOR: Record<TMode, string> = { bus:"#12244A", train:"#6366F1", air:"#0EA5E9", launch:"#14B8A6" };
const MODE_BG:   Record<TMode, string>  = { bus:"#EDF1FA", train:"#EEF2FF", air:"#E0F2FE", launch:"#CCFBF1" };
const MODES: TMode[] = ["bus","train","air","launch"];

const PERIOD_LABEL: Record<Period, string> = {
  "7d":"Last 7 Days", "30d":"Last 30 Days", "90d":"Last 90 Days", "year":"This Year",
};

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

// ─── Donut chart (pure SVG) ───────────────────────────────────────────────────
function pxy(cx:number, cy:number, r:number, deg:number) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)] as [number, number];
}
function arc(cx:number, cy:number, OR:number, IR:number, a1:number, a2:number) {
  const [ox1,oy1] = pxy(cx,cy,OR,a1); const [ox2,oy2] = pxy(cx,cy,OR,a2);
  const [ix2,iy2] = pxy(cx,cy,IR,a2); const [ix1,iy1] = pxy(cx,cy,IR,a1);
  const lg = a2-a1>180 ? 1 : 0;
  const f = (n:number) => n.toFixed(2);
  return `M${f(ox1)} ${f(oy1)} A${OR} ${OR} 0 ${lg} 1 ${f(ox2)} ${f(oy2)} L${f(ix2)} ${f(iy2)} A${IR} ${IR} 0 ${lg} 0 ${f(ix1)} ${f(iy1)} Z`;
}

const DonutChart = ({ data }: { data: { mode:TMode; value:number }[] }) => {
  const total = data.reduce((s,d) => s+d.value, 0) || 1;
  const CX=110, CY=110, OR=88, IR=56;
  let cursor = 0;
  const slices = data.map(d => {
    const start = cursor;
    const span  = (d.value/total)*358; // 358 leaves 2° gap
    cursor += span + (360-358)/data.length;
    return { ...d, start, end:cursor-(360-358)/data.length };
  });

  return (
    <svg width="220" height="220" viewBox="0 0 220 220" style={{ display:"block" }}>
      {slices.map(s => (
        <path key={s.mode} d={arc(CX,CY,OR,IR,s.start,s.end)}
          fill={MODE_COLOR[s.mode]} stroke="white" strokeWidth={2.5}/>
      ))}
      {/* Center */}
      <text x={CX} y={CY-10} textAnchor="middle" fontSize={11}  fill="#6B7A99" fontFamily="Inter,sans-serif" fontWeight={600}>Bookings</text>
      <text x={CX} y={CY+12} textAnchor="middle" fontSize={20}  fill="#12244A" fontFamily="Poppins,sans-serif" fontWeight={800}>{(total/1000).toFixed(1)}K</text>
      <text x={CX} y={CY+27} textAnchor="middle" fontSize={10}  fill="#9BAABF" fontFamily="Inter,sans-serif">total</text>
    </svg>
  );
};

// ─── Horizontal bar chart (Revenue by mode) ───────────────────────────────────
const RevBarChart = ({ data, fmtRev }: { data:ModeTally; fmtRev:(v:number)=>string }) => {
  const maxVal = Math.max(...MODES.map(m=>data[m]), 1);
  const total  = MODES.reduce((s,m)=>s+data[m],0) || 1;
  const VW=440, BH=34, GAP=14, LW=68, RW=84;
  const CW = VW-LW-RW;
  const VH = MODES.length*(BH+GAP)+GAP;

  return (
    <svg width="100%" height={VH} viewBox={`0 0 ${VW} ${VH}`} style={{ display:"block", overflow:"visible" }}>
      {MODES.map((m,i) => {
        const y   = GAP + i*(BH+GAP);
        const bW  = Math.max((data[m]/maxVal)*CW, 4);
        const pct = ((data[m]/total)*100).toFixed(1);
        return (
          <g key={m}>
            <text x={LW-8} y={y+BH/2+5} textAnchor="end" fontSize={12.5} fontWeight={600} fill="#12244A" fontFamily="Inter,sans-serif">{MODE_LABEL[m]}</text>
            {/* Track */}
            <rect x={LW} y={y} width={CW} height={BH} rx={9} fill="#F4F7FC"/>
            {/* Fill */}
            <rect x={LW} y={y} width={bW} height={BH} rx={9} fill={MODE_COLOR[m]}/>
            {/* Pct inside */}
            {bW>40 && (
              <text x={LW+10} y={y+BH/2+4.5} fontSize={11} fontWeight={700} fill="white" fontFamily="Inter,sans-serif" opacity={0.92}>{pct}%</text>
            )}
            {/* Value right */}
            <text x={LW+CW+8} y={y+BH/2+5} fontSize={12} fontWeight={700} fill="#12244A" fontFamily="Poppins,sans-serif">{fmtRev(data[m])}</text>
          </g>
        );
      })}
    </svg>
  );
};

// ─── Bookings over time — multi-mode area + line ──────────────────────────────
const TrendLine = ({ data, period }: { data:AdminReport["daily"]; period:Period }) => {
  const VW=760, VH=210, PL=44, PR=12, PT=10, PB=26;
  const cW=VW-PL-PR, cH=VH-PT-PB;
  const allVals = data.flatMap(d => MODES.map(m=>d[m]));
  const maxV = Math.ceil(Math.max(...allVals, 0)/100)*100 || 1;
  const xp = (i:number) => PL + (data.length>1?(i/(data.length-1))*cW:cW/2);
  const yp = (v:number) => PT + cH - (v/maxV)*cH;
  const linePath = (k:TMode) =>
    data.map((d,i) => `${i===0?"M":"L"}${xp(i).toFixed(1)},${yp(d[k]).toFixed(1)}`).join(" ");
  const areaPath = (k:TMode) => {
    const n=data.length-1;
    return `${linePath(k)} L${xp(n).toFixed(1)},${yp(0).toFixed(1)} L${xp(0).toFixed(1)},${yp(0).toFixed(1)} Z`;
  };
  const yTicks = [0,.25,.5,.75,1].map(f => ({ v:Math.round(maxV*f), y:yp(maxV*f) }));
  const xStep  = period==="90d"||period==="year"?Math.ceil(data.length/12):period==="30d"?5:1;
  const modes:TMode[] = ["launch","air","train","bus"];

  return (
    <svg width="100%" height={VH} viewBox={`0 0 ${VW} ${VH}`} style={{ display:"block" }}>
      {yTicks.map((t,i) => (
        <g key={i}>
          <line x1={PL} y1={t.y} x2={VW-PR} y2={t.y} stroke="rgba(18,36,74,0.06)" strokeDasharray="4 3"/>
          <text x={PL-6} y={t.y+4} textAnchor="end" fontSize={11} fill="#9BAABF" fontFamily="Inter,sans-serif">{t.v}</text>
        </g>
      ))}
      {data.map((d,i) => i%xStep===0 && (
        <text key={i} x={xp(i)} y={VH-4} textAnchor="middle" fontSize={10} fill="#9BAABF" fontFamily="Inter,sans-serif">{d.d}</text>
      ))}
      {modes.map(m => <path key={`a${m}`} d={areaPath(m)} fill={MODE_COLOR[m]} fillOpacity={0.07}/>)}
      {modes.map(m => <path key={`l${m}`} d={linePath(m)} fill="none" stroke={MODE_COLOR[m]} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"/>)}
    </svg>
  );
};

// ─── ReportsContent ───────────────────────────────────────────────────────────
export const ReportsContent = () => {
  const [period, setPeriod] = useState<Period>("30d");
  const [report, setReport] = useState<AdminReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const load = () => {
    setLoading(true); setLoadError("");
    api.adminReports(period)
      .then(setReport)
      .catch(err => setLoadError(err instanceof ApiError ? err.message : "Couldn't load reports."))
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, [period]);

  const fmtRev = (v:number) =>
    v>=10000000 ? `৳${(v/10000000).toFixed(1)}Cr`
    : v>=100000 ? `৳${(v/100000).toFixed(1)}L`
    : v>=1000   ? `৳${(v/1000).toFixed(0)}K`
    : `৳${v}`;

  const growthText = (pct: number | null) =>
    pct===null ? "No prior-period data" : `${pct>=0?"+":""}${pct.toFixed(1)}% vs prior period`;

  const today = new Date().toLocaleDateString("en-GB", { weekday:"long", day:"numeric", month:"long", year:"numeric" });

  return (
    <div>
      {/* ── Page heading + period selector ──────────────────────────── */}
      <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", marginBottom:24, gap:16, flexWrap:"wrap" }}>
        <div>
          <h1 style={{ fontFamily:"Poppins,sans-serif", fontSize:23, fontWeight:800, color:"#12244A", margin:0, lineHeight:1.2 }}>Reports & Analytics</h1>
          <p style={{ fontSize:13, color:"#6B7A99", margin:"5px 0 0" }}>Navora platform · {today}</p>
        </div>
        <div style={{ display:"flex", alignItems:"center", gap:10 }}>
          {/* Period switcher */}
          <div style={{ display:"flex", gap:3, background:"#F4F7FC", borderRadius:11, padding:4 }}>
            {(["7d","30d","90d","year"] as Period[]).map(p => (
              <button key={p} onClick={() => setPeriod(p)}
                style={{ padding:"6px 14px", borderRadius:8, fontSize:12.5, fontWeight:600, cursor:"pointer", border:"none", background:period===p?"white":"transparent", color:period===p?"#12244A":"#6B7A99", boxShadow:period===p?"0 1px 4px rgba(18,36,74,0.10)":"none", transition:"all 0.15s ease", whiteSpace:"nowrap" }}>
                {PERIOD_LABEL[p]}
              </button>
            ))}
          </div>
          {/* Exports the report exactly as loaded — nothing to export while it
              is still loading or if it failed to load. */}
          <button type="button" disabled={loading || !report}
            onClick={()=>{ if (report) downloadReportPdf(report); }}
            style={{ height:38, paddingLeft:14, paddingRight:14, borderRadius:10, border:"1px solid rgba(18,36,74,0.12)", background:"white", fontSize:13, fontWeight:600, color:"#12244A", cursor:(loading||!report)?"not-allowed":"pointer", opacity:(loading||!report)?0.5:1, display:"flex", alignItems:"center", gap:6, transition:"background 0.14s" }}
            onMouseEnter={e=>{ if (!e.currentTarget.disabled) e.currentTarget.style.background="#F4F7FC"; }}
            onMouseLeave={e=>(e.currentTarget.style.background="white")}>
            <Download style={{ width:14, height:14 }}/> Export PDF
          </button>
        </div>
      </div>

      {loading ? (
        <div style={{ background:"white", borderRadius:16, border:"1px solid rgba(18,36,74,0.08)", padding:"80px 20px", textAlign:"center", color:"#9BAABF" }}>
          <RefreshCw style={{ width:22, height:22, margin:"0 auto 12px", display:"block" }} className="animate-spin"/>Loading report…
        </div>
      ) : loadError || !report ? (
        <div style={{ background:"white", borderRadius:16, border:"1px solid rgba(18,36,74,0.08)", padding:"60px 20px", textAlign:"center" }}>
          <AlertTriangle style={{ width:24, height:24, color:"#DC2626", margin:"0 auto 12px", display:"block" }}/>
          <p style={{ fontSize:14, fontWeight:700, color:"#12244A", margin:"0 0 12px" }}>{loadError || "Couldn't load reports."}</p>
          <button onClick={load} style={{ height:38, padding:"0 18px", borderRadius:10, border:"none", background:"#12244A", color:"white", fontSize:13, fontWeight:700, cursor:"pointer" }}>Try again</button>
        </div>
      ) : (() => {
        const donutSlices = MODES.map(m => ({ mode:m, value: report.bookingsByMode[m] }));
        const donutTotal = donutSlices.reduce((s,d)=>s+d.value,0) || 1;

        const KPI = [
          { label:"Total Revenue",     value:fmtRev(report.totalRevenue),               pct:report.revenueGrowthPct },
          { label:"Total Bookings",    value:report.totalBookings.toLocaleString(),      pct:report.bookingsGrowthPct },
          { label:"Avg Booking Value", value:`৳${report.avgBookingValue.toLocaleString()}`, pct:report.avgValueGrowthPct },
          { label:"Leading Mode",      value:MODE_LABEL[report.leadingMode.mode],         pct:null, sub:`${report.leadingMode.pct}% of all bookings` },
        ];

        return (
          <>
            {/* ── KPI row ─────────────────────────────────────────────────── */}
            <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:14, marginBottom:20 }}>
              {KPI.map(k => {
                const up = (k.pct ?? 0) >= 0;
                return (
                  <div key={k.label} style={{ background:"white", borderRadius:16, border:"1px solid rgba(18,36,74,0.08)", padding:"18px 20px", boxShadow:"0 1px 4px rgba(18,36,74,0.05)", transition:"transform 0.15s ease, box-shadow 0.15s ease" }}
                    onMouseEnter={e=>{e.currentTarget.style.transform="translateY(-2px)";e.currentTarget.style.boxShadow="0 8px 24px rgba(18,36,74,0.10)";}}
                    onMouseLeave={e=>{e.currentTarget.style.transform="";e.currentTarget.style.boxShadow="";}}>
                    <p style={{ fontSize:10.5, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.07em", color:"#6B7A99", margin:"0 0 8px" }}>{k.label}</p>
                    <p style={{ fontFamily:"Poppins,sans-serif", fontSize:22, fontWeight:800, color:"#12244A", margin:"0 0 8px", lineHeight:1 }}>{k.value}</p>
                    <div style={{ display:"flex", alignItems:"center", gap:5 }}>
                      {k.sub ? (
                        <span style={{ fontSize:12, color:"#6B7A99", fontWeight:600 }}>{k.sub}</span>
                      ) : (
                        <>
                          {k.pct===null ? null : up
                            ? <TrendingUp style={{ width:13, height:13, color:"#15803D" }}/>
                            : <TrendingDown style={{ width:13, height:13, color:"#B91C1C" }}/>}
                          <span style={{ fontSize:12, color:k.pct===null?"#9BAABF":up?"#15803D":"#B91C1C", fontWeight:600 }}>{growthText(k.pct)}</span>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* ── Row 2: Trend chart + Donut ────────────────────────────── */}
            <div style={{ display:"grid", gridTemplateColumns:"1fr 290px", gap:16, marginBottom:16 }}>
              {/* Bookings over time */}
              <div style={{ background:"white", borderRadius:16, border:"1px solid rgba(18,36,74,0.08)", padding:"22px 22px 14px", boxShadow:"0 1px 4px rgba(18,36,74,0.05)" }}>
                <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:16, flexWrap:"wrap", gap:10 }}>
                  <div>
                    <h2 style={{ fontFamily:"Poppins,sans-serif", fontSize:15, fontWeight:700, color:"#12244A", margin:0 }}>Bookings Over Time</h2>
                    <p style={{ fontSize:12, color:"#6B7A99", margin:"3px 0 0" }}>Daily volume by transport mode · {PERIOD_LABEL[period].toLowerCase()}</p>
                  </div>
                  <div style={{ display:"flex", gap:12 }}>
                    {MODES.map(m => (
                      <div key={m} style={{ display:"flex", alignItems:"center", gap:5 }}>
                        <div style={{ width:10, height:10, borderRadius:3, background:MODE_COLOR[m] }}/>
                        <span style={{ fontSize:11.5, color:"#6B7A99", fontWeight:500 }}>{MODE_LABEL[m]}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <TrendLine data={report.daily} period={period}/>
              </div>

              {/* Mode split donut */}
              <div style={{ background:"white", borderRadius:16, border:"1px solid rgba(18,36,74,0.08)", padding:"22px 20px", boxShadow:"0 1px 4px rgba(18,36,74,0.05)", display:"flex", flexDirection:"column", alignItems:"center" }}>
                <div style={{ alignSelf:"flex-start", marginBottom:10 }}>
                  <h2 style={{ fontFamily:"Poppins,sans-serif", fontSize:15, fontWeight:700, color:"#12244A", margin:0 }}>Mode Split</h2>
                  <p style={{ fontSize:12, color:"#6B7A99", margin:"3px 0 0" }}>Share of bookings</p>
                </div>
                <DonutChart data={donutSlices}/>
                {/* Legend */}
                <div style={{ width:"100%", display:"flex", flexDirection:"column", gap:9, marginTop:6 }}>
                  {donutSlices.map(s => {
                    const pct = ((s.value/donutTotal)*100).toFixed(1);
                    return (
                      <div key={s.mode} style={{ display:"flex", alignItems:"center", justifyContent:"space-between" }}>
                        <div style={{ display:"flex", alignItems:"center", gap:7 }}>
                          <div style={{ width:10, height:10, borderRadius:3, background:MODE_COLOR[s.mode], flexShrink:0 }}/>
                          <span style={{ fontSize:13, fontWeight:500, color:"#12244A" }}>{MODE_LABEL[s.mode]}</span>
                        </div>
                        <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                          <span style={{ fontSize:13, fontWeight:700, color:"#12244A" }}>{s.value.toLocaleString()}</span>
                          <span style={{ fontSize:11, color:"#9BAABF", fontWeight:600, minWidth:34, textAlign:"right" }}>{pct}%</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* ── Row 3: Revenue bars + Top Routes ─────────────────────── */}
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:16 }}>
              {/* Revenue by mode bar chart */}
              <div style={{ background:"white", borderRadius:16, border:"1px solid rgba(18,36,74,0.08)", padding:"22px 22px 18px", boxShadow:"0 1px 4px rgba(18,36,74,0.05)" }}>
                <div style={{ marginBottom:20 }}>
                  <h2 style={{ fontFamily:"Poppins,sans-serif", fontSize:15, fontWeight:700, color:"#12244A", margin:0 }}>Revenue by Mode</h2>
                  <p style={{ fontSize:12, color:"#6B7A99", margin:"3px 0 0" }}>Total {fmtRev(report.totalRevenue)} · {PERIOD_LABEL[period].toLowerCase()}</p>
                </div>
                <RevBarChart data={report.revenueByMode} fmtRev={fmtRev}/>
                {/* Colored summary tiles */}
                <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:8, marginTop:18 }}>
                  {MODES.map(m => (
                    <div key={m} style={{ background:MODE_BG[m], borderRadius:10, padding:"10px 8px 8px", textAlign:"center" }}>
                      <p style={{ fontFamily:"Poppins,sans-serif", fontSize:13, fontWeight:800, color:MODE_COLOR[m], margin:0 }}>{fmtRev(report.revenueByMode[m])}</p>
                      <p style={{ fontSize:10.5, fontWeight:600, color:MODE_COLOR[m], margin:"3px 0 0", opacity:0.75 }}>{MODE_LABEL[m]}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Top Routes leaderboard */}
              <div style={{ background:"white", borderRadius:16, border:"1px solid rgba(18,36,74,0.08)", boxShadow:"0 1px 4px rgba(18,36,74,0.05)" }}>
                <div style={{ padding:"22px 20px 14px" }}>
                  <h2 style={{ fontFamily:"Poppins,sans-serif", fontSize:15, fontWeight:700, color:"#12244A", margin:0 }}>Top Routes</h2>
                  <p style={{ fontSize:12, color:"#6B7A99", margin:"3px 0 0" }}>By bookings · {PERIOD_LABEL[period].toLowerCase()}</p>
                </div>
                <div style={{ overflowX:"auto" }}>
                  <table style={{ width:"100%", borderCollapse:"collapse" }}>
                    <thead>
                      <tr>
                        {["#","Route","Mode","Bkgs","Revenue","±"].map((h,i) => (
                          <th key={i} style={{ padding:"8px 14px", textAlign:i>=3?"right":"left", fontSize:10, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.07em", color:"#6B7A99", borderBottom:"1px solid rgba(18,36,74,0.06)", background:"#F8FAFC", whiteSpace:"nowrap" }}>
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {report.topRoutes.length===0 ? (
                        <tr><td colSpan={6} style={{ padding:"40px 20px", textAlign:"center", color:"#9BAABF", fontSize:13, fontStyle:"italic" }}>No bookings in this period.</td></tr>
                      ) : report.topRoutes.map((r,i) => (
                        <tr key={i}
                          style={{ borderBottom:i<report.topRoutes.length-1?"1px solid rgba(18,36,74,0.04)":"none", background:i%2===0?"white":"#FAFBFE", transition:"background 0.1s" }}
                          onMouseEnter={e=>(e.currentTarget.style.background="#EEF4FF")}
                          onMouseLeave={e=>(e.currentTarget.style.background=i%2===0?"white":"#FAFBFE")}>
                          {/* Rank badge */}
                          <td style={{ padding:"11px 14px" }}>
                            <div style={{ width:24, height:24, borderRadius:7, background:i<3?"linear-gradient(135deg,#12244A,#1FA65C)":"#F4F7FC", display:"flex", alignItems:"center", justifyContent:"center" }}>
                              <span style={{ fontFamily:"Poppins,sans-serif", fontSize:11, fontWeight:800, color:i<3?"white":"#6B7A99" }}>{i+1}</span>
                            </div>
                          </td>
                          {/* Route */}
                          <td style={{ padding:"11px 6px 11px 0" }}>
                            <div style={{ display:"flex", alignItems:"center", gap:4, whiteSpace:"nowrap" }}>
                              <span style={{ fontSize:12.5, fontWeight:700, color:"#12244A" }}>{r.from}</span>
                              <ArrowRight style={{ width:11, height:11, color:"#9BAABF", flexShrink:0 }}/>
                              <span style={{ fontSize:12.5, fontWeight:700, color:"#12244A" }}>{r.to}</span>
                            </div>
                          </td>
                          {/* Mode badge */}
                          <td style={{ padding:"11px 8px" }}>
                            <span style={{ display:"inline-flex", alignItems:"center", gap:4, padding:"3px 8px", borderRadius:20, fontSize:10.5, fontWeight:700, background:MODE_BG[r.mode], color:MODE_COLOR[r.mode], whiteSpace:"nowrap" }}>
                              {r.mode==="bus"    && <BusSmall/>}
                              {r.mode==="train"  && <TrainSmall/>}
                              {r.mode==="air"    && <Plane  style={{ width:9, height:9 }}/>}
                              {r.mode==="launch" && <Anchor style={{ width:9, height:9 }}/>}
                              {MODE_LABEL[r.mode]}
                            </span>
                          </td>
                          {/* Bookings */}
                          <td style={{ padding:"11px 14px", textAlign:"right", fontSize:13, fontWeight:700, color:"#12244A", whiteSpace:"nowrap" }}>
                            {r.bookings.toLocaleString()}
                          </td>
                          {/* Revenue */}
                          <td style={{ padding:"11px 14px", textAlign:"right", fontSize:12.5, fontWeight:700, color:"#12244A", whiteSpace:"nowrap" }}>
                            {fmtRev(r.revenue)}
                          </td>
                          {/* Growth */}
                          <td style={{ padding:"11px 14px", textAlign:"right" }}>
                            {r.growthPct===null ? (
                              <span style={{ fontSize:11.5, fontWeight:700, color:"#9BAABF" }}>New</span>
                            ) : (
                              <div style={{ display:"flex", alignItems:"center", justifyContent:"flex-end", gap:3, whiteSpace:"nowrap" }}>
                                {r.growthPct>=0
                                  ? <TrendingUp   style={{ width:12, height:12, color:"#15803D" }}/>
                                  : <TrendingDown style={{ width:12, height:12, color:"#B91C1C" }}/>}
                                <span style={{ fontSize:12, fontWeight:700, color:r.growthPct>=0?"#15803D":"#B91C1C" }}>
                                  {r.growthPct>=0?"+":""}{r.growthPct.toFixed(1)}%
                                </span>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </>
        );
      })()}
    </div>
  );
};
