import jwt from "jsonwebtoken";

/**
 * DAD Journal — seit 16.12.2026 das Trading-Journal der Mitglieder, eingebettet
 * auf `/trading-journal`. Gestaltet ist es bei DAD bereits in unseren Farben.
 *
 * **Immer das komplette Journal (seit 17.12.2026, Entscheidung Simon):** Der Rahmen
 * öffnet direkt DADs volle App (`/app?einbettung=1`), nicht DADs Übersichtsseite
 * für Mentor-Plattformen (`/capital-circle/journal` → `/plattform`). Dafür meldet
 * der Server den Schüler selbst an, über dieselben Schnittstellen, die DADs
 * Plattform-Seite im Browser nutzt:
 *   1. `partner-sso` mit unserem JWT → DAD-Sitzungstoken (legt neue Konten an),
 *   2. `auth` / `uebergabe` → einmaliger Übergabe-Code,
 *   3. iframe auf `/app?einbettung=1&code=EMRE&z=…&uebergabe=<code>` — DADs App löst
 *      den Code ein und nimmt ihn aus der Adresse.
 * `einbettung=1` ist Pflicht: Ohne den Parameter sendet `/app` `X-Frame-Options: DENY`
 * und Chrome zeigt „Verbindung abgelehnt“. Der Schein `z` (Partnerpreis bei
 * Registrierung und Kasse) kommt aus DADs Weiterleitung von `/capital-circle/journal`,
 * die nur mit unserem Referrer einen Schein ausstellt.
 * Klappt das nicht (kein Token, DAD antwortet nicht, oder zur E-Mail gibt es schon ein
 * DAD-Konto, das einmal mit dem DAD-Passwort verknüpft werden muss), fällt der Rahmen
 * auf den bisherigen Weg über `/capital-circle/journal?sso=` zurück. Dort verknüpft der
 * Schüler sein Konto einmal; ab dem nächsten Aufruf geht es direkt ins Journal.
 *
 * **Referrer:** DAD prüft am Referrer, dass der Aufruf von capitalcircletrading.com
 * kommt — nur dann gelten Emres Konditionen (Code EMRE). Deshalb am iframe kein
 * `referrerpolicy="no-referrer"`, kein `sandbox`, und für die Seite nie eine
 * `Referrer-Policy: no-referrer` (weder Header noch Meta-Tag). Der Browser-Standard
 * `strict-origin-when-cross-origin` schickt den Ursprung mit, das reicht.
 * Ohne passenden Referrer (direkt eingetippt, `localhost`, Vercel-Preview)
 * antwortet `/capital-circle/journal` mit 403 und einer Hinweisseite.
 *
 * **SSO:** Das JWT (HS256, 5 Minuten) trägt `sub` = unsere feste User-ID (nie die
 * E-Mail), E-Mail und Name. Die E-Mail muss bestätigt sein — sonst kein Token,
 * der Schüler meldet sich dann im Rahmen selbst bei DAD an. Schlüssel:
 * `DAD_SSO_SECRET` (nur Server, nie ins Frontend oder ins Git).
 */
export const DAD_URSPRUNG = "https://dad-journal.de";
export const DAD_JOURNAL_URL = `${DAD_URSPRUNG}/capital-circle/journal`;
export const DAD_PARTNER_CODE = "EMRE";
/** Referrer, unter dem DAD unseren Partner-Schein ausstellt. */
const UNSER_REFERRER = "https://www.capitalcircletrading.com/";
const ZEITLIMIT_MS = 4000;

const GUELTIG = "5m";

export type DadNutzer = {
  id: string;
  email: string | null | undefined;
  name: string | null | undefined;
  emailBestaetigt: boolean;
};

/**
 * `sitzung`: DADs Sitzungstoken (gilt rund 30 Tage). Die Route merkt es sich im Cookie,
 * damit der nächste Aufruf den langsamen `partner-sso`-Schritt (0,7–2,5 s) überspringt.
 */
export type DadAdresse = { src: string; sso: boolean; direkt: boolean; sitzung?: string };

export function dadSsoToken(nutzer: DadNutzer, secret = process.env.DAD_SSO_SECRET?.trim()): string | null {
  if (!secret || !nutzer.email || !nutzer.emailBestaetigt) return null;
  const name = nutzer.name?.trim();
  return jwt.sign({ email: nutzer.email, ...(name ? { name } : {}) }, secret, {
    algorithm: "HS256",
    subject: String(nutzer.id),
    expiresIn: GUELTIG,
  });
}

