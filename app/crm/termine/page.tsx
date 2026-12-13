import { CrmTermine } from "@/components/crm/CrmTermine";

export const dynamic = "force-dynamic";

/** `/crm/termine` — alle Analysegespräche; hier wird eingetragen, ob ein Termin stattgefunden hat. */
export default function Seite() {
  return <CrmTermine />;
}
