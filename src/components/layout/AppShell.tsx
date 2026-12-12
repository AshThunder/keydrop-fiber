"use client";

import type { ReactNode } from "react";
import { CccWalletProvider } from "@/components/wallet/CccWalletProvider";
import { LibraryProvider } from "@/components/library/LibraryContext";
import { LibraryDrawer } from "@/components/library/LibraryDrawer";
import { FiberModeProvider } from "./FiberModeContext";
import { SiteHeader } from "./SiteHeader";
import { SiteFooter } from "./SiteFooter";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <CccWalletProvider>
      <FiberModeProvider>
        <LibraryProvider>
          <div className="flex min-h-[100dvh] flex-col bg-canvas text-text-primary">
            <SiteHeader />
            <main className="flex-1">{children}</main>
            <SiteFooter />
          </div>
          <LibraryDrawer />
        </LibraryProvider>
      </FiberModeProvider>
    </CccWalletProvider>
  );
}
