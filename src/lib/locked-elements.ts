import type { LockedElement } from "@/lib/types";

export const BASE_EDIT_INSTRUCTION =
  "The reference photo is the base. The result is an edit of that photo, never a new scene. Anything not explicitly asked to change stays exactly as in the original.";

function numberInUnit(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.round(value * 10000) / 10000;
}

/** Returns null when the payload is not a list of labeled boxes. */
export function normalizeLockedElements(input: unknown): LockedElement[] | null {
  if (!Array.isArray(input) || input.length > 24) return null;
  const locks: LockedElement[] = [];
  for (const item of input) {
    if (!item || typeof item !== "object") return null;
    const row = item as { id?: unknown; label?: unknown; x?: unknown; y?: unknown; w?: unknown; h?: unknown };
    const label = typeof row.label === "string" ? row.label.trim() : "";
    if (!label || label.length > 80) return null;
    const x = numberInUnit(row.x);
    const y = numberInUnit(row.y);
    const w = numberInUnit(row.w);
    const h = numberInUnit(row.h);
    if (x == null || y == null || w == null || h == null) return null;
    if (x < 0 || y < 0 || w <= 0 || h <= 0 || x + w > 1.001 || y + h > 1.001) return null;
    const id = typeof row.id === "string" && row.id.trim() ? row.id.trim().slice(0, 40) : `lock-${locks.length + 1}`;
    locks.push({ id, label, x, y, w, h });
  }
  return locks;
}

export function readLockedElements(value: unknown): LockedElement[] {
  return normalizeLockedElements(value) ?? [];
}

/** Text-only. Coordinates are not drawn onto the photo sent to the model. */
export function lockedElementsBlock(locks: readonly LockedElement[]): string | null {
  if (locks.length === 0) return null;
  const lines = locks.map((lock) => {
    const box = `x=${lock.x.toFixed(2)} y=${lock.y.toFixed(2)} w=${lock.w.toFixed(2)} h=${lock.h.toFixed(2)}`;
    return `- ${lock.label}: box ${box} (normalized 0–1 from the top-left of the reference photo).`;
  });
  return [
    "LOCKED ELEMENTS:",
    "These locked regions must not move, resize, or change shape. They override any scheme instruction that conflicts with them. The boxes are coordinates in this text only; do not draw them onto the image.",
    ...lines,
  ].join("\n");
}
