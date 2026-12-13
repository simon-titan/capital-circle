import type { SupabaseClient } from "@supabase/supabase-js";
import type { Kanal } from "@/config/training";
import { kanalAusHerkunft, linkSchluessel } from "@/lib/training/herkunft";

/**
 * Tracking-Links für `/training` und `/call` (`/admin/tracking`): je Kanal und
 * je Link (utm_source · medium · campaign · content) Besuche, Bewerbungen,
 * Gesprächsanfragen, Termine, Käufe und Umsatz. Nur mit Service-Client.
 *
 * **Zuordnung einer Person** (erste bekannte Herkunft gewinnt):
 *   1. `profiles.funnel_herkunft` (Registrierung über `/training`),
 *   2. UTM des ersten Leads in `discord_leads` (`/call`, `/termin`).
 * Verknüpft wird über `user_id`, sonst über die E-Mail.
 *
 * **Zeitraum:** jedes Ereignis zählt im Zeitraum, in dem es passiert ist
 * (Besuch, Bewerbung, Anfrage, Termin, Kauf) — keine Kohorte. Deshalb kann eine
 * Zeile mehr Käufe als Bewerbungen haben.
 */

export type LinkZahlen = {
  besucheTraining: number;
  besucheCall: number;
  bewerbungen: number;
  angenommen: number;
  anfragen: number;
  termine: number;
  gefuehrt: number;
  kaeufe: number;
  umsatzCents: number;
};

export type LinkZeile = LinkZahlen & {
  schluessel: string;
  kanal: Kanal;
  quelle: string | null;
  medium: string | null;
  kampagne: string | null;
  inhalt: string | null;
};

export type KanalZeile = LinkZahlen & { kanal: Kanal };

export type FunnelLinkAuswertung = {
  kanaele: KanalZeile[];
  links: LinkZeile[];
  /** Erster gezählter Besuch (Migration 117) — davor stehen keine Besuche. */
  besucheSeit: string | null;
  besucheFehlen: boolean;
};

type Herkunft = {
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  referrer: string | null;
};
type Roh = Record<string, unknown>;

const leer = (): LinkZahlen => ({
  besucheTraining: 0,
  besucheCall: 0,
  bewerbungen: 0,
  angenommen: 0,
  anfragen: 0,
  termine: 0,
  gefuehrt: 0,
  kaeufe: 0,
  umsatzCents: 0,
});
const s = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const mail = (v: unknown) => s(v)?.toLowerCase() ?? null;

/** Liest seitenweise (PostgREST liefert je Anfrage höchstens `max-rows`, meist 1000). */
async function lade(service: SupabaseClient, tabelle: string, spalten: string, nichtNull?: string) {
  const zeilen: Roh[] = [];
  for (let start = 0; start < 50_000; start += 1000) {
    let q = service.from(tabelle).select(spalten).order("created_at").range(start, start + 999);
    if (nichtNull) q = q.not(nichtNull, "is", null);
    const { data, error } = await q;
    if (error) {
      if (!/does not exist|schema cache/i.test(error.message)) console.error(`[tracking/links] ${tabelle}:`, error.message);
      return { zeilen, fehlt: true };
    }
    zeilen.push(...((data ?? []) as unknown as Roh[]));
    if (!data || data.length < 1000) break;
  }
  return { zeilen, fehlt: false };
}

