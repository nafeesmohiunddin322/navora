import React, { useState, useCallback } from "react";
import { api, ApiError, setAdminToken, type AdminUser } from "@/app/api";
import {
  Lock, Eye, EyeOff, RefreshCw, ShieldCheck, AlertCircle,
  Mail, ArrowLeft, Check,
} from "lucide-react";
import { NavoraMark } from "@/app/app-icons";
import navoraLogo from "@/imports/ChatGPT_Image_Jul_24__2026__12_05_16_AM-4.png";

/* ── Skyline — same SVG as AuthPage ──────────────────────────────────────── */
const SkylineBg = () => (
  <svg viewBox="0 0 320 200" fill="white" xmlns="http://www.w3.org/2000/svg"
    className="absolute bottom-0 right-0 w-[380px] pointer-events-none select-none"
    style={{ opacity: 0.12 }}>
    <ellipse cx="220" cy="120" rx="28" ry="22"/>
    <rect x="211" y="120" width="18" height="50"/>
    <rect x="240" y="100" width="6" height="70"/>
    <rect x="237" y="97" width="12" height="5" rx="2"/>
    <ellipse cx="243" cy="97" rx="6" ry="5"/>
    <rect x="260" y="130" width="18" height="40"/>
    <rect x="280" y="118" width="14" height="52"/>
    <rect x="296" y="125" width="24" height="45"/>
    <rect x="170" y="138" width="16" height="32"/>
    <rect x="148" y="145" width="20" height="25"/>
    <path d="M0 170 Q30 130 60 170 Q90 130 120 170 Q150 130 180 170" fill="none" stroke="white" strokeWidth="5"/>
    <rect x="0" y="168" width="180" height="6"/>
    <rect x="57" y="168" width="6" height="32"/>
    <rect x="117" y="168" width="6" height="32"/>
    <path d="M0 185 Q40 180 80 185 Q120 180 160 185 Q200 180 240 185 Q280 180 320 185" fill="none" stroke="white" strokeWidth="2"/>
  </svg>
);

/* ── Route dashed divider ─────────────────────────────────────────────────── */
const RouteLine = () => (
  <svg viewBox="0 0 2 160" fill="none" xmlns="http://www.w3.org/2000/svg"
    className="w-0.5 mx-auto" style={{ height: 80, opacity: 0.25 }}>
    <line x1="1" y1="0" x2="1" y2="160" stroke="white" strokeWidth="1.5" strokeDasharray="4 4"/>
    <circle cx="1" cy="158" r="3" fill="#27C96F"/>
  </svg>
);

/* ── Trust row ────────────────────────────────────────────────────────────── */
const TrustItem = ({ icon, text }: { icon: React.ReactNode; text: string }) => (
  <div className="flex items-center gap-3">
    <div className="w-8 h-8 rounded-lg shrink-0 flex items-center justify-center"
      style={{ background: "rgba(39,201,111,0.15)", border: "1px solid rgba(39,201,111,0.22)" }}>
      <span className="text-[#27C96F]">{icon}</span>
    </div>
    <span className="text-sm text-white/70 leading-snug">{text}</span>
  </div>
);

