"use client";

import { Box, Button, Flex, HStack, Stack, StackDivider, Text } from "@chakra-ui/react";
import { CalendarCheck, Video } from "lucide-react";
import NextLink from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { StatusPill, type AdminTone } from "@/components/admin/adminUi";
import { CALL_OUTCOMES, CALL_PRODUKTE, NO_SHOW_ANRUF_MINUTEN } from "@/config/crm";
import { wann } from "@/lib/crm/anzeige";
import type { TerminZeile } from "@/lib/crm/daten";
import { SeitenKopf } from "./CrmRahmen";
import { AktualisierenKnopf, Hinweis, closerName, useJetzt, useKontakte, useNeuLadenBeiRueckkehr } from "./gemeinsam";
import { TerminStatusKnoepfe } from "./TerminStatusKnoepfe";
import { Abschnitt, Avatar, Chip, Laden, LeerZustand, useCrm } from "./ui";

/**
 * `/crm/termine` — alle Analysegespräche an einer Stelle. Standard ist „Status
 * offen“: vergangene Termine, bei denen noch niemand eingetragen hat, ob sie
 * stattgefunden haben. Dort direkt „Stattgefunden“ (mit Ergebnis-Maske) oder
 * „Nicht erschienen“.
 */

type Ansicht = "offen" | "anstehend" | "erledigt" | "alle";

const ANSICHTEN: { id: Ansicht; label: string }[] = [
  { id: "offen", label: "Status offen" },
  { id: "anstehend", label: "Anstehend" },
  { id: "erledigt", label: "Erledigt" },
  { id: "alle", label: "Alle" },
];

const outcomeLabel = Object.fromEntries(CALL_OUTCOMES.map((o) => [o.id, o.label])) as Record<string, string>;
const produktLabel = Object.fromEntries(CALL_PRODUKTE.map((p) => [p.id, p.label])) as Record<string, string>;

function stand(t: TerminZeile, jetzt: number): { art: Ansicht; label: string; ton: AdminTone } {
  const start = new Date(t.start_am).getTime();
  if (t.status === "gebucht") {
    if (jetzt < start) return { art: "anstehend", label: "Anstehend", ton: "neutral" };
    if (jetzt < start + NO_SHOW_ANRUF_MINUTEN * 60_000) return { art: "offen", label: "Läuft gerade", ton: "attention" };
    return { art: "offen", label: "Status offen", ton: "danger" };
  }
  if (t.status === "gefuehrt") return { art: "erledigt", label: "Stattgefunden", ton: "success" };
  if (t.status === "no_show") return { art: "erledigt", label: "Nicht erschienen", ton: "danger" };
  return { art: "erledigt", label: "Abgesagt", ton: "neutral" };
}