/** Adresse der vollen App im Rahmen. `einbettung=1` nie weglassen (siehe oben). */
export function dadAppAdresse(uebergabe: string, z: string | null): string {
  const q = new URLSearchParams({ einbettung: "1", code: DAD_PARTNER_CODE });
  if (z) q.set("z", z);
  q.set("uebergabe", uebergabe);
  return `${DAD_URSPRUNG}/app?${q.toString()}`;
}

type Holen = typeof fetch;

async function dadFunktion(holen: Holen, name: string, body: unknown): Promise<Record<string, unknown> | null> {
  try {
    const r = await holen(`${DAD_URSPRUNG}/.netlify/functions/${name}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(ZEITLIMIT_MS),
    });
    const d = (await r.json().catch(() => null)) as Record<string, unknown> | null;
    return r.ok && d && typeof d === "object" ? d : null;
  } catch {
    return null;
  }
}

/** Partner-Schein `z` aus DADs Weiterleitung; ohne Schein läuft die App trotzdem. */
async function dadSchein(holen: Holen): Promise<string | null> {
  try {
    const r = await holen(DAD_JOURNAL_URL, {
      redirect: "manual",
      headers: { Referer: UNSER_REFERRER },
      cache: "no-store",
      signal: AbortSignal.timeout(ZEITLIMIT_MS),
    });
    const ort = r.headers.get("location");
    return ort ? new URL(ort, DAD_URSPRUNG).searchParams.get("z") : null;
  } catch {
    return null;
  }
}

/** Ablauf (ms) aus DADs Sitzungstoken (`<base64url-JSON>.<Signatur>`, Feld `e`), sonst null. */
export function dadSitzungAblauf(sitzung: string): number | null {
  try {
    const kopf = JSON.parse(Buffer.from(sitzung.split(".")[0] ?? "", "base64url").toString("utf8")) as { e?: unknown };
    return typeof kopf.e === "number" && Number.isFinite(kopf.e) ? kopf.e : null;
  } catch {
    return null;
  }
}

async function dadUebergabe(holen: Holen, sitzung: string): Promise<string | null> {
  const d = await dadFunktion(holen, "auth", { action: "uebergabe", token: sitzung });
  return d?.ok && typeof d.code === "string" ? d.code : null;
}

/**
 * iframe-Adresse: wenn möglich die volle App, schon angemeldet (`direkt`); sonst der
 * Partner-Weg mit `?sso=` bzw. ohne Token die normale DAD-Anmeldung.
 * `gemerkt`: DAD-Sitzung aus dem letzten Aufruf — dann reicht der Übergabe-Code (~0,5 s).
 * Lehnt DAD sie ab, läuft die volle Anmeldung.
 */
export async function dadJournalAdresse(
  nutzer: DadNutzer,
  holen: Holen = fetch,
  gemerkt: string | null = null,
): Promise<DadAdresse> {
  const token = dadSsoToken(nutzer);
  if (!token) return { src: DAD_JOURNAL_URL, sso: false, direkt: false };
  const partnerWeg: DadAdresse = { src: `${DAD_JOURNAL_URL}?sso=${encodeURIComponent(token)}`, sso: true, direkt: false };

  const schein = dadSchein(holen);
  if (gemerkt) {
    const code = await dadUebergabe(holen, gemerkt);
    if (code) return { src: dadAppAdresse(code, await schein), sso: true, direkt: true, sitzung: gemerkt };
  }

  const sitzung = await dadFunktion(holen, "partner-sso", { code: DAD_PARTNER_CODE, sso: token });
  // `verknuepfen`: Zur E-Mail gibt es schon ein DAD-Konto — das verknüpft der Schüler
  // einmal mit seinem DAD-Passwort auf DADs Plattform-Seite. Das Token ist dafür noch frisch.
  if (!sitzung?.ok || typeof sitzung.token !== "string") return partnerWeg;

  const code = await dadUebergabe(holen, sitzung.token);
  if (!code) return partnerWeg;

  return { src: dadAppAdresse(code, await schein), sso: true, direkt: true, sitzung: sitzung.token };
}
