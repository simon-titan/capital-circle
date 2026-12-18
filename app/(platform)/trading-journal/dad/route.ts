import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { dadJournalAdresse, dadSitzungAblauf } from "@/lib/dad-journal";
import { hatJournalZugang } from "@/lib/mentoring/zugang";
import { getCurrentUserAndProfile } from "@/lib/server-data";

/** Übergabe-Code und Sitzung gehören zu genau diesem Aufruf — nie cachen. */
export const dynamic = "force-dynamic";

const KEKS = "cc_dad_sitzung";
const KEKS_PFAD = "/trading-journal/dad";
const TAG_MS = 24 * 60 * 60 * 1000;

/**
 * `/trading-journal/dad` — Ziel des iframes auf `/trading-journal` (seit 18.12.2026).
 * Die Seite setzt den Rahmen sofort; die Anmeldung bei DAD läuft hier und endet in einer
 * Weiterleitung auf die volle DAD-App (Ablauf in `lib/dad-journal.ts`).
 *
 * **Gemerkte Sitzung:** DADs Sitzungstoken (gilt ~30 Tage) liegt im httpOnly-Cookie
 * `cc_dad_sitzung`, gebunden an unsere User-ID. Damit fällt ab dem zweiten Aufruf der
 * langsame `partner-sso`-Schritt weg (gemessen 0,7–2,5 s), es bleibt der Übergabe-Code (~0,5 s).
 * Das Layout greift für Route-Handler nicht, deshalb prüft die Route den Zugang selbst.
 */
export async function GET() {
  const { user, profile } = await getCurrentUserAndProfile();
  if (!user || !profile || !hatJournalZugang(profile)) {
    return new NextResponse("Kein Zugang zum Journal.", {
      status: 403,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  const keksDose = await cookies();
  const roh = keksDose.get(KEKS)?.value ?? "";
  const trenner = roh.indexOf(":");
  const gemerkt = trenner > 0 && roh.slice(0, trenner) === user.id ? roh.slice(trenner + 1) : null;

  const adresse = await dadJournalAdresse(
    {
      id: user.id,
      email: user.email,
      name: profile.full_name || profile.username || null,
      emailBestaetigt: Boolean(user.email_confirmed_at),
    },
    fetch,
    gemerkt,
  );

  const antwort = NextResponse.redirect(adresse.src, 307);
  antwort.headers.set("Cache-Control", "no-store");

  if (adresse.sitzung) {
    if (adresse.sitzung !== gemerkt) {
      // Höchstens 7 Tage und einen Tag vor DADs eigenem Ablauf.
      const ablauf = dadSitzungAblauf(adresse.sitzung);
      const ms = Math.min(7 * TAG_MS, ablauf ? ablauf - Date.now() - TAG_MS : TAG_MS);
      if (ms > 60_000) {
        antwort.cookies.set(KEKS, `${user.id}:${adresse.sitzung}`, {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          path: KEKS_PFAD,
          maxAge: Math.floor(ms / 1000),
        });
      }
    }
  } else if (roh) {
    antwort.cookies.set(KEKS, "", { path: KEKS_PFAD, maxAge: 0 });
  }
  return antwort;
}
