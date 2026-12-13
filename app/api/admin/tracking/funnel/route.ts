import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/supabase/admin-auth";
import { createServiceClient } from "@/lib/supabase/service";
import { ladeFunnelLinks } from "@/lib/tracking/funnel-links";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/admin/tracking/funnel?tage=30 — Tracking-Links für /training und /call (`tage=0`: alles). */
export async function GET(request: NextRequest) {
  const { error } = await requireAdmin();
  if (error) return error;
  const tage = Number(new URL(request.url).searchParams.get("tage") ?? "30");
  const von = Number.isFinite(tage) && tage > 0 ? new Date(Date.now() - Math.min(tage, 3650) * 86_400_000) : null;
  try {
    return NextResponse.json({ ok: true, ...(await ladeFunnelLinks(createServiceClient(), von)) });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}
