import { NextResponse, type NextRequest } from "next/server";
import { istBot } from "@/lib/checkout/vorabruf";
import { createServiceClient } from "@/lib/supabase/service";
import { ermittleKanal } from "@/lib/training/herkunft";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SEITEN = new Set(["training", "call"]);

/**
 * POST /api/tracking/besuch — ein Besuch auf `/training` oder `/call`
 * (Migration 117). Body: `{ seite, sitzung, utm_source?, utm_medium?,
 * utm_campaign?, utm_content?, utm_term?, referrer? }`.
 *
 * Antwortet immer 200 (wie `/api/tracking/funnel`): Eine Statistik darf im
 * Browser keines Besuchers als Fehler auftauchen. Doppelte Sitzungen fängt
 * `unique (seite, sitzung)` ab. Vom Referrer bleibt nur der Host.
 */
export async function POST(request: NextRequest) {
  if (istBot(request.headers.get("user-agent") ?? "")) return NextResponse.json({ ok: true, gespeichert: false });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const t = (v: unknown, max = 150) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
  const seite = t(body?.seite, 20);
  const sitzung = t(body?.sitzung, 80);
  if (!seite || !SEITEN.has(seite) || !sitzung || sitzung === "unknown") return NextResponse.json({ ok: true, gespeichert: false });

  let host: string | null = null;
  try {
    const r = t(body?.referrer, 500);
    host = r ? new URL(r).hostname.toLowerCase().slice(0, 120) : null;
  } catch {
    host = null;
  }
  const zeile = {
    seite,
    sitzung,
    utm_source: t(body?.utm_source, 100),
    utm_medium: t(body?.utm_medium, 100),
    utm_campaign: t(body?.utm_campaign),
    utm_content: t(body?.utm_content),
    utm_term: t(body?.utm_term),
    verweis_host: host,
    kanal: ermittleKanal(t(body?.utm_source, 100), host),
  };
  try {
    const { error } = await createServiceClient().from("funnel_besuche").insert(zeile);
    if (error && error.code !== "23505") {
      if (!/does not exist|schema cache/i.test(error.message)) console.error("[tracking/besuch]", error.message);
      return NextResponse.json({ ok: true, gespeichert: false });
    }
  } catch (err) {
    console.error("[tracking/besuch]", (err as Error).message);
    return NextResponse.json({ ok: true, gespeichert: false });
  }
  return NextResponse.json({ ok: true, gespeichert: true });
}
