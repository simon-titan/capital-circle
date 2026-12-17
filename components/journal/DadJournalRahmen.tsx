"use client";

import { Box, Button, HStack } from "@chakra-ui/react";
import { History } from "lucide-react";
import NextLink from "next/link";
import type { ReactNode } from "react";
import { ARCHIV } from "./pfade";

const RAHMEN_HOEHE = 900;
const rahmenStil = { width: "100%", height: RAHMEN_HOEHE, border: 0, borderRadius: 8, background: "#0f1317", display: "block" } as const;

/**
 * DAD Journal im Rahmen (`/trading-journal`, seit 16.12.2026). Der Kopf steht sofort,
 * das iframe kommt per Suspense nach: Die Adresse — in der Regel die volle DAD-App mit
 * Übergabe-Code — baut der Server (`lib/dad-journal.ts`) und fragt dafür DAD an.
 */
export function DadJournalRahmen({ children }: { children: ReactNode }) {
  return (
    <Box data-journal-wide w="100%">
      <HStack justify="space-between" align="center" gap={3} mb={4} flexWrap="wrap">
        <Box as="h1" fontSize={{ base: "24px", md: "28px" }} fontWeight={600} letterSpacing="-0.01em" color="var(--cc-text)">
          Trading Journal
        </Box>
        <Button as={NextLink} href={ARCHIV} size="sm" variant="line" leftIcon={<History size={15} />}>
          Altes Journal
        </Button>
      </HStack>
      {children}
    </Box>
  );
}

/**
 * Das iframe selbst. Bewusst **kein** `referrerPolicy` und **kein** `sandbox` — sonst
 * greifen Emres Konditionen bei DAD nicht.
 */
export function DadJournalFrame({ src }: { src: string }) {
  return <iframe src={src} title="Trading-Journal" style={rahmenStil} allow="clipboard-write" />;
}

/** Platzhalter, solange der Server die Anmeldung bei DAD vorbereitet. */
export function DadJournalLaedt() {
  return (
    <Box w="100%" h={`${RAHMEN_HOEHE}px`} borderRadius="8px" bg="#0f1317" display="flex" alignItems="center" justifyContent="center" color="var(--cc-text-soft)" fontSize="14px">
      Dein Journal wird geladen …
    </Box>
  );
}
