import { NextResponse } from "next/server";
import { normalizeLockedElements } from "@/lib/locked-elements";
import { saveLockedElements } from "@/server/projects";

export const runtime = "nodejs";

export async function PUT(request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const body = (await request.json().catch(() => null)) as { locks?: unknown } | null;
  const locks = normalizeLockedElements(body?.locks);
  if (!locks) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const saved = await saveLockedElements(slug, locks);
  if (!saved) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ locks: saved });
}
