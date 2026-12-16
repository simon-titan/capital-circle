import { NextResponse } from "next/server";
import { csv } from "@/lib/finanzen/csv";
import { zipStored, type ZipDatei } from "@/lib/finanzen/zip";
import { ordnerName } from "@/lib/journal/export";
import { ladeJournalExport } from "@/lib/journal/export-laden";
import { requireAdmin } from "@/lib/supabase/admin-auth";
import { createServiceClient } from "@/lib/supabase/service";
import { ladeAuthInfos } from "@/lib/training/board";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/admin/journal-export — das alte Journal aller Schüler als ZIP, ein
 * Ordner je Schüler mit `journal.csv` (v2) und/oder `klassisch.csv` (v1), dazu
 * `uebersicht.csv`. Für die Übernahme nach DAD Journal (16.12.2026). Nur lesend.
 */
export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  const service = createServiceClient();
  let daten;
  try {
    daten = await ladeJournalExport(service);
  } catch (e) {
    console.error("[admin/journal-export]", e instanceof Error ? e.message : e);
    return NextResponse.json({ ok: false, error: "export_failed" }, { status: 500 });
  }

  const ids = new Set(daten.map((d) => d.userId));
  const [auth, { data: profile }] = await Promise.all([
    ladeAuthInfos(service, ids),
    service.from("profiles").select("id,full_name").in("id", [...ids]),
  ]);
  const name = new Map(((profile ?? []) as { id: string; full_name: string | null }[]).map((p) => [p.id, p.full_name]));

  const enc = new TextEncoder();
  const dateien: ZipDatei[] = [];
  const uebersicht = daten
    .sort((a, b) => (auth.get(a.userId)?.email ?? "").localeCompare(auth.get(b.userId)?.email ?? ""))
    .map((d) => {
      const email = auth.get(d.userId)?.email ?? null;
      const ordner = ordnerName(email, d.userId);
      if (d.journalCsv) dateien.push({ name: `${ordner}/journal.csv`, daten: enc.encode(d.journalCsv) });
      if (d.klassischCsv) dateien.push({ name: `${ordner}/klassisch.csv`, daten: enc.encode(d.klassischCsv) });
      return [d.userId, email, name.get(d.userId) ?? null, ordner, d.journalAnzahl, d.klassischAnzahl, d.bilderAnzahl];
    });
  dateien.unshift({
    name: "uebersicht.csv",
    daten: enc.encode(
      csv(["user_id", "email", "name", "ordner", "trades_journal", "trades_klassisch", "bilder"], uebersicht),
    ),
  });

  const datum = new Date().toISOString().slice(0, 10);
  return new NextResponse(Buffer.from(zipStored(dateien)), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="journal-export-${datum}.zip"`,
      "Cache-Control": "no-store",
    },
  });
}
