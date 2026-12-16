import { NextResponse, type NextRequest } from "next/server";
import { ladeJournalExport } from "@/lib/journal/export-laden";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/journal/export?art=journal|klassisch — der eigene Stand des alten
 * Journals als CSV (Archiv seit 16.12.2026). Nur Anmeldung nötig: Es sind die
 * eigenen Daten, RLS liefert ohnehin nur eigene Zeilen.
 */
export async function GET(request: NextRequest) {
  const art = request.nextUrl.searchParams.get("art") === "klassisch" ? "klassisch" : "journal";

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });

  let inhalt: string | null;
  try {
    const [eigen] = await ladeJournalExport(supabase, auth.user.id);
    inhalt = (art === "klassisch" ? eigen?.klassischCsv : eigen?.journalCsv) ?? null;
  } catch (e) {
    console.error("[journal/export]", e instanceof Error ? e.message : e);
    return NextResponse.json({ ok: false, error: "export_failed" }, { status: 500 });
  }
  if (!inhalt) return NextResponse.json({ ok: false, error: "keine_trades" }, { status: 404 });

  const datum = new Date().toISOString().slice(0, 10);
  const datei = `${art === "klassisch" ? "klassisches-journal" : "trading-journal"}-${datum}.csv`;
  return new NextResponse(inhalt, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${datei}"`,
      "Cache-Control": "no-store",
    },
  });
}
