import type { SupabaseClient } from "@supabase/supabase-js";
import { TRAINING_MODUL_ID } from "@/config/training";
import { getModulePublishedPlaylist, isPlaylistVideoDone } from "@/lib/module-video";
import { parseVideoProgressByVideo } from "@/lib/server-data";
import { kanalAusHerkunft } from "./herkunft";

/**
 * Daten für das CRM-Board `/admin/training`: Registrierungen aus dem Free
 * Training mit Videostand, dazu die Analysegespräch-Anfragen (`training_leads`).
 * Nur mit Service-Client aufrufen.
 */

export type TrainingRegistrierung = {
  id: string;
  /** Kanal aus `profiles.funnel_herkunft` (YouTube, Instagram, …). */
  kanal: string;
  utmCampaign: string | null;
  name: string;
  email: string | null;
  registriertAm: string;
  bestaetigt: boolean;
  gesehen: number;
  isPaid: boolean;
  tier: string;
  zugang: BoardZugang | null;
  pause: boolean;
};

export type BoardBewerbung = {
  id: string;
  user_id: string;
  name: string;
  email: string;
  antworten: Record<string, string>;
  kontakt_gewuenscht: boolean;
  telefon: string | null;
  status: "offen" | "angenommen" | "abgelehnt";
  eingereicht_am: string;
  adresse_bestaetigt_am: string | null;
  geprueft_am: string | null;
  notiz: string | null;
  kanal: string | null;
};

export type BoardZugang = {
  freigeschaltetAm: string;
  endeAm: string;
  verlaengert: boolean;
  gestartetAm: string | null;
  ausBestand: boolean;
};

export type BoardVersand = {
  id: string;
  vorlage: string;
  bezug: string;
  email: string;
  status: string;
  grund: string | null;
  faellig_am: string | null;
  gesendet_am: string | null;
  created_at: string;
};

export type BoardTermin = {
  id: string;
  lead_art: "training" | "discord";
  email: string;
  name: string | null;
  start_am: string;
  berater_name: string | null;
  join_url: string | null;
  status: string;
  vorgaenger_id: string | null;
  no_show_am: string | null;
  created_at: string;
};

export type TrainingLeadZeile = {
  id: string;
  user_id: string | null;
  name: string;
  email: string;
  phone: string | null;
  stelle: string;
  kanal: string | null;
  answers: Record<string, string>;
  videos_gesehen: number;
  status: string;
  closer: string | null;
  produkt: string | null;
  revenue_cents: number | null;
  notizen: string | null;
  termin_am: string | null;
  gewonnen_am: string | null;
  created_at: string;
};

const MAX_SEITEN = 20;

/** E-Mail und Bestätigung je Konto aus der Auth-Verwaltung (seitenweise). */
export async function ladeAuthInfos(service: SupabaseClient, ids: Set<string>) {
  const map = new Map<string, { email: string | null; bestaetigt: boolean }>();
  for (let seite = 1; seite <= MAX_SEITEN && map.size < ids.size; seite++) {
    const { data, error } = await service.auth.admin.listUsers({ page: seite, perPage: 1000 });
    if (error) break;
    for (const u of data.users) {
      if (ids.has(u.id)) map.set(u.id, { email: u.email ?? null, bestaetigt: Boolean(u.email_confirmed_at) });
    }
    if (data.users.length < 1000) break;
  }
  return map;
}

/** Optionaler Lesezugriff: Fehlt Migration 110, bleibt die Liste leer statt das Board zu kippen. */
async function optional<T>(p: PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await p;
  if (error) {
    if (!/does not exist|schema cache/i.test(error.message)) console.error("[training/board]", error.message);
    return [];
  }
  return data ?? [];
}