/* ── Icon-prefixed floating-label input ───────────────────────────────────── */
const FloatField = ({
  label, type = "text", value, onChange, icon, right, error, id,
}: {
  label: string; type?: string; value: string; onChange: (v: string) => void;
  icon?: React.ReactNode; right?: React.ReactNode; error?: string; id: string;
}) => {
  const [focused, setFocused] = useState(false);
  const lifted = focused || value.length > 0;
  return (
    <div>
      <div className="relative flex items-center rounded-xl bg-card border transition-all duration-150"
        style={{
          borderColor: error ? "#ef4444" : focused ? "#1FA65C" : "#e5e7eb",
          boxShadow: error
            ? "0 0 0 3px rgba(239,68,68,0.12)"
            : focused ? "0 0 0 3px rgba(31,166,92,0.14)" : "none",
        }}>
        {icon && (
          <span className="pl-4 shrink-0 transition-colors duration-150"
            style={{ color: focused ? "#1FA65C" : "#9ca3af" }}>
            {icon}
          </span>
        )}
        <div className="flex-1 relative h-[52px]">
          <label htmlFor={id}
            className="absolute left-4 pointer-events-none font-medium transition-all duration-150 select-none"
            style={{
              top: lifted ? "6px" : "50%",
              transform: lifted ? "none" : "translateY(-50%)",
              fontSize: lifted ? "10px" : "14px",
              color: lifted ? (error ? "#ef4444" : "#1FA65C") : "#9ca3af",
              fontWeight: lifted ? 700 : 400,
              letterSpacing: lifted ? "0.04em" : "0",
            }}>
            {label}
          </label>
          <input
            id={id} type={type} value={value}
            onChange={e => onChange(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            className="absolute inset-0 bg-transparent outline-none text-sm text-foreground w-full px-4"
            style={{ paddingTop: lifted ? "22px" : "0", paddingBottom: lifted ? "6px" : "0" }}
          />
        </div>
        {right && <span className="pr-4 shrink-0">{right}</span>}
      </div>
      {error && (
        <div className="flex items-center gap-1.5 mt-1.5">
          <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0"/>
          <p className="text-xs text-rose-500">{error}</p>
        </div>
      )}
    </div>
  );
};

/* ── Admin Login Page ─────────────────────────────────────────────────────── */
export const AdminLoginPage = ({
  onBack,
  onLogin,
}: {
  onBack: () => void;
  onLogin: (admin: AdminUser) => void;
}) => {
  const [email,   setEmail]   = useState("");
  const [pw,      setPw]      = useState("");
  const [showPw,  setShowPw]  = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors,  setErrors]  = useState<Record<string,string>>({});
  const [shaking, setShaking] = useState(false);
  const [formError, setFormError] = useState("");

  const validate = useCallback((): boolean => {
    const e: Record<string,string> = {};
    if (!email.trim()) e.email = "Admin email is required";
    if (!pw)           e.pw    = "Password is required";
    setErrors(e);
    if (Object.keys(e).length > 0) {
      setShaking(true);
      setTimeout(() => setShaking(false), 500);
      return false;
    }
    return true;
  }, [email, pw]);

  // Credentials are checked by the server. They used to be compared right
  // here, which shipped the admin password to every visitor's browser.
  const submit = async () => {
    setFormError("");
    if (!validate()) return;
    setLoading(true);
    try {
      const { token, admin } = await api.adminLogin({ email: email.trim(), password: pw });
      setAdminToken(token);
      onLogin(admin);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length) setErrors(err.fields);
      else setFormError(err instanceof ApiError ? err.message : "Couldn't sign in. Please try again.");
      setShaking(true);
      setTimeout(() => setShaking(false), 500);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !loading) submit();
  };

  return (
    <>
      <style>{`
        @keyframes admin-fade-in { from { opacity:0; transform:translateY(10px); } to { opacity:1; transform:translateY(0); } }
        @keyframes admin-card-in { from { opacity:0; transform:scale(0.93); } to { opacity:1; transform:scale(1); } }
        @keyframes admin-shake { 0%,100%{transform:translateX(0)} 20%{transform:translateX(-6px)} 40%{transform:translateX(6px)} 60%{transform:translateX(-4px)} 80%{transform:translateX(4px)} }
        @keyframes logo-float { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-6px)} }
        @keyframes logo-ring  { 0%,100%{opacity:0.35;transform:scale(1)} 50%{opacity:0.7;transform:scale(1.08)} }
        @keyframes pulse-lock { 0%,100%{opacity:0.45} 50%{opacity:1} }
        .adm-enter   { animation: admin-fade-in 0.30s ease both; }
        .adm-enter-1 { animation: admin-fade-in 0.30s 0.04s ease both; }
        .adm-enter-2 { animation: admin-fade-in 0.30s 0.10s ease both; }
        .adm-enter-3 { animation: admin-fade-in 0.30s 0.18s ease both; }
        .adm-enter-4 { animation: admin-fade-in 0.30s 0.24s ease both; }
        .adm-shake   { animation: admin-shake 0.45s ease; }
      `}</style>

      <div className="min-h-screen flex flex-col lg:flex-row bg-background">

        {/* ── LEFT PANEL ─────────────────────────────────────────────────── */}
        <div className="hidden lg:flex flex-col w-[42%] p-12 relative overflow-hidden"
          style={{ background:"linear-gradient(145deg,#12244A 0%,#0E3D26 100%)" }}>
          <SkylineBg/>

          {/* Logo */}
          <div className="relative z-10" style={{ animation:"admin-fade-in 0.5s ease both" }}>
            <div className="flex items-center gap-3 mb-5">
              <div className="relative shrink-0" style={{ animation:"logo-float 4s ease-in-out infinite" }}>
                {/* Use the PNG logo, clipped to a rounded square */}
                <div style={{ width:44, height:44, borderRadius:11, overflow:"hidden", background:"#0D1C3C", flexShrink:0 }}>
                  <img src={navoraLogo} alt="Navora" style={{ width:"100%", height:"100%", objectFit:"cover", display:"block" }}/>
                </div>
                <div className="absolute -inset-2 rounded-2xl pointer-events-none"
                  style={{ background:"radial-gradient(circle,rgba(39,201,111,0.28) 0%,transparent 70%)", animation:"logo-ring 4s ease-in-out infinite" }}/>
              </div>
              <div style={{ fontFamily:"'Poppins',sans-serif" }}>
                <div className="text-2xl font-black leading-none tracking-tight">
                  <span style={{ color:"#fff" }}>N</span>
                  <span style={{ color:"#27C96F" }}>a</span>
                  <span style={{ color:"#fff" }}>vor</span>
                  <span style={{ color:"#27C96F" }}>a</span>
                </div>
                <p className="text-[10px] text-white/35 mt-1 font-semibold uppercase tracking-[0.18em]">
                  Admin Portal
                </p>
              </div>
            </div>
          </div>

          <RouteLine/>

          <div className="flex-1 flex flex-col justify-center relative z-10">
            {/* Admin-specific headline */}
            <h1 className="text-[2rem] font-black text-white leading-tight"
              style={{ fontFamily:"'Poppins',sans-serif" }}>
              Manage every journey,<br/>every mode.
            </h1>
            <p className="text-white/55 text-sm mt-3 leading-relaxed max-w-xs">
              One platform to oversee bookings, operators, routes, revenue, and passengers across Bangladesh.
            </p>

            {/* Admin capability pills */}
            <div className="mt-8 flex flex-wrap gap-2">
              {["Bookings","Routes","Operators","Users","Payments","Reports"].map((cap, i) => (
                <span key={cap}
                  className="text-xs font-bold px-3 py-1.5 rounded-full"
                  style={{
                    background:"rgba(255,255,255,0.08)",
                    border:"1px solid rgba(255,255,255,0.13)",
                    color:"rgba(255,255,255,0.75)",
                    animation:`admin-card-in 0.4s ${80 + i * 50}ms ease both`,
                  }}>
                  {cap}
                </span>
              ))}
            </div>

            {/* Trust items — same badges as customer login */}
            <div className="mt-10 space-y-4">
              <TrustItem icon={<ShieldCheck className="w-4 h-4"/>} text="256-bit SSL — all admin sessions encrypted"/>
              <TrustItem icon={<Lock        className="w-4 h-4"/>} text="Role-based access control enforced"/>
              <TrustItem icon={<Check       className="w-4 h-4"/>} text="Bangladesh Bank–compliant audit logging"/>
            </div>
          </div>

          {/* Restricted access badge */}
          <div className="relative z-10 mt-10 flex items-center gap-3 rounded-2xl px-5 py-3"
            style={{ background:"rgba(239,68,68,0.10)", border:"1px solid rgba(239,68,68,0.22)" }}>
            <span style={{ animation:"pulse-lock 2.4s ease-in-out infinite" }}>
              <Lock className="w-4 h-4 text-red-400"/>
            </span>
            <p className="text-xs text-red-300 font-semibold leading-snug">
              Restricted access — authorized personnel only.<br/>
              Unauthorized access is a criminal offence.
            </p>
          </div>
        </div>

        {/* ── RIGHT PANEL ────────────────────────────────────────────────── */}
        <div className="flex-1 flex flex-col">

          {/* Mobile banner */}
          <div className="lg:hidden px-4 pt-5 pb-4 flex items-center justify-between"
            style={{ background:"linear-gradient(135deg,#12244A,#0E3D26)" }}>
            <div className="flex items-center gap-2">
              <div style={{ width:32, height:32, borderRadius:8, overflow:"hidden" }}>
                <img src={navoraLogo} alt="Navora" style={{ width:"100%", height:"100%", objectFit:"cover" }}/>
              </div>
              <span className="text-white font-black text-base" style={{ fontFamily:"'Poppins',sans-serif" }}>Admin Portal</span>
            </div>
            <button onClick={onBack}
              className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center">
              <ArrowLeft className="w-4 h-4 text-white"/>
            </button>
          </div>

          <div className="flex-1 flex items-center justify-center p-5 lg:p-10" onKeyDown={handleKeyDown}>
            <div className="w-full max-w-[400px]">

              {/* Back link (desktop) */}
              <div className="hidden lg:flex mb-6 adm-enter">
                <button onClick={onBack}
                  className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
                  <ArrowLeft className="w-4 h-4"/> Back to Navora
                </button>
              </div>

              {/* Logo + portal label */}
              <div className="adm-enter flex items-center gap-3 mb-6">
                <div style={{ width:40, height:40, borderRadius:10, overflow:"hidden", background:"#EDF1FA", flexShrink:0 }}>
                  <img src={navoraLogo} alt="Navora" style={{ width:"100%", height:"100%", objectFit:"cover", display:"block" }}/>
                </div>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.14em] text-accent">Admin Portal</p>
                  <p className="text-base font-black text-foreground leading-none" style={{ fontFamily:"'Poppins',sans-serif" }}>Navora</p>
                </div>
              </div>

              {/* Heading */}
              <div className="adm-enter-1 mb-6">
                <h2 className="text-2xl font-black text-foreground" style={{ fontFamily:"'Poppins',sans-serif" }}>
                  Admin Sign In
                </h2>
                <p className="text-sm text-muted-foreground mt-1">
                  Restricted access — authorized personnel only.
                </p>
              </div>

              {formError && (
                <div className="mb-3 flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3.5 py-3">
                  <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5"/>
                  <p className="text-xs text-rose-600 dark:text-rose-400 leading-relaxed">{formError}</p>
                </div>
              )}

              {/* Fields */}
              <div className={`adm-enter-2 space-y-3 ${shaking ? "adm-shake" : ""}`}>
                <FloatField
                  id="admin-email" label="Admin Email" type="email"
                  value={email} onChange={setEmail} error={errors.email}
                  icon={<Mail className="w-4 h-4"/>}
                />
                <FloatField
                  id="admin-pw" label="Password" type={showPw ? "text" : "password"}
                  value={pw} onChange={setPw} error={errors.pw}
                  icon={<Lock className="w-4 h-4"/>}
                  right={
                    <button type="button" onClick={() => setShowPw(v => !v)}
                      className="text-muted-foreground hover:text-foreground transition-colors">
                      {showPw ? <EyeOff className="w-4 h-4"/> : <Eye className="w-4 h-4"/>}
                    </button>
                  }
                />
              </div>

              {/* Forgot password */}
              <div className="adm-enter-2 flex justify-end mt-2 mb-1">
                <button className="text-xs text-muted-foreground hover:text-accent transition-colors">
                  Forgot password?
                </button>
              </div>

              {/* CTA */}
              <button onClick={submit} disabled={loading}
                className="adm-enter-3 mt-5 w-full h-12 rounded-xl text-white font-black text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
                style={{
                  background:"linear-gradient(135deg,#12244A,#1FA65C)",
                  fontFamily:"'Poppins',sans-serif",
                  boxShadow:"0 4px 18px rgba(18,36,74,0.22)",
                  transition:"transform 0.15s ease, box-shadow 0.15s ease, filter 0.15s ease",
                }}
                onMouseEnter={e => { const b=e.currentTarget; b.style.transform="translateY(-2px)"; b.style.boxShadow="0 8px 28px rgba(18,36,74,0.30)"; b.style.filter="brightness(1.08) saturate(1.1)"; }}
                onMouseLeave={e => { const b=e.currentTarget; b.style.transform=""; b.style.boxShadow="0 4px 18px rgba(18,36,74,0.22)"; b.style.filter=""; }}>
                {loading
                  ? <><RefreshCw className="w-4 h-4 animate-spin"/>Signing In…</>
                  : <><Lock className="w-4 h-4"/>Sign In to Admin Panel</>}
              </button>

              {/* Provisioning note */}
              <p className="adm-enter-3 mt-4 text-center text-xs text-muted-foreground leading-relaxed">
                Admin accounts are provisioned internally.<br/>
                Contact your system administrator if you need access.
              </p>

              {/* Divider */}
              <div className="adm-enter-4 flex items-center gap-3 my-5">
                <div className="flex-1 h-px bg-border"/>
              </div>

              {/* Footer — return to customer site */}
              <p className="adm-enter-4 text-center text-sm text-muted-foreground">
                Not an admin?{" "}
                <button onClick={onBack}
                  className="text-foreground font-black hover:text-accent transition-colors">
                  Return to Navora
                </button>
              </p>

            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default AdminLoginPage;
