import type { SupabaseClient } from "@supabase/supabase-js";
import {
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
    lies<{ trade_id: string; user_id: string }>("journal_trade_bilder", "trade_id,user_id").catch(
      () => [] as { trade_id: string; user_id: string }[],
    ),
    lies<{ id: string; name: string }>("trading_journals", "id,name"),
    lies<KlassischExportTrade & { user_id: string }>(
      "trading_journal_trades",
      "id,user_id,journal_id,trade_date,trade_time,asset,direction,contracts,entry_price,sl_ticks,tp_ticks,result_ticks,result_dollar,rr,strategy,session,order_type,emotion_before,emotion_after,notes,screenshot_storage_key",
    ),
  ]);

  const kontoName = new Map(konten.map((k) => [k.id, k.name]));
  const journalName = new Map(journale.map((j) => [j.id, j.name]));
  const bilderJeTrade = new Map<string, number>();
  for (const b of bilder) bilderJeTrade.set(b.trade_id, (bilderJeTrade.get(b.trade_id) ?? 0) + 1);

  const jeNutzer = new Map<string, { journal: JournalExportTrade[]; klassisch: KlassischExportTrade[]; bilder: number }>();
  const eintrag = (id: string) => {
    let e = jeNutzer.get(id);
    if (!e) jeNutzer.set(id, (e = { journal: [], klassisch: [], bilder: 0 }));
    return e;
  };
  for (const t of trades) eintrag(t.user_id).journal.push(t);
  for (const t of klassisch) eintrag(t.user_id).klassisch.push(t);
  for (const b of bilder) eintrag(b.user_id).bilder += 1;

  return [...jeNutzer.entries()].map(([id, e]) => ({
    userId: id,
    journalAnzahl: e.journal.length,
    klassischAnzahl: e.klassisch.length,
    bilderAnzahl: e.bilder,
    journalCsv: e.journal.length ? journalCsv(e.journal, kontoName, bilderJeTrade) : null,
    klassischCsv: e.klassisch.length ? klassischCsv(e.klassisch, journalName) : null,
  }));
}
