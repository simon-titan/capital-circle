"use client";

import { Box, Button, HStack, Link, Stack, Text } from "@chakra-ui/react";
import { Download, ImageIcon } from "lucide-react";
import { formatDate, formatMoney, formatPrice, pnlColor } from "./format";
import { PageHeader } from "./PageHeader";
import { Panel } from "./Panel";
import { DirectionBadge } from "./TradesTable";

export type KlassischZeile = {
  id: string;
  trade_date: string;
  trade_time: string | null;
  asset: string;
  direction: string;
  contracts: number;
  entry_price: number | null;
  sl_ticks: number;
  tp_ticks: number;
  result_ticks: number;
  result_dollar: number;
  rr: string | null;
  strategy: string;
  session: string | null;
  emotion_before: string | null;
  emotion_after: string | null;
  notes: string | null;
  screenshotUrl: string | null;
};

/**
 * Klassisches Journal (v1, bis 07/2026) — nur lesen. Bewusst eine schlichte
 * Liste statt der Auswertungen von Journal v2: Die alten Einträge kennen keinen
 * Ausstiegspreis und keine Zeiten auf die Sekunde, Kennzahlen daraus wären
 * schief. Ein Eintrag je Karte, damit Notizen und Emotionen Platz haben.
 */
export function KlassischView({ zeilen }: { zeilen: KlassischZeile[] }) {
  return (
    <>
      <PageHeader
        title="Klassisches Journal"
        subtitle="Deine Einträge aus dem ersten Journal, unverändert und nur zum Lesen."
      />
      {zeilen.length === 0 ? (
        <Text fontSize="sm" color="var(--cc-text-3)">
          Im klassischen Journal liegen keine Einträge.
        </Text>
      ) : (
        <Stack gap={3}>
          <HStack justify="space-between" flexWrap="wrap" gap={3}>
            <Text fontSize="sm" color="var(--cc-text-2)">
              <Box as="span" className="cc-num" color="var(--cc-text)">
                {zeilen.length}
              </Box>{" "}
              {zeilen.length === 1 ? "Eintrag" : "Einträge"}
            </Text>
            <Button
              as="a"
              href="/api/journal/export?art=klassisch"
              download
              size="sm"
              variant="line"
              leftIcon={<Download size={15} />}
            >
              Als CSV herunterladen
            </Button>
          </HStack>
          {zeilen.map((z) => (
            <Eintrag key={z.id} z={z} />
          ))}
        </Stack>
      )}
    </>
  );
}

function Eintrag({ z }: { z: KlassischZeile }) {
  const dollar = Number(z.result_dollar);
  const richtung = z.direction === "short" ? "short" : "long";
  const emotion = [z.emotion_before, z.emotion_after].filter(Boolean).join(" → ");

  return (
    <Panel p={{ base: 4, md: 5 }}>
      <Stack gap={3}>
        <HStack justify="space-between" align="start" gap={3} flexWrap="wrap">
          <HStack gap={2.5} flexWrap="wrap">
            <Text className="inter-semibold" fontSize="md" color="var(--cc-text)">
              {z.asset}
            </Text>
            <DirectionBadge direction={richtung} />
            <Text className="cc-num" fontSize="sm" color="var(--cc-text-2)">
              {formatDate(z.trade_date)}
              {z.trade_time ? ` · ${z.trade_time.slice(0, 5)}` : ""}
            </Text>
          </HStack>
          <Text className="cc-num" fontSize="lg" color={pnlColor(dollar)} whiteSpace="nowrap">
            {formatMoney(dollar)}
          </Text>
        </HStack>

        <HStack gap={{ base: 4, md: 6 }} flexWrap="wrap" rowGap={2}>
          <Wert label="Strategie" wert={z.strategy} />
          {z.session ? <Wert label="Session" wert={z.session} /> : null}
          <Wert label="Kontrakte" wert={String(z.contracts)} zahl />
          <Wert label="Einstieg" wert={z.entry_price === null ? "—" : formatPrice(Number(z.entry_price))} zahl />
          <Wert label="SL / TP" wert={`${z.sl_ticks} / ${z.tp_ticks} Ticks`} zahl />
          <Wert label="Ergebnis" wert={`${z.result_ticks > 0 ? "+" : ""}${z.result_ticks} Ticks`} zahl />
          {z.rr ? <Wert label="CRV" wert={z.rr} zahl /> : null}
          {emotion ? <Wert label="Emotion" wert={emotion} /> : null}
        </HStack>

        {z.notes?.trim() ? (
          <Text
            fontSize="sm"
            color="var(--cc-text-soft)"
            lineHeight={1.6}
            whiteSpace="pre-wrap"
            wordBreak="break-word"
            pt={3}
            borderTop="1px solid var(--j-line)"
          >
            {z.notes}
          </Text>
        ) : null}

        {z.screenshotUrl ? (
          <Link
            href={z.screenshotUrl}
            isExternal
            fontSize="sm"
            color="var(--cc-text-2)"
            display="inline-flex"
            alignItems="center"
            gap={1.5}
            w="fit-content"
            _hover={{ color: "var(--cc-gold-light)" }}
          >
            <ImageIcon size={14} /> Screenshot ansehen
          </Link>
        ) : null}
      </Stack>
    </Panel>
  );
}

function Wert({ label, wert, zahl }: { label: string; wert: string; zahl?: boolean }) {
  return (
    <Stack gap={0.5} minW={0}>
      <Text fontSize="10px" color="var(--cc-text-3)" letterSpacing="0.08em" textTransform="uppercase">
        {label}
      </Text>
      <Text fontSize="14px" className={zahl ? "cc-num" : undefined} color="var(--cc-text)">
        {wert}
      </Text>
    </Stack>
  );
}
