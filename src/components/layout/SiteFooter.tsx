import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-border-subtle bg-canvas">
      <div className="mx-auto flex max-w-[1400px] flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <div>
          <p className="text-sm font-medium text-text-primary">Keydrop</p>
          <p className="mt-1 text-sm text-text-secondary">
            Zero-trust pay-to-decrypt digital commerce built on Nervos CKB Fiber Network.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-6 text-sm text-text-secondary">
          <Link href="/" className="transition-colors hover:text-text-primary">
            Explore
          </Link>
          <Link href="/studio" className="transition-colors hover:text-text-primary">
            Studio
          </Link>
          <Link href="/commissions" className="transition-colors hover:text-text-primary">
            Commissions
          </Link>
          <Link href="/network" className="transition-colors hover:text-text-primary">
            Network
          </Link>
        </div>
      </div>
    </footer>
  );
}
