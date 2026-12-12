"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Books,
  DownloadSimple,
  Trash,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { decryptKeydropEnvelopeClient } from "@/lib/webcrypto";
import {
  cleanTitle,
  formatTimestamp,
  formatUsd,
} from "@/components/format";
import { useLibrary, type SavedLibraryItem } from "./LibraryContext";

export function LibraryDrawer() {
  const { items, isOpen, closeDrawer, removeItem } = useLibrary();
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleDownloadFromLibrary = async (item: SavedLibraryItem) => {
    setErrorMsg(null);
    setDownloadingId(item.id);
    try {
      const res = await fetch(item.ciphertextUrl, { cache: "no-store" });
      if (!res.ok) {
        throw new Error("Could not fetch file from server. Open the release page to re-unlock.");
      }
      const buffer = await res.arrayBuffer();
      const result = await decryptKeydropEnvelopeClient(buffer, item.paymentPreimage);
      const copy = new Uint8Array(result.plaintext.byteLength);
      copy.set(result.plaintext);
      const blob = new Blob([copy.buffer], {
        type: item.mimeType || "application/octet-stream",
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = item.originalFileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Download failed. Open the release page to view this item."
      );
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="library-drawer-title"
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-xs"
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-border-strong bg-surface">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Books size={20} className="text-emerald-400" />
            <h2
              id="library-drawer-title"
              className="text-base font-semibold text-text-primary"
            >
              My Library
            </h2>
            <span className="rounded-full border border-border-subtle bg-elevated px-2 py-0.5 font-mono text-xs text-text-secondary tabular-nums">
              {items.length}
            </span>
          </div>

          <button
            type="button"
            aria-label="Close My Library"
            onClick={closeDrawer}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle text-text-secondary hover:text-text-primary"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {errorMsg ? (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
              <WarningCircle size={15} className="mt-0.5 shrink-0 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          ) : null}

          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-border-subtle bg-canvas px-6 py-12 text-center">
              <Books size={28} className="text-text-muted" />
              <p className="mt-3 text-sm font-medium text-text-primary">
                Your library is empty
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-text-secondary">
                Purchased art packs, audio stems, dossiers, and unlocked chapters appear here automatically so you can reopen or re-download them anytime.
              </p>
              <Link
                href="/#drops"
                onClick={closeDrawer}
                className="mt-5 inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
              >
                <span>Browse Drops</span>
                <ArrowRight size={14} weight="bold" />
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((item) => {
                const isBusy = downloadingId === item.id;
                const dropHref = item.chapterId
                  ? `/drop/${item.dropId}?chapter=${encodeURIComponent(item.chapterId)}`
                  : `/drop/${item.dropId}`;
                return (
                  <div
                    key={item.id}
                    className="overflow-hidden rounded-xl border border-border-subtle bg-canvas p-3.5"
                  >
                    <div className="flex gap-3">
                      <img
                        src={item.coverImage || "/images/hero-vault.jpg"}
                        alt={cleanTitle(item.title)}
                        className="h-14 w-14 shrink-0 rounded-lg border border-border-subtle object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-text-primary">
                          {cleanTitle(item.title)}
                        </p>
                        {item.chapterTitle ? (
                          <p className="truncate text-xs text-emerald-300">
                            {cleanTitle(item.chapterTitle)}
                          </p>
                        ) : null}
                        <p className="mt-0.5 truncate font-mono text-[11px] text-text-secondary">
                          {item.creatorName} · {formatUsd(item.priceUsd)}
                        </p>
                        <p className="mt-0.5 font-mono text-[10px] text-text-muted">
                          Unlocked {formatTimestamp(item.unlockedAt)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-border-subtle pt-3">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDownloadFromLibrary(item)}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-60"
                        >
                          <DownloadSimple size={13} weight="bold" />
                          <span>{isBusy ? "Decrypting..." : "Download"}</span>
                        </button>

                        <Link
                          href={dropHref}
                          onClick={closeDrawer}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-text-primary hover:bg-elevated"
                        >
                          <span>Open</span>
                          <ArrowRight size={12} />
                        </Link>
                      </div>

                      <button
                        type="button"
                        aria-label={`Remove ${cleanTitle(item.title)} from library`}
                        onClick={() => removeItem(item.id)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border-subtle text-text-muted hover:border-rose-500/40 hover:text-rose-400"
                      >
                        <Trash size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer note */}
        <div className="border-t border-border-subtle bg-canvas/60 px-5 py-3.5 text-[11px] leading-relaxed text-text-muted">
          Receipts and decryption keys stay locally in your browser. No Keydrop account or cloud login required.
        </div>
      </div>
    </div>
  );
}
