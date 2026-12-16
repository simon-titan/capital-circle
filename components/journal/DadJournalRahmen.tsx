"use client";

import { Box, Button, HStack } from "@chakra-ui/react";
import { History } from "lucide-react";
import NextLink from "next/link";
import { ARCHIV } from "./pfade";

/**
 * DAD Journal im Rahmen (`/trading-journal`, seit 16.12.2026). Die Adresse samt
 * SSO-Token baut der Server (`lib/dad-journal.ts`).
 *
 * Am iframe bewusst **kein** `referrerPolicy` und **kein** `sandbox` — sonst
 * greifen Emres Konditionen bei DAD nicht.
 */
export function DadJournalRahmen({ src, hatArchiv }: { src: string; hatArchiv: boolean }) {
  return (
    <Box data-journal-wide w="100%">
      <HStack justify="space-between" align="center" gap={3} mb={4} flexWrap="wrap">
        <Box as="h1" fontSize={{ base: "24px", md: "28px" }} fontWeight={600} letterSpacing="-0.01em" color="var(--cc-text)">
          Trading Journal
        </Box>
        {hatArchiv ? (
          <Button as={NextLink} href={ARCHIV} size="sm" variant="line" leftIcon={<History size={15} />}>
            Altes Journal (nur lesen)
          </Button>
        ) : null}
      </HStack>
      <iframe
        src={src}
        title="Trading-Journal"
        style={{ width: "100%", height: 900, border: 0, borderRadius: 8, background: "#0f1317", display: "block" }}
        allow="clipboard-write"
      />
    </Box>
  );
}
