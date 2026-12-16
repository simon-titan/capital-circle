import { HomeView } from "@/components/journal/home/HomeView";
import { getCurrentUserAndProfile } from "@/lib/server-data";

/** Übersicht des alten Journals (Archiv). Das Paid-Gate sitzt im Layout — hier reicht der Anzeigename. */
export default async function JournalArchivPage() {
  const { profile } = await getCurrentUserAndProfile();

  const fullName = profile?.full_name || profile?.username || "Trader";
  const firstName = fullName.trim().split(/\s+/)[0];

  return <HomeView firstName={firstName} />;
}
