/**
 * CSV-Export des alten Journals (Archiv seit 16.12.2026), damit Schüler und
 * Team die Historie nach DAD Journal übernehmen können — rein, Tests in
 * `export.test.ts`.
 *
 * Zwei Generationen, zwei Dateien, weil die Spalten nicht zusammenpassen:
 *
 * - **journal.csv** — Journal v2 (`journal_trades`, Migration 060): geschlossene
 *   Round-Trips mit Ein- und Ausstieg (Preis und Zeit), Ergebnis in USD.
 * - **klassisch.csv** — klassisches Journal (`trading_journal_trades`,
 *   Migration 041, bis 07/2026): Einstiegspreis, SL/TP und Ergebnis in Ticks,
 *   Ergebnis in $. Einen Ausstiegspreis gibt es dort nicht.
 *
 * Format wie die übrigen Exporte (`lib/finanzen/csv.ts`): UTF-8, Komma, CRLF,
 * Zeitpunkte ISO-8601 in UTC, Zahlen mit Dezimalpunkt, Formel-Escaping.
 * Bilder: Standard ist ihre Anzahl. Mit Bilddateien (Export für die Übernahme
 * nach DAD) steht dort der Pfad je Bild im Ordner `bilder/` des Schülers,
 * mehrere mit `|` getrennt (`bildDateiName`).
 */
import { csv, isoUtc, type Zelle } from "@/lib/finanzen/csv";

export type JournalExportTrade = {
  id: string;
  account_id: string;
  source: string;
  symbol: string;
  contract: string | null;
  direction: string;
  qty: number | string;
  entry_price: number | string;
  exit_price: number | string;
  entry_time: string;
  exit_time: string;
  trade_date: string;
  gross_pnl: number | string;
  fees: number | string | null;
  net_pnl: number | string | null;
  notes: string | null;
  tags: unknown;
};

export type KlassischExportTrade = {
  id: string;
  journal_id: string;
  trade_date: string;
  trade_time: string | null;
  asset: string;
  direction: string;
  contracts: number | string;
  entry_price: number | string | null;
  sl_ticks: number | string;
  tp_ticks: number | string;
  result_ticks: number | string;
  result_dollar: number | string;
  rr: string | null;
  strategy: string;
  session: string | null;
  order_type: string | null;
  emotion_before: string | null;
  emotion_after: string | null;
  notes: string | null;
  screenshot_storage_key: string | null;
};

export const JOURNAL_KOPF = [
  "datum",
  "symbol",
  "kontrakt",
  "richtung",
  "menge",
  "einstieg_preis",
  "einstieg_zeit_utc",
  "ausstieg_preis",
  "ausstieg_zeit_utc",
  "ergebnis_brutto_usd",
  "gebuehren_usd",
  "ergebnis_netto_usd",
  "notizen",
  "tags",
  "bilder",
  "konto",
  "quelle",
  "trade_id",
] as const;

export const KLASSISCH_KOPF = [
  "datum",
  "uhrzeit",
  "symbol",
  "richtung",
  "kontrakte",
  "einstieg_preis",
  "sl_ticks",
  "tp_ticks",
  "ergebnis_ticks",
  "ergebnis_usd",
  "crv",
  "strategie",
  "session",
  "ordertyp",
  "emotion_vorher",
  "emotion_nachher",
  "notizen",
  "screenshot",
  "journal",
  "trade_id",
] as const;

function zahl(v: number | string | null | undefined): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function tagsText(tags: unknown): string {
  return Array.isArray(tags) ? tags.map(String).filter(Boolean).join("; ") : "";
}

function bilderZelle(v: number | readonly string[] | undefined): Zelle {
  if (v === undefined) return 0;
  return typeof v === "number" ? v : v.join("|");
}

const ENDUNG: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/heic": "heic",
  "image/avif": "avif",
};

/**
 * Pfad eines Bildes im Ordner des Schülers: `bilder/<trade_id>_<nr>.<endung>`,
 * `nr` ab 1 in der Reihenfolge des Journals. Die Endung folgt dem echten Format
 * (Content-Type, sonst Endung des Schlüssels), umgewandelt wird nichts.
 */
export function bildDateiName(tradeId: string, nr: number, contentType: string | null, storageKey: string): string {
  const ausKey = /\.([a-z0-9]{2,5})$/i.exec(storageKey)?.[1]?.toLowerCase();
  const endung = ENDUNG[(contentType ?? "").toLowerCase()] ?? (ausKey === "jpeg" ? "jpg" : ausKey) ?? "jpg";
  return `bilder/${tradeId}_${nr}.${endung}`;
}

/** Neueste zuerst wäre fürs Lesen schöner, für einen Import ist chronologisch üblich. */
function chronologisch<T>(rows: readonly T[], schluessel: (r: T) => string): T[] {
  return [...rows].sort((a, b) => schluessel(a).localeCompare(schluessel(b)));
}

export function journalCsv(
  trades: readonly JournalExportTrade[],
  kontoName: ReadonlyMap<string, string>,
  bilderJeTrade: ReadonlyMap<string, number | readonly string[]> = new Map(),
): string {
  const zeilen: Zelle[][] = chronologisch(trades, (t) => t.exit_time || t.trade_date).map((t) => {
    const brutto = zahl(t.gross_pnl);
    const gebuehren = zahl(t.fees);
    const netto = zahl(t.net_pnl) ?? (brutto === null ? null : brutto - (gebuehren ?? 0));
    return [
      t.trade_date,
      t.symbol,
      t.contract,
      t.direction,
      zahl(t.qty),
      zahl(t.entry_price),
      isoUtc(t.entry_time),
      zahl(t.exit_price),
      isoUtc(t.exit_time),
      brutto,
      gebuehren,
      netto,
      t.notes,
      tagsText(t.tags),
      bilderZelle(bilderJeTrade.get(t.id)),
      kontoName.get(t.account_id) ?? "",
      t.source === "tradovate_csv" ? "tradovate_import" : "manuell",
      t.id,
    ];
  });
  return csv(JOURNAL_KOPF, zeilen);
}

export function klassischCsv(
  trades: readonly KlassischExportTrade[],
  journalName: ReadonlyMap<string, string>,
  screenshotDatei: ReadonlyMap<string, string> = new Map(),
): string {
  const zeilen: Zelle[][] = chronologisch(trades, (t) => `${t.trade_date} ${t.trade_time ?? ""}`).map((t) => [
    t.trade_date,
    t.trade_time ? t.trade_time.slice(0, 5) : "",
    t.asset,
    t.direction,
    zahl(t.contracts),
    zahl(t.entry_price),
    zahl(t.sl_ticks),
    zahl(t.tp_ticks),
    zahl(t.result_ticks),
    zahl(t.result_dollar),
    t.rr,
    t.strategy,
    t.session,
    t.order_type,
    t.emotion_before,
    t.emotion_after,
    t.notes,
    screenshotDatei.get(t.id) ?? (t.screenshot_storage_key ? "ja" : "nein"),
    journalName.get(t.journal_id) ?? "",
    t.id,
  ]);
  return csv(KLASSISCH_KOPF, zeilen);
}

/** Dateiname-tauglicher Ordnername je Schüler: lesbar, aber eindeutig über die ID. */
export function ordnerName(email: string | null, userId: string): string {
  const basis = (email ?? "").toLowerCase().replace(/[^a-z0-9@._-]+/g, "_").replace(/^_+|_+$/g, "");
  return basis ? `${basis}_${userId.slice(0, 8)}` : userId;
}
