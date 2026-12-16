"use client";

import { Box, Grid, Modal, ModalBody, ModalCloseButton, ModalContent, ModalOverlay, Text } from "@chakra-ui/react";
import { useEffect, useState } from "react";
import type { TradeBild } from "@/lib/journal/bilder";
import { SectionCard } from "../SectionCard";

/**
 * Bilder zu einem Trade — seit 16.12.2026 nur lesend (Archiv). Die Dateien
 * liegen weiter in R2 unter `journal/<user_id>/<trade_id>/…`, die Route liefert
 * signierte Adressen (1 h). Hochladen und Löschen gibt es nicht mehr.
 */
export function TradeBilder({ tradeId }: { tradeId: string }) {
  const [bilder, setBilder] = useState<TradeBild[]>([]);
  const [laedt, setLaedt] = useState(true);
  const [ladeFehler, setLadeFehler] = useState(false);
  const [gross, setGross] = useState<TradeBild | null>(null);

  useEffect(() => {
    let abgebrochen = false;
    void (async () => {
      try {
        const res = await fetch(`/api/journal/trades/${tradeId}/bilder`);
        const json = (await res.json().catch(() => null)) as { ok?: boolean; bilder?: TradeBild[]; error?: string } | null;
        if (abgebrochen) return;
        if (json?.error === "bilder_nicht_eingerichtet") setBilder([]);
        else if (!res.ok || !json?.ok) setLadeFehler(true);
        else setBilder(json.bilder ?? []);
      } catch {
        if (!abgebrochen) setLadeFehler(true);
      } finally {
        if (!abgebrochen) setLaedt(false);
      }
    })();
    return () => {
      abgebrochen = true;
    };
  }, [tradeId]);

  return (
    <SectionCard title="Bilder" hint={bilder.length ? String(bilder.length) : undefined}>
      {ladeFehler ? (
        <Text fontSize="sm" color="var(--cc-text-3)">
          Die Bilder konnten nicht geladen werden. Lade die Seite neu.
        </Text>
      ) : laedt ? null : bilder.length === 0 ? (
        <Text fontSize="sm" color="var(--cc-text-3)">
          Zu diesem Trade gibt es keine Bilder.
        </Text>
      ) : (
        <Grid templateColumns={{ base: "repeat(2, 1fr)", md: "repeat(3, 1fr)" }} gap={2.5}>
          {bilder.map((bild) => (
            <Box
              key={bild.id}
              as="button"
              type="button"
              onClick={() => setGross(bild)}
              aria-label="Bild groß ansehen"
              cursor="zoom-in"
              borderRadius="8px"
              overflow="hidden"
              border="1px solid var(--j-line)"
              bg="var(--cc-surface-2)"
              sx={{ aspectRatio: "16 / 10" }}
            >
              {bild.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={bild.url}
                  alt=""
                  loading="lazy"
                  style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                />
              ) : null}
            </Box>
          ))}
        </Grid>
      )}

      <Modal isOpen={gross !== null} onClose={() => setGross(null)} size="6xl" isCentered>
        <ModalOverlay bg="rgba(8, 10, 12, 0.85)" />
        <ModalContent bg="transparent" boxShadow="none" mx={3}>
          <ModalCloseButton color="var(--cc-text)" top={-10} right={0} />
          <ModalBody p={0}>
            {gross?.url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={gross.url}
                alt="Bild zum Trade"
                style={{ width: "100%", maxHeight: "85vh", objectFit: "contain", borderRadius: 8 }}
              />
            ) : null}
          </ModalBody>
        </ModalContent>
      </Modal>
    </SectionCard>
  );
}
