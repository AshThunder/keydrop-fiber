import { getStore } from "@/lib/store";
import { CommissionsClient } from "@/components/commissions/CommissionsClient";

export const dynamic = "force-dynamic";

export default function CommissionsPage() {
  const store = getStore();
  const commissions = store.listCommissions();
  return <CommissionsClient initialCommissions={commissions} />;
}