export function CrmTermine() {
  const { ichId, pfad } = useCrm();
  const { daten } = useKontakte();
  const [termine, setTermine] = useState<TerminZeile[] | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [laedt, setLaedt] = useState(false);
  const [ansicht, setAnsicht] = useState<Ansicht>("offen");
  const [nurMeine, setNurMeine] = useState(false);
  const jetzt = useJetzt();
  const team = useMemo(() => daten?.team ?? [], [daten]);

  const laden = useCallback(async () => {
    setLaedt(true);
    const j = (await fetch("/api/crm/termine", { cache: "no-store" })
      .then((r) => r.json())
      .catch(() => null)) as { ok: boolean; termine?: TerminZeile[]; error?: string } | null;
    setLaedt(false);
    if (!j?.ok) {
      setFehler(j?.error ?? "Termine nicht ladbar.");
      return;
    }
    setFehler(null);
    setTermine(j.termine ?? []);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- einmal laden
    void laden();
  }, [laden]);
  useNeuLadenBeiRueckkehr(laden);

  const mitStand = useMemo(
    () => (termine ?? []).filter((t) => !nurMeine || t.closerId === ichId).map((t) => ({ t, s: stand(t, jetzt) })),
    [termine, nurMeine, ichId, jetzt],
  );
  const zahl = (a: Ansicht) => (a === "alle" ? mitStand.length : mitStand.filter((x) => x.s.art === a).length);
  const sicht = useMemo(() => {
    const liste = mitStand.filter((x) => ansicht === "alle" || x.s.art === ansicht);
    // Anstehend: das Nächste zuerst; sonst das Jüngste zuerst.
    return ansicht === "anstehend" ? [...liste].reverse() : liste;
  }, [mitStand, ansicht]);

  return (
    <Stack gap={5}>
      <SeitenKopf
        titel="Termine"
        unter="Nach jedem Analysegespräch hier eintragen, ob es stattgefunden hat — sonst zählt es nirgends (Show-Rate, Abschlussquote, Provision)."
        rechts={
          <>
            {ichId ? (
              <HStack gap={1.5}>
                <Chip aktiv={nurMeine} onClick={() => setNurMeine(true)}>
                  Meine
                </Chip>
                <Chip aktiv={!nurMeine} onClick={() => setNurMeine(false)}>
                  Ganzes Team
                </Chip>
              </HStack>
            ) : null}
            <AktualisierenKnopf laedt={laedt} onClick={() => void laden()} />
          </>
        }
      />
      {fehler ? <Hinweis meldung={{ art: "fehler", text: fehler }} /> : null}

      <Flex gap={1.5} wrap="wrap">
        {ANSICHTEN.map((a) => (
          <Chip key={a.id} aktiv={ansicht === a.id} zahl={termine ? zahl(a.id) : undefined} onClick={() => setAnsicht(a.id)}>
            {a.label}
          </Chip>
        ))}
      </Flex>

      <Abschnitt>
        {!termine ? (
          <Laden zeilen={5} />
        ) : sicht.length === 0 ? (
          <LeerZustand
            icon={CalendarCheck}
            titel={ansicht === "offen" ? "Alles eingetragen" : "Keine Termine"}
            text={ansicht === "offen" ? "Bei jedem vergangenen Termin steht, ob er stattgefunden hat." : "In dieser Ansicht steht gerade nichts."}
          />
        ) : (
          <Stack gap={0} divider={<StackDivider borderColor="var(--cc-line)" />}>
            {sicht.map(({ t, s }) => {
              const name = t.name ?? t.email;
              const href = t.kontaktId ? pfad(`/kontakte/${t.kontaktId}`) : null;
              return (
                <Flex key={t.id} align="center" gap={3} py={3} wrap={{ base: "wrap", md: "nowrap" }}>
                  <Avatar name={name} groesse={34} />
                  <Box flex="1" minW="160px">
                    <Flex align="center" gap={2} minW={0} wrap="wrap">
                      {href ? (
                        <Text as={NextLink} href={href} fontSize="14px" fontWeight={500} noOfLines={1} _hover={{ color: "var(--cc-gold-light)" }}>
                          {name}
                        </Text>
                      ) : (
                        <Text fontSize="14px" fontWeight={500} noOfLines={1}>
                          {name}
                        </Text>
                      )}
                      <StatusPill tone={s.ton}>{s.label}</StatusPill>
                      {t.status === "gefuehrt" ? (
                        t.outcome ? (
                          <Text fontSize="12px" color="var(--cc-text-2)">
                            {outcomeLabel[t.outcome] ?? t.outcome}
                            {t.produkt && t.produkt !== "none" ? ` · ${produktLabel[t.produkt] ?? t.produkt}` : ""}
                          </Text>
                        ) : (
                          <StatusPill tone="danger">Ergebnis fehlt</StatusPill>
                        )
                      ) : null}
                    </Flex>
                    <Text fontSize="12px" color="var(--cc-text-3)" noOfLines={1}>
                      {wann(t.start_am, jetzt)} · {closerName(team, t.closerId)}
                      {t.berater_name ? ` · Calendly: ${t.berater_name}` : ""}
                    </Text>
                  </Box>
                  <HStack gap={1.5} flexShrink={0} ml={{ base: "46px", md: 0 }}>
                    {s.art === "anstehend" && t.join_url ? (
                      <Button as="a" href={t.join_url} target="_blank" rel="noopener noreferrer" size="sm" variant="line" leftIcon={<Video size={14} />}>
                        Einwählen
                      </Button>
                    ) : null}
                    {t.status === "gebucht" && s.art === "offen" && t.kontaktId ? (
                      <TerminStatusKnoepfe terminId={t.id} kontaktId={t.kontaktId} name={name} onFertig={() => void laden()} />
                    ) : null}
                    {t.status === "gefuehrt" && !t.outcome && href ? (
                      <Button as={NextLink} href={href} size="sm" variant="gold">
                        Ergebnis erfassen
                      </Button>
                    ) : null}
                  </HStack>
                </Flex>
              );
            })}
          </Stack>
        )}
      </Abschnitt>
    </Stack>
  );
}
