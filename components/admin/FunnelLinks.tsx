"use client";

import { Box, Button, Flex, Grid, HStack, Input, Select, Stack, Table, Tbody, Td, Text, Th, Thead, Tr, useToast } from "@chakra-ui/react";
import { Copy } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ADMIN_CARD_CLASS,
  AdminCardTitle,
  AdminLabel,
  adminCardPadding,
  adminChipProps,
  adminInputProps,
  adminOptionStyle,
  adminTableSx,
} from "@/components/admin/adminUi";
import { kanalLabel } from "@/config/training";
import type { FunnelLinkAuswertung, LinkZahlen } from "@/lib/tracking/funnel-links";

/**
 * Tracking-Links für `/training` und `/call` (`/admin/tracking`, oben):
 * Link-Baukasten und Auswertung je Kanal und je Link. Daten aus
 * `/api/admin/tracking/funnel` (`lib/tracking/funnel-links.ts`).
 */

const ZEITRAEUME = [
  { tage: 7, label: "7 Tage" },
  { tage: 30, label: "30 Tage" },
  { tage: 90, label: "90 Tage" },
  { tage: 0, label: "Gesamt" },
] as const;

const QUELLEN_VORSCHLAG = ["instagram", "tiktok", "youtube", "telegram", "whatsapp", "facebook", "podcast", "email"] as const;

const euro = (c: number) => (c ? `${(c / 100).toLocaleString("de-DE", { maximumFractionDigits: 0 })} €` : "–");
const quote = (teil: number, ganz: number) => (ganz ? `${((teil / ganz) * 100).toLocaleString("de-DE", { maximumFractionDigits: 1 })} %` : "–");
const zahl = (n: number) => (n ? n.toLocaleString("de-DE") : "–");

/** Kleinbuchstaben, Ziffern, `-` und `_` — so bleiben Links und Auswertung gleich geschrieben. */
const sauber = (v: string) =>
  v
    .trim()
    .toLowerCase()
    .replace(/[äöüß]/g, (c) => ({ ä: "ae", ö: "oe", ü: "ue", ß: "ss" })[c] ?? c)
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");

export function FunnelLinks() {
  const [tage, setTage] = useState<number>(30);
  const [daten, setDaten] = useState<FunnelLinkAuswertung | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);

  const laden = useCallback(async (t: number) => {
    setFehler(null);
    const j = (await fetch(`/api/admin/tracking/funnel?tage=${t}`, { cache: "no-store" })
      .then((r) => r.json())
      .catch(() => null)) as ({ ok: boolean; error?: string } & Partial<FunnelLinkAuswertung>) | null;
    if (!j?.ok) {
      setFehler(j?.error ?? "Auswertung nicht ladbar.");
      return;
    }
    setDaten(j as FunnelLinkAuswertung);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Laden beim Zeitraumwechsel
    void laden(tage);
  }, [laden, tage]);

  return (
    <Stack gap={4}>
      <LinkBaukasten />

      <Box className={ADMIN_CARD_CLASS} p={adminCardPadding}>
        <Flex justify="space-between" align="center" gap={3} wrap="wrap" mb={3}>
          <AdminCardTitle>Auswertung /training und /call</AdminCardTitle>
          <HStack gap={2} wrap="wrap">
            {ZEITRAEUME.map((z) => (
              <Button key={z.tage} {...adminChipProps(tage === z.tage)} onClick={() => setTage(z.tage)}>
                {z.label}
              </Button>
            ))}
          </HStack>
        </Flex>
        <Text fontSize="sm" color="var(--cc-text-2)" mb={4}>
          Jede Zahl zählt in dem Zeitraum, in dem sie passiert ist. Eine Person bleibt dem Link zugeordnet, über den sie
          zuerst kam (30 Tage im Browser gemerkt, auch wenn sie später ohne Link wiederkommt oder von /training zu /call
          wechselt).{" "}
          {daten?.besucheFehlen
            ? "Besuche werden noch nicht gezählt — Migration 117 ist in der Datenbank nicht eingespielt."
            : daten?.besucheSeit
              ? `Besuche werden seit ${new Date(daten.besucheSeit).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" })} gezählt.`
              : "Besuche werden ab jetzt gezählt."}
        </Text>
        {fehler ? (
          <Text fontSize="sm" color="var(--cc-danger)">
            {fehler}
          </Text>
        ) : !daten ? (
          <Text fontSize="sm" color="var(--cc-text-3)">
            Lade …
          </Text>
        ) : (
          <Stack gap={6}>
            <Tabelle
              titel="Je Kanal"
              zeilen={daten.kanaele.map((k) => ({ key: k.kanal, kopf: [kanalLabel[k.kanal]], z: k }))}
              koepfe={["Kanal"]}
            />
            <Tabelle
              titel="Je Link"
              zeilen={daten.links.map((l) => ({
                key: l.schluessel,
                kopf:
                  l.schluessel === "(ohne Link)"
                    ? ["ohne UTM", "", "", ""]
                    : [l.quelle ?? "–", l.medium ?? "–", l.kampagne ?? "–", l.inhalt ?? "–"],
                z: l,
              }))}
              koepfe={["Quelle", "Medium", "Kampagne", "Inhalt"]}
            />
          </Stack>
        )}
      </Box>
    </Stack>
  );
}

