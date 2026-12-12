import { getFiberService } from "@/lib/fiber/service";
import { getStore } from "@/lib/store";
import { NetworkInspectorClient } from "@/components/network/NetworkInspectorClient";

export const dynamic = "force-dynamic";

export default async function NetworkPage() {
  const fiber = getFiberService();
  const store = getStore();
  const snapshot = await fiber.getTopologySnapshot();
  const recentReceipts = store.listReceipts(12);

  return (
    <NetworkInspectorClient
      initialData={{
        ...snapshot,
        recentReceipts,
      }}
    />
  );
}
