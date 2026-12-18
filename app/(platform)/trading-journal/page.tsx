import { DadJournalRahmen } from "@/components/journal/DadJournalRahmen";

/**
 * `/trading-journal` — DAD Journal eingebettet (seit 16.12.2026), seit 17.12.2026
 * immer als komplettes Journal (volle DAD-App, schon angemeldet). Den Zugang
 * prüft das Layout. Das alte Journal bleibt unter `/trading-journal/archiv`
 * voll nutzbar (Entscheidung Emre 17.12.2026), der Knopf „Altes Journal“ führt
 * dorthin.
 * Seit 18.12.2026 steht der Rahmen sofort; die Anmeldung bei DAD macht die Route
 * `./dad/route.ts`, auf die das iframe zeigt. Ablauf und Referrer-Regeln: `lib/dad-journal.ts`.
 */
export default function TradingJournalPage() {
  return <DadJournalRahmen />;
}