function Tabelle({
  titel,
  koepfe,
  zeilen,
}: {
  titel: string;
  koepfe: string[];
  zeilen: { key: string; kopf: string[]; z: LinkZahlen }[];
}) {
  const summe = useMemo(() => {
    const s: LinkZahlen = { besucheTraining: 0, besucheCall: 0, bewerbungen: 0, angenommen: 0, anfragen: 0, termine: 0, gefuehrt: 0, kaeufe: 0, umsatzCents: 0 };
    for (const { z } of zeilen) for (const k of Object.keys(s) as (keyof LinkZahlen)[]) s[k] += z[k];
    return s;
  }, [zeilen]);
  const zellen = (z: LinkZahlen) => (
    <>
      <Td isNumeric className="cc-num">{zahl(z.besucheTraining)}</Td>
      <Td isNumeric className="cc-num">{zahl(z.bewerbungen)}</Td>
      <Td isNumeric className="cc-num" color="var(--cc-text-2)">{quote(z.bewerbungen, z.besucheTraining)}</Td>
      <Td isNumeric className="cc-num">{zahl(z.angenommen)}</Td>
      <Td isNumeric className="cc-num">{zahl(z.besucheCall)}</Td>
      <Td isNumeric className="cc-num">{zahl(z.anfragen)}</Td>
      <Td isNumeric className="cc-num">{zahl(z.termine)}</Td>
      <Td isNumeric className="cc-num">{zahl(z.gefuehrt)}</Td>
      <Td isNumeric className="cc-num">{zahl(z.kaeufe)}</Td>
      <Td isNumeric className="cc-num">{euro(z.umsatzCents)}</Td>
    </>
  );
  return (
    <Box>
      <AdminLabel mb={2}>{titel}</AdminLabel>
      {zeilen.length === 0 ? (
        <Text fontSize="sm" color="var(--cc-text-3)">
          Im Zeitraum nichts gezählt.
        </Text>
      ) : (
        <Box overflowX="auto">
          <Table size="sm" sx={adminTableSx}>
            <Thead>
              <Tr>
                {koepfe.map((k) => (
                  <Th key={k}>{k}</Th>
                ))}
                <Th isNumeric title="Besuche auf /training">Besuche /training</Th>
                <Th isNumeric>Bewerbungen</Th>
                <Th isNumeric title="Bewerbungen je Besuch auf /training">Quote</Th>
                <Th isNumeric>Angenommen</Th>
                <Th isNumeric title="Besuche auf /call">Besuche /call</Th>
                <Th isNumeric title="Ausgefüllte Fragen zum Analysegespräch (/call und Mitgliederbereich)">Anfragen</Th>
                <Th isNumeric title="Gebuchte Analysegespräche (ohne Umbuchungen)">Termine</Th>
                <Th isNumeric>Geführt</Th>
                <Th isNumeric title="Main, Premium, Ausbildung — ohne Erstattungen und Live-Abo">Käufe</Th>
                <Th isNumeric title="Vertragswert der Käufe">Umsatz</Th>
              </Tr>
            </Thead>
            <Tbody>
              {zeilen.map((r) => (
                <Tr key={r.key}>
                  {r.kopf.map((t, i) => (
                    <Td key={i} whiteSpace="nowrap" color={t === "–" || t === "ohne UTM" ? "var(--cc-text-3)" : undefined}>
                      {t}
                    </Td>
                  ))}
                  {zellen(r.z)}
                </Tr>
              ))}
              <Tr>
                <Td fontWeight={600} colSpan={koepfe.length}>
                  Summe
                </Td>
                {zellen(summe)}
              </Tr>
            </Tbody>
          </Table>
        </Box>
      )}
    </Box>
  );
}

