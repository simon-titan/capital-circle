import { redirect } from "next/navigation";
import { Box, Button, Table, Tbody, Td, Text, Th, Thead, Tr } from "@chakra-ui/react";
import { ADMIN_CARD_CLASS, AdminPageHeader, adminTableSx } from "@/components/admin/adminUi";
import { ladeJournalExport } from "@/lib/journal/export-laden";
import { requireAdmin } from "@/lib/supabase/admin-auth";
import { createServiceClient } from "@/lib/supabase/service";
import { ladeAuthInfos } from "@/lib/training/board";

export const dynamic = "force-dynamic";

/**
 * `/admin/journal-export` — das alte Journal (Archiv seit 16.12.2026) je Schüler,
 * zum Übernehmen nach DAD Journal. Nur lesend; Download über
 * `/api/admin/journal-export` (ZIP, ein Ordner je Schüler).
 */
export default async function AdminJournalExportPage() {
  const { error } = await requireAdmin();
  if (error) redirect("/dashboard");

  const service = createServiceClient();
  const daten = await ladeJournalExport(service);
  const ids = new Set(daten.map((d) => d.userId));
  const [auth, { data: profile }] = await Promise.all([
    ladeAuthInfos(service, ids),
    service.from("profiles").select("id,full_name").in("id", [...ids]),
  ]);
  const name = new Map(((profile ?? []) as { id: string; full_name: string | null }[]).map((p) => [p.id, p.full_name]));
  const summe = (f: (d: (typeof daten)[number]) => number) => daten.reduce((s, d) => s + f(d), 0);
  daten.sort((a, b) => b.journalAnzahl + b.klassischAnzahl - (a.journalAnzahl + a.klassischAnzahl));

  return (
    <Box>
      <AdminPageHeader
        title="Journal-Export"
        subtitle={`Altes Journal, nur lesend: ${daten.length} Schüler, ${summe((d) => d.journalAnzahl)} Trades (Journal v2), ${summe((d) => d.klassischAnzahl)} Trades (klassisch), ${summe((d) => d.bilderAnzahl)} Bilder. Die ZIP enthält je Schüler einen Ordner mit journal.csv und/oder klassisch.csv.`}
      />
      <Box mb={5}>
        <Button as="a" href="/api/admin/journal-export" variant="gold" size="sm">
          ZIP herunterladen
        </Button>
      </Box>
      <Text fontSize="sm" color="var(--cc-text-2)" mb={4} maxW="52rem" lineHeight={1.6}>
        journal.csv: Datum, Symbol, Richtung, Menge, Ein- und Ausstieg (Preis, Zeit in UTC), Ergebnis brutto/Gebühren/netto in
        USD, Notizen. klassisch.csv: Einstiegspreis, SL/TP und Ergebnis in Ticks, Ergebnis in $, Strategie, Notizen; einen
        Ausstiegspreis gibt es dort nicht. Bilder liegen weiter in R2 und stehen nur als Anzahl in der CSV.
      </Text>
      <Box className={ADMIN_CARD_CLASS} p={{ base: 2, md: 3 }} overflowX="auto">
        <Table size="sm" sx={adminTableSx}>
          <Thead>
            <Tr>
              <Th>Schüler</Th>
              <Th>E-Mail</Th>
              <Th isNumeric>Journal v2</Th>
              <Th isNumeric>Klassisch</Th>
              <Th isNumeric>Bilder</Th>
            </Tr>
          </Thead>
          <Tbody>
            {daten.map((d) => (
              <Tr key={d.userId}>
                <Td>{name.get(d.userId) || "—"}</Td>
                <Td>{auth.get(d.userId)?.email ?? "—"}</Td>
                <Td isNumeric className="cc-num">{d.journalAnzahl}</Td>
                <Td isNumeric className="cc-num">{d.klassischAnzahl}</Td>
                <Td isNumeric className="cc-num">{d.bilderAnzahl}</Td>
              </Tr>
            ))}
          </Tbody>
        </Table>
      </Box>
    </Box>
  );
}
