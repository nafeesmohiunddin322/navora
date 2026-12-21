import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";

export interface DropdownOption { value: string; label: string; sub?: string }

/** Lets call sites pass either plain strings or {value,label} pairs. */
const normalize = (options: (DropdownOption | string)[]): DropdownOption[] =>
  options.map(o => (typeof o === "string" ? { value: o, label: o } : o));

/**
 * A single, branded replacement for every native `<select>` on the site.
 * Native selects can't be styled once open — the browser owns that popup —
 * so anywhere the app needs a picker that actually looks like the rest of
 * the design, it renders through here instead.
 */
export const Dropdown = ({
  value, onChange, options, icon, placeholder = "Select…",
  searchable, searchPlaceholder = "Search…", disabled, className = "", heightClass = "h-12",
  variant = "field", label,
}: {
  /** "segment" renders a borderless, label-inside trigger for joined search bars. */
  variant?: "field" | "segment";
  /** Shown inside the trigger in the "segment" variant. */
  label?: string;
  value: string;
  onChange: (v: string) => void;
  options: (DropdownOption | string)[];
  icon?: React.ReactNode;
  placeholder?: string;
  /** Defaults to on once there are enough options that scanning helps. */
  searchable?: boolean;
  searchPlaceholder?: string;
  disabled?: boolean;
  className?: string;
  /** Trigger height, for compact contexts sitting next to shorter controls. */
  heightClass?: string;
}) => {
  const opts = useMemo(() => normalize(options), [options]);
  const showSearch = searchable ?? opts.length > 6;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);

  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const selected = opts.find(o => o.value === value);
  const filtered = useMemo(() => {
    if (!showSearch || !query.trim()) return opts;
    const q = query.trim().toLowerCase();
    return opts.filter(o => o.label.toLowerCase().includes(q) || o.sub?.toLowerCase().includes(q));
  }, [opts, query, showSearch]);

  const openMenu = () => {
    if (disabled) return;
    setOpen(true);
    setQuery("");
    setActiveIndex(Math.max(0, opts.findIndex(o => o.value === value)));
  };
  const closeMenu = () => setOpen(false);
  const choose = (v: string) => { onChange(v); closeMenu(); };

  // Click-outside + Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) closeMenu();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeMenu(); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (open && showSearch) searchRef.current?.focus();
  }, [open, showSearch]);

  useEffect(() => {
    if (open) setActiveIndex(i => Math.min(Math.max(i, 0), Math.max(filtered.length - 1, 0)));
  }, [filtered.length, open]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    listRef.current?.querySelector<HTMLElement>(`[data-idx="${activeIndex}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") { e.preventDefault(); openMenu(); }
      return;
    }
    if (e.key === "ArrowDown") { e.preventDefault(); setActiveIndex(i => Math.min(i + 1, filtered.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActiveIndex(i => Math.max(i - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); if (filtered[activeIndex]) choose(filtered[activeIndex].value); }
  };

  return (
    <div ref={rootRef} className={`relative ${className}`} onKeyDown={onKeyDown}>
      {variant === "segment" ? (
      <button type="button" disabled={disabled} onClick={() => (open ? closeMenu() : openMenu())}
        className={`w-full h-[76px] flex items-center gap-3 rounded-2xl px-4 text-left transition-colors duration-200 ${
          disabled ? "cursor-not-allowed opacity-60" : open ? "bg-surface-warm-active" : "hover:bg-surface-warm-hover"
        }`}>
        {icon && <span className="shrink-0 w-9 h-9 rounded-full bg-primary/[0.05] flex items-center justify-center">{icon}</span>}
        <span className="flex-1 min-w-0">
          {label && <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-foreground/45 mb-0.5">{label}</span>}
          <span className={`block truncate text-[15px] font-semibold ${selected ? "text-foreground" : "text-muted-foreground"}`}>
            {selected ? selected.label : placeholder}
          </span>
          {selected?.sub && <span className="block truncate text-[11px] text-foreground/50">{selected.sub}</span>}
        </span>
        <ChevronDown className={`w-4 h-4 text-foreground/35 shrink-0 transition-transform duration-200 ${open ? "rotate-180 text-accent" : ""}`}/>
      </button>
      ) : (
      <button type="button" disabled={disabled} onClick={() => (open ? closeMenu() : openMenu())}
        className={`w-full ${heightClass} flex items-center gap-2 rounded-xl border px-3.5 text-left transition-all duration-150 ${
          disabled ? "bg-muted/50 border-border cursor-not-allowed opacity-60"
          : open ? "bg-card border-accent ring-2 ring-accent/15 shadow-sm"
          : "bg-background border-border hover:border-accent/50"
        }`}>
        {icon && <span className="shrink-0 flex items-center">{icon}</span>}
        <span className={`flex-1 min-w-0 truncate text-sm font-medium ${selected ? "text-foreground" : "text-muted-foreground"}`}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform duration-200 ${open ? "rotate-180 text-accent" : ""}`}/>
      </button>
      )}

      {open && (
        <>
        {/* A plain CSS keyframe animation, not a React-state-driven transition:
            it runs the instant the panel mounts, with no dependency on a
            requestAnimationFrame callback landing before the next paint —
            rAF is throttled on backgrounded/unfocused tabs, which would
            otherwise leave the panel stuck at its pre-entrance opacity. */}
        <style>{`@keyframes dd-in { from { opacity:0; transform:scale(0.96) translateY(-4px); } to { opacity:1; transform:scale(1) translateY(0); } }`}</style>
        <div
          className={`absolute left-0 right-0 mt-2 z-50 bg-card rounded-2xl border border-border overflow-hidden origin-top ${variant === "segment" ? "min-w-[260px]" : ""}`}
          style={{ boxShadow: "0 16px 40px rgba(18,36,74,0.16), 0 4px 12px rgba(18,36,74,0.06)", animation: "dd-in 0.16s ease" }}>
          {showSearch && (
            <div className="p-2 border-b border-border">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"/>
                <input ref={searchRef} value={query} onChange={e => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="w-full h-9 pl-8 pr-3 rounded-lg bg-background border border-transparent focus:border-accent/40 text-sm outline-none placeholder:text-muted-foreground/70"/>
              </div>
            </div>
          )}
          <div ref={listRef} className="max-h-64 overflow-y-auto p-1.5">
            {filtered.length === 0 ? (
              <p className="text-center text-xs text-muted-foreground py-6">No matches</p>
            ) : filtered.map((o, i) => {
              const isSelected = o.value === value;
              const isActive = i === activeIndex;
              return (
                <button key={o.value} type="button" data-idx={i}
                  onMouseEnter={() => setActiveIndex(i)}
                  onClick={() => choose(o.value)}
                  className={`w-full flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm transition-colors duration-100 ${
                    isSelected ? "bg-emerald-50 dark:bg-emerald-500/10 text-foreground font-bold"
                    : isActive ? "bg-background text-foreground"
                    : "text-foreground"
                  }`}>
                  <span className="flex-1 min-w-0 truncate">
                    {o.label}
                    {o.sub && <span className="ml-1.5 text-xs text-muted-foreground font-normal">{o.sub}</span>}
                  </span>
                  {isSelected && <Check className="w-4 h-4 text-accent shrink-0"/>}
                </button>
              );
            })}
          </div>
        </div>
        </>
      )}
    </div>
  );
};

export default Dropdown;
