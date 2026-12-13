import { NextResponse } from "next/server";
import { ABSCHLUSS_PRODUKTE, ABSCHLUSS_ZAHLWEISEN, ANRUF_ERGEBNISSE } from "@/config/crm";
import { CLOSER_AUSWAHL } from "@/config/mentoring";
import { pruefeErgebnis, speichereErgebnis, type ErgebnisEingabe } from "@/lib/crm/ergebnis";
import { requireCrm } from "@/lib/crm/zugang";
import { kontaktPauseAufheben, kontaktPauseSetzen } from "@/lib/mailsystem/pause";
import { setzeTerminStatus, type TerminAktion } from "@/lib/mailsystem/termine";
import { legeKassenlinkAn } from "@/lib/mentoring/kassenlink-anlage";
import { ordneKaufCloserZu } from "@/lib/finanzen/ledger";
import { getAppUrl } from "@/lib/site-url";

export const runtime = "nodejs";

const TERMIN_AKTION_TEXT: Partial<Record<TerminAktion, string>> = {
  gefuehrt: "Gespräch geführt",
  no_show: "No-Show bestätigt",
  gebucht: "No-Show zurückgenommen",
  abgesagt_kunde: "Termin abgesagt (Kunde)",
  kein_interesse: "Termin abgesagt: kein Interesse",
  abgesagt_team: "Termin abgesagt (wir)",
};

