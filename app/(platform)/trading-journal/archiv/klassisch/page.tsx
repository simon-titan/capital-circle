import { KlassischView, type KlassischZeile } from "@/components/journal/KlassischView";
import { getPresignedGetUrlWennVorhanden } from "@/lib/storage";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Klassisches Journal (v1, `trading_journal_trades`, Migration 041) — von
 * 09/2026 bis 12/2026 unsichtbar, seit 16.12.2026 hier wieder lesbar. Nur
 * lesen; RLS liefert nur eigene Zeilen. Screenshots als signierte Adresse (1 h),
 * fehlt die Datei in R2, bleibt der Link weg.
 */
export default async function KlassischesJournalPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("trading_journal_trades")
    .select(
      "id,trade_date,trade_time,asset,direction,contracts,entry_price,sl_ticks,tp_ticks,result_ticks,result_dollar,rr,strategy,session,emotion_before,emotion_after,notes,screenshot_storage_key",
    )
    .order("trade_date", { ascending: false })
    .order("trade_time", { ascending: false, nullsFirst: false })
    .limit(2000);

  const zeilen: KlassischZeile[] = await Promise.all(
    (data ?? []).map(async ({ screenshot_storage_key, ...t }) => ({
      ...t,
      screenshotUrl: screenshot_storage_key
        ? await getPresignedGetUrlWennVorhanden(screenshot_storage_key, 60 * 60).catch(() => null)
        : null,
    })),
  );

  return <KlassischView zeilen={zeilen} />;
}
