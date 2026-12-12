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
  title: "Keydrop: Zero-Trust Pay-to-Decrypt Commerce on Fiber Network",
  description:
    "Download encrypted digital goods first. Pay a Nervos CKB Fiber Network invoice to atomically receive the AES-256-GCM decryption key via HTLC preimage, with sub-cent pricing and instant multi-hop creator splits.",
  openGraph: {
    title: "Keydrop: Pay-to-Decrypt Digital Commerce on Fiber Network",
    description:
      "Atomic AES-256-GCM key delivery via Nervos CKB Fiber HTLC preimages. Sub-cent micro-publishing, instant multi-party royalty splits, and Hold-Invoice commissions.",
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
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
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
  title: "Keydrop — Zero-Trust Pay-to-Decrypt Commerce on Fiber Network",
  description:
    "Download encrypted digital goods first. Pay a Nervos CKB Fiber Network invoice to atomically receive the AES-256-GCM decryption key via HTLC preimage, with sub-cent pricing and instant multi-hop creator splits.",
  openGraph: {
    title: "Keydrop — Pay-to-Decrypt Digital Commerce on Fiber Network",
    description:
      "Atomic AES-256-GCM key delivery via Nervos CKB Fiber HTLC preimages. Sub-cent micro-publishing, instant multi-party royalty splits, and Hold-Invoice commissions.",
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
      <body className="min-h-screen bg-canvas text-text-primary antialiased selection:bg-emerald-500/30 selection:text-emerald-200">
        {children}
      </body>
    </html>
  );
}

