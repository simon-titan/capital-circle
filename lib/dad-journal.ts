import jwt from "jsonwebtoken";

/**
 * DAD Journal — seit 16.12.2026 das Trading-Journal der Mitglieder, eingebettet
 * auf `/trading-journal`. Gestaltet ist es bei DAD bereits in unseren Farben.
 *
 * **Referrer:** DAD prüft am Referrer, dass der Aufruf von capitalcircletrading.com
 * kommt — nur dann gelten Emres Konditionen (Code EMRE). Deshalb am iframe kein
 * `referrerpolicy="no-referrer"`, kein `sandbox`, und für die Seite nie eine
 * `Referrer-Policy: no-referrer` (weder Header noch Meta-Tag). Der Browser-Standard
 * `strict-origin-when-cross-origin` schickt den Ursprung mit, das reicht.
 * Ohne passenden Referrer (direkt eingetippt, `localhost`, Vercel-Preview)
 * antwortet DAD mit 403 und einer Hinweisseite — lokal und in der Preview lässt
 * sich das Journal selbst also nicht testen.
 *
 * **SSO:** An die Adresse hängt ein JWT (HS256, 5 Minuten) mit `sub` = unsere
 * feste User-ID (nie die E-Mail), E-Mail und Name. Neue Mitglieder bekommen ihr
 * DAD-Konto damit automatisch. Die E-Mail muss bestätigt sein — sonst kein Token,
 * der Schüler meldet sich dann im Rahmen selbst bei DAD an. Schlüssel:
 * `DAD_SSO_SECRET` (nur Server, nie ins Frontend oder ins Git).
 */
export const DAD_JOURNAL_URL = "https://dad-journal.de/capital-circle/journal";

const GUELTIG = "5m";

export type DadNutzer = {
  id: string;
  email: string | null | undefined;
  name: string | null | undefined;
  emailBestaetigt: boolean;
};

export function dadSsoToken(nutzer: DadNutzer, secret = process.env.DAD_SSO_SECRET?.trim()): string | null {
  if (!secret || !nutzer.email || !nutzer.emailBestaetigt) return null;
  const name = nutzer.name?.trim();
  return jwt.sign({ email: nutzer.email, ...(name ? { name } : {}) }, secret, {
    algorithm: "HS256",
    subject: String(nutzer.id),
    expiresIn: GUELTIG,
  });
}

/** iframe-Adresse: mit `?sso=` wenn möglich, sonst die normale DAD-Anmeldung. */
export function dadJournalAdresse(nutzer: DadNutzer): { src: string; sso: boolean } {
  const token = dadSsoToken(nutzer);
  if (!token) return { src: DAD_JOURNAL_URL, sso: false };
  return { src: `${DAD_JOURNAL_URL}?sso=${encodeURIComponent(token)}`, sso: true };
}
