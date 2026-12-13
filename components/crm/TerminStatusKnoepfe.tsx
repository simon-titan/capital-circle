"use client";

import { Button, HStack } from "@chakra-ui/react";
import { Check, UserX } from "lucide-react";
import { useState } from "react";
import { fehlerText } from "@/lib/crm/anzeige";
import { BestaetigenDialog } from "./Dialoge";
import { ErgebnisDialog, type ErgebnisWerte } from "./ErgebnisDialog";
import { useMeldung } from "./ui";

/**
 * „Hat der Termin stattgefunden?“ direkt dort, wo der Termin steht (Heute,
 * Termine) — ohne Umweg über die Kontaktseite. Bis 13.12.2026 hieß der Weg
 * „Status setzen“ → Kontakt öffnen → rechte Spalte → Termin → „Geführt …“; das
 * fand niemand, 18 von 24 vergangenen Terminen blieben „gebucht“.
 *
 * „Stattgefunden“ öffnet die Ergebnis-Maske (Pflicht laut Tracking-Playbook),
 * „Nicht erschienen“ fragt einmal nach. Beides über
 * `POST /api/crm/kontakte/[id]/aktion` wie auf der Kontaktseite.
 */
export function TerminStatusKnoepfe({
  terminId,
  kontaktId,
  name,
  onFertig,
}: {
  terminId: string;
  kontaktId: string;
  name: string;
  onFertig: () => void;
}) {
  const [maske, setMaske] = useState(false);
  const [noShow, setNoShow] = useState(false);
  const meldung = useMeldung();

  const sende = async (body: Record<string, unknown>) => {
    const res = await fetch(`/api/crm/kontakte/${kontaktId}/aktion`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return (await res.json().catch(() => ({ ok: false }))) as { ok: boolean; error?: string };
  };

  return (
    <>
      <HStack gap={1.5} flexShrink={0}>
        <Button size="sm" variant="gold" leftIcon={<Check size={14} />} onClick={() => setMaske(true)}>
          Stattgefunden
        </Button>
        <Button size="sm" variant="line" leftIcon={<UserX size={14} />} onClick={() => setNoShow(true)}>
          Nicht erschienen
        </Button>
      </HStack>
      {maske ? (
        <ErgebnisDialog
          offen
          titel={`Gespräch mit ${name} — Ergebnis`}
          vorher={null}
          mitNoShow={false}
          onAbbrechen={() => setMaske(false)}
          onSpeichern={async (w: ErgebnisWerte) => {
            const j = await sende({ art: "termin", terminId, aktion: "gefuehrt", ergebnis: w });
            if (!j.ok) return j.error ?? "fehler";
            setMaske(false);
            meldung.ok(
              w.outcome === "won_payment_pending"
                ? "Gespräch festgehalten. Kassenlink im Kontakt anlegen und schicken."
                : "Gespräch festgehalten.",
            );
            onFertig();
            return null;
          }}
        />
      ) : null}
      <BestaetigenDialog
        offen={noShow}
        onAbbrechen={() => setNoShow(false)}
        titel="Nicht erschienen"
        text={`${name} ist nicht erschienen? Vorher anrufen. Nach 24 Stunden geht die No-Show-Mail (N01) raus. Rückgängig machen geht im Kontakt.`}
        knopf="No-Show festhalten"
        onBestaetigen={async () => {
          const j = await sende({ art: "termin", terminId, aktion: "no_show" });
          if (!j.ok) {
            meldung.fehler(fehlerText(j.error));
            return;
          }
          setNoShow(false);
          meldung.ok("No-Show festgehalten.");
          onFertig();
        }}
      />
    </>
  );
}
