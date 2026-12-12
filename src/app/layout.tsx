import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AppShell } from "@/components/layout/AppShell";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Keydrop: Global Digital Storefront & Micro-Publishing Marketplace",
  description:
    "Sell art packs, audio stems, research guides, and $0.05 chapters worldwide without Stripe or 10% platform fees. Instant buyer unlock and automatic collaborator payouts powered by Nervos CKB Fiber Network.",
  openGraph: {
    title: "Keydrop: Sell Digital Work Worldwide. Paid in Milliseconds.",
    description:
      "Consumer digital marketplace for emerging-market creators. Sub-cent micro-publishing, automatic multi-party revenue splits, and protected custom commissions.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark`}
    >
      <body className="min-h-[100dvh] bg-canvas text-text-primary antialiased selection:bg-emerald-500/30 selection:text-emerald-200">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
