import Link from "next/link";
import { ArrowLeft, WarningCircle } from "@phosphor-icons/react/dist/ssr";
import { getStore } from "@/lib/store";
import { DropVaultClient } from "@/components/drop/DropVaultClient";

export const dynamic = "force-dynamic";

export default async function DropDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ chapter?: string }>;
}) {
  const [{ id }, resolvedSearch] = await Promise.all([params, searchParams]);
  const store = getStore();
  const drop = store.getDropPublic(id);

  if (!drop) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center sm:px-6">
        <div className="rounded-xl border border-border-subtle bg-surface p-8">
          <WarningCircle size={32} className="mx-auto text-amber-400" />
          <h1 className="mt-4 text-xl font-semibold text-text-primary">
            Release Not Found
          </h1>
          <p className="mt-2 text-sm text-text-secondary">
            This release link does not exist or the demo catalog was reset.
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400"
          >
            <ArrowLeft size={16} />
            <span>Back to Discover</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <DropVaultClient
      drop={drop}
      initialChapterId={resolvedSearch?.chapter}
    />
  );
}
