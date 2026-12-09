"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale } from "@/lib/i18n/LocaleProvider";
import { pill } from "@/components/brand/styles";

/** Width and height of the on-screen frame, in CSS pixels. */
const VIEW = 280;
const MAX_ZOOM = 4;

const TEXT = {
  id: {
    title: "Atur posisi gambar",
    hint: "Geser gambar untuk mengatur posisinya, lalu perbesar atau perkecil supaya pas di lingkaran.",
    zoom: "Perbesaran",
    reset: "Atur ulang",
    cancel: "Batal",
    use: "Pakai gambar ini",
    busy: "Memproses…",
    bad: "Format gambar tidak didukung. Pakai JPG atau PNG.",
  },
  en: {
    title: "Adjust the picture",
    hint: "Drag the picture to move it, then zoom in or out so it fits the circle.",
    zoom: "Zoom",
    reset: "Reset",
    cancel: "Cancel",
    use: "Use this picture",
    busy: "Processing…",
    bad: "This image format isn't supported. Use JPG or PNG.",
  },
} as const;

/**
 * Lets the person place a picture in a round slot before it is uploaded
 * (owner, 9 Dec 2026): drag to move, zoom with the slider, the mouse wheel
 * or two fingers. Zooming out past "fill" shows the whole picture with white
 * around it, for a wide logo. The result is a square JPEG of `size` pixels
 * whose inscribed circle is exactly what the frame showed, so any round slot
 * that shows it with object-cover or object-contain matches the preview.
 */
