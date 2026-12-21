import React, { useState, useRef, useEffect } from "react";
import {
  User, Mail, Phone, Lock, Bell, CreditCard, FileText,
  Shield, Globe, Percent, Clock, CheckCircle, AlertCircle, Save,
  Eye, EyeOff, ChevronRight, Smartphone, MessageSquare, TrendingUp, Info,
} from "lucide-react";
import { api, setAdminToken, type AdminNotificationPrefs, type AdminPlatformSettings } from "../api";

// ─── Toggle switch (same style as AdminRoutes) ────────────────────────────────
const Toggle = ({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) => (
  <button
    role="switch"
    aria-checked={on}
    onClick={() => onChange(!on)}
    style={{
      width: 44, height: 24, borderRadius: 12, border: "none", cursor: "pointer",
      background: on ? "#1FA65C" : "#CBD5E1", padding: 0,
      display: "flex", alignItems: "center", flexShrink: 0,
      transition: "background 0.2s ease", position: "relative",
    }}
  >
    <span style={{
      width: 18, height: 18, borderRadius: "50%", background: "white",
      position: "absolute", left: on ? 23 : 3,
      boxShadow: "0 1px 3px rgba(0,0,0,0.18)",
      transition: "left 0.2s cubic-bezier(.4,0,.2,1)",
    }}/>
  </button>
);

// ─── Icon-prefixed input field (matches login screen style) ──────────────────
const Field = ({
  icon, label, type = "text", value, onChange, placeholder, disabled, hint,
}: {
  icon: React.ReactNode; label: string; type?: string; value: string;
  onChange?: (v: string) => void; placeholder?: string; disabled?: boolean; hint?: string;
}) => {
  const [focused, setFocused] = useState(false);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <label style={{ fontSize: 12.5, fontWeight: 700, color: "#12244A", letterSpacing: "0.01em" }}>{label}</label>
      <div style={{
        display: "flex", alignItems: "center", height: 44,
        borderRadius: 11, border: `1.5px solid ${focused ? "#1FA65C" : "rgba(18,36,74,0.13)"}`,
        background: disabled ? "#F8FAFC" : "white", overflow: "hidden",
        transition: "border-color 0.15s ease",
      }}>
        <div style={{ width: 44, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <span style={{ color: focused ? "#1FA65C" : "#9BAABF", transition: "color 0.15s ease", display: "flex" }}>{icon}</span>
        </div>
        <input
          type={type} value={value}
          onChange={e => onChange?.(e.target.value)}
          placeholder={placeholder}
          disabled={disabled}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={{
            flex: 1, height: "100%", border: "none", outline: "none", background: "transparent",
            fontSize: 14, color: disabled ? "#9BAABF" : "#12244A", fontFamily: "Inter,sans-serif",
            paddingRight: 14, cursor: disabled ? "not-allowed" : "text",
          }}
        />
      </div>
      {hint && <p style={{ fontSize: 11.5, color: "#9BAABF", margin: 0 }}>{hint}</p>}
    </div>
  );
};

// ─── Password field with show/hide ───────────────────────────────────────────
const PasswordField = ({ label, value, onChange, placeholder }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string;
}) => {
  const [show, setShow] = useState(false);
  const [focused, setFocused] = useState(false);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <label style={{ fontSize: 12.5, fontWeight: 700, color: "#12244A" }}>{label}</label>
      <div style={{
        display: "flex", alignItems: "center", height: 44,
        borderRadius: 11, border: `1.5px solid ${focused ? "#1FA65C" : "rgba(18,36,74,0.13)"}`,
        background: "white", overflow: "hidden", transition: "border-color 0.15s ease",
      }}>
        <div style={{ width: 44, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <Lock style={{ width: 15, height: 15, color: focused ? "#1FA65C" : "#9BAABF", transition: "color 0.15s ease" }}/>
        </div>
        <input
          type={show ? "text" : "password"} value={value}
          onChange={e => onChange(e.target.value)}
          placeholder={placeholder}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={{ flex: 1, height: "100%", border: "none", outline: "none", background: "transparent", fontSize: 14, color: "#12244A", fontFamily: "Inter,sans-serif" }}
        />
        <button onClick={() => setShow(s => !s)}
          style={{ width: 40, height: "100%", border: "none", background: "transparent", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", color: "#9BAABF", flexShrink: 0 }}>
          {show ? <EyeOff style={{ width: 15, height: 15 }}/> : <Eye style={{ width: 15, height: 15 }}/>}
        </button>
      </div>
    </div>
  );
};

// ─── Section card wrapper ─────────────────────────────────────────────────────
const Card = ({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) => (
  <div style={{
    background: "white", borderRadius: 18, border: "1px solid rgba(18,36,74,0.08)",
    boxShadow: "0 1px 4px rgba(18,36,74,0.05)", overflow: "hidden", ...style,
  }}>
    {children}
  </div>
);

const CardHead = ({ icon, title, sub }: { icon: React.ReactNode; title: string; sub: string }) => (
  <div style={{ padding: "22px 26px 18px", borderBottom: "1px solid rgba(18,36,74,0.06)", display: "flex", alignItems: "center", gap: 13 }}>
    <div style={{ width: 38, height: 38, borderRadius: 11, background: "linear-gradient(135deg,#EDF1FA,#E0F2FE)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      <span style={{ color: "#12244A", display: "flex" }}>{icon}</span>
    </div>
    <div>
      <h2 style={{ fontFamily: "Poppins,sans-serif", fontSize: 15, fontWeight: 700, color: "#12244A", margin: 0, lineHeight: 1.2 }}>{title}</h2>
      <p style={{ fontSize: 12, color: "#6B7A99", margin: "3px 0 0" }}>{sub}</p>
    </div>
  </div>
);

// ─── Notification row ─────────────────────────────────────────────────────────
const NotifRow = ({ icon, label, sub, on, onChange, last = false }: {
  icon: React.ReactNode; label: string; sub: string; on: boolean;
  onChange: (v: boolean) => void; last?: boolean;
}) => (
  <div style={{
    display: "flex", alignItems: "center", gap: 14, padding: "16px 26px",
    borderBottom: last ? "none" : "1px solid rgba(18,36,74,0.05)",
    transition: "background 0.1s ease",
  }}
    onMouseEnter={e => (e.currentTarget.style.background = "#FAFBFE")}
    onMouseLeave={e => (e.currentTarget.style.background = "transparent")}>
    <div style={{ width: 36, height: 36, borderRadius: 10, background: "#F4F7FC", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      <span style={{ color: "#6B7A99", display: "flex" }}>{icon}</span>
    </div>
    <div style={{ flex: 1, minWidth: 0 }}>
      <p style={{ fontSize: 13.5, fontWeight: 600, color: "#12244A", margin: 0 }}>{label}</p>
      <p style={{ fontSize: 12, color: "#6B7A99", margin: "2px 0 0" }}>{sub}</p>
    </div>
    <Toggle on={on} onChange={onChange}/>
  </div>
);

// ─── Toast ────────────────────────────────────────────────────────────────────
const Toast = ({ visible, ok, message }: { visible: boolean; ok: boolean; message: string }) => (
  <div style={{
    position: "fixed", bottom: 32, right: 32, zIndex: 999,
    display: "flex", alignItems: "center", gap: 10,
    background: ok ? "#F0FDF4" : "#FEF2F2",
    border: `1px solid ${ok ? "#86EFAC" : "#FCA5A5"}`,
    borderRadius: 13, padding: "13px 20px",
    boxShadow: "0 8px 32px rgba(18,36,74,0.13)",
    opacity: visible ? 1 : 0,
    transform: visible ? "translateY(0)" : "translateY(12px)",
    transition: "opacity 0.25s ease, transform 0.25s ease",
    pointerEvents: "none",
    maxWidth: 420,
  }}>
    {ok
      ? <CheckCircle style={{ width: 17, height: 17, color: "#15803D", flexShrink: 0 }}/>
      : <AlertCircle  style={{ width: 17, height: 17, color: "#B91C1C", flexShrink: 0 }}/>}
    <span style={{ fontSize: 13.5, fontWeight: 600, color: ok ? "#15803D" : "#B91C1C" }}>
      {message}
    </span>
  </div>
);

const initialsOf = (name: string) =>
  name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join("") || "A";

const AVATAR_COLORS = [
  "linear-gradient(135deg,#0D1C3C,#1FA65C)",
  "linear-gradient(135deg,#6366F1,#8B5CF6)",
  "linear-gradient(135deg,#0EA5E9,#06B6D4)",
  "linear-gradient(135deg,#F59E0B,#EF4444)",
  "linear-gradient(135deg,#14B8A6,#059669)",
  "linear-gradient(135deg,#E879F9,#EC4899)",
];
const colorOf = (name: string) => {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
};

const NOTIF_DEFAULTS: AdminNotificationPrefs = {
  newBooking: true, paymentAlert: true, refundRequest: true, systemAlert: true,
  dailyReport: false, weeklyDigest: false, smsAlerts: false, appPush: true,
};

const PLATFORM_DEFAULTS: AdminPlatformSettings = {
  commissionPct: 3.5, currency: "BDT (Bangladeshi Taka)", timezone: "Asia/Dhaka (UTC+6)",
  maxSeatsPerBooking: 4, bookingWindowDays: 90,
  cancellationPolicy:
    "Passengers may cancel up to 4 hours before departure for a full refund. Cancellations within 4 hours are eligible for a 50% refund. No-shows are non-refundable. Refunds are processed within 3-5 business days to the original payment method.",
};

// ─── Main component ───────────────────────────────────────────────────────────
export const SettingsContent = () => {
  const [loading, setLoading] = useState(true);

  // Profile state
  const [name,  setName]  = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [role,  setRole]  = useState("");

  // Password state
  const [curPw,  setCurPw]  = useState("");
  const [newPw,  setNewPw]  = useState("");
  const [confPw, setConfPw] = useState("");

  // Notification prefs
  const [notifs, setNotifs] = useState<AdminNotificationPrefs>(NOTIF_DEFAULTS);
  const setNotif = (k: keyof AdminNotificationPrefs) => (v: boolean) => setNotifs(n => ({ ...n, [k]: v }));

  // Platform settings
  const [commission,  setCommission]  = useState(String(PLATFORM_DEFAULTS.commissionPct));
  const [cancelPolicy, setCancelPolicy] = useState(PLATFORM_DEFAULTS.cancellationPolicy);
  const [currency,   setCurrency]   = useState(PLATFORM_DEFAULTS.currency);
  const [timezone,   setTimezone]   = useState(PLATFORM_DEFAULTS.timezone);
  const [maxSeats,   setMaxSeats]   = useState(String(PLATFORM_DEFAULTS.maxSeatsPerBooking));
  const [bookWindow, setBookWindow] = useState(String(PLATFORM_DEFAULTS.bookingWindowDays));

  // Toast
  const [toast, setToast] = useState<{ visible: boolean; ok: boolean; message: string }>({ visible: false, ok: true, message: "" });
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [saving, setSaving] = useState(false);
  const [clearing, setClearing] = useState(false);

  const fireToast = (ok: boolean, message: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ visible: true, ok, message });
    toastTimer.current = setTimeout(() => setToast(t => ({ ...t, visible: false })), 3200);
  };

  useEffect(() => {
    (async () => {
      try {
        const [{ admin }, { notifications }, { platform }] = await Promise.all([
          api.adminMe(),
          api.adminNotificationPrefs(),
          api.adminPlatformSettings(),
        ]);
        setName(admin.fullName);
        setEmail(admin.email);
        setPhone(admin.phone ?? "");
        setRole(admin.role === "admin" ? "Platform Administrator" : admin.role);
        setNotifs(notifications);
        setCommission(String(platform.commissionPct));
        setCurrency(platform.currency);
        setTimezone(platform.timezone);
        setMaxSeats(String(platform.maxSeatsPerBooking));
        setBookWindow(String(platform.bookingWindowDays));
        setCancelPolicy(platform.cancellationPolicy);
      } catch (err: any) {
        fireToast(false, err?.message ?? "Couldn't load settings.");
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSave = async () => {
    if (newPw && newPw !== confPw) {
      fireToast(false, "New password and confirmation don't match.");
      return;
    }
    setSaving(true);
    try {
      await api.updateAdminProfile({ fullName: name, phone: phone || undefined });

      if (newPw) {
        const res = await api.changeAdminPassword({ currentPassword: curPw, newPassword: newPw, confirmPassword: confPw });
        setAdminToken(res.token);
        setCurPw(""); setNewPw(""); setConfPw("");
      }

      const [{ notifications }, { platform }] = await Promise.all([
        api.updateAdminNotificationPrefs(notifs),
        api.updateAdminPlatformSettings({
          commissionPct: Number(commission),
          currency,
          timezone,
          maxSeatsPerBooking: Number(maxSeats),
          bookingWindowDays: Number(bookWindow),
          cancellationPolicy: cancelPolicy,
        }),
      ]);
      setNotifs(notifications);
      setCommission(String(platform.commissionPct));
      setMaxSeats(String(platform.maxSeatsPerBooking));
      setBookWindow(String(platform.bookingWindowDays));
      setCancelPolicy(platform.cancellationPolicy);

      fireToast(true, "Settings saved successfully.");
    } catch (err: any) {
      fireToast(false, err?.message ?? "Please fix the errors before saving.");
    } finally {
      setSaving(false);
    }
  };

  const handleClearSessions = async () => {
    setClearing(true);
    try {
      const res = await api.clearAdminSessions();
      setAdminToken(res.token);
      fireToast(true, "Every other session has been signed out.");
    } catch (err: any) {
      fireToast(false, err?.message ?? "Couldn't clear sessions.");
    } finally {
      setClearing(false);
    }
  };

  const initials = initialsOf(name || "Admin");
  const avatarBg = colorOf(name || "Admin");

  return (
    <div style={{ maxWidth: 900, margin: "0 auto" }}>
      {/* ── Page heading ──────────────────────────────────────────── */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 28 }}>
        <div>
          <h1 style={{ fontFamily: "Poppins,sans-serif", fontSize: 23, fontWeight: 800, color: "#12244A", margin: 0, lineHeight: 1.2 }}>Settings</h1>
          <p style={{ fontSize: 13, color: "#6B7A99", margin: "5px 0 0" }}>Manage your admin profile, notifications, and platform configuration</p>
        </div>
        <button onClick={handleSave} disabled={loading || saving}
          style={{
            height: 42, paddingLeft: 22, paddingRight: 22, borderRadius: 11,
            background: "linear-gradient(135deg,#12244A 0%,#1FA65C 100%)",
            fontSize: 14, fontWeight: 700, color: "white", cursor: loading || saving ? "default" : "pointer", border: "none",
            display: "flex", alignItems: "center", gap: 8, opacity: loading || saving ? 0.65 : 1,
            boxShadow: "0 4px 14px rgba(18,36,74,0.22)", transition: "filter 0.14s ease",
          }}
          onMouseEnter={e => (e.currentTarget.style.filter = "brightness(1.1)")}
          onMouseLeave={e => (e.currentTarget.style.filter = "none")}>
          <Save style={{ width: 15, height: 15 }}/> {saving ? "Saving..." : "Save Changes"}
        </button>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>

        {/* ── 1. Admin Profile ─────────────────────────────────────── */}
        <Card>
          <CardHead icon={<User style={{ width: 18, height: 18 }}/>} title="Admin Profile" sub="Your name and contact info displayed across the panel"/>

          <div style={{ padding: "24px 26px" }}>
            {/* Avatar row */}
            <div style={{ display: "flex", alignItems: "center", gap: 20, marginBottom: 28, paddingBottom: 24, borderBottom: "1px solid rgba(18,36,74,0.06)" }}>
              <div style={{ width: 72, height: 72, borderRadius: "50%", background: avatarBg, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 4px 14px rgba(18,36,74,0.20)", flexShrink: 0 }}>
                <span style={{ fontFamily: "Poppins,sans-serif", fontSize: 24, fontWeight: 800, color: "white", lineHeight: 1 }}>{initials}</span>
              </div>
              <p style={{ fontSize: 12, color: "#9BAABF", margin: 0 }}>Avatar color and initials are generated automatically from your name.</p>
            </div>

            {/* Form grid */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
              <Field icon={<User style={{ width: 15, height: 15 }}/>}  label="Full Name"  value={name}  onChange={setName}  placeholder="Full name"/>
              <Field icon={<Mail style={{ width: 15, height: 15 }}/>}  label="Email Address" value={email} disabled hint="Email is set at signup and can't be changed"/>
              <Field icon={<Phone style={{ width: 15, height: 15 }}/> } label="Phone Number" value={phone} onChange={setPhone} placeholder="+880 1700-000000"/>
              <Field icon={<Shield style={{ width: 15, height: 15 }}/>} label="Role" value={role} disabled hint="Contact super-admin to change role"/>
            </div>
          </div>
        </Card>

        {/* ── 2. Change Password ───────────────────────────────────── */}
        <Card>
          <CardHead icon={<Lock style={{ width: 18, height: 18 }}/>} title="Change Password" sub="Update your login credentials — use a strong, unique password"/>
          <div style={{ padding: "24px 26px" }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16 }}>
              <PasswordField label="Current Password" value={curPw} onChange={setCurPw} placeholder="••••••••"/>
              <PasswordField label="New Password"     value={newPw} onChange={setNewPw} placeholder="Min 8 characters"/>
              <div>
                <PasswordField label="Confirm New Password" value={confPw} onChange={setConfPw} placeholder="Repeat new password"/>
                {newPw && confPw && newPw !== confPw && (
                  <p style={{ fontSize: 11.5, color: "#B91C1C", margin: "6px 0 0", display: "flex", alignItems: "center", gap: 4 }}>
                    <AlertCircle style={{ width: 11, height: 11 }}/> Passwords do not match
                  </p>
                )}
                {newPw && confPw && newPw === confPw && (
                  <p style={{ fontSize: 11.5, color: "#15803D", margin: "6px 0 0", display: "flex", alignItems: "center", gap: 4 }}>
                    <CheckCircle style={{ width: 11, height: 11 }}/> Passwords match
                  </p>
                )}
              </div>
            </div>
            <p style={{ fontSize: 12, color: "#9BAABF", margin: "14px 0 0" }}>
              Changing your password signs out every other session using this account.
            </p>
          </div>
        </Card>

        {/* ── 3. Notification Preferences ─────────────────────────── */}
        <Card>
          <CardHead icon={<Bell style={{ width: 18, height: 18 }}/>} title="Notification Preferences" sub="Choose which events trigger alerts for your admin account"/>

          <div style={{ padding: "10px 0 6px" }}>
            <p style={{ fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.09em", color: "#9BAABF", padding: "8px 26px 4px" }}>Booking & Payment Alerts</p>
            <NotifRow icon={<CreditCard style={{ width: 15, height: 15 }}/>}
              label="New Booking"       sub="Alert when a new booking is confirmed on the platform"
              on={notifs.newBooking}    onChange={setNotif("newBooking")}/>
            <NotifRow icon={<TrendingUp style={{ width: 15, height: 15 }}/>}
              label="Payment Received" sub="Notify on each successful payment transaction"
              on={notifs.paymentAlert}  onChange={setNotif("paymentAlert")}/>
            <NotifRow icon={<ChevronRight style={{ width: 15, height: 15 }}/>}
              label="Refund Request"   sub="Alert when a passenger initiates a refund"
              on={notifs.refundRequest} onChange={setNotif("refundRequest")}/>
            <NotifRow icon={<AlertCircle style={{ width: 15, height: 15 }}/>}
              label="System Alerts"   sub="Critical platform errors and downtime notifications"
              on={notifs.systemAlert}  onChange={setNotif("systemAlert")}/>

            <div style={{ height: 1, background: "rgba(18,36,74,0.06)", margin: "6px 0" }}/>
            <p style={{ fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.09em", color: "#9BAABF", padding: "8px 26px 4px" }}>Reports & Digests</p>
            <NotifRow icon={<FileText style={{ width: 15, height: 15 }}/>}
              label="Daily Report"    sub="Receive an automated end-of-day summary via email"
              on={notifs.dailyReport}  onChange={setNotif("dailyReport")}/>
            <NotifRow icon={<Mail style={{ width: 15, height: 15 }}/>}
              label="Weekly Digest"  sub="Weekly performance snapshot every Monday morning"
              on={notifs.weeklyDigest} onChange={setNotif("weeklyDigest")}/>

            <div style={{ height: 1, background: "rgba(18,36,74,0.06)", margin: "6px 0" }}/>
            <p style={{ fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.09em", color: "#9BAABF", padding: "8px 26px 4px" }}>Delivery Channels</p>
            <NotifRow icon={<Smartphone style={{ width: 15, height: 15 }}/>}
              label="SMS Alerts"    sub="Send critical alerts to your registered mobile number"
              on={notifs.smsAlerts}  onChange={setNotif("smsAlerts")}/>
            <NotifRow icon={<MessageSquare style={{ width: 15, height: 15 }}/>}
              label="In-App Push"  sub="Browser push notifications while the panel is open"
              on={notifs.appPush}   onChange={setNotif("appPush")} last/>
          </div>
        </Card>

        {/* ── 4. Platform Settings ─────────────────────────────────── */}
        <Card>
          <CardHead icon={<Globe style={{ width: 18, height: 18 }}/>} title="Platform Settings" sub="Global configuration applied across the Navora booking platform"/>

          <div style={{ padding: "24px 26px", display: "flex", flexDirection: "column", gap: 20 }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 8, padding: "10px 14px", borderRadius: 10, background: "#F0F7FF", border: "1px solid rgba(59,130,246,0.18)" }}>
              <Info style={{ width: 14, height: 14, color: "#2563EB", flexShrink: 0, marginTop: 1 }}/>
              <p style={{ fontSize: 11.5, color: "#1D4ED8", margin: 0, lineHeight: 1.5 }}>
                These values are saved to the database, but booking checkout (fees, seat limits, the cancellation text shown to passengers) doesn't read them yet — that wiring is separate, future work.
              </p>
            </div>

            {/* Row 1 */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 16 }}>
              {/* Commission */}
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <label style={{ fontSize: 12.5, fontWeight: 700, color: "#12244A" }}>Commission Rate</label>
                <div style={{ position: "relative" }}>
                  <div style={{ display: "flex", alignItems: "center", height: 44, borderRadius: 11, border: "1.5px solid rgba(18,36,74,0.13)", background: "white", overflow: "hidden" }}>
                    <div style={{ width: 44, display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <Percent style={{ width: 15, height: 15, color: "#9BAABF" }}/>
                    </div>
                    <input type="number" min="0" max="100" step="0.1" value={commission} onChange={e => setCommission(e.target.value)}
                      style={{ flex: 1, height: "100%", border: "none", outline: "none", background: "transparent", fontSize: 14, fontWeight: 700, color: "#12244A", fontFamily: "Poppins,sans-serif" }}/>
                    <span style={{ paddingRight: 14, fontSize: 13, color: "#6B7A99", fontWeight: 600, flexShrink: 0 }}>%</span>
                  </div>
                </div>
                <p style={{ fontSize: 11.5, color: "#9BAABF", margin: 0 }}>Platform fee per booking</p>
              </div>

              <Field icon={<Globe style={{ width: 15, height: 15 }}/>}   label="Default Currency" value={currency}   onChange={setCurrency}   hint="Displayed across all invoices"/>
              <Field icon={<Clock style={{ width: 15, height: 15 }}/>}   label="Timezone"         value={timezone}   onChange={setTimezone}   hint="Server time for scheduling"/>
              <Field icon={<CreditCard style={{ width: 15, height: 15 }}/>} label="Max Seats / Booking" value={maxSeats} onChange={setMaxSeats} hint="Applies to bus, train, flight & launch — the site follows it"/>
            </div>

            {/* Row 2 */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 3fr", gap: 16, alignItems: "flex-start" }}>
              <Field icon={<Clock style={{ width: 15, height: 15 }}/>} label="Booking Window (days)" value={bookWindow} onChange={setBookWindow} hint="How far ahead passengers can book"/>

              {/* Cancellation policy textarea */}
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <label style={{ fontSize: 12.5, fontWeight: 700, color: "#12244A" }}>Cancellation Policy</label>
                <textarea value={cancelPolicy} onChange={e => setCancelPolicy(e.target.value)} rows={4}
                  style={{
                    borderRadius: 11, border: "1.5px solid rgba(18,36,74,0.13)", padding: "12px 16px",
                    fontSize: 13.5, color: "#12244A", fontFamily: "Inter,sans-serif", lineHeight: 1.65,
                    resize: "vertical", outline: "none", background: "white", transition: "border-color 0.15s ease",
                  }}
                  onFocus={e  => (e.currentTarget.style.borderColor = "#1FA65C")}
                  onBlur={e   => (e.currentTarget.style.borderColor = "rgba(18,36,74,0.13)")}
                />
                <p style={{ fontSize: 11.5, color: "#9BAABF", margin: 0 }}>Displayed during checkout and on booking confirmation emails.</p>
              </div>
            </div>

            {/* Danger zone */}
            <div style={{ marginTop: 8, padding: "18px 22px", borderRadius: 14, border: "1px solid rgba(239,68,68,0.20)", background: "#FEF2F2" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
                <div>
                  <p style={{ fontFamily: "Poppins,sans-serif", fontSize: 13.5, fontWeight: 700, color: "#991B1B", margin: 0 }}>Danger Zone</p>
                  <p style={{ fontSize: 12.5, color: "#B91C1C", margin: "3px 0 0", opacity: 0.8 }}>These actions are irreversible. Proceed with caution.</p>
                </div>
                <div style={{ display: "flex", gap: 10 }}>
                  <button onClick={handleClearSessions} disabled={clearing}
                    style={{ height: 36, paddingLeft: 16, paddingRight: 16, borderRadius: 9, border: "1.5px solid rgba(239,68,68,0.35)", background: "white", fontSize: 13, fontWeight: 600, color: "#B91C1C", cursor: clearing ? "default" : "pointer", opacity: clearing ? 0.6 : 1, transition: "all 0.14s ease" }}
                    onMouseEnter={e => { e.currentTarget.style.background = "#FEE2E2"; }}
                    onMouseLeave={e => { e.currentTarget.style.background = "white"; }}>
                    {clearing ? "Clearing..." : "Clear All Sessions"}
                  </button>
                  <button disabled title="Not available: this would permanently erase every booking, route, and payment on the platform. Not wired up on purpose."
                    style={{ height: 36, paddingLeft: 16, paddingRight: 16, borderRadius: 9, border: "none", background: "#EF4444", fontSize: 13, fontWeight: 700, color: "white", cursor: "not-allowed", opacity: 0.5 }}>
                    Reset Platform Data
                  </button>
                </div>
              </div>
            </div>
          </div>
        </Card>

        {/* ── Bottom save row ───────────────────────────────────────── */}
        <div style={{ display: "flex", justifyContent: "flex-end", paddingBottom: 12 }}>
          <button onClick={handleSave} disabled={loading || saving}
            style={{
              height: 44, paddingLeft: 28, paddingRight: 28, borderRadius: 12,
              background: "linear-gradient(135deg,#12244A 0%,#1FA65C 100%)",
              fontSize: 14, fontWeight: 700, color: "white", cursor: loading || saving ? "default" : "pointer", border: "none",
              display: "flex", alignItems: "center", gap: 8, opacity: loading || saving ? 0.65 : 1,
              boxShadow: "0 4px 18px rgba(18,36,74,0.22)", transition: "filter 0.14s ease",
            }}
            onMouseEnter={e => (e.currentTarget.style.filter = "brightness(1.1)")}
            onMouseLeave={e => (e.currentTarget.style.filter = "none")}>
            <Save style={{ width: 16, height: 16 }}/> {saving ? "Saving..." : "Save All Changes"}
          </button>
        </div>
      </div>

      <Toast visible={toast.visible} ok={toast.ok} message={toast.message}/>
    </div>
  );
};
