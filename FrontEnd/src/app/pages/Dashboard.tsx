import React, { useState, useEffect, useRef } from "react";
import {
  ArrowRight, Check, X, User, Lock, Eye, EyeOff, Settings,
  AlertCircle, Download, Trash2, RefreshCw, RotateCcw,
  Calendar, Clock, Briefcase, Users, History, Search,
  BadgeCheck, Globe, ChevronLeft, LogOut, Camera,
  Sun, Moon, Info, Plane, Mail
} from "lucide-react";
import type { Lang, TripMode, TripStatus, TripRecord } from "@/app/app-types";
import { useLang, fmt, slot } from "@/app/i18n";
import { Wordmark } from "@/app/app-icons";
import { BusIcon, TrainIcon, FerryIcon } from "@/app/app-icons";
import { ProfileFormField } from "@/app/ui-components";
import { MODE_META, STATUS_META } from "@/app/app-data";
import { api, ApiError, clearToken, setToken, avatarSrc, type AuthUser, type Preferences, type TripStats } from "@/app/api";
import { StrengthBar } from "@/app/password-strength";
import type { DashboardTab } from "@/app/routes";
import { to12Hour } from "@/app/format";
import { Dropdown } from "@/app/dropdown";

// ─── Cancel confirmation modal ─────────────────────────────────────────────────
export const CancelModal = ({
  trip, onCancelBooking, onDone, onDismiss
}: { trip: TripRecord; onCancelBooking: () => Promise<void>; onDone: () => void; onDismiss: () => void }) => {
  const [confirmed,setConfirmed] = useState(false);
  const [loading,setLoading] = useState(false);
  const [error,setError] = useState("");
  const m = MODE_META[trip.mode];
  const { t, num } = useLang();

  // Lock body scroll while modal is open
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  const handleConfirm = async () => {
    setError(""); setLoading(true);
    try {
      await onCancelBooking();
      setConfirmed(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.cancelFailed);
    } finally {
      setLoading(false);
    }
  };

  const modalContent = (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-primary/60 backdrop-blur-sm" onClick={!confirmed&&!loading?onDismiss:undefined}/>

      <div className="relative bg-card rounded-3xl shadow-2xl w-full max-w-md flex flex-col overflow-hidden"
        style={{ maxHeight:"80vh" }}>
        {confirmed ? (
          /* Success state */
          <div className="p-8 text-center overflow-y-auto">
            <div className="w-16 h-16 rounded-full bg-emerald-50 dark:bg-emerald-500/10 border-2 border-emerald-200 dark:border-emerald-500/30 flex items-center justify-center mx-auto mb-4">
              <Check className="w-8 h-8 text-emerald-600 dark:text-emerald-400"/>
            </div>
            <h3 className="text-lg font-black text-foreground mb-2" style={{ fontFamily:"'Poppins',sans-serif" }}>{t.bookingCancelled}</h3>
            <p className="text-sm text-muted-foreground mb-2">{slot(t.cancelConfirmedFor, "ref", <strong>{trip.ref}</strong>)}</p>
            {trip.refundable && trip.refundAmount > 0 && (
              <div className="mt-4 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 rounded-2xl px-5 py-4">
                <p className="text-xs text-emerald-700 dark:text-emerald-300 font-bold uppercase tracking-widest mb-1">{t.refundInitiated}</p>
                <p className="text-3xl font-black text-emerald-700 dark:text-emerald-300" style={{ fontFamily:"'Poppins',sans-serif" }}>৳{num(trip.refundAmount)}</p>
                <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1">{t.refundEta}</p>
              </div>
            )}
            <button onClick={onDone} className="mt-6 w-full h-11 rounded-xl bg-primary text-white font-black text-sm">{t.done}</button>
          </div>
        ) : (
          <>
            {/* Header — sticky, never scrolls */}
            <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-border">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-rose-50 dark:bg-rose-500/10 flex items-center justify-center">
                  <Trash2 className="w-4 h-4 text-rose-600 dark:text-rose-400"/>
                </div>
                <h3 className="font-black text-foreground" style={{ fontFamily:"'Poppins',sans-serif" }}>{t.cancelBooking}</h3>
              </div>
              <button onClick={onDismiss} className="w-8 h-8 rounded-xl bg-background flex items-center justify-center hover:bg-muted transition-colors">
                <X className="w-4 h-4 text-muted-foreground"/>
              </button>
            </div>

            {/* Trip summary — sticky, never scrolls */}
            <div className="shrink-0 px-6 py-3 bg-background border-b border-border">
              <div className="flex items-center gap-3">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${m.bg} ${m.color} border ${m.border}`}>{m.icon}</div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-black text-foreground truncate">{trip.operator}</p>
                  <p className="text-xs text-muted-foreground">{trip.from} → {trip.to}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs font-black text-muted-foreground font-mono">{trip.ref}</p>
                  <p className="text-xs text-muted-foreground">{trip.date} · {to12Hour(trip.time)}</p>
                </div>
              </div>
            </div>

            {/* Policy + refund — scrollable if content overflows */}
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
              <div className="bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-2xl p-4 space-y-2">
                <div className="flex items-center gap-2">
                  <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0"/>
                  <p className="text-xs font-black text-amber-800 dark:text-amber-300 uppercase tracking-wide">{t.cancellationPolicy}</p>
                </div>
                <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                  {slot(t.policyBody, "hours", <strong>{fmt(t.hoursUnit, { n: num(trip.policyHours) })}</strong>)}
                </p>
              </div>

              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between text-muted-foreground">
                  <span>{t.amountPaid}</span>
                  <span className="font-semibold">৳{num(trip.paid)}</span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>{fmt(t.cancellationFee, { pct: `${num(trip.refundable ? 25 : 100)}%` })}</span>
                  <span className="font-semibold text-rose-600 dark:text-rose-400">− ৳{num(trip.paid-trip.refundAmount)}</span>
                </div>
                <div className={`flex justify-between font-black text-base pt-2.5 border-t border-dashed border-border ${trip.refundable?"text-emerald-700 dark:text-emerald-300":"text-muted-foreground"}`}>
                  <span>{t.refundAmount}</span>
                  <span>{trip.refundable && trip.refundAmount>0 ? `৳${num(trip.refundAmount)}` : t.noRefund}</span>
                </div>
              </div>

              {!trip.refundable && (
                <div className="flex items-start gap-2 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-xl p-3">
                  <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5"/>
                  <p className="text-xs text-rose-700 dark:text-rose-300">{slot(t.nonRefundableBody, "nr", <strong>{t.nonRefundable}</strong>)}</p>
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-xl p-3">
                  <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5"/>
                  <p className="text-xs text-rose-700 dark:text-rose-300">{error}</p>
                </div>
              )}
            </div>

            {/* Actions — sticky, never scrolls */}
            <div className="shrink-0 px-6 py-4 border-t border-border flex gap-3">
              <button onClick={onDismiss} className="flex-1 h-11 rounded-xl border border-border text-sm font-bold text-foreground hover:bg-muted transition-colors">
                {t.keepBooking}
              </button>
              <button onClick={handleConfirm} disabled={loading}
                className="flex-1 h-11 rounded-xl bg-rose-600 text-white text-sm font-black flex items-center justify-center gap-2 hover:bg-rose-700 transition-colors disabled:opacity-70">
                {loading ? <><RefreshCw className="w-4 h-4 animate-spin"/>{t.cancelling}</> : <><Trash2 className="w-4 h-4"/>{t.confirmCancel}</>}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );

  return modalContent;
};

// ─── Individual trip card ──────────────────────────────────────────────────────
export const TripCard = ({
  trip, onCancel
}: { trip: TripRecord; onCancel?: (t: TripRecord) => void }) => {
  const m = MODE_META[trip.mode];
  const s = STATUS_META[trip.status];
  const { t, num } = useLang();
  /* MODE_META and STATUS_META carry the English labels alongside their colours
     and icons; the labels are looked up per language here instead, keyed by
     the same mode and status values. */
  const modeLabel = { bus: t.modeBus, train: t.modeTrain, air: t.modeAir, launch: t.modeLaunch }[trip.mode];
  const statusLabel = { upcoming: t.statusUpcoming, completed: t.statusCompleted, cancelled: t.statusCancelled }[trip.status];
  const isUpcoming = trip.status==="upcoming";
  const isCancelled = trip.status==="cancelled";

  /* Both buttons talk to the server, which draws the same PDF the booking
     email attached. One note line under the buttons reports how either went. */
  const [busy,setBusy] = useState<"download"|"email"|null>(null);
  const [note,setNote] = useState<{ ok:boolean; text:string }|null>(null);

  const download = async () => {
    setBusy("download"); setNote(null);
    try { await api.downloadTicket(trip.ref); }
    catch { setNote({ ok:false, text:t.downloadFailed }); }
    finally { setBusy(null); }
  };

  const emailTicket = async () => {
    setBusy("email"); setNote(null);
    try {
      const { to } = await api.emailTicket(trip.ref);
      setNote({ ok:true, text:fmt(t.emailSentTo, { to }) });
    } catch (err) {
      // The server explains in English; the status code is enough to say it
      // in the reader's own language instead.
      const status = err instanceof ApiError ? err.status : 0;
      setNote({ ok:false, text: status===429 ? t.emailWait : status===503 ? t.emailOff : t.emailFailed });
    } finally { setBusy(null); }
  };

  return (
    <div className={`bg-card rounded-2xl border shadow-sm transition-all duration-200 ${isCancelled?"opacity-70 border-border":"border-border hover:shadow-md"}`}>
      {/* Top accent stripe by mode */}
      <div className="h-1 rounded-t-2xl" style={{
        background: trip.mode==="air" ? "linear-gradient(90deg,#3730a3,#6366f1)"
          : trip.mode==="train" ? "linear-gradient(90deg,#1d4ed8,#0284c7)"
          : trip.mode==="launch" ? "linear-gradient(90deg,#0e7490,#0d9488)"
          : "linear-gradient(90deg,#ea580c,#f97316)"
      }}/>

      <div className="p-5">
        {/* Header row: mode chip + ref + status */}
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black border ${m.bg} ${m.color} ${m.border}`}>
            {m.icon}{modeLabel}
          </div>
          <span className="text-[11px] font-bold text-muted-foreground font-mono">{trip.ref}</span>
          <div className={`ml-auto flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black ${s.bg} ${s.color}`}>
            <div className={`w-1.5 h-1.5 rounded-full ${s.dot}`}/>
            {statusLabel}
          </div>
        </div>

        {/* Operator + route */}
        <p className="font-black text-foreground text-sm mb-0.5" style={{ fontFamily:"'Poppins',sans-serif" }}>{trip.operator}</p>
        <div className="flex items-center gap-2 text-base font-black text-foreground mb-3" style={{ fontFamily:"'Poppins',sans-serif" }}>
          <span className="truncate max-w-[140px]">{trip.from}</span>
          <ArrowRight className="w-4 h-4 text-muted-foreground shrink-0"/>
          <span className="truncate max-w-[140px]">{trip.to}</span>
        </div>

        {/* Detail grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4 pb-4 border-b border-dashed border-border">
          {[
            [<Calendar className="w-3.5 h-3.5"/>, t.colDate,    trip.date],
            [<Clock className="w-3.5 h-3.5"/>,    t.colDeparts, `${to12Hour(trip.time)} → ${to12Hour(trip.arrival)}`],
            [<Briefcase className="w-3.5 h-3.5"/>, t.colClass,  trip.class],
            [<Users className="w-3.5 h-3.5"/>,    trip.mode==="launch"?t.colSelection:t.colSeats, trip.seats],
          ].map(([icon,label,val])=>(
            <div key={label as string}>
              <div className="flex items-center gap-1 text-muted-foreground mb-0.5">
                <span className="shrink-0">{icon as React.ReactNode}</span>
                <span className="text-[10px] font-black uppercase tracking-widest">{label as string}</span>
              </div>
              <p className="text-xs font-bold text-foreground truncate">{val as string}</p>
            </div>
          ))}
        </div>

        {/* Footer: paid + actions */}
        <div className="flex items-center gap-3">
          <div>
            <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-bold">{t.totalPaid}</p>
            <p className="text-xl font-black text-foreground" style={{ fontFamily:"'Poppins',sans-serif" }}>৳{num(trip.paid)}</p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <button onClick={download} disabled={busy!==null}
              className="h-9 px-4 rounded-xl border border-border text-xs font-bold text-foreground hover:bg-muted flex items-center gap-1.5 transition-colors disabled:opacity-60">
              {busy==="download" ? <RefreshCw className="w-3.5 h-3.5 animate-spin"/> : <Download className="w-3.5 h-3.5"/>}
              {busy==="download" ? t.downloading : t.ticket}
            </button>
            {!isCancelled && (
              <button onClick={emailTicket} disabled={busy!==null}
                className="h-9 px-4 rounded-xl border border-border text-xs font-bold text-foreground hover:bg-muted flex items-center gap-1.5 transition-colors disabled:opacity-60">
                {busy==="email" ? <RefreshCw className="w-3.5 h-3.5 animate-spin"/> : <Mail className="w-3.5 h-3.5"/>}
                {busy==="email" ? t.emailing : t.emailTicket}
              </button>
            )}
            {isUpcoming && onCancel && (
              <button onClick={()=>onCancel(trip)}
                className="h-9 px-4 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-1.5 hover:bg-rose-100 transition-colors">
                <Trash2 className="w-3.5 h-3.5"/>{t.cancel}
              </button>
            )}
            {trip.status==="completed" && (
              <button className="h-9 px-4 rounded-xl bg-input-background text-foreground text-xs font-bold flex items-center gap-1.5 hover:bg-input-background-hover transition-colors">
                <RotateCcw className="w-3.5 h-3.5"/>{t.rebook}
              </button>
            )}
            {isCancelled && trip.refundAmount>0 && (
              <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 px-2.5 py-1 rounded-full">
                {fmt(t.refunded, { amt: num(trip.refundAmount) })}
              </span>
            )}
          </div>
        </div>
        {note && (
          <p className={`mt-2 text-right text-[11px] font-bold ${note.ok ? "text-emerald-700 dark:text-emerald-300" : "text-rose-600 dark:text-rose-400"}`} role="status">
            {note.text}
          </p>
        )}
      </div>
    </div>
  );
};

// ─── Profile tab ──────────────────────────────────────────────────────────────
export const ProfileTab = ({
  user, onUserUpdate, isDark, setIsDark, lang, setLang
}: {
  user: AuthUser; onUserUpdate: (u: AuthUser) => void;
  isDark:boolean; setIsDark:(v:boolean)=>void; lang:Lang; setLang:(v:Lang)=>void;
}) => {
  const { t } = useLang();
  // Someone who joined through Google has no password until they set one.
  // Missing counts as "has one", the safe reading for older sessions.
  const hasPassword = user.hasPassword !== false;

  const [name,setName]   = useState(user.fullName);
  const [phone,setPhone] = useState(user.phone ?? "");
  const [errors,setErrors] = useState<Record<string,string>>({});
  const [formError,setFormError] = useState("");
  const [saving,setSaving] = useState(false);
  const [saved,setSaved] = useState(false);

  const [prefs,setPrefs] = useState<Preferences | null>(null);

  const [pwForm,setPwForm] = useState({ current:"", next:"", confirm:"" });
  const [pwErrors,setPwErrors] = useState<Record<string,string>>({});
  const [pwSaving,setPwSaving] = useState(false);
  const [pwSaved,setPwSaved]   = useState(false);
  const [showCurrent,setShowCurrent] = useState(false);
  const [showNext,setShowNext]       = useState(false);

  const [deleteOpen,setDeleteOpen] = useState(false);
  const [deletePw,setDeletePw]     = useState("");
  const [deleteErr,setDeleteErr]   = useState("");
  const [deleting,setDeleting]     = useState(false);

  const [avatarBusy,setAvatarBusy]   = useState(false);
  const [avatarError,setAvatarError] = useState("");
  const avatarInputRef = useRef<HTMLInputElement>(null);

  // Keep the form in step with the account if it changes elsewhere.
  useEffect(() => {
    setName(user.fullName); setPhone(user.phone ?? "");
  }, [user]);

  // Preferences live server-side; this copy drives the notification toggles.
  // Theme and language are NOT applied from here — App.tsx does that once per
  // sign-in. Applying them on every mount raced the save: switching language
  // remounts this tab, and a fetch landing before the save would flip the
  // language straight back.
  useEffect(() => {
    api.getPreferences()
      .then(({preferences}) => setPrefs(preferences))
      .catch(() => {/* toggles fall back to their defaults */});
  }, []);

  const savePrefs = (patch: Partial<Preferences>) => {
    setPrefs(p => p ? {...p, ...patch} : p);   // optimistic — a toggle should feel instant
    api.updatePreferences(patch)
      .then(({preferences}) => setPrefs(preferences))
      .catch(() => {});
  };

  const saveProfile = async () => {
    setErrors({}); setFormError(""); setSaving(true);
    try {
      const { user: updated } = await api.updateProfile({
        fullName: name.trim(), phone: phone.trim() || undefined,
      });
      onUserUpdate(updated);
      setSaved(true);
      setTimeout(()=>setSaved(false), 2500);
    } catch (err) {
      if (err instanceof ApiError) {
        if (Object.keys(err.fields).length) setErrors(err.fields);
        else setFormError(err.message);
      } else setFormError(t.saveFailed);
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async () => {
    // Catch the obvious mistakes here so they don't cost a round trip.
    const local: Record<string,string> = {};
    if (hasPassword && !pwForm.current) local.current = t.pwEnterCurrent;
    if (!pwForm.next)                local.next = t.pwEnterNew;
    else if (pwForm.next.length < 6) local.next = t.pwTooShort;
    else if (pwForm.next === pwForm.current) local.next = t.pwSame;
    if (pwForm.confirm !== pwForm.next) local.confirm = t.pwMismatch;

    if (Object.keys(local).length) { setPwErrors(local); return; }

    setPwErrors({}); setPwSaving(true);
    try {
      const { token } = await api.changePassword({
        currentPassword: pwForm.current, newPassword: pwForm.next, confirmPassword: pwForm.confirm,
      });
      // Every older token just became invalid, so adopt the fresh one or this
      // very session would be signed out by its own password change.
      setToken(token);
      setPwForm({ current:"", next:"", confirm:"" });
      setPwSaved(true);
      setTimeout(()=>{
        setPwSaved(false);
        // Only now tell the app the account has a password. Updating the user
        // re-renders the whole dashboard, which would wipe the "Password set"
        // confirmation the instant it appeared; after the pause, the card
        // simply turns into the normal Change Password form.
        if (!hasPassword) onUserUpdate({ ...user, hasPassword: true });
      }, 2500);
    } catch (err) {
      if (err instanceof ApiError) {
        // The API names these fields its own way; map them onto this form.
        const map: Record<string,string> = {
          currentPassword:"current", newPassword:"next", confirmPassword:"confirm",
        };
        const mapped: Record<string,string> = {};
        for (const [k,v] of Object.entries(err.fields)) mapped[map[k] ?? k] = v;
        setPwErrors(Object.keys(mapped).length ? mapped : { current: err.message });
      } else setPwErrors({ current: t.pwUpdateFailed });
    } finally {
      setPwSaving(false);
    }
  };

  const deleteAccount = async () => {
    setDeleteErr(""); setDeleting(true);
    try {
      await api.deleteAccount(hasPassword ? { password: deletePw } : { confirmEmail: deletePw });
      clearToken();
      window.location.reload();
    } catch (err) {
      setDeleteErr(err instanceof ApiError ? err.message : t.deleteFailed);
      setDeleting(false);
    }
  };

  const ACCEPTED_AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"];
  const MAX_AVATAR_BYTES = 3 * 1024 * 1024;

  const pickAvatar = () => avatarInputRef.current?.click();

  const onAvatarChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // lets the same file be re-picked later if removed
    if (!file) return;

    setAvatarError("");
    if (!ACCEPTED_AVATAR_TYPES.includes(file.type)) {
      setAvatarError(t.avatarType); return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setAvatarError(t.avatarSize); return;
    }

    setAvatarBusy(true);
    try {
      const { user: updated } = await api.uploadAvatar(file);
      onUserUpdate(updated);
    } catch (err) {
      setAvatarError(err instanceof ApiError ? err.message : t.avatarUploadFailed);
    } finally {
      setAvatarBusy(false);
    }
  };

  const removeAvatar = async () => {
    setAvatarError(""); setAvatarBusy(true);
    try {
      const { user: updated } = await api.deleteAvatar();
      onUserUpdate(updated);
    } catch (err) {
      setAvatarError(err instanceof ApiError ? err.message : t.avatarRemoveFailed);
    } finally {
      setAvatarBusy(false);
    }
  };

  const Toggle = ({ on, set, label, sub }: { on:boolean; set:(v:boolean)=>void; label:string; sub:string }) => (
    <label className="flex items-center justify-between cursor-pointer py-3 border-b border-border last:border-0">
      <div>
        <p className="text-sm font-bold text-foreground">{label}</p>
        <p className="text-xs text-muted-foreground">{sub}</p>
      </div>
      <div onClick={()=>set(!on)}
        className={`relative w-11 h-6 rounded-full transition-all duration-300 shrink-0 ${on?"bg-accent":"bg-muted"}`}>
        <div className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow-md transition-all duration-300 ${on?"left-5":"left-0.5"}`}/>
      </div>
    </label>
  );

  const initials = name.trim().split(" ").map(w=>w[0]).slice(0,2).join("").toUpperCase() || "?";

  return (
    <div className="space-y-5">
      {/* Profile info */}
      <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-border bg-background flex items-center gap-2">
          <User className="w-4 h-4 text-foreground"/>
          <p className="text-sm font-black">{t.personalInfo}</p>
        </div>
        <div className="p-5 space-y-4">
          {/* Avatar */}
          <div className="flex items-center gap-4">
            <div className="relative shrink-0">
              <div className="w-16 h-16 rounded-2xl overflow-hidden flex items-center justify-center text-white text-2xl font-black shadow-lg"
                style={{ background:"linear-gradient(135deg,#12244A,#1FA65C)" }}>
                {user.avatarUrl
                  ? <img src={avatarSrc(user.avatarUrl)} alt="" className="w-full h-full object-cover"/>
                  : initials}
                {avatarBusy && (
                  <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                    <RefreshCw className="w-5 h-5 text-white animate-spin"/>
                  </div>
                )}
              </div>
              <button type="button" onClick={pickAvatar} disabled={avatarBusy} title={t.changePhoto}
                className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-card border-2 border-background shadow-md flex items-center justify-center hover:bg-background transition-colors disabled:opacity-60">
                <Camera className="w-3.5 h-3.5 text-foreground"/>
              </button>
              <input ref={avatarInputRef} type="file" accept="image/jpeg,image/png,image/webp"
                className="hidden" onChange={onAvatarChosen}/>
            </div>
            <div className="min-w-0">
              <p className="font-black text-foreground">{name||t.yourName}</p>
              <p className="text-xs text-muted-foreground">{phone||user.email}</p>
              <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                <BadgeCheck className="w-3.5 h-3.5 text-accent"/>
                <span className="text-xs font-bold text-accent">{t.verifiedAccount}</span>
                {user.avatarUrl && (
                  <button type="button" onClick={removeAvatar} disabled={avatarBusy}
                    className="text-xs font-bold text-muted-foreground hover:text-rose-600 transition-colors disabled:opacity-60 ml-1">
                    {t.removePhoto}
                  </button>
                )}
              </div>
              {avatarError && <p className="text-xs text-rose-500 mt-1">{avatarError}</p>}
            </div>
          </div>

          {formError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3.5 py-3">
              <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5"/>
              <p className="text-xs text-rose-600 dark:text-rose-400">{formError}</p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="sm:col-span-2">
              <ProfileFormField label={t.fullName} id="fname" value={name} onChange={setName} placeholder={t.fullNamePh} error={errors.fullName}/>
            </div>
            <ProfileFormField label={t.phoneNumber} id="fphone" type="tel" value={phone} onChange={setPhone} placeholder="+880 1XX XXX XXXX" error={errors.phone}/>
            {/* The email is the account's login identifier and is fixed at
                signup, so it is shown for reference but never edited here. */}
            <ProfileFormField label={t.emailAddress} id="femail" type="email" value={user.email}
              onChange={()=>{}} placeholder="you@example.com" readOnly
              hint={t.emailLockedHint}/>
          </div>

          <button onClick={saveProfile} disabled={saving}
            className="h-10 px-6 rounded-xl text-white text-sm font-black flex items-center gap-2 transition-all hover:-translate-y-0.5 shadow-sm disabled:opacity-70 disabled:hover:translate-y-0"
            style={{ background:"linear-gradient(135deg,#12244A,#1FA65C)" }}>
            {saving ? <><RefreshCw className="w-4 h-4 animate-spin"/>{t.saving}</>
              : saved ? <><Check className="w-4 h-4"/>{t.saved}</>
              : <>{t.saveChanges}</>}
          </button>
        </div>
      </div>

      {/* Password */}
      <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-border bg-background flex items-center gap-2">
          <Lock className="w-4 h-4 text-foreground"/>
          <p className="text-sm font-black">{hasPassword ? t.changePassword : t.setPassword}</p>
        </div>
        <div className="p-5 space-y-4">
          {!hasPassword && <p className="text-xs text-muted-foreground">{t.setPasswordHint}</p>}
          {([
            [t.currentPassword,"current",showCurrent,setShowCurrent],
            [t.newPassword,"next",showNext,setShowNext],
            [t.confirmNewPassword,"confirm",showNext,setShowNext],
          ] as const).filter(([,key])=>hasPassword || key!=="current").map(([label,key,show,setShow])=>(
            <div key={key}>
              <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1.5 block">{label}</label>
              <div className={`flex items-center border rounded-xl h-11 px-4 bg-card transition-all ${pwErrors[key]?"border-rose-400 focus-within:ring-2 focus-within:ring-rose-500/20":"border-border focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20"}`}>
                <Lock className="w-4 h-4 text-muted-foreground mr-2 shrink-0"/>
                <input type={show?"text":"password"} value={pwForm[key]}
                  onChange={e=>setPwForm(f=>({...f,[key]:e.target.value}))}
                  placeholder="••••••••" className="flex-1 bg-transparent text-sm outline-none"/>
                <button type="button" onClick={()=>setShow(!show)} className="text-muted-foreground ml-2">
                  {show?<EyeOff className="w-4 h-4"/>:<Eye className="w-4 h-4"/>}
                </button>
              </div>
              {pwErrors[key] && <p className="text-xs text-rose-500 mt-1.5">{pwErrors[key]}</p>}
              {key === "next" && <StrengthBar value={pwForm.next} lang={lang}/>}
            </div>
          ))}
          <button onClick={changePassword} disabled={pwSaving}
            className="h-10 px-6 rounded-xl border border-foreground text-foreground text-sm font-black hover:bg-primary hover:text-white transition-all disabled:opacity-60 flex items-center gap-2">
            {pwSaving ? <><RefreshCw className="w-4 h-4 animate-spin"/>{t.updating}</>
              : pwSaved ? <><Check className="w-4 h-4"/>{hasPassword ? t.passwordUpdated : t.passwordSet}</>
              : <>{hasPassword ? t.updatePassword : t.setPassword}</>}
          </button>
        </div>
      </div>

      {/* Preferences */}
      <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-border bg-background flex items-center gap-2">
          <Settings className="w-4 h-4 text-foreground"/>
          <p className="text-sm font-black">{t.preferences}</p>
        </div>
        <div className="p-5 space-y-5">
          {/* Dark mode + Language side by side */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="border border-border rounded-2xl p-4">
              <p className="text-xs font-black uppercase tracking-widest text-muted-foreground mb-3">{t.appearance}</p>
              <div className="flex items-center gap-2">
                <button onClick={()=>{ setIsDark(false); savePrefs({theme:"light"}); }}
                  className={`flex-1 flex items-center justify-center gap-2 h-10 rounded-xl border text-sm font-bold transition-all active:scale-95 ${!isDark?"bg-primary text-white border-foreground":"border-border text-muted-foreground hover:bg-muted"}`}>
                  <Sun className="w-4 h-4"/>{t.light}
                </button>
                <button onClick={()=>{ setIsDark(true); savePrefs({theme:"dark"}); }}
                  className={`flex-1 flex items-center justify-center gap-2 h-10 rounded-xl border text-sm font-bold transition-all active:scale-95 ${isDark?"bg-primary text-white border-foreground":"border-border text-muted-foreground hover:bg-muted"}`}>
                  <Moon className="w-4 h-4"/>{t.dark}
                </button>
              </div>
            </div>
            <div className="border border-border rounded-2xl p-4">
              <p className="text-xs font-black uppercase tracking-widest text-muted-foreground mb-3">{t.language}</p>
              <Dropdown value={lang} heightClass="h-10" searchable={false}
                icon={<Globe className="w-4 h-4 text-muted-foreground"/>}
                onChange={v=>{ const lv = v as Lang; setLang(lv); savePrefs({language:lv}); }}
                options={[{ value:"en", label:"English" },{ value:"bn", label:"বাংলা" }]}/>
            </div>
          </div>

          {/* Notifications */}
          <div className="border border-border rounded-2xl px-4 divide-y divide-border">
            <p className="text-xs font-black uppercase tracking-widest text-muted-foreground py-3">{t.notifications}</p>
            <Toggle on={prefs?.notifySms ?? true}     set={v=>savePrefs({notifySms:v})}    label={t.smsAlerts}    sub={t.smsAlertsSub}/>
            <Toggle on={prefs?.notifyEmail ?? true}   set={v=>savePrefs({notifyEmail:v})}  label={t.emailUpdates} sub={t.emailUpdatesSub}/>
            <Toggle on={prefs?.notifyOffers ?? false} set={v=>savePrefs({notifyOffers:v})} label={t.offers} sub={t.offersSub}/>
          </div>
        </div>
      </div>

      {/* Danger zone */}
      <div className="bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-2xl p-5">
        <p className="text-sm font-black text-rose-700 dark:text-rose-300 mb-1">{t.dangerZone}</p>
        <p className="text-xs text-rose-600 dark:text-rose-400 mb-4">{t.dangerBody}</p>

        {!deleteOpen ? (
          <button onClick={()=>setDeleteOpen(true)}
            className="h-9 px-5 rounded-xl border-2 border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs font-black hover:bg-rose-100 transition-colors">
            {t.deleteMyAccount}
          </button>
        ) : (
          <div className="space-y-3">
            <p className="text-xs font-bold text-rose-700 dark:text-rose-300">{hasPassword ? t.enterPwToConfirm : t.typeEmailToConfirm}</p>
            <input type={hasPassword ? "password" : "email"} value={deletePw} onChange={e=>setDeletePw(e.target.value)}
              placeholder={hasPassword ? t.yourPassword : user.email}
              className="w-full sm:max-w-xs h-10 px-4 border border-rose-300 dark:border-rose-500/40 rounded-xl text-sm outline-none bg-card focus:ring-2 focus:ring-rose-500/20"/>
            {deleteErr && <p className="text-xs text-rose-600 dark:text-rose-400">{deleteErr}</p>}
            <div className="flex gap-2">
              <button onClick={deleteAccount} disabled={deleting || !deletePw}
                className="h-9 px-5 rounded-xl bg-rose-600 text-white text-xs font-black hover:bg-rose-700 transition-colors disabled:opacity-60 flex items-center gap-2">
                {deleting ? <><RefreshCw className="w-3.5 h-3.5 animate-spin"/>{t.deleting}</> : <>{t.permanentlyDelete}</>}
              </button>
              <button onClick={()=>{ setDeleteOpen(false); setDeletePw(""); setDeleteErr(""); }}
                className="h-9 px-5 rounded-xl border border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs font-black hover:bg-rose-100 transition-colors">
                {t.keepMyAccount}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// ─── Main dashboard ────────────────────────────────────────────────────────────
export const DashboardPage = ({
  user, onUserUpdate, tab, onTabChange, onHome, onNewSearch, onSignOut, isDark, setIsDark, lang, setLang
}: {
  user: AuthUser; onUserUpdate: (u: AuthUser) => void;
  tab: DashboardTab; onTabChange: (t: DashboardTab) => void;
  onHome:()=>void; onNewSearch:()=>void; onSignOut?:()=>void;
  isDark:boolean; setIsDark:(v:boolean)=>void; lang:Lang; setLang:(v:Lang)=>void;
}) => {
  // The active tab is the URL's job now, so it arrives as a prop and every
  // switch is a navigation the browser's Back button understands.
  type DTab = DashboardTab;
  const setTab = onTabChange;
  const { t, num } = useLang();
  const [cancelTarget,setCancelTarget] = useState<TripRecord|null>(null);

  const [trips,setTrips]   = useState<TripRecord[]>([]);
  const [stats,setStats]   = useState<TripStats|null>(null);
  const [loading,setLoading] = useState(true);
  const [loadError,setLoadError] = useState("");

  const loadTrips = () => {
    setLoadError("");
    return api.trips()
      .then(({trips, stats}) => { setTrips(trips); setStats(stats); })
      .catch(err => setLoadError(err instanceof ApiError ? err.message : t.loadTripsFailed))
      .finally(() => setLoading(false));
  };

  useEffect(() => { loadTrips(); }, []);

  const upcoming  = trips.filter(t=>t.status==="upcoming");
  const past      = trips.filter(t=>t.status==="completed");
  const cancelled = trips.filter(t=>t.status==="cancelled");

  // Past trips are grouped by the month they happened in, taken from the data
  // itself rather than a fixed list, so the headings stay correct over time.
  const pastMonths = [...new Set(past.map(t => {
    const [, month, year] = t.date.split(" ");
    return `${month} ${year}`;
  }))];

  const TABS: [DTab,string,React.ReactNode,number|null][] = [
    ["upcoming",t.upcomingTrips,<Clock className="w-4 h-4"/>,upcoming.length],
    ["past",    t.pastTrips,    <History className="w-4 h-4"/>,null],
    ["profile", t.profile,      <User className="w-4 h-4"/>,null],
  ];

  const initials = user.fullName.trim().split(" ").map(w=>w[0]).slice(0,2).join("").toUpperCase() || "?";

  const EmptyOrList = ({ children }: { children: React.ReactNode }) => {
    if (loading) return (
      <div className="bg-card rounded-2xl border border-border p-16 text-center shadow-sm">
        <RefreshCw className="w-8 h-8 text-muted-foreground/40 mx-auto mb-4 animate-spin"/>
        <p className="text-sm text-muted-foreground">{t.loadingTrips}</p>
      </div>
    );
    if (loadError) return (
      <div className="bg-card rounded-2xl border border-rose-200 dark:border-rose-500/30 p-10 text-center shadow-sm">
        <AlertCircle className="w-8 h-8 text-rose-400 mx-auto mb-3"/>
        <p className="text-sm font-bold text-foreground mb-1">{loadError}</p>
        <p className="text-xs text-muted-foreground mb-5">{t.apiHint}</p>
        <button onClick={()=>{ setLoading(true); loadTrips(); }}
          className="h-10 px-6 rounded-xl bg-primary text-white text-sm font-black">{t.tryAgain}</button>
      </div>
    );
    return <>{children}</>;
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Dashboard hero header */}
      <div style={{ background:"linear-gradient(145deg,#12244A 0%,#0E3D26 100%)" }}>
        <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10">
          {/* Nav row */}
          <div className="flex items-center gap-3 pt-5 pb-6">
            <button onClick={onHome} className="flex items-center gap-1.5 text-white/60 hover:text-white text-sm transition-colors">
              <ChevronLeft className="w-4 h-4"/>{t.home}
            </button>
            <div className="flex-1"/>
            <Wordmark dark/>
            <div className="flex-1"/>
            <button onClick={onSignOut}
              className="flex items-center gap-1.5 text-white/60 hover:text-white text-sm transition-colors">
              <LogOut className="w-4 h-4"/>{t.signOut}
            </button>
          </div>

          {/* Profile strip */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 pb-8">
            <div className="w-16 h-16 rounded-2xl overflow-hidden flex items-center justify-center text-white text-2xl font-black shrink-0 shadow-xl border-2 border-white/20"
              style={{ background:"linear-gradient(135deg,#1FA65C,#15803d)" }}>
              {user.avatarUrl
                ? <img src={avatarSrc(user.avatarUrl)} alt="" className="w-full h-full object-cover"/>
                : initials}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl font-black text-white" style={{ fontFamily:"'Poppins',sans-serif" }}>{user.fullName}</h1>
                <div className="flex items-center gap-1 bg-white/15 border border-white/20 rounded-full px-2.5 py-0.5">
                  <BadgeCheck className="w-3.5 h-3.5 text-[#27C96F]"/>
                  <span className="text-[10px] font-black text-white/90 uppercase tracking-wide">{t.verified}</span>
                </div>
              </div>
              <p className="text-white/60 text-sm mt-0.5">
                {[user.phone, user.email].filter(Boolean).join(" · ")}
              </p>
            </div>
            <button onClick={onNewSearch}
              className="h-10 px-5 rounded-xl bg-accent text-white text-sm font-black flex items-center gap-2 hover:bg-[#27C96F] transition-colors shadow-lg">
              <Search className="w-4 h-4"/>{t.newBooking}
            </button>
          </div>

          {/* Stat chips */}
          <div className="flex gap-3 pb-1 overflow-x-auto scrollbar-none">
            {[
              { label:t.statTotalTrips, val: stats ? num(stats.total) : "—",            sub:t.statTotalTripsSub },
              { label:t.statUpcoming,   val: stats ? num(stats.upcoming) : "—",         sub:t.statUpcomingSub   },
              { label:t.statModes,      val: stats ? num(stats.modesUsed) : "—",        sub:t.statModesSub      },
              { label:t.statSpent,      val: stats ? `৳${num(stats.totalSpent)}` : "—", sub:t.statSpentSub      },
            ].map(s=>(
              <div key={s.label} className="bg-white/10 border border-white/15 rounded-2xl px-4 py-3 shrink-0 min-w-[110px]">
                <p className="text-[10px] font-black text-white/50 uppercase tracking-widest">{s.label}</p>
                <p className="text-xl font-black text-white mt-0.5" style={{ fontFamily:"'Poppins',sans-serif" }}>{s.val}</p>
                <p className="text-[10px] text-white/40">{s.sub}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Tab bar — flush to bottom of hero */}
        <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 flex gap-1 mt-4">
          {TABS.map(([key,label,icon,badge])=>(
            <button key={key} onClick={()=>setTab(key)}
              className={`flex items-center gap-2 px-4 sm:px-5 py-3 text-sm font-black rounded-t-xl transition-all whitespace-nowrap ${tab===key?"bg-background text-foreground":"text-white/60 hover:text-white"}`}>
              {icon}{label}
              {badge!==null&&badge>0&&<div className="w-5 h-5 rounded-full bg-accent text-white text-[10px] font-black flex items-center justify-center">{num(badge)}</div>}
            </button>
          ))}
        </div>
      </div>

      {/* Tab content */}
      <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 py-6">

        {/* Upcoming */}
        {tab==="upcoming" && (
          <div className="space-y-4">
            <EmptyOrList>
              {upcoming.length===0 && cancelled.length===0 ? (
                <div className="bg-card rounded-2xl border border-border p-16 text-center shadow-sm">
                  <div className="w-20 h-20 rounded-full bg-input-background flex items-center justify-center mx-auto mb-5">
                    <Calendar className="w-10 h-10 text-foreground/30"/>
                  </div>
                  <h3 className="text-lg font-black text-foreground mb-2">{t.noUpcoming}</h3>
                  <p className="text-sm text-muted-foreground max-w-xs mx-auto mb-6">{t.noUpcomingSub}</p>
                  <button onClick={onNewSearch} className="h-10 px-6 rounded-xl text-white font-black text-sm" style={{ background:"linear-gradient(135deg,#12244A,#1FA65C)" }}>
                    {t.bookATrip}
                  </button>
                </div>
              ) : (
                <>
                  {upcoming.map(t=><TripCard key={t.id} trip={t} onCancel={setCancelTarget}/>)}
                  {cancelled.length>0&&(
                    <div className="mt-6 space-y-3">
                      <p className="text-xs font-black uppercase tracking-widest text-muted-foreground mb-3">{t.cancelledHeading}</p>
                      {cancelled.map(t=><TripCard key={t.id} trip={t}/>)}
                    </div>
                  )}
                </>
              )}
            </EmptyOrList>
          </div>
        )}

        {/* Past trips */}
        {tab==="past" && (
          <div className="space-y-4">
            <EmptyOrList>
              {past.length===0 ? (
                <div className="bg-card rounded-2xl border border-border p-16 text-center shadow-sm">
                  <History className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4"/>
                  <h3 className="text-lg font-black text-foreground mb-2">{t.noHistory}</h3>
                  <p className="text-sm text-muted-foreground">{t.noHistorySub}</p>
                </div>
              ) : (
                pastMonths.map(month=>{
                  const monthTrips = past.filter(t=>{
                    const [, m, y] = t.date.split(" ");
                    return `${m} ${y}` === month;
                  });
                  return(
                    <div key={month}>
                      <div className="flex items-center gap-3 mb-3">
                        <p className="text-xs font-black uppercase tracking-widest text-muted-foreground whitespace-nowrap">{month}</p>
                        <div className="flex-1 h-px bg-border"/>
                        <span className="text-[10px] text-muted-foreground">{fmt(monthTrips.length === 1 ? t.tripOne : t.tripMany, { n: num(monthTrips.length) })}</span>
                      </div>
                      <div className="space-y-3">{monthTrips.map(t=><TripCard key={t.id} trip={t}/>)}</div>
                    </div>
                  );
                })
              )}
            </EmptyOrList>
          </div>
        )}

        {/* Profile */}
        {tab==="profile" && (
          <ProfileTab user={user} onUserUpdate={onUserUpdate}
            isDark={isDark} setIsDark={setIsDark} lang={lang} setLang={setLang}/>
        )}
      </div>

      {/* Cancel modal */}
      {cancelTarget && (
        <CancelModal
          trip={cancelTarget}
          onCancelBooking={async ()=>{
            const { trip } = await api.cancelTrip(cancelTarget.ref);
            setTrips(ts => ts.map(t => t.id === trip.id ? trip : t));
            // The hero chips count cancelled trips differently, so refresh them.
            api.trips().then(({stats}) => setStats(stats)).catch(()=>{});
          }}
          onDone={()=>setCancelTarget(null)}
          onDismiss={()=>setCancelTarget(null)}/>
      )}
    </div>
  );
};

export default DashboardPage;
