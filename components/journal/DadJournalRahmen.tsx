"use client";

import { Box, Button, HStack } from "@chakra-ui/react";
import { History } from "lucide-react";
import NextLink from "next/link";
import { useEffect, useRef, useState } from "react";
import { ARCHIV } from "./pfade";

/** Route, die bei DAD anmeldet und auf die volle App weiterleitet (`app/(platform)/trading-journal/dad/route.ts`). */
const DAD_ROUTE = "/trading-journal/dad";
/** Abstand unter dem Rahmen bis zur Fensterkante. */
const UNTEN_PX = 16;
const MIN_HOEHE_PX = 520;

/**
 * DAD Journal im Rahmen (`/trading-journal`, seit 16.12.2026).
 *
 * **Sofort gesetzt (seit 18.12.2026):** Das iframe zeigt direkt auf unsere Route
 * `DAD_ROUTE`, die Anmeldung bei DAD läuft dort parallel zum Aufbau der Seite. Solange
 * steht „Dein Journal wird geladen …“ hinter dem noch leeren (durchsichtigen) Rahmen.
 *
 * **Höhe = Fenster:** Der Rahmen reicht von seiner Oberkante bis 16 px vor die Fensterkante
 * (gemessen, weil Promo-Band, Kopfleiste und Hinweisbänder je nach Konto und Gerät
 * verschieden hoch sind). So steht das ganze Journal ohne Scrollen der Seite im Bild; gescrollt
 * wird nur innerhalb von DAD. Den Abstand unten hält `globals.css` (`[data-dad-rahmen]`).
 *
 * Bewusst **kein** `referrerPolicy` und **kein** `sandbox` am iframe — siehe `lib/dad-journal.ts`.
 */
export function DadJournalRahmen() {
  const rahmen = useRef<HTMLDivElement>(null);
  const [oben, setOben] = useState<number | null>(null);

  useEffect(() => {
    const el = rahmen.current;
    if (!el) return;
    const messen = () => setOben(Math.round(el.getBoundingClientRect().top + window.scrollY));
    messen();
    // Bänder darüber können nachladen (Hinweise, Promo) — dann verschiebt sich die Oberkante.
    const beobachter = new ResizeObserver(messen);
    beobachter.observe(document.body);
    window.addEventListener("resize", messen);
    return () => {
      beobachter.disconnect();
      window.removeEventListener("resize", messen);
    };
  }, []);

  // Vor dem Messen (Server-HTML) eine Schätzung für den Desktop: Band + Abstand + Kopfzeile.
  const hoehe = `max(${MIN_HOEHE_PX}px, calc(100dvh - ${oben === null ? "var(--cc-strip-h) - 128px" : `${oben}px`} - ${UNTEN_PX}px))`;

  return (
    <Box data-journal-wide data-dad-rahmen w="100%">
      <HStack justify="space-between" align="center" gap={3} mb={4} flexWrap="wrap">
        <Box as="h1" fontSize={{ base: "24px", md: "28px" }} fontWeight={600} letterSpacing="-0.01em" color="var(--cc-text)">
          Trading Journal
        </Box>
        <Button as={NextLink} href={ARCHIV} size="sm" variant="line" leftIcon={<History size={15} />}>
          Altes Journal
        </Button>
      </HStack>
      <Box
        ref={rahmen}
        position="relative"
        w="100%"
        h={hoehe}
        borderRadius="8px"
        bg="#0f1317"
        overflow="hidden"
      >
        <Box position="absolute" inset={0} display="flex" alignItems="center" justifyContent="center" color="var(--cc-text-soft)" fontSize="14px">
          Dein Journal wird geladen …
        </Box>
        <iframe
          src={DAD_ROUTE}
          title="Trading-Journal"
          allow="clipboard-write"
          style={{ position: "relative", width: "100%", height: "100%", border: 0, display: "block", background: "transparent" }}
        />
      </Box>
    </Box>
  );
}
