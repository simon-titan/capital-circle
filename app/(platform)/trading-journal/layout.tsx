import { redirect } from "next/navigation";
import { hatJournalZugang } from "@/lib/mentoring/zugang";
import { getCurrentUserAndProfile } from "@/lib/server-data";

/**
 * Einziger Zugangspunkt des Journals — deckt das eingebettete DAD Journal
 * (`/trading-journal`, seit 16.12.2026) und das alte Journal als Archiv
 * (`/trading-journal/archiv`, weiter voll nutzbar) ab.
 *
 * Zugang heißt `is_paid` oder Admin (`hatInhaltsZugang`) — dieselbe Regel wie
 * Institut, Discord und `public.hat_zugang()`. Nicht `evaluateAccess()`: Die
 * Whop-Konten stehen auf `membership_tier = 'free'` mit `is_paid = true` und
 * wurden damit bis 29.09.2026 ausnahmslos aufs Dashboard zurückgeschickt.
 * Seit 08.11.2026 zusätzlich die Journal-Frist der Ausbildung (`journal_bis`,
 * `hatJournalZugang`): danach geht es auf `/programme` (Upgrade).
 */
export default async function TradingJournalLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await getCurrentUserAndProfile();
  if (!user || !profile) redirect("/einsteig");
  if (!hatJournalZugang(profile)) redirect(profile.membership_tier === "mentoring" && profile.is_paid ? "/programme?journal=abgelaufen" : "/dashboard");

  return children;
}
