import { DadJournalRahmen } from "@/components/journal/DadJournalRahmen";
import { dadJournalAdresse } from "@/lib/dad-journal";
import { getCurrentUserAndProfile } from "@/lib/server-data";
import { createClient } from "@/lib/supabase/server";

/** Der SSO-Token gilt 5 Minuten und gehört zu genau diesem Aufruf — nie cachen. */
export const dynamic = "force-dynamic";

/**
 * `/trading-journal` — DAD Journal eingebettet (seit 16.12.2026). Den Zugang
 * prüft das Layout. Das alte Journal liegt nur lesend unter
 * `/trading-journal/archiv`; der Link erscheint nur, wenn es dort Einträge gibt.
 * Referrer-Regeln: siehe `lib/dad-journal.ts`.
 */
export default async function TradingJournalPage() {
  const { user, profile } = await getCurrentUserAndProfile();
  if (!user) return null;

  const supabase = await createClient();
  const [v2, v1] = await Promise.all([
    supabase.from("journal_trades").select("id", { count: "exact", head: true }),
    supabase.from("trading_journal_trades").select("id", { count: "exact", head: true }),
  ]);

  const { src } = dadJournalAdresse({
    id: user.id,
    email: user.email,
    name: profile?.full_name || profile?.username || null,
    emailBestaetigt: Boolean(user.email_confirmed_at),
  });

  return <DadJournalRahmen src={src} hatArchiv={(v2.count ?? 0) + (v1.count ?? 0) > 0} />;
}