/**
 * POST /api/crm/kontakte/[id]/aktion — alles, was ein Closer am Kontakt tut:
 *
 *   { art: "notiz", text }
 *   { art: "anruf", ergebnis, text? }          erreicht, nicht_erreicht, mailbox, rueckruf, termin_vereinbart
 *   { art: "whatsapp", text? }                 Nachricht geschickt (Link öffnet die Ansicht selbst)
 *   { art: "pause", aktiv, grund | naechsterSchritt }   persönliche Kontaktpause (stoppt Automatik)
 *   { art: "termin", terminId, aktion, ergebnis? }  geführt / no_show / abgesagt_kunde / kein_interesse / abgesagt_team / gebucht
 *                                              („geführt" mit Ergebnis-Maske: outcome, produkt, grund, notiz, followUpAm)
 *   { art: "ergebnis", terminId, ergebnis }    Ergebnis eines geführten Calls nachtragen/ändern (neue Version)
 *   { art: "kassenlink", produkt, raten, gueltig_tage? }  Kassenlink an diesen Kontakt
 *   { art: "abschluss", produkt, wert_cents, zahlweise, gewonnen_am?, closer_id?, notiz? }
 *                                              Verkauf ohne Kassenlink festhalten (nur Admins)
 *   { art: "kauf_closer", kaufId, closerId }   Kauf ohne Credit einem Closer zuordnen (nur Admins)
 *
 * Anruf/Notiz/WhatsApp heben „Neu" auf „Kontaktiert".
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { nutzer, service, error } = await requireCrm();
  if (error) return error;
  const { id } = await params;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const { data: k } = await service.from("crm_kontakte").select("id, email, name, phase, closer_id").eq("id", id).maybeSingle();
  if (!k) return NextResponse.json({ ok: false, error: "nicht_gefunden" }, { status: 404 });
  const kontakt = k as { id: string; email: string; name: string | null; phase: string; closer_id: string | null };
  const jetzt = new Date().toISOString();
  const text = (v: unknown, max = 4000) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
  const logge = (art: string, t: string | null, ergebnis: string | null = null, daten: Record<string, unknown> = {}) =>
    service.from("crm_aktivitaeten").insert({ kontakt_id: id, art, text: t, ergebnis, von: nutzer.user.id, daten });
  const kontaktiert = async () => {
    const u: Record<string, unknown> = { letzte_aktivitaet_am: jetzt, updated_at: jetzt };
    if (kontakt.phase === "neu") u.phase = "kontaktiert";
    // Wer zuerst anruft, übernimmt einen Kontakt aus dem Pool.
    if (!kontakt.closer_id && nutzer.team) u.closer_id = nutzer.team.user_id;
    await service.from("crm_kontakte").update(u).eq("id", id);
  };

  switch (body.art) {
    case "notiz": {
      const t = text(body.text);
      if (!t) return NextResponse.json({ ok: false, error: "text" }, { status: 400 });
      await logge("notiz", t);
      await service.from("crm_kontakte").update({ letzte_aktivitaet_am: jetzt, updated_at: jetzt }).eq("id", id);
      return NextResponse.json({ ok: true });
    }
    case "anruf": {
      const ergebnis = String(body.ergebnis ?? "");
      if (!ANRUF_ERGEBNISSE.some((e) => e.id === ergebnis)) return NextResponse.json({ ok: false, error: "ergebnis" }, { status: 400 });
      await logge("anruf", text(body.text), ergebnis);
      await kontaktiert();
      return NextResponse.json({ ok: true });
    }
    case "whatsapp": {
      await logge("whatsapp", text(body.text) ?? "WhatsApp-Nachricht");
      await kontaktiert();
      return NextResponse.json({ ok: true });
    }
    case "pause": {
      if (body.aktiv === true) {
        const grund = text(body.grund, 500);
        if (!grund) return NextResponse.json({ ok: false, error: "grund" }, { status: 400 });
        await kontaktPauseSetzen(service, { email: kontakt.email, userId: null, grund, von: nutzer.user.id });
        await logge("system", `Kontaktpause: ${grund}`);
      } else {
        const naechster = text(body.naechsterSchritt, 500);
        if (!naechster) return NextResponse.json({ ok: false, error: "naechster_schritt" }, { status: 400 });
        await kontaktPauseAufheben(service, { email: kontakt.email, naechsterSchritt: naechster, von: nutzer.user.id });
        await logge("system", `Kontaktpause aufgehoben. Nächster Schritt: ${naechster}`);
      }
      return NextResponse.json({ ok: true });
    }
    case "ergebnis": {
      // Ergebnis eines schon geführten Calls erfassen oder ändern (neue Version).
      const terminId = String(body.terminId ?? "");
      const { data: t } = await service.from("termine").select("id, email, status").eq("id", terminId).maybeSingle();
      const termin = t as { id: string; email: string; status: string } | null;
      if (!termin || termin.email !== kontakt.email) return NextResponse.json({ ok: false, error: "termin" }, { status: 404 });
      if (termin.status !== "gefuehrt") return NextResponse.json({ ok: false, error: "nicht_gefuehrt" }, { status: 409 });
      const e = pruefeErgebnis(body.ergebnis);
      if (!e.ok) return NextResponse.json({ ok: false, error: e.fehler }, { status: 400 });
      if (e.wert.outcome === "no_show") return NextResponse.json({ ok: false, error: "no_show_ueber_termin" }, { status: 400 });
      const r = await speichereErgebnis(service, { terminId, kontaktId: id, phaseVorher: kontakt.phase, eingabe: e.wert, von: nutzer.user.id });
      return r.ok ? NextResponse.json({ ok: true, neu: r.neu }) : NextResponse.json({ ok: false, error: r.fehler }, { status: 409 });
    }
    case "termin": {
      const terminId = String(body.terminId ?? "");
      let aktion = String(body.aktion ?? "") as TerminAktion;
      const { data: t } = await service.from("termine").select("id, email").eq("id", terminId).maybeSingle();
      if (!t || (t as { email: string }).email !== kontakt.email) return NextResponse.json({ ok: false, error: "termin" }, { status: 404 });
      /*
        „Geführt" kommt aus dem CRM mit der Ergebnis-Maske (Playbook 9.2): erst
        prüfen, dann Status setzen, dann Ergebnis speichern. Wählt der Closer in
        der Maske „Nicht erschienen", wird der Termin zum No-Show.
      */
      let ergebnis: ErgebnisEingabe | null = null;
      if (aktion === "gefuehrt" && body.ergebnis !== undefined) {
        const e = pruefeErgebnis(body.ergebnis);
        if (!e.ok) return NextResponse.json({ ok: false, error: e.fehler }, { status: 400 });
        if (e.wert.outcome === "no_show") aktion = "no_show";
        ergebnis = e.wert;
      }
      const r = await setzeTerminStatus(service, terminId, aktion, nutzer.user.id);
      if (!r.ok) return NextResponse.json({ ok: false, error: r.fehler }, { status: 409 });
      const phase = aktion === "gefuehrt" ? "gespraech" : aktion === "no_show" ? "no_show" : aktion === "kein_interesse" ? "verloren" : null;
      if (phase) {
        await service
          .from("crm_kontakte")
          .update({
            phase,
            phase_gesetzt_am: jetzt,
            updated_at: jetzt,
            letzte_aktivitaet_am: jetzt,
            ...(phase === "verloren" ? { verlust_grund: "kein_interesse", verloren_am: jetzt } : {}),
          })
          .eq("id", id)
          .not("phase", "eq", "gewonnen");
      }
      await logge("termin", TERMIN_AKTION_TEXT[aktion] ?? `Termin: ${aktion}`);
      if (ergebnis) {
        const s = await speichereErgebnis(service, { terminId, kontaktId: id, phaseVorher: kontakt.phase, eingabe: ergebnis, von: nutzer.user.id });
        if (!s.ok) return NextResponse.json({ ok: false, error: `ergebnis_${s.fehler}` }, { status: 409 });
      }
      return NextResponse.json({ ok: true });
    }
    case "kassenlink": {
      const kuerzel = nutzer.team?.kuerzel;
      const r = await legeKassenlinkAn(
        service,
        {
          produkt: body.produkt,
          raten: body.raten,
          email: kontakt.email,
          name: kontakt.name,
          closer: kuerzel && CLOSER_AUSWAHL.some((c) => c.id === kuerzel) ? kuerzel : null,
          gueltig_tage: body.gueltig_tage,
          notiz: `Aus dem CRM (${nutzer.team?.name ?? nutzer.user.email})`,
        },
        nutzer.user.id,
        getAppUrl(),
      );
      if (!r.ok) return NextResponse.json({ ok: false, error: r.fehler }, { status: r.status });
      await logge("kassenlink", `Kassenlink ${String(body.produkt)} · ${String(body.raten ?? 1)} Rate(n)`, null, { url: r.item.url });
      await service
        .from("crm_kontakte")
        .update({ phase: "angebot", phase_gesetzt_am: jetzt, updated_at: jetzt, letzte_aktivitaet_am: jetzt })
        .eq("id", id)
        .not("phase", "in", "(gewonnen)");
      return NextResponse.json({ ok: true, url: r.item.url });
    }
    case "abschluss": {
      /*
        Verkauf außerhalb der Kasse (Überweisung, Sonderpreis): Phase „Gewonnen“
        mit Produkt, Vertragswert, Datum und Closer. Nur Admins — wie „Gewonnen“
        von Hand bisher (Entscheidung 14.11.2026); neu ist, dass Produkt und Wert
        Pflicht sind und in die Auswertung je Closer eingehen.
      */
      if (!nutzer.istAdmin) return NextResponse.json({ ok: false, error: "abschluss_nur_admin" }, { status: 403 });
      const produkt = String(body.produkt ?? "");
      if (!ABSCHLUSS_PRODUKTE.some((p) => p.id === produkt)) return NextResponse.json({ ok: false, error: "produkt" }, { status: 400 });
      const zahlweise = String(body.zahlweise ?? "");
      if (!ABSCHLUSS_ZAHLWEISEN.some((z) => z.id === zahlweise)) return NextResponse.json({ ok: false, error: "zahlweise" }, { status: 400 });
      const wert = Math.round(Number(body.wert_cents));
      if (!Number.isFinite(wert) || wert <= 0 || wert > 10_000_000) return NextResponse.json({ ok: false, error: "wert" }, { status: 400 });
      const am = typeof body.gewonnen_am === "string" && body.gewonnen_am ? new Date(body.gewonnen_am) : new Date();
      if (Number.isNaN(am.getTime()) || am.getTime() > Date.now() + 86_400_000) return NextResponse.json({ ok: false, error: "datum" }, { status: 400 });
      // Liegt ein Kauf über die Kasse vor, setzt der „Gewonnen“ samt Wert — sonst stünde der Umsatz doppelt da.
      const ilike = kontakt.email.replace(/[\\%_]/g, (c) => `\\${c}`);
      const { data: kaeufe } = await service.from("mentoring_kauf").select("id, produkt, status").ilike("email", ilike);
      if (((kaeufe ?? []) as { produkt: string; status: string }[]).some((x) => x.produkt !== "live" && x.status !== "erstattet")) {
        return NextResponse.json({ ok: false, error: "kauf_vorhanden" }, { status: 409 });
      }
      let closerId = kontakt.closer_id;
      if (body.closer_id !== undefined) {
        closerId = body.closer_id ? String(body.closer_id) : null;
        if (closerId) {
          const { data: c } = await service.from("crm_team").select("user_id").eq("user_id", closerId).maybeSingle();
          if (!c) return NextResponse.json({ ok: false, error: "closer" }, { status: 400 });
        }
      }
      const { error: upErr } = await service
        .from("crm_kontakte")
        .update({
          phase: "gewonnen",
          phase_gesetzt_am: jetzt,
          produkt,
          wert_cents: wert,
          gewonnen_am: am.toISOString(),
          closer_id: closerId,
          wiedervorlage_am: null,
          updated_at: jetzt,
          letzte_aktivitaet_am: jetzt,
        })
        .eq("id", id);
      if (upErr) return NextResponse.json({ ok: false, error: upErr.message }, { status: 500 });
      const pLabel = ABSCHLUSS_PRODUKTE.find((p) => p.id === produkt)?.label ?? produkt;
      const zLabel = ABSCHLUSS_ZAHLWEISEN.find((z) => z.id === zahlweise)?.label ?? zahlweise;
      const euro = (wert / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 2 });
      const notiz = text(body.notiz, 1000);
      await logge("kauf", `Abschluss von Hand: ${pLabel} · ${euro} · ${zLabel}${notiz ? ` — ${notiz}` : ""}`, null, {
        manuell: true,
        produkt,
        wert_cents: wert,
        zahlweise,
        closer_id: closerId,
        gewonnen_am: am.toISOString(),
      });
      // Wie beim Kauf: offene Gesprächsanfrage schließen (stoppt Verkaufsmails).
      await service
        .from("training_leads")
        .update({ status: "gewonnen", updated_at: jetzt })
        .ilike("email", ilike)
        .not("status", "in", "(gewonnen,verloren)");
      return NextResponse.json({ ok: true });
    }
    case "kauf_closer": {
      if (!nutzer.istAdmin) return NextResponse.json({ ok: false, error: "nur_admin" }, { status: 403 });
      const kaufId = String(body.kaufId ?? "");
      const closerId = String(body.closerId ?? "");
      const [{ data: kaufZeile }, { data: c }] = await Promise.all([
        service.from("mentoring_kauf").select("id, email, produkt").eq("id", kaufId).maybeSingle(),
        service.from("crm_team").select("user_id, name, kuerzel").eq("user_id", closerId).maybeSingle(),
      ]);
      const kauf = kaufZeile as { id: string; email: string | null; produkt: string } | null;
      if (!kauf || (kauf.email ?? "").trim().toLowerCase() !== kontakt.email) return NextResponse.json({ ok: false, error: "kauf" }, { status: 404 });
      const closer = c as { user_id: string; name: string; kuerzel: string } | null;
      if (!closer) return NextResponse.json({ ok: false, error: "closer" }, { status: 400 });
      const r = await ordneKaufCloserZu(service, kaufId, closer);
      if (!r.ok) return NextResponse.json({ ok: false, error: r.fehler }, { status: 409 });
      if (!kontakt.closer_id) await service.from("crm_kontakte").update({ closer_id: closer.user_id, updated_at: jetzt }).eq("id", id);
      await logge("zuweisung", `Kauf nachträglich ${closer.name} zugeordnet (Verkaufs-Credit und Provision)`, null, {
        kauf_id: kaufId,
        to_closer_id: closer.user_id,
        effective_at: jetzt,
        bearbeiter: nutzer.user.id,
      });
      return NextResponse.json({ ok: true, buchungen: r.buchungen });
    }
  }
  return NextResponse.json({ ok: false, error: "art" }, { status: 400 });
}
