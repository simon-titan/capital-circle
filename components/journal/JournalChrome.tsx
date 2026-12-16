"use client";

import { Box, Button, Flex, HStack, Stack, Text } from "@chakra-ui/react";
import { ArrowRight, Lock } from "lucide-react";
import NextLink from "next/link";
import { JournalProvider } from "./JournalProvider";
import { JournalSidebar } from "./JournalSidebar";

/**
 * Rahmen des alten Journals, seit 16.12.2026 ein Archiv (nur lesen): linke
 * Sub-Navigation plus Inhalt, darüber ein Hinweis auf das neue Journal.
 * Die Plattform-TopBar bleibt darüber bestehen.
 *
 * `data-journal-wide` ist der Anker, an dem `app/globals.css` per `:has()` die
 * 1200-px-Grenze des Plattform-Containers auf 1600 px anhebt — nur hier.
 */
export function JournalChrome({ children, hatKlassisch }: { children: React.ReactNode; hatKlassisch: boolean }) {
  return (
    <JournalProvider>
      <Flex data-journal-wide gap={{ base: 5, lg: 8 }} align="flex-start" direction={{ base: "column", lg: "row" }} w="100%">
        <JournalSidebar hatKlassisch={hatKlassisch} />
        <Stack flex="1" minW={0} w="100%" maxW="100%" gap={{ base: 4, md: 5 }}>
          <ArchivHinweis />
          <Box>{children}</Box>
        </Stack>
      </Flex>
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
          <Lock size={16} strokeWidth={1.8} />
        </Box>
        <Text fontSize="sm" color="var(--cc-text-2)" lineHeight={1.55}>
          <Box as="span" color="var(--cc-text)" fontWeight={500}>
            Altes Journal (nur lesen).
          </Box>{" "}
          Deine bisherigen Einträge bleiben hier erhalten. Neue Trades trägst du im Trading Journal ein.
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
