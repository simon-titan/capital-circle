"use client";

import { Text } from "@chakra-ui/react";
import { SectionCard } from "../SectionCard";

/**
 * Notiz zum Trade — seit 16.12.2026 nur lesend (Archiv). Bis dahin war das ein
 * Feld mit automatischem Speichern über `PATCH /api/journal/trades/[id]`.
 */
export function TradeNotizen({ notes }: { notes: string | null }) {
  return (
    <SectionCard title="Notizen">
      {notes?.trim() ? (
        <Text fontSize="15px" lineHeight={1.6} color="var(--cc-text)" whiteSpace="pre-wrap" wordBreak="break-word">
          {notes}
        </Text>
      ) : (
        <Text fontSize="sm" color="var(--cc-text-3)">
          Zu diesem Trade gibt es keine Notiz.
        </Text>
      )}
    </SectionCard>
  );
}
