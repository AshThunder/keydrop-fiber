"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpenText,
  FileLock,
  GitBranch,
  LockSimple,
  MusicNotes,
} from "@phosphor-icons/react";
import type { Drop } from "@/lib/types";
import {
  CATEGORY_LABELS,
  cleanProse,
  cleanTitle,
  formatBytes,
  formatCkb,
  formatUsd,
} from "@/components/format";

type StorefrontTab =
  | "all"
  | "visual-art"
  | "audio"
  | "research"
  | "serial"
  | "community";

const TABS: Array<{ id: StorefrontTab; label: string }> = [
  { id: "all", label: "All" },
  { id: "visual-art", label: "Visual Art" },
  { id: "audio", label: "Audio Stem" },
  { id: "research", label: "Research" },
  { id: "serial", label: "Serialized" },
  { id: "community", label: "Community" },
];

const SEEDED_IDS = new Set([
  "jakarta-after-rain",
  "monolith-brutalist",
  "obsidian-modular",
  "sea-creator-dossier",
  "signals-below-the-grid",
]);

function matchesTab(drop: Drop, tab: StorefrontTab): boolean {
  if (tab === "all") return true;
  if (tab === "visual-art") {
    return drop.category === "photography" || drop.category === "design";
  }
  if (tab === "audio") return drop.category === "audio";
  if (tab === "research") return drop.category === "research";
  if (tab === "serial") return drop.category === "serial";
  if (tab === "community") {
    return (
      drop.category === "code" ||
      drop.category === "other" ||
      !SEEDED_IDS.has(drop.id)
    );
  }
  return true;
}

function getDropVaultSizeLabel(drop: Drop): string {
  if (drop.format === "serialized" && drop.chapters) {
    const lockedCount = drop.chapters.filter((c) => !c.isFree).length;
    return `${lockedCount} encrypted vaults`;
  }
  if (drop.vault) {
    return `${formatBytes(drop.vault.ciphertextSize)} .keydrop.enc`;
  }
  return "Encrypted vault";
}

function DropCard({
  drop,
  featuredLayout = false,
}: {
  drop: Drop;
  featuredLayout?: boolean;
}) {
  const isSubCentHighlight = drop.priceUsd <= 0.15;
  const isSerialized = drop.format === "serialized";
  const isAudio = drop.category === "audio";
  const splitCount = drop.splits.length;

  return (
    <Link
      href={`/drop/${drop.id}`}
      className="group flex h-full flex-col overflow-hidden rounded-xl border border-border-subtle bg-surface transition-all duration-200 hover:border-emerald-500/40 hover:bg-elevated/40 active:scale-[0.995]"
    >
      {/* Clean unobstructed artwork frame (zero floating pills overlaid on image) */}
      <div
        className={`relative w-full overflow-hidden bg-canvas ${
          featuredLayout ? "aspect-[16/9]" : "aspect-[16/10]"
        }`}
      >
        <img
          src={drop.coverImage || "/images/hero-vault.jpg"}
          alt={cleanTitle(drop.title)}
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.025]"
          loading="lazy"
        />
      </div>

      {/* Structured Swiss catalog plate beneath image */}
      <div className="flex flex-1 flex-col justify-between gap-4 border-t border-border-subtle p-5">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-xs text-text-secondary">
              {isSerialized ? (
                <BookOpenText size={14} className="text-emerald-400" />
              ) : isAudio ? (
                <MusicNotes size={14} className="text-emerald-400" />
              ) : (
                <LockSimple size={14} className="text-emerald-400" />
              )}
              <span>{CATEGORY_LABELS[drop.category]}</span>
            </span>

            <span className="inline-flex items-center gap-1 font-mono text-xs text-text-secondary">
              <GitBranch size={13} className="text-text-muted" />
              <span>
                {splitCount > 1 ? `${splitCount}-way split` : "Direct payout"}
              </span>
            </span>
          </div>

          <h3 className="mt-2.5 text-lg font-semibold leading-snug tracking-tight text-text-primary transition-colors group-hover:text-emerald-300">
            {cleanTitle(drop.title)}
          </h3>

          <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-text-secondary">
            {cleanProse(drop.subtitle)}
          </p>
        </div>

        <div className="space-y-3 border-t border-border-subtle pt-3.5">
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <span
                className={`font-mono text-lg font-semibold tabular-nums ${
                  isSubCentHighlight ? "text-emerald-400" : "text-text-primary"
                }`}
              >
                {formatUsd(drop.priceUsd)}
              </span>
              <span className="ml-2 font-mono text-xs text-text-secondary tabular-nums">
                {formatCkb(drop.priceCkb)}
                {isSerialized ? " / chapter" : ""}
              </span>
            </div>

            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 transition-transform group-hover:translate-x-0.5">
              <span>Inspect Vault</span>
              <ArrowRight size={14} />
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-text-muted">
            <span className="truncate">{drop.creatorName}</span>
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <FileLock size={13} className="shrink-0 text-text-muted" />
              <span>{getDropVaultSizeLabel(drop)}</span>
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}

