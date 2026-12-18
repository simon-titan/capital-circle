import assert from "node:assert/strict";
import { test } from "node:test";
import jwt from "jsonwebtoken";
import { dadAppAdresse, dadJournalAdresse, dadSitzungAblauf, dadSsoToken, DAD_JOURNAL_URL } from "../dad-journal";
import { bildDateiName, journalCsv, klassischCsv, ordnerName, type JournalExportTrade, type KlassischExportTrade } from "./export";

const v2 = (over: Partial<JournalExportTrade> = {}): JournalExportTrade => ({
  id: "t1",
  account_id: "a1",
  source: "tradovate_csv",
  symbol: "MNQ",
  contract: "MNQZ6",
  direction: "long",
  qty: "2",
  entry_price: "21000.25",
  exit_price: "21010.5",
  entry_time: "2026-10-01T13:30:00+00:00",
  exit_time: "2026-10-01T13:45:10+00:00",
  trade_date: "2026-10-01",
  gross_pnl: "41",
  fees: null,
  net_pnl: "41",
  notes: 'Guter Trade, "sauber"\nzweite Zeile',
  tags: ["A+", "Open"],
  ...over,
});

test("journal.csv: Kopf, Werte, Quoting, chronologisch", () => {
  const out = journalCsv(
    [v2({ id: "t2", exit_time: "2026-10-02T10:00:00Z", trade_date: "2026-10-02", notes: "=SUMME(A1)" }), v2()],
    new Map([["a1", "Eigenkapital"]]),
    new Map([["t1", 3]]),
  );
  const zeilen = out.trimEnd().split("\r\n");
  assert.equal(zeilen[0].split(",")[0], "datum");
  assert.ok(zeilen[1].startsWith("2026-10-01,MNQ,MNQZ6,long,2,21000.25,2026-10-01T13:30:00.000Z,21010.5,2026-10-01T13:45:10.000Z,41,,41,"));
  assert.ok(zeilen[1].includes('"Guter Trade, ""sauber""\nzweite Zeile"') || out.includes('"Guter Trade, ""sauber""\nzweite Zeile"'));
  assert.ok(out.includes("A+; Open,3,Eigenkapital,tradovate_import,t1"));
  // Formel-Escaping
  assert.ok(out.includes("'=SUMME(A1)"));
});

test("journal.csv: netto fällt auf brutto − Gebühren zurück", () => {
  const out = journalCsv([v2({ net_pnl: null, gross_pnl: 50, fees: 4.5 })], new Map());
  assert.ok(out.includes(",50,4.5,45.5,"));
});

test("klassisch.csv: Ticks, Uhrzeit gekürzt, Screenshot als ja/nein", () => {
  const t: KlassischExportTrade = {
    id: "k1",
    journal_id: "j1",
    trade_date: "2026-05-04",
    trade_time: "09:31:00",
    asset: "NQ",
    direction: "short",
    contracts: 1,
    entry_price: null,
    sl_ticks: 20,
    tp_ticks: 40,
    result_ticks: -20,
    result_dollar: -100,
    rr: "1:2",
    strategy: "Scalp",
    session: "NY",
    order_type: null,
    emotion_before: "ruhig",
    emotion_after: null,
    notes: null,
    screenshot_storage_key: "trading-journal/x/y.png",
  };
  const out = klassischCsv([t], new Map([["j1", "Eigenkapital"]]));
  assert.equal(out.split("\r\n")[1], "2026-05-04,09:31,NQ,short,1,,20,40,-20,-100,1:2,Scalp,NY,,ruhig,,,ja,Eigenkapital,k1");
});

test("ordnerName: lesbar und eindeutig", () => {
  assert.equal(ordnerName("Max.Muster@Example.de", "12345678-aaaa"), "max.muster@example.de_12345678");
  assert.equal(ordnerName(null, "abc"), "abc");
});

