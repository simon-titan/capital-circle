/**
 * Rechnet gespeicherte Kanäle neu aus den Rohwerten (`utm_source`, Referrer)
 * mit der Regel vom 13.12.2026 (`ermittleKanal`: Quelle vor Referrer,
 * Telegram/WhatsApp/… erkannt). Vorher standen TikTok-Links aus dem
 * Instagram-Browser als Instagram und Telegram als „Sonstige“ in der Datenbank.
 *
 * Betroffen: profiles.funnel_herkunft.kanal, training_bewerbungen.kanal,
 * training_leads.kanal, crm_kontakte.kanal — jeweils über die user_id des
 * Profils. Retargeting/Analysegespräch in `training_bewerbungen` bleiben.
 *
 *   npx tsx scripts/herkunft-neu-berechnen.mts            # nur anzeigen
 *   npx tsx scripts/herkunft-neu-berechnen.mts --schreiben
 */
import { existsSync } from "node:fs";
import dotenv from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { kanalAusHerkunft, normalisiereKanal } from "../lib/training/herkunft";

for (const f of [".env.local", ".env"]) if (existsSync(f)) dotenv.config({ path: f, override: false, quiet: true });
const schreiben = process.argv.includes("--schreiben");
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!.trim(), process.env.SUPABASE_SERVICE_ROLE_KEY!.trim(), { auth: { persistSession: false } });

async function alle<T>(tabelle: string, spalten: string): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await db.from(tabelle).select(spalten).order("created_at").range(i, i + 999);
    if (error) throw new Error(`${tabelle}: ${error.message}`);
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) return out;
  }
}

type H = { kanal?: string; utm_source?: string | null; referrer?: string | null };
const profile = (await alle<{ id: string; funnel_herkunft: H | null }>("profiles", "id, funnel_herkunft")).filter((p) => p.funnel_herkunft);
const neuJeUser = new Map<string, string>();
const aenderungen: { tabelle: string; schluessel: string; alt: string | null; neu: string }[] = [];

for (const p of profile) {
  const neu = kanalAusHerkunft(p.funnel_herkunft);
  if (!neu) continue;
  neuJeUser.set(p.id, neu);
  if (p.funnel_herkunft!.kanal !== neu) aenderungen.push({ tabelle: "profiles", schluessel: p.id, alt: p.funnel_herkunft!.kanal ?? null, neu });
}
for (const b of await alle<{ user_id: string; kanal: string | null }>("training_bewerbungen", "user_id, kanal")) {
  if (b.kanal === "retargeting" || b.kanal === "analysegespraech") continue;
  const neu = neuJeUser.get(b.user_id);
  if (neu && b.kanal !== neu) aenderungen.push({ tabelle: "training_bewerbungen", schluessel: b.user_id, alt: b.kanal, neu });
}
for (const l of await alle<{ id: string; user_id: string | null; kanal: string | null }>("training_leads", "id, user_id, kanal")) {
  const neu = (l.user_id && neuJeUser.get(l.user_id)) || normalisiereKanal(l.kanal);
  if (neu && l.kanal !== neu) aenderungen.push({ tabelle: "training_leads", schluessel: l.id, alt: l.kanal, neu });
}
for (const k of await alle<{ id: string; user_id: string | null; kanal: string | null }>("crm_kontakte", "id, user_id, kanal")) {
  const neu = (k.user_id && neuJeUser.get(k.user_id)) || normalisiereKanal(k.kanal);
  if (neu && k.kanal !== neu) aenderungen.push({ tabelle: "crm_kontakte", schluessel: k.id, alt: k.kanal, neu });
}

const zaehl: Record<string, number> = {};
for (const a of aenderungen) zaehl[`${a.tabelle}: ${a.alt ?? "(leer)"} → ${a.neu}`] = (zaehl[`${a.tabelle}: ${a.alt ?? "(leer)"} → ${a.neu}`] ?? 0) + 1;
console.table(Object.entries(zaehl).sort().map(([w, n]) => ({ aenderung: w, anzahl: n })));
console.log(`${aenderungen.length} Änderungen${schreiben ? " — schreibe …" : " (nur angezeigt, mit --schreiben ausführen)"}`);
if (!schreiben) process.exit(0);

for (const a of aenderungen) {
  let r;
  if (a.tabelle === "profiles") {
    const p = profile.find((x) => x.id === a.schluessel)!;
    r = await db.from("profiles").update({ funnel_herkunft: { ...p.funnel_herkunft, kanal: a.neu } }).eq("id", a.schluessel);
  } else if (a.tabelle === "training_bewerbungen") r = await db.from(a.tabelle).update({ kanal: a.neu }).eq("user_id", a.schluessel);
  else r = await db.from(a.tabelle).update({ kanal: a.neu }).eq("id", a.schluessel);
  if (r.error) console.error(a.tabelle, a.schluessel, r.error.message);
}
console.log("fertig");
