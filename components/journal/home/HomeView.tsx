"use client";

import { Box, Button, HStack, Stack, Text } from "@chakra-ui/react";
import { ArrowRight, Download } from "lucide-react";
import NextLink from "next/link";
import { useJournal } from "../JournalProvider";
import { ARCHIV } from "../pfade";
import { SectionCard } from "../SectionCard";
import { TradesTable } from "../TradesTable";
import { StarterChecklist } from "./StarterChecklist";

/**
 * Übersicht des alten Journals (`/trading-journal/archiv`, seit 16.12.2026 hinter
 * DAD Journal, weiter voll nutzbar): Start-Checkliste, CSV-Download für die
 * Übernahme nach DAD Journal und die letzten Trades.
 */
export function HomeView({ firstName }: { firstName: string }) {
  const { trades, loading, openAddTrade } = useJournal();

  return (
    <Stack gap={{ base: 4, md: 5 }}>
      <Stack gap={2} mb={{ base: 1, md: 2 }} className="cc-rise">
        <Box
          as="h1"
          fontSize={{ base: "28px", md: "36px" }}
          fontWeight={600}
          letterSpacing="-0.01em"
          lineHeight={1.15}
          color="var(--cc-text)"
        >
          Dein altes Journal,{" "}
          <Box as="span" color="var(--cc-gold-light)">
            {firstName}
          </Box>
        </Box>
        <Text fontSize={{ base: "15px", md: "16px" }} color="var(--cc-text-2)" maxW="44rem" lineHeight={1.6}>
          Deine bisherigen Trades, Notizen und Bilder. Du kannst hier weiter importieren und eintragen.
        </Text>
      </Stack>

      {!loading && <StarterChecklist done={trades.length > 0} onAddTrade={openAddTrade} />}

      {!loading && trades.length > 0 ? (
        <HStack className="cc-card cc-card--still" px={{ base: 4, md: 5 }} py={4} gap={4} justify="space-between" flexWrap="wrap">
          <Text fontSize="sm" color="var(--cc-text-2)" lineHeight={1.55} maxW="36rem">
            Alle Trades deines alten Journals als CSV: Datum, Symbol, Richtung, Ein- und Ausstieg, Ergebnis und
            Notizen, etwa zum Übernehmen ins neue Journal.
          </Text>
          <Button
            as="a"
            href="/api/journal/export?art=journal"
            download
            size="sm"
            variant="line"
            leftIcon={<Download size={15} />}
            flexShrink={0}
          >
            Als CSV herunterladen
          </Button>
        </HStack>
      ) : null}

      {trades.length > 0 ? (
        <SectionCard
          title="Letzte Trades"
          action={
            <Button
              as={NextLink}
              href={`${ARCHIV}/trades`}
              size="xs"
              variant="ghost"
              color="var(--cc-text-2)"
              rightIcon={<ArrowRight size={13} />}
              _hover={{ color: "var(--cc-gold-light)", bg: "transparent" }}
            >
              Alle Trades
            </Button>
          }
        >
          <TradesTable trades={trades} limit={5} />
        </SectionCard>
      ) : null}
    </Stack>
  );
}
