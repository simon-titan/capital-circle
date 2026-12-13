import { NextResponse } from "next/server";
import { ladeTermine } from "@/lib/crm/daten";
import { requireCrm } from "@/lib/crm/zugang";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/crm/termine — Analysegespräche der letzten 90 Tage und alle künftigen. */
export async function GET() {
  const { service, error } = await requireCrm();
  if (error) return error;
  try {
    return NextResponse.json({ ok: true, ...(await ladeTermine(service)) });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}
