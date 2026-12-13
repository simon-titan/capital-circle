import { redirect } from "next/navigation";
import { Box, Text } from "@chakra-ui/react";
import { requireAdmin } from "@/lib/supabase/admin-auth";
import { AdminCardTitle, AdminPageHeader } from "@/components/admin/adminUi";
import { TrackingLinksManager } from "@/components/admin/TrackingLinksManager";
import { FunnelLinks } from "@/components/admin/FunnelLinks";

export const dynamic = "force-dynamic";

export default async function AdminTrackingPage() {
  const { error } = await requireAdmin();
  if (error) redirect("/dashboard");

  return (
    <Box maxW="1200px" mx="auto">
      <AdminPageHeader
        title="Tracking-Links"
        subtitle="Links mit UTM-Parametern für /training und /call erstellen und je Kanal und Link sehen, was sie bringen: Besuche, Bewerbungen, Gespräche, Käufe."
      />
      <FunnelLinks />
      <AdminCardTitle mt={10} mb={1}>
        Alte Insight-Links (/insight)
      </AdminCardTitle>
      <Text fontSize="sm" color="var(--cc-text-2)" mb={4}>
        Gehören zum früheren Funnel über /insight und zählen nur dort. Für /training und /call die Links oben verwenden.
      </Text>
      <TrackingLinksManager />
    </Box>
  );
}