export function StorefrontClient({ initialDrops }: { initialDrops: Drop[] }) {
  const [activeTab, setActiveTab] = useState<StorefrontTab>("all");

  const filteredDrops = useMemo(() => {
    const matches = initialDrops.filter((drop) => matchesTab(drop, activeTab));
    if (activeTab === "all") {
      // Spotlight Jakarta After Rain + Signals Below the Grid ($0.05 serial) on top row
      const spotlightOrder = [
        "jakarta-after-rain",
        "signals-below-the-grid",
        "obsidian-modular",
        "monolith-brutalist",
        "sea-creator-dossier",
      ];
      return [...matches].sort((a, b) => {
        const idxA = spotlightOrder.indexOf(a.id);
        const idxB = spotlightOrder.indexOf(b.id);
        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
        if (idxA !== -1) return -1;
        if (idxB !== -1) return 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
    }
    return matches;
  }, [initialDrops, activeTab]);

  const useAsymmetricShowcase = activeTab === "all" && filteredDrops.length >= 5;
  const topSpotlight = useAsymmetricShowcase ? filteredDrops.slice(0, 2) : [];
  const lowerDrops = useAsymmetricShowcase ? filteredDrops.slice(2) : filteredDrops;

  return (
    <section id="drops" className="mx-auto max-w-[1400px] px-4 py-14 sm:px-6 lg:px-8">
      {/* Stacked section header (no split-header anti-pattern) */}
      <div className="max-w-2xl">
        <h2 className="text-2xl font-semibold tracking-tight text-text-primary sm:text-3xl">
          Encrypted Drops
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-text-secondary">
          Every release below is stored as a public AES-256-GCM ciphertext file. Download the sealed vault first, then settle its Fiber invoice to decrypt locally.
        </p>
      </div>

      {/* Category Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filter encrypted drops by category"
        className="mt-6 flex flex-wrap items-center gap-2"
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          const count = initialDrops.filter((d) => matchesTab(d, tab.id)).length;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg border px-3.5 py-2 text-sm font-medium transition-all active:scale-[0.98] ${
                isActive
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                  : "border-border-subtle bg-surface text-text-secondary hover:border-border-strong hover:text-text-primary"
              }`}
            >
              <span>{tab.label}</span>
              <span className="font-mono text-xs opacity-75 tabular-nums">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Empty State */}
      {filteredDrops.length === 0 ? (
        <div className="mt-8 rounded-xl border border-border-subtle bg-surface px-6 py-12 text-center">
          <p className="text-base font-medium text-text-primary">
            No community releases published in this category yet.
          </p>
          <p className="mt-2 text-sm text-text-secondary">
            Encrypt any image, audio file, or Markdown essay in the Creator Studio to publish a live vault here.
          </p>
          <Link
            href="/studio"
            className="mt-5 inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-emerald-400"
          >
            <span>Drop a File</span>
            <ArrowRight size={16} />
          </Link>
        </div>
      ) : (
        <div className="mt-8 space-y-6">
          {useAsymmetricShowcase ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <DropCard drop={topSpotlight[0]} featuredLayout />
              </div>
              <div className="lg:col-span-5">
                <DropCard drop={topSpotlight[1]} featuredLayout />
              </div>
            </div>
          ) : null}

          <div
            className={`grid grid-cols-1 gap-6 ${
              lowerDrops.length === 1
                ? "md:grid-cols-1 max-w-xl"
                : lowerDrops.length === 2
                  ? "md:grid-cols-2"
                  : "md:grid-cols-2 lg:grid-cols-3"
            }`}
          >
            {lowerDrops.map((drop) => (
              <DropCard key={drop.id} drop={drop} />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
