import { getOrCreateSessionId } from "@/lib/discord-funnel/video-tracking";
import { leseHerkunft, merkeHerkunft } from "@/lib/training/herkunft";

/**
 * Browser: zählt einen Besuch auf `/training` oder `/call` (Migration 117) und
 * merkt sich die Herkunft (`merkeHerkunft`). Attribution wie bei der
 * Registrierung: UTM aus der Adresse, sonst die gemerkte Herkunft (30 Tage) —
 * so passen Besuche und Bewerbungen je Link zusammen.
 *
 * Sitzungskennung aus dem Sitzungsspeicher (`cc_discord_sid`, dieselbe wie auf
 * `/call` und `/termin`), Fire-and-forget, wirft nie.
 */
export function zaehleBesuch(seite: "training" | "call"): void {
  try {
    merkeHerkunft();
    const h = leseHerkunft();
    const eigenerReferrer = (() => {
      try {
        return document.referrer && new URL(document.referrer).hostname === window.location.hostname;
      } catch {
        return false;
      }
    })();
    void fetch("/api/tracking/besuch", {
      method: "POST",
      headers: { "content-type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        seite,
        sitzung: getOrCreateSessionId(),
        utm_source: h?.utm_source ?? null,
        utm_medium: h?.utm_medium ?? null,
        utm_campaign: h?.utm_campaign ?? null,
        utm_content: h?.utm_content ?? null,
        utm_term: h?.utm_term ?? null,
        referrer: h?.referrer ?? (eigenerReferrer ? null : document.referrer || null),
      }),
    }).catch(() => undefined);
  } catch {
    // Tracking-Fehler still ignorieren
  }
}