export async function ladeTrainingBoard(service: SupabaseClient): Promise<{
  registrierungen: TrainingRegistrierung[];
  leads: TrainingLeadZeile[];
  videoAnzahl: number;
  bewerbungen: BoardBewerbung[];
  versand: BoardVersand[];
  termine: BoardTermin[];
}> {
  const [{ data: profile, error: profilFehler }, { data: leads, error: leadFehler }, playlist] = await Promise.all([
    service
      .from("profiles")
      .select("id, full_name, training_registriert_am, is_paid, membership_tier, funnel_herkunft")
      .not("training_registriert_am", "is", null)
      .order("training_registriert_am", { ascending: false })
      .limit(2000),
    service.from("training_leads").select("*").order("created_at", { ascending: false }).limit(2000),
    getModulePublishedPlaylist(service, TRAINING_MODUL_ID).catch(() => []),
  ]);
  if (profilFehler) throw new Error(`Registrierungen nicht lesbar: ${profilFehler.message}`);
  const [bewerbungen, zugaenge, pausen, versand, termine] = await Promise.all([
    optional<BoardBewerbung>(service.from("training_bewerbungen").select("*").order("eingereicht_am", { ascending: false }).limit(2000)),
    optional<Record<string, unknown>>(service.from("training_zugang").select("*").limit(5000)),
    optional<{ email: string }>(service.from("kontakt_pause").select("email").is("aufgehoben_am", null)),
    optional<BoardVersand>(
      service
        .from("mail_versand")
        .select("id, vorlage, bezug, email, status, grund, faellig_am, gesendet_am, created_at")
        .order("created_at", { ascending: false })
        .limit(500),
    ),
    optional<BoardTermin>(
      service
        .from("termine")
        .select("id, lead_art, email, name, start_am, berater_name, join_url, status, vorgaenger_id, no_show_am, created_at")
        .gte("start_am", new Date(Date.now() - 60 * 86_400_000).toISOString())
        .order("start_am", { ascending: false })
        .limit(1000),
    ),
  ]);
  const zugangJe = new Map(zugaenge.map((z) => [z.user_id as string, z]));
  const pausiert = new Set(pausen.map((p) => p.email));
  if (leadFehler) throw new Error(`training_leads nicht lesbar: ${leadFehler.message}`);

  const ids = new Set((profile ?? []).map((p) => p.id as string));
  const [authInfos, { data: fortschritt }] = await Promise.all([
    ladeAuthInfos(service, ids),
    ids.size
      ? service
          .from("user_progress")
          .select("user_id, video_progress_by_video")
          .eq("module_id", TRAINING_MODUL_ID)
          .in("user_id", [...ids])
      : Promise.resolve({ data: [] as { user_id: string; video_progress_by_video: unknown }[] }),
  ]);

  const gesehenJe = new Map<string, number>();
  for (const row of fortschritt ?? []) {
    const map = parseVideoProgressByVideo(row.video_progress_by_video);
    let n = 0;
    while (n < playlist.length && isPlaylistVideoDone(playlist[n], map)) n++;
    gesehenJe.set(row.user_id as string, n);
  }

  return {
    registrierungen: (profile ?? []).map((p) => {
      const info = authInfos.get(p.id as string);
      const herkunft = (p.funnel_herkunft ?? null) as
        | { kanal?: string; utm_source?: string | null; referrer?: string | null; utm_campaign?: string | null }
        | null;
      return {
        id: p.id as string,
        // Neu aus den Rohwerten (`kanalAusHerkunft`): Das gespeicherte `kanal` stammt teils aus der alten Regel.
        kanal: kanalAusHerkunft(herkunft) ?? "direkt",
        utmCampaign: herkunft?.utm_campaign ?? null,
        name: ((p.full_name as string | null) ?? "").trim() || "—",
        email: info?.email ?? null,
        registriertAm: p.training_registriert_am as string,
        bestaetigt: info?.bestaetigt ?? false,
        gesehen: gesehenJe.get(p.id as string) ?? 0,
        isPaid: Boolean(p.is_paid),
        tier: String(p.membership_tier ?? "free"),
        zugang: (() => {
          const z = zugangJe.get(p.id as string);
          if (!z) return null;
          const verlaengert = z.verlaengerung_status === "aktiv";
          return {
            freigeschaltetAm: z.freigeschaltet_am as string,
            endeAm: (verlaengert && z.verlaengerung_ende_am ? z.verlaengerung_ende_am : z.original_ende_am) as string,
            verlaengert,
            gestartetAm: (z.gestartet_am as string | null) ?? null,
            ausBestand: Boolean(z.aus_bestand),
          };
        })(),
        pause: Boolean(info?.email && pausiert.has(info.email.toLowerCase())),
      };
    }),
    leads: (leads ?? []) as TrainingLeadZeile[],
    videoAnzahl: playlist.length,
    bewerbungen,
    versand,
    termine,
  };
}
