"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";

/**
 * A select you can type into: for picking a member when a site has many
 * (owner, 3 Dec 2026). The chosen value is posted in a hidden input under
 * `name`, so a form reads it exactly as it read the plain <select> before.
 */
export function SearchSelect({
  name, options, value, onChange, required, placeholder = "Ketik untuk mencari…", className = "", emptyLabel,
}: {
  name: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  placeholder?: string;
  /** Input classes (the form's field style). */
  className?: string;
  /** When set, an option with value "" leads the list (e.g. "— bukan member —"). */
  emptyLabel?: string;
}) {
  const chosen = options.find((o) => o.value === value) ?? null;
  const [q, setQ] = useState(chosen?.label ?? "");
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  // Follow a value changed from outside (a reset, a parent clearing it):
  // adjusted during render, not in an effect.
  const [seen, setSeen] = useState(chosen?.label ?? "");
  if ((chosen?.label ?? "") !== seen) {
    setSeen(chosen?.label ?? "");
    if (chosen) setQ(chosen.label);
  }
  const listId = useId();

  useEffect(() => {
    inputRef.current?.setCustomValidity(required && !value ? "Pilih salah satu dari daftar." : "");
  }, [required, value]);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (!boxRef.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const all = chosen && q === chosen.label ? options : options.filter((o) => o.label.toLowerCase().includes(needle));
    return emptyLabel !== undefined ? [{ value: "", label: emptyLabel }, ...all] : all;
  }, [q, options, chosen, emptyLabel]);

  function pick(o: { value: string; label: string }) {
    onChange(o.value);
    setQ(o.value ? o.label : "");
    setOpen(false);
  }

  return (
    <div ref={boxRef} className="relative">
      <input type="hidden" name={name} value={value} />
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        value={q}
        placeholder={emptyLabel && !value ? emptyLabel : placeholder}
        onFocus={(e) => { setOpen(true); e.currentTarget.select(); }}
        onChange={(e) => {
          setQ(e.target.value); setOpen(true); setHi(0);
          if (value) onChange("");
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setHi((h) => Math.min(h + 1, list.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
          else if (e.key === "Enter" && open && list[hi]) { e.preventDefault(); pick(list[hi]); }
          else if (e.key === "Escape") setOpen(false);
        }}
        className={className}
      />
      {open && (
        <ul id={listId} role="listbox" className="absolute z-20 mt-1 w-full max-h-64 overflow-y-auto bg-white border border-line-strong rounded-lg shadow-lift text-sm">
          {list.length === 0 ? (
            <li className="px-3 py-2 text-ink-3">Tidak ada yang cocok.</li>
          ) : list.map((o, i) => (
            <li
              key={o.value || "__empty"}
              role="option"
              aria-selected={o.value === value}
              onMouseDown={(e) => { e.preventDefault(); pick(o); }}
              onMouseEnter={() => setHi(i)}
              className={`px-3 py-2 cursor-pointer ${i === hi ? "bg-cream-2" : ""} ${o.value === value ? "font-semibold text-ink" : "text-ink-2"} ${o.value === "" ? "text-ink-3" : ""}`}
            >
              {o.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
