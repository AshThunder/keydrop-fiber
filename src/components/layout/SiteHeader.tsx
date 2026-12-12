"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Books, List, Wallet, X } from "@phosphor-icons/react";
import { useKeydropWallet } from "@/components/wallet/CccWalletProvider";
import { useLibrary } from "@/components/library/LibraryContext";
import { useFiberMode } from "./FiberModeContext";
import { truncateHex } from "@/components/format";

const NAV_LINKS = [
  { href: "/", label: "Discover" },
  { href: "/studio", label: "Sell" },
  { href: "/commissions", label: "Commissions" },
] as const;

function KeydropMark() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="2"
        y="2"
        width="20"
        height="20"
        rx="5"
        stroke="currentColor"
        strokeWidth="1.5"
        className="text-border-strong"
      />
      <rect x="7" y="7" width="10" height="10" rx="2.5" fill="#10B981" />
      <rect x="10.25" y="10.25" width="3.5" height="3.5" rx="0.75" fill="#090A0C" />
    </svg>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const { mode, loading } = useFiberMode();
  const wallet = useKeydropWallet();
  const library = useLibrary();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isLive = mode === "live-fnn";
  const walletLabel = wallet.connected
    ? wallet.address
      ? truncateHex(wallet.address, 6, 4)
      : wallet.walletName || "Connected"
    : "Connect Wallet";

  return (
    <header className="sticky top-0 z-40 h-16 border-b border-border-subtle bg-canvas/90 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1400px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2.5 text-text-primary transition-opacity hover:opacity-90"
        >
          <KeydropMark />
          <span className="text-base font-semibold tracking-tight">Keydrop</span>
        </Link>

        {/* Primary Consumer Navigation (3 consumer links + My Library button) */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/" || pathname.startsWith("/drop/")
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-elevated text-text-primary"
                    : "text-text-secondary hover:bg-surface hover:text-text-primary"
                }`}
              >
                {item.label}
              </Link>
            );
          })}

          <button
            type="button"
            onClick={library.openDrawer}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium text-text-secondary transition-colors hover:bg-surface hover:text-text-primary"
          >
            <Books size={16} />
            <span>Library</span>
            {library.items.length > 0 ? (
              <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-300 tabular-nums">
                {library.items.length}
              </span>
            ) : null}
          </button>
        </nav>

        {/* Right Utility Controls: Subtle Payment Rail Status Pill + CKB Wallet Connect */}
        <div className="flex shrink-0 items-center gap-2.5">
          <Link
            href="/network"
            title="Inspect live Fiber payment rails and switch execution mode"
            className={`hidden items-center gap-2 whitespace-nowrap rounded-full border px-3 py-1.5 font-mono text-xs font-medium transition-colors sm:inline-flex ${
              isLive
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/15"
                : "border-amber-500/35 bg-amber-500/10 text-amber-300 hover:bg-amber-500/15"
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${
                loading
                  ? "bg-text-muted"
                  : isLive
                    ? "bg-emerald-400"
                    : "bg-amber-400"
              }`}
            />
            <span>{isLive ? "Fiber · Live" : "Sandbox Mode"}</span>
          </Link>

          <button
            type="button"
            onClick={() => wallet.open()}
            className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-medium transition-all active:scale-[0.98] sm:px-3.5 sm:text-sm ${
              wallet.connected
                ? "border-emerald-500/40 bg-emerald-500/10 font-mono text-emerald-200 hover:bg-emerald-500/20"
                : "border-border-strong bg-surface text-text-primary hover:bg-elevated"
            }`}
          >
            <Wallet size={16} weight="regular" className="shrink-0" />
            <span>{walletLabel}</span>
          </button>

          <button
            type="button"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border-subtle bg-surface text-text-primary md:hidden"
          >
            {mobileOpen ? <X size={18} /> : <List size={18} />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen ? (
        <div className="border-b border-border-subtle bg-surface px-4 py-4 md:hidden">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/" || pathname.startsWith("/drop/")
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`rounded-lg px-3 py-2.5 text-sm font-medium ${
                    active
                      ? "bg-elevated text-text-primary"
                      : "text-text-secondary hover:bg-elevated/60 hover:text-text-primary"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}

            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                library.openDrawer();
              }}
              className="flex items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-medium text-text-secondary hover:bg-elevated/60 hover:text-text-primary"
            >
              <span className="inline-flex items-center gap-2">
                <Books size={16} />
                <span>My Library</span>
              </span>
              {library.items.length > 0 ? (
                <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 font-mono text-xs text-emerald-300 tabular-nums">
                  {library.items.length}
                </span>
              ) : null}
            </button>
          </nav>
          <div className="mt-3 border-t border-border-subtle pt-3">
            <Link
              href="/network"
              onClick={() => setMobileOpen(false)}
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 font-mono text-xs font-medium ${
                isLive
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  : "border-amber-500/35 bg-amber-500/10 text-amber-300"
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${isLive ? "bg-emerald-400" : "bg-amber-400"}`}
              />
              <span>{isLive ? "Fiber · Live" : "Sandbox Mode"}</span>
            </Link>
          </div>
        </div>
      ) : null}
    </header>
  );
}