test("DAD-SSO: HS256, sub = User-ID, 5 Minuten, nur mit bestätigter E-Mail", () => {
  const secret = "test-secret";
  const nutzer = { id: "uuid-1", email: "a@b.de", name: "Max", emailBestaetigt: true };
  const token = dadSsoToken(nutzer, secret);
  assert.ok(token);
  const p = jwt.verify(token, secret, { algorithms: ["HS256"] }) as jwt.JwtPayload;
  assert.equal(p.sub, "uuid-1");
  assert.equal(p.email, "a@b.de");
  assert.equal(p.name, "Max");
  assert.equal((p.exp ?? 0) - (p.iat ?? 0), 300);
  assert.equal(dadSsoToken({ ...nutzer, emailBestaetigt: false }, secret), null);
  assert.equal(dadSsoToken(nutzer, ""), null);
  assert.equal(dadSsoToken({ ...nutzer, name: " " }, secret) !== null, true);
});

test("DAD-Adresse ohne Secret: normale Anmeldung", async () => {
  const vorher = process.env.DAD_SSO_SECRET;
  delete process.env.DAD_SSO_SECRET;
  const nieAufrufen = (() => {
    throw new Error("ohne Token kein Netz");
  }) as unknown as typeof fetch;
  assert.deepEqual(await dadJournalAdresse({ id: "u", email: "a@b.de", name: null, emailBestaetigt: true }, nieAufrufen), {
    src: DAD_JOURNAL_URL,
    sso: false,
    direkt: false,
  });
  if (vorher !== undefined) process.env.DAD_SSO_SECRET = vorher;
});

/** Nachgebautes DAD: antwortet je Funktion mit dem gegebenen JSON. */
function dadAttrappe(antworten: {
  sso?: unknown;
  uebergabe?: unknown | ((token: string) => unknown);
  schein?: string | null;
  ssoVerboten?: boolean;
}): typeof fetch {
  return (async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    if (u.endsWith("/capital-circle/journal")) {
      return new Response(null, { status: 302, headers: antworten.schein ? { location: `/plattform?p=EMRE&z=${antworten.schein}` } : {} });
    }
    const body = JSON.parse(String(init?.body ?? "{}"));
    if (u.endsWith("/partner-sso")) {
      assert.ok(!antworten.ssoVerboten, "gemerkte Sitzung: kein partner-sso");
      assert.equal(body.code, "EMRE");
      assert.ok(body.sso);
      return Response.json(antworten.sso ?? {});
    }
    if (u.endsWith("/auth")) {
      assert.equal(body.action, "uebergabe");
      const u2 = antworten.uebergabe;
      return Response.json((typeof u2 === "function" ? u2(body.token) : u2) ?? {});
    }
    throw new Error("unerwartet: " + u);
  }) as typeof fetch;
}

