"use client";

import { Box, Button, Flex, HStack, Stack, Text } from "@chakra-ui/react";
import { ArrowRight, Info } from "lucide-react";
import NextLink from "next/link";
import { AddTradeModal } from "./AddTradeModal";
import { JournalProvider, useJournal } from "./JournalProvider";
import { JournalSidebar } from "./JournalSidebar";

/**
 * Rahmen des alten Journals unter `/trading-journal/archiv`: linke
 * Sub-Navigation plus Inhalt, darüber ein Hinweis auf DAD Journal, das seit
 * 16.12.2026 unter `/trading-journal` im Vordergrund steht. Das alte Journal
 * bleibt voll nutzbar (seit 17.12.2026 wieder mit Eintragen, Import, Löschen).
 * Die Plattform-TopBar bleibt darüber bestehen.
 *
 * Provider und Modal leben hier im Layout, damit Konto-Auswahl und geladene
 * Trades den Wechsel zwischen den Tabs überstehen.
 *
 * `data-journal-wide` ist der Anker, an dem `app/globals.css` per `:has()` die
 * 1200-px-Grenze des Plattform-Containers auf 1600 px anhebt — nur hier.
 */
function Chrome({ children, hatKlassisch }: { children: React.ReactNode; hatKlassisch: boolean }) {
  const { activeAccountId, addTradeOpen, closeAddTrade, reload } = useJournal();

  return (
    <>
      <Flex data-journal-wide gap={{ base: 5, lg: 8 }} align="flex-start" direction={{ base: "column", lg: "row" }} w="100%">
        <JournalSidebar hatKlassisch={hatKlassisch} />
        <Stack flex="1" minW={0} w="100%" maxW="100%" gap={{ base: 4, md: 5 }}>
          <ArchivHinweis />
          <Box>{children}</Box>
        </Stack>
      </Flex>

      {activeAccountId && (
        <AddTradeModal
          isOpen={addTradeOpen}
          onClose={closeAddTrade}
          accountId={activeAccountId}
          onImported={() => void reload()}
        />
      )}
    </>
  );
}

export function JournalChrome({ children, hatKlassisch }: { children: React.ReactNode; hatKlassisch: boolean }) {
  return (
    <JournalProvider>
      <Chrome hatKlassisch={hatKlassisch}>{children}</Chrome>
    </JournalProvider>
  );
}

function ArchivHinweis() {
  return (
    <HStack
      className="cc-card cc-card--still"
      px={{ base: 4, md: 5 }}
      py={3}
      gap={3}
      justify="space-between"
      flexWrap="wrap"
      role="note"
    >
      <HStack gap={3} minW={0} align="flex-start">
        <Box color="var(--cc-text-2)" pt="2px" flexShrink={0}>
          <Info size={16} strokeWidth={1.8} />
        </Box>
        <Text fontSize="sm" color="var(--cc-text-2)" lineHeight={1.55}>
          <Box as="span" color="var(--cc-text)" fontWeight={500}>
            Altes Journal.
          </Box>{" "}
          Deine bisherigen Einträge bleiben hier erhalten, und du kannst es weiter nutzen. Dein Haupt-Journal ist
          jetzt DAD Journal.
        </Text>
      </HStack>
      <Button
        as={NextLink}
        href="/trading-journal"
        size="sm"
        variant="line"
        rightIcon={<ArrowRight size={14} />}
        flexShrink={0}
      >
        Zum Trading Journal
      </Button>
    </HStack>
  );
}
