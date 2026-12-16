"use client";

import { Icon, Stack, Text } from "@chakra-ui/react";
import { LineChart } from "lucide-react";
import { Panel } from "./Panel";

/** Wird gezeigt, wenn im alten Journal (Archiv, nur lesen) kein Trade liegt. */
export function EmptyState() {
  return (
    <Panel>
      <Stack align="center" gap={4} py={10} textAlign="center">
        <Icon as={LineChart} boxSize={9} color="var(--cc-text-3)" />
        <Stack gap={1.5}>
          <Text className="inter-semibold" fontSize="lg" color="var(--cc-text)" letterSpacing="-0.015em">
            Keine Trades im alten Journal
          </Text>
          <Text fontSize="sm" color="var(--cc-text-2)" maxW="32rem" lineHeight="1.6">
            Hier stehen nur Einträge aus der Zeit vor dem Umzug. Neue Trades trägst du im Trading Journal ein.
          </Text>
        </Stack>
      </Stack>
    </Panel>
  );
}