/** `von` = null: gesamter Zeitraum. */
export async function ladeFunnelLinks(service: SupabaseClient, von: Date | null): Promise<FunnelLinkAuswertung> {
  const ab = von?.toISOString() ?? "1970-01-01T00:00:00Z";
  const [besuche, profile, bewerbungen, dLeads, tLeads, termine, kaeufe] = await Promise.all([
    lade(service, "funnel_besuche", "seite, utm_source, utm_medium, utm_campaign, utm_content, verweis_host, created_at"),
    lade(service, "profiles", "id, funnel_herkunft", "funnel_herkunft"),
    lade(service, "training_bewerbungen", "user_id, email, status, eingereicht_am, kanal"),
    lade(service, "discord_leads", "email, source_origin, utm_source, utm_medium, utm_campaign, utm_content, referrer, created_at, questions_completed_at"),
    lade(service, "training_leads", "user_id, email, fragen_am, created_at"),
    lade(service, "termine", "email, user_id, status, created_at"),
    lade(service, "mentoring_kauf", "email, user_id, produkt, soll_cents, status, gekauft_am"),
  ]);

  /* ── Herkunft je Person ── */
  const jeUser = new Map<string, Herkunft>();
  for (const p of profile.zeilen) {
    const h = p.funnel_herkunft as Roh | null;
    if (!h) continue;
    jeUser.set(String(p.id), {
      utm_source: s(h.utm_source),
      utm_medium: s(h.utm_medium),
      utm_campaign: s(h.utm_campaign),
      utm_content: s(h.utm_content),
      referrer: s(h.referrer),
    });
  }
  const jeMail = new Map<string, Herkunft>();
  const userJeMail = new Map<string, string>();
  for (const z of [...bewerbungen.zeilen, ...tLeads.zeilen]) {
    const e = mail(z.email);
    const u = s(z.user_id);
    if (e && u && !userJeMail.has(e)) userJeMail.set(e, u);
  }
  // Ältester Lead zuerst: erste Herkunft gewinnt.
  for (const d of [...dLeads.zeilen].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))) {
    const e = mail(d.email);
    if (!e || jeMail.has(e)) continue;
    jeMail.set(e, {
      utm_source: s(d.utm_source),
      utm_medium: s(d.utm_medium),
      utm_campaign: s(d.utm_campaign),
      utm_content: s(d.utm_content),
      referrer: s(d.referrer),
    });
  }
  const herkunft = (userId: unknown, email: unknown): Herkunft | null => {
    const u = s(userId) ?? (mail(email) ? userJeMail.get(mail(email)!) : undefined) ?? null;
    return (u ? jeUser.get(u) : undefined) ?? (mail(email) ? jeMail.get(mail(email)!) : undefined) ?? null;
  };

  /* ── Zählen ── */
  const links = new Map<string, LinkZeile>();
  const kanaele = new Map<Kanal, KanalZeile>();
  const zeileFuer = (h: Herkunft | null) => {
    const kanal = kanalAusHerkunft(h) ?? "direkt";
    const schluessel = h ? linkSchluessel(h) : "(ohne Link)";
    let l = links.get(schluessel);
    if (!l) {
      const ohne = schluessel === "(ohne Link)";
      l = {
        ...leer(),
        schluessel,
        kanal: ohne ? "direkt" : kanal,
        quelle: ohne ? null : (h?.utm_source?.toLowerCase() ?? null),
        medium: ohne ? null : (h?.utm_medium?.toLowerCase() ?? null),
        kampagne: ohne ? null : (h?.utm_campaign?.toLowerCase() ?? null),
        inhalt: ohne ? null : (h?.utm_content?.toLowerCase() ?? null),
      };
      links.set(schluessel, l);
    }
    let k = kanaele.get(kanal);
    if (!k) {
      k = { ...leer(), kanal };
      kanaele.set(kanal, k);
    }
    return [l, k] as const;
  };
  const im = (am: unknown) => typeof am === "string" && am >= ab;
  const zaehle = (h: Herkunft | null, f: (z: LinkZahlen) => void) => zeileFuer(h).forEach(f);

  let besucheSeit: string | null = null;
  for (const b of besuche.zeilen) {
    const am = String(b.created_at);
    if (!besucheSeit || am < besucheSeit) besucheSeit = am;
    if (!im(am)) continue;
    const h: Herkunft = {
      utm_source: s(b.utm_source),
      utm_medium: s(b.utm_medium),
      utm_campaign: s(b.utm_campaign),
      utm_content: s(b.utm_content),
      referrer: s(b.verweis_host),
    };
    zaehle(h, (z) => (b.seite === "call" ? z.besucheCall++ : z.besucheTraining++));
  }
  for (const b of bewerbungen.zeilen) {
    // Retargeting-Freischaltung und Freischaltung nach Gesprächsbuchung sind keine Bewerbung über einen Link.
    if (!im(b.eingereicht_am) || b.kanal === "retargeting" || b.kanal === "analysegespraech") continue;
    zaehle(herkunft(b.user_id, b.email), (z) => {
      z.bewerbungen++;
      if (b.status === "angenommen") z.angenommen++;
    });
  }
  for (const d of dLeads.zeilen) if (im(d.questions_completed_at)) zaehle(herkunft(null, d.email), (z) => z.anfragen++);
  for (const t of tLeads.zeilen) if (im(t.fragen_am)) zaehle(herkunft(t.user_id, t.email), (z) => z.anfragen++);
  for (const t of termine.zeilen) {
    // Umgebuchte Versionen nicht doppelt zählen — die neue Version steht als eigene Zeile da.
    if (!im(t.created_at) || t.status === "umgebucht") continue;
    zaehle(herkunft(t.user_id, t.email), (z) => {
      z.termine++;
      if (t.status === "gefuehrt") z.gefuehrt++;
    });
  }
  for (const k of kaeufe.zeilen) {
    if (!im(k.gekauft_am) || k.status === "erstattet" || k.produkt === "live") continue;
    zaehle(herkunft(k.user_id, k.email), (z) => {
      z.kaeufe++;
      z.umsatzCents += Number(k.soll_cents ?? 0);
    });
  }

  const summe = (z: LinkZahlen) => z.besucheTraining + z.besucheCall + z.bewerbungen + z.anfragen + z.termine + z.kaeufe;
  const nachGewicht = (a: LinkZahlen, b: LinkZahlen) =>
    b.kaeufe - a.kaeufe || b.bewerbungen + b.anfragen - (a.bewerbungen + a.anfragen) || b.besucheTraining + b.besucheCall - (a.besucheTraining + a.besucheCall);
  return {
    kanaele: [...kanaele.values()].filter((k) => summe(k) > 0).sort(nachGewicht),
    links: [...links.values()].filter((l) => summe(l) > 0).sort(nachGewicht),
    besucheSeit,
    besucheFehlen: besuche.fehlt,
  };
}
