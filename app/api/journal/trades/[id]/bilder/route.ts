import { NextResponse, type NextRequest } from "next/server";
import type { TradeBild } from "@/lib/journal/bilder";
import { ladeEigenenTrade, tabelleFehlt } from "@/lib/journal/trade-zugriff";
import { getPresignedGetUrl } from "@/lib/storage";

export const runtime = "nodejs";

/*
 * Das alte Journal ist seit 16.12.2026 ein Archiv (nur lesen, siehe
 * `/trading-journal/archiv`). Hochladen und Löschen von Bildern sind deshalb
 * entfernt — die Bilder bleiben in R2 und hier lesbar.
 */

type BildZeile = {
  id: string;
  storage_key: string;
  content_type: string;
  bytes: number | null;
  created_at: string;
};

async function alsTradeBild(zeile: BildZeile): Promise<TradeBild> {
  let url: string | null = null;
  try {
    url = await getPresignedGetUrl(zeile.storage_key, 60 * 60);
  } catch {
    url = null;
  }
  return { id: zeile.id, url, contentType: zeile.content_type, bytes: zeile.bytes, createdAt: zeile.created_at };
}

/** Migration 106 fehlt noch — die Detailansicht zeigt dann einen ruhigen Hinweis. */
function nichtEingerichtet() {
  return NextResponse.json({ ok: false, error: "bilder_nicht_eingerichtet" }, { status: 503 });
}

/** GET /api/journal/trades/[id]/bilder — alle Bilder des Trades mit signierter URL (1 h). */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const zugriff = await ladeEigenenTrade(id);
  if (!zugriff.ok) return zugriff.antwort;

  const { data, error } = await zugriff.supabase
    .from("journal_trade_bilder")
    .select("id,storage_key,content_type,bytes,created_at")
    .eq("trade_id", id)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    if (tabelleFehlt(error)) return nichtEingerichtet();
    console.error("[journal/bilder GET]", error.message);
    return NextResponse.json({ ok: false, error: "load_failed" }, { status: 500 });
  }

  const bilder = await Promise.all(((data ?? []) as BildZeile[]).map(alsTradeBild));
  return NextResponse.json({ ok: true, bilder });
}
