import { JournalChrome } from "@/components/journal/JournalChrome";
import { createClient } from "@/lib/supabase/server";

/**
 * Altes Journal (seit 16.12.2026 hinter DAD Journal, voll nutzbar). Den Zugang prüft das
 * Layout darüber. Hier nur: Gibt es Einträge im klassischen Journal (v1, bis
 * 07/2026)? Dann erscheint der Punkt „Klassisches Journal“ in der Navigation.
 */
export default async function JournalArchivLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { count } = await supabase.from("trading_journal_trades").select("id", { count: "exact", head: true });

  return <JournalChrome hatKlassisch={(count ?? 0) > 0}>{children}</JournalChrome>;
}