/* ─── Link-Baukasten ─────────────────────────────────────────────────────── */

function LinkBaukasten() {
  const toast = useToast();
  const [ziel, setZiel] = useState<"/training" | "/call">("/training");
  const [quelle, setQuelle] = useState("instagram");
  const [medium, setMedium] = useState("");
  const [kampagne, setKampagne] = useState("");
  const [inhalt, setInhalt] = useState("");
  const [basis, setBasis] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Herkunft der Seite erst im Browser bekannt
    setBasis(window.location.origin);
  }, []);

  const url = useMemo(() => {
    const p = new URLSearchParams();
    if (sauber(quelle)) p.set("utm_source", sauber(quelle));
    if (sauber(medium)) p.set("utm_medium", sauber(medium));
    if (sauber(kampagne)) p.set("utm_campaign", sauber(kampagne));
    if (sauber(inhalt)) p.set("utm_content", sauber(inhalt));
    const q = p.toString();
    return `${basis}${ziel}${q ? `?${q}` : ""}`;
  }, [basis, ziel, quelle, medium, kampagne, inhalt]);

  return (
    <Box className={ADMIN_CARD_CLASS} p={adminCardPadding}>
      <AdminCardTitle mb={1}>Tracking-Link erstellen</AdminCardTitle>
      <Text fontSize="sm" color="var(--cc-text-2)" mb={4}>
        Jeder Link mit eigener Quelle, Kampagne oder eigenem Inhalt erscheint unten als eigene Zeile. Gespeichert werden
        muss nichts — es zählt, was in der Adresse steht. Kleinschreibung, keine Leerzeichen.
      </Text>
      <Grid templateColumns={{ base: "1fr", md: "repeat(5, minmax(0, 1fr))" }} gap={3}>
        <Box>
          <AdminLabel mb={1}>Ziel</AdminLabel>
          <Select value={ziel} onChange={(e) => setZiel(e.target.value as "/training" | "/call")} {...adminInputProps}>
            <option value="/training" style={adminOptionStyle}>
              /training (Bewerbung)
            </option>
            <option value="/call" style={adminOptionStyle}>
              /call (Analysegespräch)
            </option>
          </Select>
        </Box>
        <Box>
          <AdminLabel mb={1}>Quelle (utm_source)</AdminLabel>
          <Input list="funnel-quellen" value={quelle} onChange={(e) => setQuelle(e.target.value)} placeholder="instagram" {...adminInputProps} />
          <datalist id="funnel-quellen">
            {QUELLEN_VORSCHLAG.map((q) => (
              <option key={q} value={q} />
            ))}
          </datalist>
        </Box>
        <Box>
          <AdminLabel mb={1}>Medium (optional)</AdminLabel>
          <Input value={medium} onChange={(e) => setMedium(e.target.value)} placeholder="social, story, dm" {...adminInputProps} />
        </Box>
        <Box>
          <AdminLabel mb={1}>Kampagne (optional)</AdminLabel>
          <Input value={kampagne} onChange={(e) => setKampagne(e.target.value)} placeholder="dezember" {...adminInputProps} />
        </Box>
        <Box>
          <AdminLabel mb={1}>Inhalt (optional)</AdminLabel>
          <Input value={inhalt} onChange={(e) => setInhalt(e.target.value)} placeholder="link_in_bio" {...adminInputProps} />
        </Box>
      </Grid>
      <Flex mt={4} gap={2} align="center" wrap="wrap">
        <Text className="cc-num" fontSize="sm" px={3} py={2} borderRadius="10px" bg="rgba(255,255,255,0.04)" border="1px solid var(--cc-line)" flex="1" minW="240px" wordBreak="break-all">
          {url}
        </Text>
        <Button
          size="sm"
          variant="gold"
          leftIcon={<Copy size={14} />}
          isDisabled={!sauber(quelle)}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              toast({ status: "success", title: "Link kopiert", duration: 2000 });
            } catch {
              toast({ status: "error", title: "Kopieren nicht möglich — Link markieren und kopieren.", duration: 3000 });
            }
          }}
        >
          Kopieren
        </Button>
      </Flex>
    </Box>
  );
}