test("DAD-Adresse: immer das komplette Journal, angemeldet über Übergabe-Code", async () => {
  const vorher = process.env.DAD_SSO_SECRET;
  process.env.DAD_SSO_SECRET = "test-secret";
  const nutzer = { id: "u", email: "a@b.de", name: "Max", emailBestaetigt: true };
  try {
    const a = await dadJournalAdresse(nutzer, dadAttrappe({ sso: { ok: true, token: "t" }, uebergabe: { ok: true, code: "c1" }, schein: "s.1" }));
    assert.deepEqual(a, { src: "https://dad-journal.de/app?einbettung=1&code=EMRE&z=s.1&uebergabe=c1", sso: true, direkt: true, sitzung: "t" });
    // Ohne Schein trotzdem direkt, einbettung=1 bleibt (sonst X-Frame-Options: DENY)
    const b = await dadJournalAdresse(nutzer, dadAttrappe({ sso: { ok: true, token: "t" }, uebergabe: { ok: true, code: "c2" }, schein: null }));
    assert.equal(b.src, "https://dad-journal.de/app?einbettung=1&code=EMRE&uebergabe=c2");
    // Bestehendes DAD-Konto: einmal verknüpfen über den Partner-Weg
    const c = await dadJournalAdresse(nutzer, dadAttrappe({ sso: { verknuepfen: true, email: "a@b.de" } }));
    assert.equal(c.direkt, false);
    assert.ok(c.src.startsWith(DAD_JOURNAL_URL + "?sso="));
    // DAD nicht erreichbar: Partner-Weg statt Fehler
    const kaputt = (async () => {
      throw new Error("netz");
    }) as unknown as typeof fetch;
    const d = await dadJournalAdresse(nutzer, kaputt);
    assert.equal(d.direkt, false);
    assert.ok(d.src.startsWith(DAD_JOURNAL_URL + "?sso="));
    // Gemerkte Sitzung: nur Übergabe-Code, kein partner-sso
    const e = await dadJournalAdresse(
      nutzer,
      dadAttrappe({ ssoVerboten: true, uebergabe: (t: string) => (t === "alt" ? { ok: true, code: "c3" } : {}), schein: "s.2" }),
      "alt",
    );
    assert.deepEqual(e, { src: "https://dad-journal.de/app?einbettung=1&code=EMRE&z=s.2&uebergabe=c3", sso: true, direkt: true, sitzung: "alt" });
    // Gemerkte Sitzung abgelehnt: volle Anmeldung, neue Sitzung
    const f = await dadJournalAdresse(
      nutzer,
      dadAttrappe({ sso: { ok: true, token: "neu" }, uebergabe: (t: string) => (t === "neu" ? { ok: true, code: "c4" } : { error: "abgelaufen" }) }),
      "alt",
    );
    assert.equal(f.sitzung, "neu");
    assert.ok(f.src.endsWith("uebergabe=c4"));
  } finally {
    if (vorher === undefined) delete process.env.DAD_SSO_SECRET;
    else process.env.DAD_SSO_SECRET = vorher;
  }
  assert.ok(dadAppAdresse("x", null).includes("einbettung=1"));
  const kopf = Buffer.from(JSON.stringify({ u: "x", e: 1800000000000 })).toString("base64url");
  assert.equal(dadSitzungAblauf(`${kopf}.sig`), 1800000000000);
  assert.equal(dadSitzungAblauf("kaputt"), null);
});

test("Bilddateien: Name je Trade, Endung nach Format, Pfade mit | in der CSV", () => {
  assert.equal(bildDateiName("t1", 1, "image/png", "journal/u/t1/x.png"), "bilder/t1_1.png");
  assert.equal(bildDateiName("t1", 2, "image/jpeg", "journal/u/t1/x"), "bilder/t1_2.jpg");
  assert.equal(bildDateiName("t1", 1, null, "trading-journal/a/b.JPEG"), "bilder/t1_1.jpg");

  const mitPfaden = journalCsv([v2()], new Map(), new Map([["t1", ["bilder/t1_1.png", "bilder/t1_2.png"]]]));
  assert.match(mitPfaden, /,bilder\/t1_1\.png\|bilder\/t1_2\.png,/);
  const mitAnzahl = journalCsv([v2()], new Map(), new Map([["t1", 2]]));
  assert.match(mitAnzahl, /,2,/);

  const k = { id: "k1", journal_id: "j1", trade_date: "2026-05-04", trade_time: null, asset: "NQ", direction: "long",
    contracts: 1, entry_price: null, sl_ticks: 1, tp_ticks: 1, result_ticks: 1, result_dollar: 5, rr: null, strategy: "S",
    session: null, order_type: null, emotion_before: null, emotion_after: null, notes: null,
    screenshot_storage_key: "trading-journal/x/y.png" } satisfies KlassischExportTrade;
  assert.match(klassischCsv([k], new Map(), new Map([["k1", "fehlt"]])), /,fehlt,/);
  assert.match(klassischCsv([k], new Map(), new Map([["k1", "bilder/k1_1.png"]])), /,bilder\/k1_1\.png,/);
});
