import { DadJournalRahmen } from "@/components/journal/DadJournalRahmen";
import { dadJournalAdresse } from "@/lib/dad-journal";
import { getCurrentUserAndProfile } from "@/lib/server-data";

/** Der SSO-Token gilt 5 Minuten und gehört zu genau diesem Aufruf — nie cachen. */
export const dynamic = "force-dynamic";

/**
 * `/trading-journal` — DAD Journal eingebettet (seit 16.12.2026). Den Zugang
 * prüft das Layout. Das alte Journal bleibt unter `/trading-journal/archiv`
 * voll nutzbar (Entscheidung Emre 17.12.2026), der Knopf „Altes Journal“ führt
 * dorthin.
 * Referrer-Regeln: siehe `lib/dad-journal.ts`.
 */
export default async function TradingJournalPage() {
  const { user, profile } = await getCurrentUserAndProfile();
  if (!user) return null;

  const { src } = dadJournalAdresse({
    id: user.id,
    email: user.email,
    name: profile?.full_name || profile?.username || null,
    emailBestaetigt: Boolean(user.email_confirmed_at),
  });

  return <DadJournalRahmen src={src} />;
}
