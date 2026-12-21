import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  ArrowLeft, Check, Lock, RefreshCw, Eye, EyeOff, X,
  ShieldCheck, Mail, Star, MapPin, AlertCircle
} from "lucide-react";
import { Wordmark, BusIcon, NavoraMark } from "@/app/app-icons";
import { AuthBusScene } from "@/app/auth-bus-scene";
import { getSocialIdToken, socialErrorMessage, socialSignInEnabled, SignInCancelled, type SocialProvider } from "@/app/firebase";
import { api, setToken, ApiError, type AuthUser } from "@/app/api";
import { StrengthBar } from "@/app/password-strength";

/* ── Floating-label input field ─────────────────────────────────────────── */
const FloatField = ({
  label, type = "text", value, onChange, icon, right, error, id
}: {
  label: string; type?: string; value: string;
  onChange: (v: string) => void; icon?: React.ReactNode;
  right?: React.ReactNode; error?: string; id: string;
}) => {
  const [focused, setFocused] = useState(false);
  const lifted = focused || value.length > 0;
  return (
    <div>
      <div
        className="relative flex items-center rounded-xl bg-card border transition-all duration-150"
        style={{
          borderColor: error ? "#ef4444" : focused ? "#1FA65C" : "#e5e7eb",
          boxShadow: error
            ? "0 0 0 3px rgba(239,68,68,0.12)"
            : focused ? "0 0 0 3px rgba(31,166,92,0.14)" : "none",
        }}
      >
        {icon && (
          <span className="pl-4 shrink-0 transition-colors duration-150"
            style={{ color: focused ? "#1FA65C" : "#9ca3af" }}>
            {icon}
          </span>
        )}
        <div className="flex-1 relative h-[52px]">
          <label
            htmlFor={id}
            className="absolute left-4 pointer-events-none font-medium transition-all duration-150 select-none"
            style={{
              top: lifted ? "6px" : "50%",
              transform: lifted ? "none" : "translateY(-50%)",
              fontSize: lifted ? "10px" : "14px",
              color: lifted ? (error ? "#ef4444" : "#1FA65C") : "#9ca3af",
              fontWeight: lifted ? 700 : 400,
              letterSpacing: lifted ? "0.04em" : "0",
            }}
          >
            {label}
          </label>
          <input
            id={id}
            type={type}
            value={value}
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
        <div className="flex items-center gap-1.5 mt-1.5 animate-[auth-fade-in_0.15s_ease]">
          <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0"/>
          <p className="text-xs text-rose-500">{error}</p>
        </div>
      )}
    </div>
  );
};

/* The static Dhaka skyline that used to sit in this panel's corner now lives
   in auth-bus-scene.tsx, where it scrolls past a moving bus. */

/* ── Route line decoration ────────────────────────────────────────────────── */
const RouteLine = () => (
  <svg viewBox="0 0 2 160" fill="none" xmlns="http://www.w3.org/2000/svg"
    className="w-0.5 mx-auto" style={{ height: 80, opacity: 0.25 }}>
    <line x1="1" y1="0" x2="1" y2="160" stroke="white" strokeWidth="1.5" strokeDasharray="4 4"/>
    <circle cx="1" cy="158" r="3" fill="#27C96F"/>
  </svg>
);

/* ── Stat card ────────────────────────────────────────────────────────────── */
const StatCard = ({ icon, value, label, delay }: { icon: React.ReactNode; value: string; label: string; delay: number }) => (
  <div className="rounded-2xl p-4 flex flex-col items-center gap-2 text-center border"
    style={{
      background: "rgba(255,255,255,0.10)",
      borderColor: "rgba(255,255,255,0.14)",
      boxShadow: "inset 0 1px 0 rgba(255,255,255,0.12), 0 4px 16px rgba(0,0,0,0.15)",
      animation: `auth-card-in 0.5s ease both`,
      animationDelay: `${delay}ms`,
    }}>
    <div className="w-8 h-8 rounded-xl flex items-center justify-center"
      style={{ background: "rgba(39,201,111,0.18)", border: "1px solid rgba(39,201,111,0.25)" }}>
      {icon}
    </div>
    <p className="text-xl font-black text-white leading-none" style={{ fontFamily: "'Poppins',sans-serif" }}>{value}</p>
    <p className="text-[10px] text-white/50 font-semibold uppercase tracking-wider">{label}</p>
  </div>
);

