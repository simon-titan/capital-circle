import { KANAELE, type Kanal } from "@/config/training";

/**
 * Herkunft einer Registrierung über `/training` (Board, Spalte 1: YouTube,
 * Instagram, TikTok, Podcast). Links in Bios und Videobeschreibungen sollten
 * `?utm_source=youtube` usw. tragen; ohne UTM entscheidet der Referrer.
 *
 * Im Browser: `merkeHerkunft()` beim Laden der Landing, `leseHerkunft()` bei
 * der Registrierung. Gespeichert in `localStorage` (30 Tage) — wer über
 * Instagram kommt und am nächsten Tag direkt wiederkommt, bleibt Instagram.
 * Ein neuer Besuch **mit** UTM ersetzt den alten (letzter bezahlter/gezielter
 * Kontakt zählt).
 */

export type Herkunft = {
  kanal: Kanal;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  utm_term: string | null;
  referrer: string | null;
  erfasst_am: string;
};

const SCHLUESSEL = "cc_training_herkunft";
const GUELTIG_MS = 30 * 86_400_000;

/**
 * Erkennungsmuster je Kanal: `quelle` prüft `utm_source`, `host` den Referrer.
 * Reihenfolge zählt nur innerhalb einer Stufe (erst Quelle, dann Referrer).
 */
const MUSTER: { kanal: Kanal; quelle: RegExp; host: RegExp }[] = [
  { kanal: "youtube", quelle: /youtube|youtu\.?be|^yt/, host: /youtube\.com$|youtu\.be$/ },
  { kanal: "instagram", quelle: /instagram|^insta|^ig($|[_-])/, host: /instagram\.com$|manychat\.com$/ },
  { kanal: "tiktok", quelle: /tiktok|^tt($|[_-])/, host: /tiktok\.com$/ },
  { kanal: "telegram", quelle: /telegram|^tg($|[_-])/, host: /^t\.me$|telegram\.(org|me)$/ },
  { kanal: "whatsapp", quelle: /whatsapp|^wa($|[_-])/, host: /whatsapp\.com$|^wa\.me$/ },
  { kanal: "facebook", quelle: /facebook|^fb($|[_-])|^meta$/, host: /facebook\.com$|^fb\.(com|me)$/ },
  { kanal: "podcast", quelle: /podcast|spotify|^apple$/, host: /spotify\.com$|podcasts\.apple\.com$|anchor\.fm$/ },
  { kanal: "google", quelle: /google/, host: /(^|\.)google\.[a-z.]+$/ },
  { kanal: "email", quelle: /mail|newsletter/, host: /^(mail|outlook)\./ },
  { kanal: "empfehlung", quelle: /empfehlung|referral|^ref$/, host: /^$/ },
];

/**
 * Werte, die unsere eigenen Seiten als „ohne UTM“ eintragen (`/call` und
 * `/termin` setzen `call-funnel` bzw. `termin-direkt`, Calendly
 * `capital-circle`). Sie sagen nichts über den Kanal.
 */
const EIGENE_QUELLEN = /^(call-funnel|termin-direkt|termin_direct|call_funnel|capital-circle|discord-funnel)$/;

/**
 * Kanal aus UTM-Quelle und Referrer. Rein, läuft auf Server und Client.
 *
 * **`utm_source` hat Vorrang.** Bis 13.12.2026 lief ein gemeinsamer Test über
 * Quelle und Referrer, Instagram vor TikTok — ein TikTok-Link
 * (`utm_source=tiktok`), der im Instagram-Browser geöffnet wurde
 * (`l.instagram.com`), zählte als Instagram. Erst wenn die Quelle nichts
 * Bekanntes ist (`dm`, `story`, …), entscheidet der Referrer.
 */
export function ermittleKanal(utmSource: string | null | undefined, referrer: string | null | undefined): Kanal {
  let q = `${utmSource ?? ""}`.trim().toLowerCase();
  if (EIGENE_QUELLEN.test(q)) q = "";
  let host = "";
  try {
    host = referrer ? new URL(referrer.includes("://") ? referrer : `https://${referrer}`).hostname.toLowerCase() : "";
  } catch {
    host = "";
  }
  if (q) for (const m of MUSTER) if (m.quelle.test(q)) return m.kanal;
  if (host) for (const m of MUSTER) if (m.host.test(host)) return m.kanal;
  if (!q && !host) return "direkt";
  return "sonstige";
}