export function CircleCropDialog({ file, size, onCancel, onDone }: {
  file: File;
  /** Side of the square JPEG that comes out, in pixels. */
  size: number;
  onCancel: () => void;
  onDone: (blob: Blob) => void | Promise<void>;
}) {
  const locale = useLocale();
  const tx = TEXT[locale === "en" ? "en" : "id"];
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bmpRef = useRef<ImageBitmap | null>(null);
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // zoom is relative to "cover" (1 = the shorter side fills the frame);
  // cx, cy are the picture's pixel under the frame's centre.
  const [view, setView] = useState({ zoom: 1, cx: 0, cy: 0 });

  // Decode once; createImageBitmap applies EXIF orientation.
  useEffect(() => {
    let cancelled = false;
    createImageBitmap(file).then((bmp) => {
      if (cancelled) { bmp.close(); return; }
      bmpRef.current = bmp;
      setDims({ w: bmp.width, h: bmp.height });
      setView({ zoom: 1, cx: bmp.width / 2, cy: bmp.height / 2 });
    }).catch(() => { if (!cancelled) setError(tx.bad); });
    return () => {
      cancelled = true;
      bmpRef.current?.close();
      bmpRef.current = null;
    };
  }, [file, tx.bad]);

  // Focus the frame once the picture is in, so arrows and Escape work at once.
  useEffect(() => { if (dims) canvasRef.current?.focus(); }, [dims]);

  const minZoom = dims ? Math.min(dims.w, dims.h) / Math.max(dims.w, dims.h) : 1;
  const scaleOf = useCallback((zoom: number) => (dims ? (VIEW / Math.min(dims.w, dims.h)) * zoom : 1), [dims]);

  /** Keeps the frame covered when the picture is bigger than it, and the picture inside the frame when smaller. */
  const clamp = useCallback((v: { zoom: number; cx: number; cy: number }) => {
    if (!dims) return v;
    const zoom = Math.min(MAX_ZOOM, Math.max(minZoom, v.zoom));
    const half = VIEW / 2 / scaleOf(zoom);
    const axis = (c: number, len: number) => {
      const lo = Math.min(half, len - half), hi = Math.max(half, len - half);
      return Math.min(hi, Math.max(lo, c));
    };
    return { zoom, cx: axis(v.cx, dims.w), cy: axis(v.cy, dims.h) };
  }, [dims, minZoom, scaleOf]);

  // Draw the frame: the picture, then the area outside the circle dimmed.
  useEffect(() => {
    const canvas = canvasRef.current, bmp = bmpRef.current;
    if (!canvas || !bmp || !dims) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = VIEW * dpr; canvas.height = VIEW * dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paint(ctx, bmp, VIEW, scaleOf(view.zoom), view.cx, view.cy);
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.beginPath();
    ctx.rect(0, 0, VIEW, VIEW);
    ctx.arc(VIEW / 2, VIEW / 2, VIEW / 2, 0, Math.PI * 2, true);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(VIEW / 2, VIEW / 2, VIEW / 2 - 1, 0, Math.PI * 2);
    ctx.stroke();
  }, [dims, view, scaleOf]);

  // Drag with one pointer, pinch with two.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; zoom: number } | null>(null);
  const distance = () => {
    const [a, b] = [...pointers.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) pinch.current = { dist: distance(), zoom: view.zoom };
  }
  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size >= 2 && pinch.current) {
      const p = pinch.current;
      const d = distance();
      setView((v) => clamp({ ...v, zoom: p.zoom * (d / p.dist) }));
      return;
    }
    const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
    setView((v) => {
      const s = scaleOf(v.zoom);
      return clamp({ ...v, cx: v.cx - dx / s, cy: v.cy - dy / s });
    });
  }
  function onPointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
  }

  // The wheel needs a non-passive listener to keep the page from scrolling.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setView((v) => clamp({ ...v, zoom: v.zoom * Math.exp(-e.deltaY * 0.0015) }));
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [clamp, dims]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") { e.stopPropagation(); onCancel(); return; }
    if (e.target !== canvasRef.current) return;
    const step = 10;
    const move: Record<string, [number, number]> = {
      ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step],
    };
    if (move[e.key]) {
      e.preventDefault();
      const [dx, dy] = move[e.key];
      setView((v) => { const s = scaleOf(v.zoom); return clamp({ ...v, cx: v.cx - dx / s, cy: v.cy - dy / s }); });
    } else if (e.key === "+" || e.key === "=") {
      e.preventDefault(); setView((v) => clamp({ ...v, zoom: v.zoom * 1.1 }));
    } else if (e.key === "-") {
      e.preventDefault(); setView((v) => clamp({ ...v, zoom: v.zoom / 1.1 }));
    }
  }

  async function confirm() {
    const bmp = bmpRef.current;
    if (!bmp || !dims) return;
    setBusy(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = size; canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error(tx.bad);
      ctx.imageSmoothingQuality = "high";
      paint(ctx, bmp, size, scaleOf(view.zoom) * (size / VIEW), view.cx, view.cy);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.9));
      if (!blob) throw new Error(tx.bad);
      await onDone(blob);
    } catch (err) {
      setError(err instanceof Error ? err.message : tx.bad);
      setBusy(false);
    }
  }

  const ready = !!dims && !error;
  return (
    <div className="fixed inset-0 z-[100] bg-black/50 flex items-center justify-center p-4"
      onKeyDown={onKeyDown} data-circle-crop>
      <div role="dialog" aria-modal="true" aria-labelledby="circle-crop-title"
        className="bg-white rounded-3xl shadow-lift w-full max-w-sm p-6">
        <h2 id="circle-crop-title" className="text-base font-bold text-ink">{tx.title}</h2>
        <p className="text-xs text-ink-3 mt-1 mb-4">{tx.hint}</p>

        <div className="mx-auto rounded-2xl overflow-hidden bg-canvas" style={{ width: VIEW, height: VIEW }}>
          <canvas ref={canvasRef} tabIndex={0} aria-label={tx.hint}
            style={{ width: VIEW, height: VIEW, touchAction: "none" }}
            className={`block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${ready ? "cursor-grab active:cursor-grabbing" : ""}`}
            onPointerDown={onPointerDown} onPointerMove={onPointerMove}
            onPointerUp={onPointerUp} onPointerCancel={onPointerUp} data-crop-frame />
        </div>

        <div className="flex items-center gap-3 mt-4">
          <span className="material-symbols-outlined text-lg text-ink-3" aria-hidden>zoom_out</span>
          <input type="range" min={minZoom} max={MAX_ZOOM} step={0.01} value={view.zoom} disabled={!ready}
            onChange={(e) => { const zoom = Number(e.currentTarget.value); setView((v) => clamp({ ...v, zoom })); }}
            aria-label={tx.zoom} className="flex-1 accent-brand" data-crop-zoom />
          <span className="material-symbols-outlined text-lg text-ink-3" aria-hidden>zoom_in</span>
        </div>
        <button type="button" disabled={!ready}
          onClick={() => dims && setView({ zoom: 1, cx: dims.w / 2, cy: dims.h / 2 })}
          className="mt-1 text-xs text-ink-3 hover:text-ink-2 underline disabled:opacity-50">{tx.reset}</button>

        {error && <p role="alert" className="text-sm text-red-700 mt-3">{error}</p>}

        <div className="flex justify-end gap-2 mt-5">
          <button type="button" onClick={onCancel} disabled={busy}
            className="rounded-full px-4 py-2.5 text-sm font-semibold text-ink-2 hover:bg-canvas disabled:opacity-50">{tx.cancel}</button>
          <button type="button" onClick={confirm} disabled={!ready || busy} className={pill.primarySm} data-crop-confirm>
            {busy ? tx.busy : tx.use}
          </button>
        </div>
      </div>
    </div>
  );
}

/** White square of side `side`, with the picture drawn at `scale` so that (cx, cy) lands in the middle. */
function paint(ctx: CanvasRenderingContext2D, bmp: ImageBitmap, side: number, scale: number, cx: number, cy: number) {
  ctx.fillStyle = "#fff"; // JPEG has no transparency; white suits logos
  ctx.fillRect(0, 0, side, side);
  ctx.drawImage(bmp, side / 2 - cx * scale, side / 2 - cy * scale, bmp.width * scale, bmp.height * scale);
}
