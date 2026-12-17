import type { SupabaseClient } from "@supabase/supabase-js";
import {
  bildDateiName,
  journalCsv,
  klassischCsv,
  type JournalExportTrade,
  type KlassischExportTrade,
} from "./export";

/**
 * Lädt das alte Journal (beide Generationen) und baut die CSVs je Schüler.
 *
 * Mit dem Client des Schülers (RLS: nur eigene Zeilen) und `userId` für den
 * eigenen Download, mit dem Service-Client ohne `userId` für den Admin-Export
 * aller Schüler. Nur lesend.
 */

export type JournalExportJeSchueler = {
  userId: string;
  journalAnzahl: number;
  klassischAnzahl: number;
  bilderAnzahl: number;
  journalCsv: string | null;
  klassischCsv: string | null;
  /** Nur mit `mitBildDateien`: jedes Bild mit Pfad im Ordner des Schülers und R2-Schlüssel. */
  bildDateien: { pfad: string; storageKey: string }[];
};

type BildZeile = {
  trade_id: string;
  user_id: string;
  storage_key: string;
  content_type: string | null;
  position: number | null;
  created_at: string | null;
};

const SEITE = 1000;

/** PostgREST liefert höchstens 1000 Zeilen je Abfrage — deshalb seitenweise. */
async function alle<T>(
  abfrage: (von: number, bis: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const out: T[] = [];
  for (let von = 0; ; von += SEITE) {
    const { data, error } = await abfrage(von, von + SEITE - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < SEITE) return out;
  }
}

export async function ladeJournalExport(
  supabase: SupabaseClient,
  userId?: string,
  {
    mitBildDateien = false,
    fehlend = new Set<string>(),
  }: {
    mitBildDateien?: boolean;
    /** R2-Schlüssel, die es nicht (mehr) gibt: kein Dateipfad in der CSV, klassisch „fehlt“. */
    fehlend?: ReadonlySet<string>;
  } = {},
): Promise<JournalExportJeSchueler[]> {
  /** Eine Tabelle, wahlweise auf einen Schüler eingegrenzt, seitenweise nach `id`. */
  const lies = <T,>(tabelle: string, spalten: string) =>
    alle<T>((von, bis) => {
      const q = supabase.from(tabelle).select(spalten);
      return (userId ? q.eq("user_id", userId) : q).order("id").range(von, bis) as unknown as PromiseLike<{
        data: T[] | null;
        error: { message: string } | null;
      }>;
    });

  const [konten, trades, bilder, journale, klassisch] = await Promise.all([
    lies<{ id: string; name: string }>("journal_accounts", "id,name"),
    lies<JournalExportTrade & { user_id: string }>(
      "journal_trades",
      "id,user_id,account_id,source,symbol,contract,direction,qty,entry_price,exit_price,entry_time,exit_time,trade_date,gross_pnl,fees,net_pnl,notes,tags",
    ),
    // Migration 106 fehlt → keine Bilder statt Abbruch.
    lies<BildZeile>("journal_trade_bilder", "trade_id,user_id,storage_key,content_type,position,created_at").catch(
      () => [] as BildZeile[],
    ),
    lies<{ id: string; name: string }>("trading_journals", "id,name"),
    lies<KlassischExportTrade & { user_id: string }>(
      "trading_journal_trades",
      "id,user_id,journal_id,trade_date,trade_time,asset,direction,contracts,entry_price,sl_ticks,tp_ticks,result_ticks,result_dollar,rr,strategy,session,order_type,emotion_before,emotion_after,notes,screenshot_storage_key",
    ),
  ]);

  const kontoName = new Map(konten.map((k) => [k.id, k.name]));
  const journalName = new Map(journale.map((j) => [j.id, j.name]));

  // Bilder je Trade in der Reihenfolge der Galerie (Position, dann Upload-Zeit).
  const bilderSortiert = [...bilder].sort(
    (a, b) =>
      a.trade_id.localeCompare(b.trade_id) ||
      (a.position ?? 0) - (b.position ?? 0) ||
      (a.created_at ?? "").localeCompare(b.created_at ?? ""),
  );
  const bilderJeTrade = new Map<string, number | string[]>();
  const jeNutzer = new Map<
    string,
    { journal: JournalExportTrade[]; klassisch: KlassischExportTrade[]; bilder: number; dateien: { pfad: string; storageKey: string }[] }
  >();
  const eintrag = (id: string) => {
    let e = jeNutzer.get(id);
    if (!e) jeNutzer.set(id, (e = { journal: [], klassisch: [], bilder: 0, dateien: [] }));
    return e;
  };
  for (const t of trades) eintrag(t.user_id).journal.push(t);
  for (const t of klassisch) eintrag(t.user_id).klassisch.push(t);
  for (const b of bilderSortiert) {
    const e = eintrag(b.user_id);
    e.bilder += 1;
    if (!mitBildDateien) {
      bilderJeTrade.set(b.trade_id, ((bilderJeTrade.get(b.trade_id) as number | undefined) ?? 0) + 1);
      continue;
    }
    if (fehlend.has(b.storage_key)) continue;
    const liste = (bilderJeTrade.get(b.trade_id) as string[] | undefined) ?? [];
    const pfad = bildDateiName(b.trade_id, liste.length + 1, b.content_type, b.storage_key);
    liste.push(pfad);
    bilderJeTrade.set(b.trade_id, liste);
    e.dateien.push({ pfad, storageKey: b.storage_key });
  }

  // Klassisch: höchstens ein Screenshot je Trade.
  const screenshotDatei = new Map<string, string>();
  if (mitBildDateien) {
    for (const t of klassisch) {
      if (!t.screenshot_storage_key) continue;
      if (fehlend.has(t.screenshot_storage_key)) {
        screenshotDatei.set(t.id, "fehlt");
        continue;
      }
      const pfad = bildDateiName(t.id, 1, null, t.screenshot_storage_key);
      screenshotDatei.set(t.id, pfad);
      eintrag(t.user_id).dateien.push({ pfad, storageKey: t.screenshot_storage_key });
    }
  }

  return [...jeNutzer.entries()].map(([id, e]) => ({
    userId: id,
    journalAnzahl: e.journal.length,
    klassischAnzahl: e.klassisch.length,
    bilderAnzahl: e.bilder,
    journalCsv: e.journal.length ? journalCsv(e.journal, kontoName, bilderJeTrade) : null,
    klassischCsv: e.klassisch.length ? klassischCsv(e.klassisch, journalName, screenshotDatei) : null,
    bildDateien: e.dateien,
  }));
}