/* ── Trust bullet ─────────────────────────────────────────────────────────── */
const TrustItem = ({ icon, text }: { icon: React.ReactNode; text: string }) => (
  <div className="flex items-center gap-3">
    <div className="w-8 h-8 rounded-lg shrink-0 flex items-center justify-center"
      style={{ background: "rgba(39,201,111,0.15)", border: "1px solid rgba(39,201,111,0.22)" }}>
      <span className="text-[#27C96F]">{icon}</span>
    </div>
    <span className="text-sm text-white/70 leading-snug">{text}</span>
  </div>
);

/* ── Main AuthPage ────────────────────────────────────────────────────────── */
export const AuthPage = ({ onBack, onLogin, onAdminLogin }: {
  onBack: () => void;
  /** `via` lets the caller send Google sign-ins somewhere different from
   *  password logins — see the /login route in App.tsx. */
  onLogin: (user: AuthUser, via?: "password" | "google" | "facebook") => void;
  onAdminLogin?: () => void;
}) => {
  const [tab, setTab]         = useState<"login" | "signup">("login");
  const [name, setName]       = useState("");
  const [email, setEmail]     = useState("");
  const [pw, setPw]           = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw]   = useState(false);
  const [loading, setLoading] = useState(false);
  const [done, setDone]       = useState(false);
  const [user, setUser]       = useState<AuthUser | null>(null);
  const [errors, setErrors]   = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [shaking, setShaking] = useState(false);
  const [formKey, setFormKey] = useState(0);

  const switchTab = (t: "login" | "signup") => {
    setTab(t); setErrors({}); setFormError("");
    setFormKey(k => k + 1);
  };

  const shake = () => { setShaking(true); setTimeout(() => setShaking(false), 500); };

  // Mirrors the server's rules so obvious mistakes never cost a round trip.
  const validate = useCallback((): boolean => {
    const e: Record<string, string> = {};
    if (!email.trim()) e.email = "Email is required";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) e.email = "Enter a valid email address";
    if (!pw) e.pw = "Password is required";
    else if (tab === "signup" && pw.length < 6) e.pw = "Password must be at least 6 characters";
    if (tab === "signup") {
      if (!name.trim()) e.name = "Full name is required";
      if (confirm !== pw) e.confirm = "Passwords don't match";
    }
    setErrors(e);
    if (Object.keys(e).length > 0) { shake(); return false; }
    return true;
  }, [email, pw, name, confirm, tab]);

  /* Google / Facebook sign-in. Unlike the form it skips the "Welcome back"
     screen and goes straight on — the traveller has just clicked through the
     provider's own popup, so a second confirmation step would only be friction. */
  const [socialBusy, setSocialBusy] = useState<SocialProvider | null>(null);
  const signInWith = async (which: SocialProvider) => {
    if (socialBusy || loading) return;
    setFormError("");
    if (!socialSignInEnabled) {
      console.warn("[auth] Google/Facebook sign-in needs the VITE_FIREBASE_* values in FrontEnd/.env");
      setFormError(`${which === "google" ? "Google" : "Facebook"} sign-in isn't available yet.`);
      return;
    }
    setSocialBusy(which);
    try {
      const idToken = await getSocialIdToken(which);
      const res = await api.firebaseLogin(idToken);
      setToken(res.token);
      onLogin(res.user, which);
    } catch (err) {
      if (err instanceof SignInCancelled) return;   // they closed the popup — nothing to report
      setFormError(err instanceof ApiError ? err.message : socialErrorMessage(err, which));
    } finally {
      setSocialBusy(null);
    }
  };

  const submit = async () => {
    setFormError("");
    if (!validate()) return;
    setLoading(true);
    try {
      const res = tab === "login"
        ? await api.login({ email: email.trim(), password: pw })
        : await api.signup({ fullName: name.trim(), email: email.trim(), password: pw });

      setToken(res.token);
      setUser(res.user);
      setDone(true);
    } catch (err) {
      if (err instanceof ApiError) {
        // Field-level messages render under their input; anything else is a banner.
        if (Object.keys(err.fields).length > 0) setErrors(err.fields);
        else setFormError(err.message);
      } else {
        setFormError("Something went wrong. Please try again.");
      }
      shake();
    } finally {
      setLoading(false);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !loading) submit();
  };

  if (done) return (
    <div className="min-h-screen flex items-center justify-center bg-background"
      style={{ animation: "auth-fade-in 0.3s ease" }}>
      <div className="text-center space-y-5 p-8">
        <div className="w-16 h-16 rounded-full bg-emerald-50 dark:bg-emerald-500/10 border-2 border-emerald-200 dark:border-emerald-500/30 flex items-center justify-center mx-auto">
          <Check className="w-8 h-8 text-emerald-600 dark:text-emerald-400"/>
        </div>
        <div>
          <h2 className="text-xl font-black text-foreground" style={{ fontFamily: "'Poppins',sans-serif" }}>
            {tab === "login" ? `Welcome back, ${user?.fullName.split(" ")[0]}!` : "Account created!"}
          </h2>
          <p className="text-sm text-muted-foreground mt-1">You're all set to book your journey.</p>
        </div>
        {/* onLogin alone decides where to go next — e.g. back into a booking
            that sent the traveller here to sign in — so onBack isn't also
            called here, or its "go home" would immediately override that. */}
        <button onClick={() => { if (user) onLogin(user); }}
          className="h-11 px-8 rounded-xl text-white font-bold text-sm"
          style={{ background: "linear-gradient(135deg,#12244A,#1FA65C)" }}>
          Continue →
        </button>
      </div>
    </div>
  );

  return (
    <>
      <style>{`
        @keyframes auth-fade-in { from { opacity:0; transform:translateY(12px); } to { opacity:1; transform:translateY(0); } }
        @keyframes auth-card-in { from { opacity:0; transform:scale(0.92); } to { opacity:1; transform:scale(1); } }
        @keyframes auth-shake { 0%,100%{transform:translateX(0)} 20%{transform:translateX(-6px)} 40%{transform:translateX(6px)} 60%{transform:translateX(-4px)} 80%{transform:translateX(4px)} }
        @keyframes logo-float { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-6px)} }
        @keyframes logo-ring  { 0%,100%{opacity:0.35;transform:scale(1)} 50%{opacity:0.7;transform:scale(1.08)} }
        @keyframes logo-dot   { 0%,100%{opacity:0.3} 50%{opacity:1} }
        @keyframes logo-sweep { from{stroke-dashoffset:120} to{stroke-dashoffset:0} }
        .auth-form-enter { animation: auth-fade-in 0.28s ease both; }
        .auth-form-enter-1 { animation: auth-fade-in 0.28s 0.04s ease both; }
        .auth-form-enter-2 { animation: auth-fade-in 0.28s 0.10s ease both; }
        .auth-form-enter-3 { animation: auth-fade-in 0.28s 0.18s ease both; }
        .auth-form-enter-4 { animation: auth-fade-in 0.28s 0.24s ease both; }
        .auth-shake { animation: auth-shake 0.45s ease; }
      `}</style>

      <div className="min-h-screen flex flex-col lg:flex-row bg-background">

        {/* ── LEFT PANEL ─────────────────────────────────────────────────── */}
        <div className="hidden lg:flex flex-col w-[42%] p-12 relative overflow-hidden"
          style={{ background: "linear-gradient(145deg,#12244A 0%,#0E3D26 100%)" }}>
          <AuthBusScene/>

          <button onClick={onBack} className="relative z-10 text-left group">
            {/* Animated logo mark */}
            <div className="flex items-center gap-3 mb-5"
              style={{ animation: "auth-fade-in 0.5s ease both" }}>
              <div className="relative shrink-0" style={{ animation: "logo-float 4s ease-in-out infinite" }}>
                <NavoraMark size={44}/>
                {/* Glow ring */}
                <div className="absolute -inset-2 rounded-2xl pointer-events-none"
                  style={{ background: "radial-gradient(circle, rgba(39,201,111,0.28) 0%, transparent 70%)",
                    animation: "logo-ring 4s ease-in-out infinite" }}/>
              </div>
              <div style={{ fontFamily: "'Poppins',sans-serif" }}>
                <div className="text-2xl font-black leading-none tracking-tight">
                  <span style={{ color:"#fff" }}>N</span>
                  <span style={{ color:"#27C96F" }}>a</span>
                  <span style={{ color:"#fff" }}>vor</span>
                  <span style={{ color:"#27C96F" }}>a</span>
                </div>
                <p className="text-[10px] text-white/35 mt-1 font-semibold uppercase tracking-[0.18em]">
                  Every Journey, One Platform
                </p>
              </div>
            </div>

          </button>

          <RouteLine/>

          <div className="flex-1 flex flex-col justify-center relative z-10">
            <h1 className="text-[2rem] font-black text-white leading-tight"
              style={{ fontFamily: "'Poppins',sans-serif" }}>
              Bangladesh's most<br/>trusted travel platform
            </h1>
            <p className="text-white/55 text-sm mt-3 leading-relaxed max-w-xs">
              Bus, Train, Flight and Launch — book anything, anywhere, in seconds.
            </p>

            <div className="mt-8 grid grid-cols-3 gap-3">
              <StatCard icon={<MapPin className="w-4 h-4 text-[#27C96F]"/>}   value="10M+"  label="Journeys" delay={120}/>
              <StatCard icon={<BusIcon className="w-4 h-4 text-[#27C96F]"/>}  value="500+"  label="Routes"   delay={190}/>
              <StatCard icon={<Star   className="w-4 h-4 text-[#27C96F]"/>}   value="4.8★"  label="Rating"   delay={260}/>
            </div>

            <div className="mt-10 space-y-4">
              <TrustItem icon={<ShieldCheck className="w-4 h-4"/>} text="256-bit SSL on all transactions"/>
              <TrustItem icon={<Lock       className="w-4 h-4"/>} text="Passwords never stored in plain text"/>
              <TrustItem icon={<Check      className="w-4 h-4"/>} text="Bangladesh Bank–approved payment gateway"/>
            </div>
          </div>
        </div>

        {/* ── RIGHT PANEL ────────────────────────────────────────────────── */}
        <div className="flex-1 flex flex-col">
          {/* Mobile top bar */}
          <div className="lg:hidden px-4 pt-5 pb-4 flex items-center justify-between"
            style={{ background: "linear-gradient(135deg,#12244A,#0E3D26)" }}>
            <button onClick={onBack}><Wordmark dark/></button>
            <button onClick={onBack} className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center text-white">
              <X className="w-4 h-4"/>
            </button>
          </div>

          <div className="flex-1 flex items-center justify-center p-5 lg:p-10">
            <div className="w-full max-w-[400px]">

              {/* Back link */}
              <div className="hidden lg:flex mb-6 auth-form-enter">
                <button onClick={onBack}
                  className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
                  <ArrowLeft className="w-4 h-4"/>Back
                </button>
              </div>

              {/* ── Pill tab switch ── */}
              <div className="auth-form-enter relative bg-input-background rounded-2xl p-1 flex mb-6">
                {/* Sliding indicator */}
                <div className="absolute top-1 bottom-1 rounded-xl bg-card shadow-sm transition-all duration-200"
                  style={{ left: tab === "login" ? "4px" : "calc(50% + 2px)", width: "calc(50% - 6px)" }}/>
                {(["login", "signup"] as const).map(t => (
                  <button key={t} onClick={() => switchTab(t)}
                    className="relative flex-1 py-2.5 text-sm font-black transition-colors duration-150 rounded-xl z-10"
                    style={{ fontFamily: "'Poppins',sans-serif", color: tab === t ? "#12244A" : "#9ca3af" }}>
                    {t === "login" ? "Log In" : "Sign Up"}
                  </button>
                ))}
              </div>

              {/* Headline */}
              <div className="mb-6 auth-form-enter-1">
                <h2 className="text-xl font-black text-foreground" style={{ fontFamily: "'Poppins',sans-serif" }}>
                  {tab === "login" ? "Welcome back" : "Create account"}
                </h2>
                <p className="text-sm text-muted-foreground mt-0.5">
                  {tab === "login" ? "Sign in to manage your bookings." : "Join 10M+ travelers on Navora."}
                </p>
              </div>

              {/* ── Fields ── */}
              {formError && (
                <div className="mb-3 flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3.5 py-3"
                  style={{ animation: "auth-fade-in 0.2s ease" }}>
                  <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5"/>
                  <p className="text-xs text-rose-600 dark:text-rose-400 leading-relaxed">{formError}</p>
                </div>
              )}

              <div key={formKey} onKeyDown={onKeyDown}
                className={`space-y-3 auth-form-enter-2 ${shaking ? "auth-shake" : ""}`}>
                {tab === "signup" && (
                  <FloatField id="auth-name" label="Full Name" value={name} onChange={setName} error={errors.name}
                    icon={<span className="w-4 h-4 text-base flex items-center justify-center font-bold text-current">A</span>}/>
                )}
                <FloatField id="auth-email" label="Email" type="email" value={email} onChange={setEmail}
                  error={errors.email} icon={<Mail className="w-4 h-4"/>}/>
                <div>
                  <FloatField id="auth-pw" label="Password" type={showPw ? "text" : "password"}
                    value={pw} onChange={setPw} error={errors.pw}
                    icon={<Lock className="w-4 h-4"/>}
                    right={
                      <button type="button" onClick={() => setShowPw(v => !v)}
                        className="text-muted-foreground hover:text-foreground transition-colors">
                        {showPw ? <EyeOff className="w-4 h-4"/> : <Eye className="w-4 h-4"/>}
                      </button>
                    }/>
                  {tab === "signup" && <StrengthBar value={pw}/>}
                </div>
                {tab === "signup" && (
                  <FloatField id="auth-confirm" label="Confirm Password" type="password"
                    value={confirm} onChange={setConfirm} error={errors.confirm}
                    icon={<Lock className="w-4 h-4"/>}/>
                )}
              </div>

              {tab === "login" && (
                <div className="flex justify-end mt-2 mb-1">
                  <button className="text-xs text-muted-foreground hover:text-accent transition-colors">Forgot password?</button>
                </div>
              )}

              {/* ── Primary CTA ── */}
              <button onClick={submit} disabled={loading}
                className="auth-form-enter-3 mt-5 w-full h-12 rounded-xl text-white font-black text-sm flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed disabled:opacity-70"
                style={{ background: "linear-gradient(135deg,#12244A,#1FA65C)", fontFamily: "'Poppins',sans-serif",
                  transition: "transform 0.15s ease, box-shadow 0.15s ease, filter 0.15s ease" }}
                onMouseEnter={e => { const b = e.currentTarget; b.style.transform = "translateY(-2px)"; b.style.boxShadow = "0 8px 24px rgba(18,36,74,0.28)"; b.style.filter = "brightness(1.1) saturate(1.1)"; }}
                onMouseLeave={e => { const b = e.currentTarget; b.style.transform = ""; b.style.boxShadow = ""; b.style.filter = ""; }}>
                {loading
                  ? <><RefreshCw className="w-4 h-4 animate-spin"/>{tab === "login" ? "Signing In…" : "Creating Account…"}</>
                  : <><Lock className="w-4 h-4"/>{tab === "login" ? "Log In Securely" : "Create Account"}</>}
              </button>

              {/* Divider */}
              <div className="auth-form-enter-4 flex items-center gap-3 my-5">
                <div className="flex-1 h-px bg-border"/>
                <span className="text-xs text-muted-foreground">or continue with</span>
                <div className="flex-1 h-px bg-border"/>
              </div>

              {/* Social buttons */}
              <div className="auth-form-enter-4 grid grid-cols-2 gap-3">
                {([
                  { id: "google",   letter: "G", label: "Google",   color: "#EA4335" },
                  { id: "facebook", letter: "f", label: "Facebook", color: "#1877F2" },
                ] as const).map(({ id, letter, label, color }) => ({ letter, label, color,
                  onClick: () => signInWith(id), busy: socialBusy === id,
                })).map(({ letter, label, color, onClick, busy }) => (
                  <button key={label} type="button" onClick={onClick} disabled={socialBusy !== null || loading}
                    aria-busy={busy}
                    className="h-11 rounded-xl bg-white text-sm font-semibold flex items-center justify-center gap-2.5 cursor-pointer disabled:cursor-wait disabled:opacity-70"
                    style={{ border: "1.5px solid #e5e7eb", boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
                      transition: "box-shadow 0.15s ease, border-color 0.15s ease, transform 0.15s ease" }}
                    onMouseEnter={e => { const b = e.currentTarget; b.style.boxShadow = "0 4px 12px rgba(0,0,0,0.10)"; b.style.borderColor = "#d1d5db"; b.style.transform = "translateY(-1px)"; }}
                    onMouseLeave={e => { const b = e.currentTarget; b.style.boxShadow = "0 1px 4px rgba(0,0,0,0.06)"; b.style.borderColor = "#e5e7eb"; b.style.transform = ""; }}>
                    {busy
                      ? <RefreshCw className="w-4 h-4 animate-spin" style={{ color }}/>
                      : <span className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-black text-white"
                          style={{ background: color }}>{letter}</span>}
                    <span className="text-[#374151]">{busy ? "Signing in…" : label}</span>
                  </button>
                ))}
              </div>

              {/* Switch tab footer */}
              <div className="mt-6 text-center text-sm text-muted-foreground">
                {tab === "login" ? "Don't have an account? " : "Already have an account? "}
                <button onClick={() => switchTab(tab === "login" ? "signup" : "login")}
                  className="text-foreground font-black hover:text-accent transition-colors">
                  {tab === "login" ? "Sign Up free" : "Log In"}
                </button>
              </div>

              {/* Staff login — low-emphasis secondary link */}
              {onAdminLogin && (
                <div className="mt-4 text-center">
                  <button onClick={onAdminLogin}
                    className="text-xs text-muted-foreground/70 hover:text-muted-foreground transition-colors"
                    style={{ textDecoration:"underline", textUnderlineOffset:3 }}>
                    Staff Login
                  </button>
                </div>
              )}

            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default AuthPage;
