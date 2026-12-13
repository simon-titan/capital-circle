"use client";

import { Box, Flex, Input, InputGroup, InputRightElement, Stack, Text, Textarea } from "@chakra-ui/react";
import { useState } from "react";
import { adminInputProps } from "@/components/admin/adminUi";
import { ABSCHLUSS_PRODUKTE, ABSCHLUSS_ZAHLWEISEN, type AbschlussProdukt, type AbschlussZahlweise } from "@/config/crm";
import { fehlerText } from "@/lib/crm/anzeige";
import type { TeamMitglied } from "@/lib/crm/zuweisung";
import { DialogRahmen } from "./Dialoge";
import { Chip, Feldlabel, dunklesFeld } from "./ui";

export type AbschlussWerte = {
  produkt: AbschlussProdukt;
  wert_cents: number;
  zahlweise: AbschlussZahlweise;
  gewonnen_am: string;
  closer_id: string | null;
  notiz: string | null;
};

/** Heute als `YYYY-MM-DD` in Berliner Zeit (für `<input type="date">`). */
const heuteBerlin = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());

/**
 * Verkauf ohne Kassenlink festhalten (nur Admins): Produkt, tatsächlicher
 * Vertragswert, Zahlweise, Datum und wer verkauft hat. Setzt den Kontakt auf
 * „Gewonnen“; der Wert zählt in der Auswertung je Closer (als „von Hand“).
 */
export function AbschlussDialog({
  offen,
  name,
  team,
  vorher,
  onAbbrechen,
  onSpeichern,
}: {
  offen: boolean;
  name: string;
  team: TeamMitglied[];
  vorher: { produkt: string | null; wert_cents: number | null; closer_id: string | null; gewonnen_am: string | null };
  onAbbrechen: () => void;
  /** Gibt einen Fehlercode zurück oder null. */
  onSpeichern: (w: AbschlussWerte) => Promise<string | null>;
}) {
  const start = ABSCHLUSS_PRODUKTE.find((p) => p.id === vorher.produkt)?.id ?? null;
  const [produkt, setProdukt] = useState<AbschlussProdukt | null>(start);
  const [betrag, setBetrag] = useState(vorher.wert_cents ? String(vorher.wert_cents / 100).replace(".", ",") : "");
  // Solange niemand selbst getippt hat, folgt der Betrag dem gewählten Produkt.
  const [getippt, setGetippt] = useState(Boolean(vorher.wert_cents));
  const [zahlweise, setZahlweise] = useState<AbschlussZahlweise | null>(null);
  const [tag, setTag] = useState(vorher.gewonnen_am ? new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date(vorher.gewonnen_am)) : heuteBerlin());
  const [closer, setCloser] = useState<string | null>(vorher.closer_id);
  const [notiz, setNotiz] = useState("");
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);

  const cents = Math.round(Number(betrag.replace(/\./g, "").replace(",", ".")) * 100);
  const ok = Boolean(produkt && zahlweise && Number.isFinite(cents) && cents > 0 && tag);
  const aktiv = team.filter((t) => t.aktiv || t.user_id === closer);

  return (
    <DialogRahmen
      offen={offen}
      onAbbrechen={onAbbrechen}
      titel="Abschluss erfassen"
      unter={`${name} hat gekauft — ohne Kassenlink (Überweisung, Sonderpreis …). Läuft die Zahlung über einen Kassenlink, setzt der Kauf „Gewonnen“ selbst.`}
      knopf="Als gewonnen speichern"
      knopfAus={!ok}
      laeuft={laeuft}
      groesse="lg"
      onKnopf={async () => {
        if (!ok || !produkt || !zahlweise) return;
        setLaeuft(true);
        setFehler(null);
        // Mittag Berliner Zeit: Das Datum bleibt in jeder Zeitzone derselbe Tag.
        const err = await onSpeichern({
          produkt,
          wert_cents: cents,
          zahlweise,
          gewonnen_am: new Date(`${tag}T12:00:00+01:00`).toISOString(),
          closer_id: closer,
          notiz: notiz.trim() || null,
        });
        setLaeuft(false);
        if (err) setFehler(fehlerText(err));
      }}
    >
      <Stack gap={4}>
        <Box>
          <Feldlabel>Produkt</Feldlabel>
          <Flex wrap="wrap" gap={1.5}>
            {ABSCHLUSS_PRODUKTE.map((p) => (
              <Chip
                key={p.id}
                aktiv={produkt === p.id}
                onClick={() => {
                  setProdukt(p.id);
                  if (!getippt) setBetrag(p.vorschlagCents ? String(p.vorschlagCents / 100) : "");
                }}
              >
                {p.label}
              </Chip>
            ))}
          </Flex>
        </Box>
        <Flex gap={3} direction={{ base: "column", sm: "row" }}>
          <Box flex="1">
            <Feldlabel>Vertragswert (brutto)</Feldlabel>
            <InputGroup>
              <Input inputMode="decimal" value={betrag} onChange={(e) => {
                  setBetrag(e.target.value);
                  setGetippt(true);
                }} placeholder="5000" className="cc-num" {...adminInputProps} />
              <InputRightElement color="var(--cc-text-3)" fontSize="14px">
                €
              </InputRightElement>
            </InputGroup>
            <Text fontSize="12px" color="var(--cc-text-3)" mt={1}>
              Was der Kunde tatsächlich zahlt — bei Rabatt den reduzierten Betrag.
            </Text>
          </Box>
          <Box flex="1">
            <Feldlabel>Datum des Abschlusses</Feldlabel>
            <Input type="date" value={tag} max={heuteBerlin()} onChange={(e) => setTag(e.target.value)} {...adminInputProps} {...dunklesFeld} />
          </Box>
        </Flex>
        <Box>
          <Feldlabel>Zahlweise</Feldlabel>
          <Flex wrap="wrap" gap={1.5}>
            {ABSCHLUSS_ZAHLWEISEN.map((z) => (
              <Chip key={z.id} aktiv={zahlweise === z.id} onClick={() => setZahlweise(z.id)}>
                {z.label}
              </Chip>
            ))}
          </Flex>
        </Box>
        <Box>
          <Feldlabel>Verkauft von</Feldlabel>
          {aktiv.length === 0 ? (
            <Text fontSize="13px" color="var(--cc-text-3)">
              Noch niemand im CRM-Team eingetragen — der Abschluss zählt dann unter „Nicht zugewiesen“.
            </Text>
          ) : (
            <Flex wrap="wrap" gap={1.5}>
              {aktiv.map((t) => (
                <Chip key={t.user_id} aktiv={closer === t.user_id} onClick={() => setCloser(t.user_id)}>
                  {t.name}
                </Chip>
              ))}
              <Chip aktiv={closer === null} onClick={() => setCloser(null)}>
                Niemand
              </Chip>
            </Flex>
          )}
        </Box>
        <Box>
          <Feldlabel>Notiz (optional)</Feldlabel>
          <Textarea rows={2} value={notiz} onChange={(e) => setNotiz(e.target.value)} placeholder="z. B. 2 Raten per Überweisung, Rabatt wegen …" {...adminInputProps} />
        </Box>
        {fehler ? (
          <Text fontSize="13px" color="var(--cc-danger)">
            {fehler}
          </Text>
        ) : null}
      </Stack>
    </DialogRahmen>
  );
}
