import { Suspense } from "react";
import { DadJournalFrame, DadJournalLaedt, DadJournalRahmen } from "@/components/journal/DadJournalRahmen";
import { dadJournalAdresse } from "@/lib/dad-journal";
import { getCurrentUserAndProfile } from "@/lib/server-data";

/** SSO-Token und Übergabe-Code gehören zu genau diesem Aufruf — nie cachen. */
export const dynamic = "force-dynamic";

/**
 * `/trading-journal` — DAD Journal eingebettet (seit 16.12.2026), seit 17.12.2026
 * immer als komplettes Journal (volle DAD-App, schon angemeldet). Den Zugang
 * prüft das Layout. Das alte Journal bleibt unter `/trading-journal/archiv`
 * voll nutzbar (Entscheidung Emre 17.12.2026), der Knopf „Altes Journal“ führt
 * dorthin.
 * Anmeldung, Rückfallweg und Referrer-Regeln: siehe `lib/dad-journal.ts`.
 */
export default function TradingJournalPage() {
  return (
    <DadJournalRahmen>
      <Suspense fallback={<DadJournalLaedt />}>
        <JournalFrame />
      </Suspense>
    </DadJournalRahmen>
  );
}

/** Fragt DAD an (Anmeldung + Übergabe-Code, ~2 s) — deshalb hinter Suspense. */
async function JournalFrame() {
  const { user, profile } = await getCurrentUserAndProfile();
  if (!user) return null;

  const { src } = await dadJournalAdresse({
    id: user.id,
    email: user.email,
    name: profile?.full_name || profile?.username || null,
    emailBestaetigt: Boolean(user.email_confirmed_at),
  });

  return <DadJournalFrame src={src} />;
}
