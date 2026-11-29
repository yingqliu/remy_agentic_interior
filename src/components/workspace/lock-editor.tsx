"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { LockedElement } from "@/lib/types";
import { useT } from "./locale";

type Draft = { originX: number; originY: number; x: number; y: number; w: number; h: number };

function boxFromDrag(originX: number, originY: number, x: number, y: number): Pick<LockedElement, "x" | "y" | "w" | "h"> {
  const left = Math.min(originX, x);
  const top = Math.min(originY, y);
  return {
    x: left,
    y: top,
    w: Math.abs(x - originX),
    h: Math.abs(y - originY),
  };
}

export function LockEditor({
  slug,
  photoSrc,
  photoAlt,
  initial,
}: {
  slug: string;
  photoSrc: string;
  photoAlt: string;
  initial: LockedElement[];
}) {
  const { t } = useT();
  const surface = useRef<HTMLDivElement>(null);
  const draftRef = useRef<Draft | null>(null);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});
  const [locks, setLocks] = useState(initial);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const skipSave = useRef(true);

  useEffect(() => {
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    const ready = locks.filter((lock) => lock.label.trim());
    const handle = window.setTimeout(() => {
      void (async () => {
        setStatus("saving");
        try {
          const response = await fetch(`/api/projects/${slug}/locks`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ locks: ready }),
          });
          if (!response.ok) throw new Error("save");
          setStatus("saved");
        } catch {
          setStatus("error");
        }
      })();
    }, 400);
    return () => window.clearTimeout(handle);
  }, [locks, slug]);

  function point(event: PointerEvent) {
    const rect = surface.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    const x = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
    return { x, y };
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    const start = point(event);
    const next = { originX: start.x, originY: start.y, x: start.x, y: start.y, w: 0, h: 0 };
    draftRef.current = next;
    setDraft(next);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const current = draftRef.current;
    if (!current) return;
    const nextPoint = point(event);
    const next = { ...current, ...boxFromDrag(current.originX, current.originY, nextPoint.x, nextPoint.y) };
    draftRef.current = next;
    setDraft(next);
  }

  function onPointerUp() {
    const current = draftRef.current;
    draftRef.current = null;
    setDraft(null);
    if (!current || current.w < 0.02 || current.h < 0.02) return;
    const id = `lock-${Date.now().toString(36)}`;
    setLocks((prev) => [...prev, { id, label: "", x: current.x, y: current.y, w: current.w, h: current.h }]);
    window.setTimeout(() => inputs.current[id]?.focus(), 0);
  }

  const shown = draft && draft.w > 0 && draft.h > 0 ? [...locks, { id: "draft", label: "", ...draft }] : locks;

  return (
    <div>
      <h3 className="text-sm font-medium">{t("locksTitle")}</h3>
      <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">{t("locksLead")}</p>
      <div
        ref={surface}
        className="relative mt-3 max-w-3xl cursor-crosshair touch-none select-none overflow-hidden rounded-md bg-sand"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <img src={photoSrc} alt={photoAlt} draggable={false} className="block w-full" />
        {shown.map((lock) => (
          <div
            key={lock.id}
            className="pointer-events-none absolute border-2 border-copper bg-copper/20"
            style={{ left: `${lock.x * 100}%`, top: `${lock.y * 100}%`, width: `${lock.w * 100}%`, height: `${lock.h * 100}%` }}
          >
            {lock.label ? (
              <span className="absolute left-0 top-0 max-w-full truncate bg-paper px-1 text-[10px] text-ink">{lock.label}</span>
            ) : null}
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted">{t("locksDraw")}</p>
      <ul className="mt-2 max-w-3xl space-y-2">
        {locks.length === 0 ? <li className="text-xs text-muted">{t("locksEmpty")}</li> : null}
        {locks.map((lock) => (
          <li key={lock.id} className="flex flex-wrap items-center gap-2">
            <label className="text-xs text-muted" htmlFor={`lock-${lock.id}`}>
              {t("locksLabel")}
            </label>
            <input
              id={`lock-${lock.id}`}
              ref={(node) => {
                inputs.current[lock.id] = node;
              }}
              value={lock.label}
              onChange={(event) =>
                setLocks((prev) => prev.map((item) => (item.id === lock.id ? { ...item, label: event.target.value } : item)))
              }
              className="min-w-40 flex-1 rounded-md border border-line bg-paper px-2 py-1 text-sm"
            />
            <span className="text-[10px] text-muted">
              {lock.x.toFixed(2)}, {lock.y.toFixed(2)}, {lock.w.toFixed(2)}×{lock.h.toFixed(2)}
            </span>
            <button
              type="button"
              className="text-xs text-muted underline decoration-line underline-offset-2 hover:text-ink"
              onClick={() => setLocks((prev) => prev.filter((item) => item.id !== lock.id))}
            >
              {t("locksRemove")}
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted">
        {status === "saving" ? t("locksSaving") : status === "saved" ? t("locksSaved") : status === "error" ? t("locksError") : ""}
      </p>
    </div>
  );
}