/**
 * Kanal einer gespeicherten Herkunft — **immer neu aus den Rohwerten**, nie das
 * gespeicherte `kanal`-Feld: Das wurde mit der alten Regel berechnet.
 */
export function kanalAusHerkunft(h: { utm_source?: string | null; referrer?: string | null; kanal?: string | null } | null | undefined): Kanal | null {
  if (!h) return null;
  if (h.utm_source || h.referrer) return ermittleKanal(h.utm_source, h.referrer);
  return normalisiereKanal(h.kanal ?? null);
}

/**
 * Bringt einen gespeicherten Kanal-Wert auf die Liste `KANAELE`: Im CRM stehen
 * neben echten Kanälen rohe `utm_source`-Werte (`ig`, `call-funnel`,
 * `termin-direkt`). Unbekanntes wird wie eine UTM-Quelle gelesen.
 */
export function normalisiereKanal(roh: string | null | undefined): Kanal | null {
  const w = `${roh ?? ""}`.trim().toLowerCase();
  if (!w) return null;
  if ((KANAELE as readonly string[]).includes(w)) return w as Kanal;
  return ermittleKanal(w, null);
}

/** Schlüssel eines Tracking-Links: Quelle · Medium · Kampagne · Inhalt (leer = „–“). */
export function linkSchluessel(h: {
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  utm_content?: string | null;
}): string {
  const t = (v: string | null | undefined) => `${v ?? ""}`.trim().toLowerCase() || "–";
  const q = `${h.utm_source ?? ""}`.trim().toLowerCase();
  if (!q || EIGENE_QUELLEN.test(q)) return "(ohne Link)";
  return [t(h.utm_source), t(h.utm_medium), t(h.utm_campaign), t(h.utm_content)].join(" · ");
}

/** Prüft und kürzt eine Herkunft aus dem Request-Body (Server). */
export function saeubereHerkunft(roh: unknown): Herkunft | null {
  if (!roh || typeof roh !== "object") return null;
  const v = roh as Record<string, unknown>;
  const t = (x: unknown, max = 200) => (typeof x === "string" && x.trim() ? x.trim().slice(0, max) : null);
  const herkunft = {
    utm_source: t(v.utm_source, 100),
    utm_medium: t(v.utm_medium, 100),
    utm_campaign: t(v.utm_campaign, 150),
    utm_content: t(v.utm_content, 150),
    utm_term: t(v.utm_term, 150),
    referrer: t(v.referrer, 500),
  };
  return {
    ...herkunft,
    kanal: ermittleKanal(herkunft.utm_source, herkunft.referrer),
    erfasst_am: t(v.erfasst_am, 40) ?? new Date().toISOString(),
  };
}

/** Browser: beim Laden der Landing aufrufen. */
export function merkeHerkunft(): void {
  try {
    const params = new URLSearchParams(window.location.search);
    const p = (k: string) => params.get(k)?.trim() || null;
    let referrer: string | null = document.referrer || null;
    // Eigene Seiten sind kein Kanal.
    if (referrer && new URL(referrer).hostname === window.location.hostname) referrer = null;

    const neu = {
      utm_source: p("utm_source"),
      utm_medium: p("utm_medium"),
      utm_campaign: p("utm_campaign"),
      utm_content: p("utm_content"),
      utm_term: p("utm_term"),
      referrer,
      erfasst_am: new Date().toISOString(),
    };
    const alt = leseHerkunft();
    // Ohne UTM und ohne fremden Referrer nichts überschreiben.
    if (!neu.utm_source && !neu.referrer && alt) return;
    if (!neu.utm_source && alt?.utm_source) return;
    localStorage.setItem(SCHLUESSEL, JSON.stringify({ ...neu, kanal: ermittleKanal(neu.utm_source, neu.referrer) }));
  } catch {
    // Kein Storage (Privatmodus o. ä.) — dann eben ohne Herkunft.
  }
}

/** Browser: gespeicherte Herkunft, solange sie nicht älter als 30 Tage ist. */
export function leseHerkunft(): Herkunft | null {
  try {
    const roh = localStorage.getItem(SCHLUESSEL);
    if (!roh) return null;
    const h = JSON.parse(roh) as Herkunft;
    if (Date.now() - new Date(h.erfasst_am).getTime() > GUELTIG_MS) return null;
    return h;
  } catch {
    return null;
  }
}
