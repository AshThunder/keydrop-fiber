"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpenText,
  Books,
  CaretDown,
  CaretRight,
  Check,
  CheckCircle,
  Code,
  Copy,
  Cpu,
  DownloadSimple,
  Eye,
  FileAudio,
  FileImage,
  FileLock,
  FileText,
  GitBranch,
  Key,
  Lightning,
  LockKeyOpen,
  LockSimple,
  QrCode,
  ShareNetwork,
  ShieldCheck,
  WarningCircle,
} from "@phosphor-icons/react";
import type {
  CheckoutInvoiceResponse,
  Drop,
  DropChapter,
  PurchaseReceipt,
  RpcTraceEntry,
  VaultCommitment,
} from "@/lib/types";
import {
  decryptKeydropEnvelopeClient,
  parseKeydropEnvelopeClient,
  type ClientDecryptResult,
  type ParsedEnvelopeClient,
} from "@/lib/webcrypto";
import {
  CATEGORY_LABELS,
  cleanProse,
  cleanTitle,
  formatBytes,
  formatCkb,
  formatFeeUsd,
  formatHexDump,
  formatShannonsAsCkb,
  formatUsd,
  NODE_ROLE_LABELS,
  truncateHex,
} from "@/components/format";
import {
  buildLibraryItemId,
  useLibrary,
  type SavedLibraryItem,
} from "@/components/library/LibraryContext";
import { MarkdownReader } from "@/components/shared/MarkdownReader";
import { RpcTraceAccordion } from "@/components/shared/RpcTraceAccordion";

interface UnlockedArtifact {
  receipt: PurchaseReceipt;
  decryptResult: ClientDecryptResult;
  objectUrl: string;
  textContent?: string;
  combinedTrace: RpcTraceEntry[];
}

interface HexInspectionState {
  loading: boolean;
  error?: string;
  parsed?: ParsedEnvelopeClient;
  hexLines?: string[];
  sourceUrl?: string;
}

const SPLIT_BAR_TONES = [
  "bg-emerald-500",
  "bg-emerald-300/70",
  "bg-zinc-400",
  "bg-zinc-500",
  "bg-zinc-600",
];

function CopyButton({
  value,
  label = "Copy",
}: {
  value: string;
  label?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in non-secure context
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-border-subtle bg-elevated px-2.5 py-1.5 font-mono text-xs text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary active:scale-[0.98]"
    >
      {copied ? (
        <>
          <Check size={13} className="text-emerald-400" />
          <span className="text-emerald-300">Copied</span>
        </>
      ) : (
        <>
          <Copy size={13} />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}

export function DropVaultClient({
  drop,
  initialChapterId,
}: {
  drop: Drop;
  initialChapterId?: string;
}) {
  const reduceMotion = useReducedMotion();
  const library = useLibrary();
  const isSerialized = drop.format === "serialized" && Array.isArray(drop.chapters);

  const [selectedChapterId, setSelectedChapterId] = useState<string>(() => {
    if (isSerialized && drop.chapters && drop.chapters.length > 0) {
      if (initialChapterId && drop.chapters.some((c) => c.id === initialChapterId)) {
        return initialChapterId;
      }
      return drop.chapters[0].id;
    }
    return "single";
  });

  const [invoicesByKey, setInvoicesByKey] = useState<Record<string, CheckoutInvoiceResponse>>({});
  const [unlockedByKey, setUnlockedByKey] = useState<Record<string, UnlockedArtifact>>({});
  const [hexByKey, setHexByKey] = useState<Record<string, HexInspectionState>>({});
  const [hexOpen, setHexOpen] = useState(false);
  const [proofOpen, setProofOpen] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  const [busyAction, setBusyAction] = useState<
    null | "invoice" | "pay-buyer" | "verify-external" | "decrypting" | "restoring"
  >(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [visibleProofStage, setVisibleProofStage] = useState(4);

  const objectUrlsRef = useRef<string[]>([]);
  useEffect(() => {
    return () => {
      for (const url of objectUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
    };
  }, []);

  const activeChapter: DropChapter | undefined = useMemo(() => {
    if (!isSerialized || !drop.chapters) return undefined;
    return drop.chapters.find((c) => c.id === selectedChapterId) ?? drop.chapters[0];
  }, [isSerialized, drop.chapters, selectedChapterId]);

  const targetKey = isSerialized ? (activeChapter?.id ?? "ch-1") : "single";
  const activeInvoice = invoicesByKey[targetKey];
  const activeUnlocked = unlockedByKey[targetKey];
  const activeHex = hexByKey[targetKey];

  const savedInLibrary: SavedLibraryItem | undefined = library.getItem(
    drop.id,
    isSerialized ? activeChapter?.id : undefined
  );

  const baseVault: VaultCommitment | undefined = isSerialized
    ? activeChapter?.vault
    : drop.vault;

  const activePaymentHash = activeInvoice?.paymentHash ?? baseVault?.paymentHash ?? "";
  const activeCiphertextUrl =
    activeInvoice?.ciphertextUrl ?? baseVault?.ciphertextUrl ?? "";
  const activePriceUsd = isSerialized
    ? (activeChapter?.priceUsd ?? drop.priceUsd)
    : drop.priceUsd;
  const activePriceCkb = isSerialized
    ? (activeChapter?.priceCkb ?? drop.priceCkb)
    : drop.priceCkb;
  const isFreeChapter = Boolean(isSerialized && activeChapter?.isFree);

  const handleSelectChapter = (chapterId: string) => {
    setSelectedChapterId(chapterId);
    setErrorMessage(null);
    setHexOpen(false);
  };

  const handleCopyShareLink = async () => {
    try {
      const url = isSerialized && activeChapter
        ? `${window.location.origin}/drop/${drop.id}?chapter=${encodeURIComponent(activeChapter.id)}`
        : `${window.location.origin}/drop/${drop.id}`;
      await navigator.clipboard.writeText(url);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleInspectHex = useCallback(async () => {
    if (!activeCiphertextUrl) return;
    if (hexOpen && activeHex?.sourceUrl === activeCiphertextUrl && activeHex.parsed) {
      setHexOpen(false);
      return;
    }
    setHexOpen(true);
    if (activeHex?.sourceUrl === activeCiphertextUrl && activeHex.parsed) {
      return;
    }
    setHexByKey((prev) => ({
      ...prev,
      [targetKey]: { loading: true },
    }));
    try {
      const res = await fetch(activeCiphertextUrl, { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`Failed to fetch ciphertext (${res.status})`);
      }
      const buffer = await res.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const parsed = parseKeydropEnvelopeClient(bytes);
      const hexLines = formatHexDump(bytes, 192);
      setHexByKey((prev) => ({
        ...prev,
        [targetKey]: {
          loading: false,
          parsed,
          hexLines,
          sourceUrl: activeCiphertextUrl,
        },
      }));
    } catch (err) {
      setHexByKey((prev) => ({
        ...prev,
        [targetKey]: {
          loading: false,
          error: err instanceof Error ? err.message : "Failed to inspect ciphertext",
        },
      }));
    }
  }, [activeCiphertextUrl, activeHex, hexOpen, targetKey]);

  const handleGenerateInvoice = useCallback(async (): Promise<CheckoutInvoiceResponse | null> => {
    setErrorMessage(null);
    setBusyAction("invoice");
    try {
      const res = await fetch("/api/checkout/invoice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dropId: drop.id,
          chapterId: isSerialized ? activeChapter?.id : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not create Fiber invoice");
      }
      const invoiceRes = data as CheckoutInvoiceResponse;
      setInvoicesByKey((prev) => ({ ...prev, [targetKey]: invoiceRes }));
      setHexByKey((prev) => {
        const next = { ...prev };
        delete next[targetKey];
        return next;
      });
      setHexOpen(false);
      return invoiceRes;
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Invoice generation failed");
      return null;
    } finally {
      setBusyAction(null);
    }
  }, [drop.id, isSerialized, activeChapter?.id, targetKey]);

  const handleRestoreFromLibrary = useCallback(async () => {
    if (!savedInLibrary) return;
    setErrorMessage(null);
    setBusyAction("restoring");
    try {
      const cipherRes = await fetch(savedInLibrary.ciphertextUrl, { cache: "no-store" });
      if (!cipherRes.ok) {
        throw new Error("Stored file expired after demo reset. Purchase again to generate a fresh key.");
      }
      const cipherBuffer = await cipherRes.arrayBuffer();
      const decryptResult = await decryptKeydropEnvelopeClient(
        cipherBuffer,
        savedInLibrary.paymentPreimage
      );

      const safeBytes = new Uint8Array(decryptResult.plaintext.byteLength);
      safeBytes.set(decryptResult.plaintext);
      const blob = new Blob([safeBytes.buffer], {
        type: savedInLibrary.mimeType || "application/octet-stream",
      });
      const objectUrl = URL.createObjectURL(blob);
      objectUrlsRef.current.push(objectUrl);

      let textContent: string | undefined;
      if (
        savedInLibrary.mimeType.startsWith("text/") ||
        savedInLibrary.originalFileName.endsWith(".md") ||
        savedInLibrary.originalFileName.endsWith(".txt")
      ) {
        textContent = new TextDecoder("utf-8").decode(decryptResult.plaintext);
      }

      const restoredReceipt: PurchaseReceipt = {
        receiptId: `lib-${savedInLibrary.id}`,
        dropId: savedInLibrary.dropId,
        chapterId: savedInLibrary.chapterId,
        dropTitle: savedInLibrary.title,
        chapterTitle: savedInLibrary.chapterTitle,
        mode: savedInLibrary.mode,
        status: "settled",
        invoice: "",
        paymentHash: savedInLibrary.paymentHash,
        paymentPreimage: savedInLibrary.paymentPreimage,
        amountCkb: savedInLibrary.priceCkb,
        amountShannons: String(Math.round(savedInLibrary.priceCkb * 100_000_000)),
        amountUsd: savedInLibrary.priceUsd,
        latencyMs: savedInLibrary.latencyMs,
        feeShannons: "0",
        routeHops: [],
        splitPayouts: [],
        ciphertextUrl: savedInLibrary.ciphertextUrl,
        ciphertextSha256: "",
        mimeType: savedInLibrary.mimeType,
        originalFileName: savedInLibrary.originalFileName,
        settledAt: savedInLibrary.unlockedAt,
        rpcTrace: [],
      };

      setUnlockedByKey((prev) => ({
        ...prev,
        [targetKey]: {
          receipt: restoredReceipt,
          decryptResult,
          objectUrl,
          textContent,
          combinedTrace: [],
        },
      }));
      setVisibleProofStage(4);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Could not restore saved purchase"
      );
    } finally {
      setBusyAction(null);
    }
  }, [savedInLibrary, targetKey]);

  const handlePayAndDecrypt = useCallback(
    async (method: "buyer-node" | "verify-external") => {
      setErrorMessage(null);
      let invoiceToUse: CheckoutInvoiceResponse | undefined = activeInvoice;

      if (!invoiceToUse) {
        const generated = await handleGenerateInvoice();
        if (!generated) return;
        invoiceToUse = generated;
      }

      setBusyAction(method === "buyer-node" ? "pay-buyer" : "verify-external");
      try {
        const payRes = await fetch("/api/checkout/pay", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            dropId: drop.id,
            chapterId: isSerialized ? activeChapter?.id : undefined,
            invoice: invoiceToUse.invoice,
            paymentHash: invoiceToUse.paymentHash,
            method,
          }),
        });
        const payData = await payRes.json();
        if (!payRes.ok) {
          throw new Error(payData.error || `Payment verification failed (${payRes.status})`);
        }
        const receipt = payData as PurchaseReceipt;

        setBusyAction("decrypting");
        const cipherRes = await fetch(receipt.ciphertextUrl, { cache: "no-store" });
        if (!cipherRes.ok) {
          throw new Error(`Unable to fetch encrypted file (${cipherRes.status})`);
        }
        const cipherBuffer = await cipherRes.arrayBuffer();
        const decryptResult = await decryptKeydropEnvelopeClient(
          cipherBuffer,
          receipt.paymentPreimage
        );

        const safeBytes = new Uint8Array(decryptResult.plaintext.byteLength);
        safeBytes.set(decryptResult.plaintext);
        const blob = new Blob([safeBytes.buffer], {
          type: receipt.mimeType || "application/octet-stream",
        });
        const objectUrl = URL.createObjectURL(blob);
        objectUrlsRef.current.push(objectUrl);

        let textContent: string | undefined;
        if (
          receipt.mimeType.startsWith("text/") ||
          receipt.originalFileName.endsWith(".md") ||
          receipt.originalFileName.endsWith(".txt")
        ) {
          textContent = new TextDecoder("utf-8").decode(decryptResult.plaintext);
        }

        const combinedTrace = [...(invoiceToUse.rpcTrace ?? []), ...(receipt.rpcTrace ?? [])];

        setUnlockedByKey((prev) => ({
          ...prev,
          [targetKey]: {
            receipt,
            decryptResult,
            objectUrl,
            textContent,
            combinedTrace,
          },
        }));

        // Persist unlocked receipt in My Library automatically
        library.saveItem({
          id: buildLibraryItemId(drop.id, receipt.chapterId),
          dropId: drop.id,
          chapterId: receipt.chapterId,
          title: drop.title,
          chapterTitle: receipt.chapterTitle,
          creatorName: drop.creatorName,
          coverImage: drop.coverImage,
          mimeType: receipt.mimeType,
          originalFileName: receipt.originalFileName,
          priceUsd: receipt.amountUsd,
          priceCkb: receipt.amountCkb,
          paymentHash: receipt.paymentHash,
          paymentPreimage: receipt.paymentPreimage,
          ciphertextUrl: receipt.ciphertextUrl,
          mode: receipt.mode,
          latencyMs: receipt.latencyMs,
          unlockedAt: receipt.settledAt,
        });

        if (reduceMotion) {
          setVisibleProofStage(4);
        } else {
          setVisibleProofStage(1);
          setTimeout(() => setVisibleProofStage(2), 180);
          setTimeout(() => setVisibleProofStage(3), 360);
          setTimeout(() => setVisibleProofStage(4), 540);
        }
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : "Payment or unlock failed");
      } finally {
        setBusyAction(null);
      }
    },
    [
      activeInvoice,
      handleGenerateInvoice,
      drop,
      isSerialized,
      activeChapter?.id,
      targetKey,
      library,
      reduceMotion,
    ]
  );

  const handleResetRepeatPurchase = async () => {
    setUnlockedByKey((prev) => {
      const next = { ...prev };
      delete next[targetKey];
      return next;
    });
    setInvoicesByKey((prev) => {
      const next = { ...prev };
      delete next[targetKey];
      return next;
    });
    setErrorMessage(null);
    await handleGenerateInvoice();
  };

  const buyButtonLabel = isSerialized && activeChapter
    ? `Unlock Chapter ${activeChapter.index}: ${formatUsd(activePriceUsd)}`
    : `Buy & Unlock Now: ${formatUsd(activePriceUsd)}`;

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      {/* Breadcrumb + Share */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm text-text-secondary transition-colors hover:text-text-primary"
        >
          <ArrowLeft size={16} />
          <span>Back to Discover</span>
        </Link>

        <div className="flex items-center gap-3">
          <span className="font-mono text-xs text-text-muted">
            {CATEGORY_LABELS[drop.category]} · {drop.creatorHandle}
          </span>
          <button
            type="button"
            onClick={() => void handleCopyShareLink()}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-border-subtle bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary active:scale-[0.98]"
          >
            {shareCopied ? (
              <>
                <Check size={14} className="text-emerald-400" />
                <span className="text-emerald-300">Link Copied</span>
              </>
            ) : (
              <>
                <ShareNetwork size={14} />
                <span>Copy Share Link</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main 12-Column Storefront Layout */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* LEFT COLUMN (7 cols): Cover, Story/Chapters, Unlocked Live Media, Under-the-Hood Proof */}
        <div className="space-y-6 lg:col-span-7">
          {/* Header & Cover Artwork */}
          <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
            <div className="aspect-[16/9] w-full overflow-hidden bg-canvas">
              <img
                src={drop.coverImage || "/images/hero-vault.jpg"}
                alt={cleanTitle(drop.title)}
                className="h-full w-full object-cover"
              />
            </div>

            <div className="border-t border-border-subtle p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="font-mono text-xs text-emerald-400">
                  {isSerialized ? "Serialized Publication" : "Digital Release"}
                </span>
                <span className="font-mono text-xs text-text-secondary tabular-nums">
                  {drop.purchaseCount.toLocaleString("en-US")} unlocks
                </span>
              </div>

              <h1 className="mt-2 text-2xl font-semibold tracking-tight text-text-primary sm:text-3xl">
                {cleanTitle(drop.title)}
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-text-secondary">
                {cleanProse(drop.description)}
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-border-subtle pt-4 text-xs text-text-secondary">
                <span>
                  By <strong className="font-medium text-text-primary">{drop.creatorName}</strong> ({drop.creatorHandle})
                </span>
                {drop.creatorLocation ? (
                  <span className="text-text-muted">{drop.creatorLocation}</span>
                ) : null}
              </div>
            </div>
          </div>

          {/* Serialized Chapter Selector & Reader */}
          {isSerialized && drop.chapters ? (
            <div className="rounded-xl border border-border-subtle bg-surface p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BookOpenText size={18} className="text-emerald-400" />
                  <h2 className="text-base font-semibold text-text-primary">
                    Chapters ({drop.chapters.length})
                  </h2>
                </div>
                <span className="font-mono text-xs text-text-secondary">
                  Chapter 1 free, Chapters 2 to 4 unlock individually at $0.05
                </span>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {drop.chapters.map((chapter) => {
                  const isSelected = activeChapter?.id === chapter.id;
                  const isUnlocked =
                    chapter.isFree ||
                    Boolean(unlockedByKey[chapter.id]) ||
                    Boolean(library.getItem(drop.id, chapter.id));
                  return (
                    <button
                      key={chapter.id}
                      type="button"
                      onClick={() => handleSelectChapter(chapter.id)}
                      className={`flex flex-col items-start rounded-lg border p-3.5 text-left transition-all active:scale-[0.99] ${
                        isSelected
                          ? "border-emerald-500/50 bg-emerald-500/10"
                          : "border-border-subtle bg-canvas hover:border-border-strong"
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="font-mono text-xs text-text-secondary">
                          Chapter {chapter.index}
                        </span>
                        {isUnlocked ? (
                          <span className="inline-flex items-center gap-1 font-mono text-xs text-emerald-400">
                            <LockKeyOpen size={13} />
                            <span>{chapter.isFree ? "Free" : "Unlocked"}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-mono text-xs text-text-primary tabular-nums">
                            <LockSimple size={13} className="text-text-muted" />
                            <span>
                              {formatUsd(chapter.priceUsd)} / {formatCkb(chapter.priceCkb)}
                            </span>
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-sm font-medium text-text-primary">
                        {cleanTitle(chapter.title)}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-text-muted tabular-nums">
                        {chapter.wordCount} words · {chapter.readTimeMinutes} min read
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Active Chapter Free Reader OR Locked Preview */}
              {activeChapter ? (
                <div className="mt-6 border-t border-border-subtle pt-6">
                  {activeChapter.isFree ? (
                    <div>
                      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-mono text-xs text-emerald-300">
                          Free Preview Chapter
                        </span>
                        {drop.chapters[1] ? (
                          <button
                            type="button"
                            onClick={() => handleSelectChapter(drop.chapters![1].id)}
                            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-emerald-400"
                          >
                            <span>Continue to Chapter 2 ($0.05)</span>
                            <ArrowRight size={14} />
                          </button>
                        ) : null}
                      </div>
                      <div className="rounded-xl border border-border-subtle bg-canvas p-5 sm:p-6">
                        <MarkdownReader content={activeChapter.previewText} />
                      </div>
                    </div>
                  ) : !activeUnlocked ? (
                    <div className="rounded-xl border border-border-subtle bg-canvas p-5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs text-text-secondary">
                          Chapter {activeChapter.index} Preview
                        </span>
                        <span className="font-mono text-xs text-emerald-400">
                          {formatUsd(activeChapter.priceUsd)} to read full chapter
                        </span>
                      </div>
                      <p className="mt-3 text-sm leading-relaxed text-text-secondary">
                        {cleanProse(activeChapter.previewText)}
                      </p>
                      <p className="mt-3 text-xs text-text-muted">
                        Unlock this chapter instantly in the checkout card without a subscription or account.
                      </p>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {/* LIVE UNLOCKED MEDIA VIEWER + 4-STAGE PROOF TIMELINE */}
          {activeUnlocked ? (
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: "spring", stiffness: 180, damping: 24 }}
              className="space-y-6 rounded-xl border border-emerald-500/40 bg-surface p-6 shadow-[0_0_40px_-14px_rgba(16,185,129,0.3)]"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <LockKeyOpen size={22} weight="fill" className="text-emerald-400" />
                  <div>
                    <h2 className="text-lg font-semibold text-text-primary">
                      Unlocked &amp; Ready
                    </h2>
                    <p className="font-mono text-xs text-emerald-300">
                      Saved to My Library · Decrypted locally in your browser
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={library.openDrawer}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-500/20"
                  >
                    <Books size={14} />
                    <span>Saved to My Library</span>
                  </button>

                  <a
                    href={activeUnlocked.objectUrl}
                    download={activeUnlocked.receipt.originalFileName}
                    className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-emerald-400 active:scale-[0.98]"
                  >
                    <DownloadSimple size={15} weight="bold" />
                    <span>Download Original</span>
                  </a>
                </div>
              </div>

              {/* Built-In Live Decrypted Content Viewer (Shown FIRST for buyers!) */}
              <div className="overflow-hidden rounded-xl border border-border-subtle bg-canvas">
                {activeUnlocked.receipt.mimeType.startsWith("image/") ? (
                  <div className="p-4">
                    <div className="mb-3 flex items-center justify-between font-mono text-xs text-text-secondary">
                      <span className="inline-flex items-center gap-1.5">
                        <FileImage size={15} className="text-emerald-400" />
                        <span>Full-Resolution Master ({activeUnlocked.receipt.mimeType})</span>
                      </span>
                      <span className="tabular-nums">
                        {formatBytes(activeUnlocked.decryptResult.plaintext.byteLength)}
                      </span>
                    </div>
                    <img
                      src={activeUnlocked.objectUrl}
                      alt={activeUnlocked.receipt.originalFileName}
                      className="max-h-[540px] w-full rounded-lg border border-border-subtle bg-surface object-contain"
                    />
                  </div>
                ) : activeUnlocked.receipt.mimeType.startsWith("audio/") ? (
                  <div className="p-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
                          <FileAudio size={22} />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-text-primary">
                            {activeUnlocked.receipt.originalFileName}
                          </p>
                          <p className="font-mono text-xs text-text-secondary tabular-nums">
                            {activeUnlocked.receipt.mimeType} · {formatBytes(activeUnlocked.decryptResult.plaintext.byteLength)} · Ready to play
                          </p>
                        </div>
                      </div>
                      <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-mono text-xs text-emerald-300">
                        Lossless Audio
                      </span>
                    </div>
                    <audio
                      controls
                      preload="auto"
                      src={activeUnlocked.objectUrl}
                      className="mt-5 w-full"
                    />
                  </div>
                ) : activeUnlocked.textContent !== undefined ? (
                  <div className="p-6">
                    <div className="mb-4 flex items-center justify-between border-b border-border-subtle pb-3 font-mono text-xs text-text-secondary">
                      <span className="inline-flex items-center gap-1.5">
                        <FileText size={15} className="text-emerald-400" />
                        <span>{activeUnlocked.receipt.originalFileName}</span>
                      </span>
                      <span className="tabular-nums">
                        {formatBytes(activeUnlocked.decryptResult.plaintext.byteLength)} UTF-8
                      </span>
                    </div>
                    <div className="max-h-[580px] overflow-y-auto pr-2">
                      <MarkdownReader content={activeUnlocked.textContent} />
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-4 p-6">
                    <div className="flex items-center gap-3">
                      <FileLock size={24} className="text-emerald-400" />
                      <div>
                        <p className="text-sm font-semibold text-text-primary">
                          {activeUnlocked.receipt.originalFileName}
                        </p>
                        <p className="font-mono text-xs text-text-secondary tabular-nums">
                          {activeUnlocked.receipt.mimeType} · {formatBytes(activeUnlocked.decryptResult.plaintext.byteLength)}
                        </p>
                      </div>
                    </div>
                    <a
                      href={activeUnlocked.objectUrl}
                      download={activeUnlocked.receipt.originalFileName}
                      className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 font-mono text-xs text-emerald-300 hover:bg-emerald-500/20"
                    >
                      <DownloadSimple size={14} />
                      <span>Save Verified File</span>
                    </a>
                  </div>
                )}
              </div>

              {/* 4-Stage Live Settlement & Decryption Receipt */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div
                  className={`rounded-lg border p-4 transition-opacity duration-300 ${
                    visibleProofStage >= 1
                      ? "border-emerald-500/30 bg-canvas opacity-100"
                      : "border-border-subtle bg-canvas/50 opacity-40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-emerald-300">
                      <Lightning size={14} weight="fill" />
                      <span>1. HTLC Settled</span>
                    </span>
                    <span className="font-mono text-xs text-text-primary tabular-nums">
                      {activeUnlocked.receipt.latencyMs} ms
                    </span>
                  </div>
                  <p className="mt-2 font-mono text-xs text-text-secondary">
                    {activeUnlocked.receipt.routeHops.length > 0
                      ? activeUnlocked.receipt.routeHops
                          .map((h) => h.fromNode)
                          .concat(
                            activeUnlocked.receipt.routeHops[
                              activeUnlocked.receipt.routeHops.length - 1
                            ].toNode
                          )
                          .join(" -> ")
                      : "buyer -> hub -> creator"}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-text-muted tabular-nums">
                    Rail fee: {formatShannonsAsCkb(activeUnlocked.receipt.feeShannons)} (
                    {formatFeeUsd(activeUnlocked.receipt.feeShannons)})
                  </p>
                </div>

                <div
                  className={`rounded-lg border p-4 transition-opacity duration-300 ${
                    visibleProofStage >= 2
                      ? "border-emerald-500/30 bg-canvas opacity-100"
                      : "border-border-subtle bg-canvas/50 opacity-40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-emerald-300">
                      <Key size={14} weight="fill" />
                      <span>2. Preimage Verified</span>
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-400">
                      <CheckCircle size={13} weight="fill" />
                      <span>SHA256(P) == H</span>
                    </span>
                  </div>
                  <p className="mt-2 truncate font-mono text-xs text-text-primary tabular-nums">
                    P: {truncateHex(activeUnlocked.receipt.paymentPreimage, 12, 10)}
                  </p>
                  <p className="mt-1 truncate font-mono text-[11px] text-text-muted tabular-nums">
                    H: {truncateHex(activeUnlocked.decryptResult.computedHashHex, 12, 10)}
                  </p>
                </div>

                <div
                  className={`rounded-lg border p-4 transition-opacity duration-300 ${
                    visibleProofStage >= 3
                      ? "border-emerald-500/30 bg-canvas opacity-100"
                      : "border-border-subtle bg-canvas/50 opacity-40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-emerald-300">
                      <Cpu size={14} weight="fill" />
                      <span>3. Browser AES-256-GCM</span>
                    </span>
                    <span className="font-mono text-xs text-text-primary tabular-nums">
                      {activeUnlocked.decryptResult.decryptTimeMs} ms
                    </span>
                  </div>
                  <p className="mt-2 font-mono text-xs text-text-secondary tabular-nums">
                    {formatBytes(activeUnlocked.decryptResult.plaintext.byteLength)} decrypted
                  </p>
                  <p className="mt-1 truncate font-mono text-[11px] text-text-muted">
                    {activeUnlocked.receipt.originalFileName}
                  </p>
                </div>

                <div
                  className={`rounded-lg border p-4 transition-opacity duration-300 ${
                    visibleProofStage >= 4
                      ? "border-emerald-500/30 bg-canvas opacity-100"
                      : "border-border-subtle bg-canvas/50 opacity-40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-emerald-300">
                      <GitBranch size={14} weight="fill" />
                      <span>4. Royalty Splits Settled</span>
                    </span>
                    <span className="font-mono text-xs text-text-primary tabular-nums">
                      {activeUnlocked.receipt.splitPayouts.length > 0
                        ? `${activeUnlocked.receipt.splitPayouts.length} recipients`
                        : `${drop.splits.length} recipients`}
                    </span>
                  </div>
                  <div className="mt-2 space-y-1">
                    {activeUnlocked.receipt.splitPayouts.length > 0 ? (
                      activeUnlocked.receipt.splitPayouts.map((sp) => (
                        <div
                          key={sp.recipientId}
                          className="flex items-center justify-between gap-2 font-mono text-[11px]"
                        >
                          <span className="truncate text-text-secondary">
                            {sp.name} ({sp.percentage}%)
                          </span>
                          <span className="shrink-0 text-emerald-300 tabular-nums">
                            {formatCkb(sp.amountCkb)} ({sp.status === "retained" ? "primary" : `${sp.latencyMs}ms`})
                          </span>
                        </div>
                      ))
                    ) : (
                      <p className="font-mono text-[11px] text-text-secondary">
                        Restored from My Library receipt.
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Next chapter shortcut for serialized drops */}
              {isSerialized && drop.chapters && activeChapter ? (
                (() => {
                  const nextCh = drop.chapters.find(
                    (c) => c.index === activeChapter.index + 1
                  );
                  if (!nextCh) return null;
                  return (
                    <div className="flex justify-end border-t border-border-subtle pt-4">
                      <button
                        type="button"
                        onClick={() => handleSelectChapter(nextCh.id)}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-emerald-400"
                      >
                        <span>
                          Next: Chapter {nextCh.index} ({formatUsd(nextCh.priceUsd)})
                        </span>
                        <ArrowRight size={14} />
                      </button>
                    </div>
                  );
                })()
              ) : null}
            </motion.div>
          ) : null}

          {/* EXPANDABLE "UNDER THE HOOD" FAIR-EXCHANGE PROOF PANEL (1-click reveal for technical judges!) */}
          {!isFreeChapter && baseVault ? (
            <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
              <button
                type="button"
                aria-expanded={proofOpen}
                onClick={() => setProofOpen((prev) => !prev)}
                className="flex w-full items-center justify-between gap-3 px-6 py-4 text-left transition-colors hover:bg-elevated/40"
              >
                <div className="flex items-center gap-2.5">
                  <ShieldCheck size={18} className="text-emerald-400" />
                  <div>
                    <p className="text-sm font-semibold text-text-primary">
                      Verify Fair-Exchange Proof (Under the Hood)
                    </p>
                    <p className="mt-0.5 text-xs text-text-secondary">
                      Inspect pre-purchase .keydrop.enc ciphertext, pay via external Fiber wallet, or audit live fnn JSON-RPC calls.
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="hidden rounded-full border border-border-subtle bg-elevated px-2.5 py-0.5 font-mono text-[11px] text-text-secondary sm:inline-block">
                    KDRP v1
                  </span>
                  {proofOpen ? (
                    <CaretDown size={16} className="text-text-secondary" />
                  ) : (
                    <CaretRight size={16} className="text-text-secondary" />
                  )}
                </div>
              </button>

              {proofOpen ? (
                <div className="space-y-5 border-t border-border-subtle p-6">
                  {/* Pre-purchase Ciphertext Commitment */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border border-border-subtle bg-canvas p-3.5">
                      <p className="font-mono text-[11px] text-text-muted">Ciphertext Artifact</p>
                      <p className="mt-1 truncate font-mono text-xs font-medium text-text-primary">
                        {baseVault.originalFileName}.keydrop.enc
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-text-secondary tabular-nums">
                        {formatBytes(baseVault.ciphertextSize)} sealed ({formatBytes(baseVault.plaintextSize)} plaintext)
                      </p>
                    </div>

                    <div className="rounded-lg border border-border-subtle bg-canvas p-3.5">
                      <p className="font-mono text-[11px] text-text-muted">AES-256-GCM IV / AuthTag</p>
                      <p className="mt-1 truncate font-mono text-xs text-text-primary tabular-nums">
                        IV: {activeUnlocked?.decryptResult.header.ivHex ?? activeHex?.parsed?.ivHex ?? baseVault.ivHex}
                      </p>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-text-secondary tabular-nums">
                        Tag: {truncateHex(activeUnlocked?.decryptResult.header.authTagHex ?? activeHex?.parsed?.authTagHex ?? baseVault.authTagHex, 12, 8)}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-lg border border-border-subtle bg-canvas p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-mono text-[11px] text-text-muted">
                        paymentHash = SHA256(decryptionKey)
                      </p>
                      <CopyButton value={activePaymentHash} label="Copy Hash" />
                    </div>
                    <p className="mt-1.5 break-all font-mono text-xs text-emerald-300 tabular-nums">
                      {activePaymentHash}
                    </p>
                  </div>

                  {/* Pre-Purchase Actions */}
                  <div className="flex flex-wrap items-center gap-3">
                    <a
                      href={activeCiphertextUrl}
                      download
                      className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-border-strong bg-elevated px-3.5 py-2 text-xs font-medium text-text-primary transition-colors hover:bg-subtle active:scale-[0.98]"
                    >
                      <DownloadSimple size={15} />
                      <span>Download Encrypted .keydrop.enc</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => void handleInspectHex()}
                      className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-border-subtle bg-canvas px-3.5 py-2 text-xs font-medium text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary active:scale-[0.98]"
                    >
                      {hexOpen ? <Eye size={15} /> : <Code size={15} />}
                      <span>{hexOpen ? "Hide Raw Ciphertext Hex" : "Inspect Raw Ciphertext Hex"}</span>
                    </button>

                    {activeUnlocked ? (
                      <button
                        type="button"
                        onClick={() => void handleResetRepeatPurchase()}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-border-subtle bg-canvas px-3.5 py-2 font-mono text-xs text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary"
                      >
                        <Key size={14} />
                        <span>Simulate Repeat Buyer (Rotate Key)</span>
                      </button>
                    ) : null}
                  </div>

                  {/* Raw Hex Dump */}
                  {hexOpen ? (
                    <div className="rounded-lg border border-border-subtle bg-canvas p-4">
                      {activeHex?.loading ? (
                        <div className="space-y-2 py-2">
                          <div className="h-3 w-2/3 animate-pulse rounded bg-elevated" />
                          <div className="h-3 w-full animate-pulse rounded bg-elevated" />
                          <div className="h-3 w-5/6 animate-pulse rounded bg-elevated" />
                        </div>
                      ) : activeHex?.error ? (
                        <p className="font-mono text-xs text-rose-400">{activeHex.error}</p>
                      ) : activeHex?.parsed && activeHex.hexLines ? (
                        <div>
                          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-2.5 font-mono text-xs">
                            <span className="text-emerald-300">
                              Parsed KDRP v{activeHex.parsed.version} header ({formatBytes(activeHex.parsed.totalBytes)} fetched)
                            </span>
                            <span className="text-text-secondary">
                              Header hash matches commitment:{" "}
                              <strong className="text-emerald-400">
                                {activeHex.parsed.paymentHashHex.toLowerCase() ===
                                activePaymentHash.toLowerCase()
                                  ? "TRUE"
                                  : "ROTATED"}
                              </strong>
                            </span>
                          </div>
                          <pre className="max-h-56 overflow-x-auto font-mono text-[11px] leading-relaxed text-text-secondary">
                            {activeHex.hexLines.join("\n")}
                          </pre>
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  {/* External Fiber Wallet QR & Verification */}
                  <div className="rounded-xl border border-border-subtle bg-canvas p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-primary">
                        <QrCode size={15} className="text-emerald-400" />
                        <span>Pay with External Fiber Wallet / CLI</span>
                      </span>
                      {activeInvoice ? (
                        <span
                          className={`rounded-full border px-2 py-0.5 font-mono text-[10px] ${
                            activeInvoice.mode === "live-fnn"
                              ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                              : "border-amber-500/35 bg-amber-500/10 text-amber-300"
                          }`}
                        >
                          {activeInvoice.mode === "live-fnn" ? "LIVE FNN" : "SANDBOX"}
                        </span>
                      ) : null}
                    </div>

                    {!activeInvoice ? (
                      <div className="mt-3">
                        <p className="text-xs text-text-secondary">
                          Generate a raw Bech32m Fiber invoice and QR code to settle directly from your own Fiber node.
                        </p>
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => void handleGenerateInvoice()}
                          className="mt-3 inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-border-strong bg-surface px-3.5 py-2 text-xs font-medium text-text-primary hover:bg-elevated disabled:opacity-60"
                        >
                          <QrCode size={14} />
                          <span>
                            {busyAction === "invoice"
                              ? "Generating Invoice..."
                              : "Generate Fiber Invoice & QR"}
                          </span>
                        </button>
                      </div>
                    ) : (
                      <div className="mt-3 space-y-3">
                        <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
                          <div className="shrink-0 rounded-lg bg-white p-2">
                            <img
                              src={activeInvoice.qrDataUrl}
                              alt="Fiber Network payment invoice QR code"
                              className="h-28 w-28"
                            />
                          </div>
                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-xs text-text-secondary">
                                Invoice ({activeInvoice.currency}) · {formatCkb(activeInvoice.amountCkb)}
                              </span>
                              <CopyButton value={activeInvoice.invoice} label="Copy" />
                            </div>
                            <p className="break-all rounded border border-border-subtle bg-surface p-2 font-mono text-[11px] leading-relaxed text-text-secondary">
                              {truncateHex(activeInvoice.invoice, 32, 24)}
                            </p>
                            <p className="font-mono text-[11px] text-text-muted">
                              CLI: send_payment(&#123; &quot;invoice&quot;: &quot;{truncateHex(activeInvoice.invoice, 16, 10)}&quot; &#125;)
                            </p>
                          </div>
                        </div>

                        {!activeUnlocked ? (
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => void handlePayAndDecrypt("verify-external")}
                            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-60"
                          >
                            <ShieldCheck size={14} />
                            <span>
                              {busyAction === "verify-external"
                                ? "Checking Settlement..."
                                : "Verify External Settlement & Decrypt"}
                            </span>
                          </button>
                        ) : null}
                      </div>
                    )}
                  </div>

                  {/* Live fnn JSON-RPC Wire Trace */}
                  {(activeUnlocked?.combinedTrace ?? activeInvoice?.rpcTrace ?? []).length > 0 ? (
                    <RpcTraceAccordion
                      entries={activeUnlocked?.combinedTrace ?? activeInvoice?.rpcTrace ?? []}
                      title="Live fnn JSON-RPC Wire Trace"
                    />
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* RIGHT COLUMN (5 cols): Clean Consumer Checkout + Transparent Earnings Split */}
        <div className="space-y-6 lg:col-span-5">
          <div className="space-y-6 lg:sticky lg:top-24">
            {/* Consumer Checkout Card */}
            <div className="rounded-xl border border-border-subtle bg-surface p-6">
              <div>
                <p className="font-mono text-xs text-text-secondary">
                  {isSerialized && activeChapter
                    ? `Chapter ${activeChapter.index}: ${cleanTitle(activeChapter.title)}`
                    : "Instant Digital Unlock"}
                </p>
                <div className="mt-1.5 flex items-baseline gap-2.5">
                  <span className="font-mono text-3xl font-semibold text-text-primary tabular-nums">
                    {isFreeChapter ? "Free" : formatUsd(activePriceUsd)}
                  </span>
                  {!isFreeChapter ? (
                    <span className="font-mono text-sm text-emerald-400 tabular-nums">
                      {formatCkb(activePriceCkb)}
                    </span>
                  ) : null}
                </div>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-text-secondary">
                {cleanProse(drop.stripeComparisonNote)}
              </p>

              {/* Error banner */}
              {errorMessage ? (
                <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
                  <WarningCircle size={16} className="mt-0.5 shrink-0 text-rose-400" />
                  <span>{errorMessage}</span>
                </div>
              ) : null}

              {isFreeChapter ? (
                <div className="mt-6 rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-4">
                  <p className="text-sm font-medium text-text-primary">
                    Chapter 1 is open to read in the chapter panel.
                  </p>
                  <p className="mt-1 text-xs text-text-secondary">
                    Continue to Chapter 2 for $0.05 with instant unlock and no subscription required.
                  </p>
                  {drop.chapters && drop.chapters[1] ? (
                    <button
                      type="button"
                      onClick={() => handleSelectChapter(drop.chapters![1].id)}
                      className="mt-4 inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-emerald-400 active:scale-[0.98]"
                    >
                      <span>Unlock Chapter 2: $0.05</span>
                      <ArrowRight size={16} />
                    </button>
                  ) : null}
                </div>
              ) : activeUnlocked ? (
                <div className="mt-6 space-y-3 rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-300">
                      <CheckCircle size={18} weight="fill" />
                      <span>Unlocked ({activeUnlocked.receipt.latencyMs} ms)</span>
                    </span>
                    <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] text-emerald-200">
                      In My Library
                    </span>
                  </div>

                  <a
                    href={activeUnlocked.objectUrl}
                    download={activeUnlocked.receipt.originalFileName}
                    className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-emerald-400 active:scale-[0.98]"
                  >
                    <DownloadSimple size={16} weight="bold" />
                    <span>Download Original File</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => void handleCopyShareLink()}
                    className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-border-strong bg-canvas px-4 py-2 text-xs font-medium text-text-primary transition-colors hover:bg-elevated"
                  >
                    {shareCopied ? <Check size={14} className="text-emerald-400" /> : <ShareNetwork size={14} />}
                    <span>{shareCopied ? "Share Link Copied" : "Copy Share Link"}</span>
                  </button>
                </div>
              ) : (
                <div className="mt-6 space-y-3">
                  {/* Already in My Library shortcut */}
                  {savedInLibrary ? (
                    <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300">
                          <Books size={15} />
                          <span>Already in My Library</span>
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleRestoreFromLibrary()}
                        className="mt-2.5 inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-emerald-400 disabled:opacity-60"
                      >
                        <LockKeyOpen size={16} weight="bold" />
                        <span>
                          {busyAction === "restoring"
                            ? "Opening from Library..."
                            : "Open Unlocked File"}
                        </span>
                      </button>
                    </div>
                  ) : null}

                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handlePayAndDecrypt("buyer-node")}
                    className={`inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 py-3 text-sm font-semibold transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 ${
                      savedInLibrary
                        ? "border border-border-strong bg-canvas text-text-primary hover:bg-elevated"
                        : "bg-emerald-500 text-zinc-950 hover:bg-emerald-400"
                    }`}
                  >
                    <Lightning size={17} weight="fill" />
                    <span>
                      {busyAction === "invoice"
                        ? "Preparing Checkout..."
                        : busyAction === "pay-buyer"
                          ? "Settling Instant Payment..."
                          : busyAction === "decrypting"
                            ? "Unlocking File..."
                            : savedInLibrary
                              ? `Buy Again (Fresh Receipt): ${formatUsd(activePriceUsd)}`
                              : buyButtonLabel}
                    </span>
                  </button>

                  <p className="text-center text-[11px] text-text-muted">
                    No account or credit card required. Instant file delivery saved to My Library.
                  </p>
                </div>
              )}
            </div>

            {/* Transparent Creator & Collaborator Earnings Split */}
            <div className="rounded-xl border border-border-subtle bg-surface p-6">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <GitBranch size={17} className="text-emerald-400" />
                  <h2 className="text-sm font-semibold text-text-primary">
                    Where Your Payment Goes
                  </h2>
                </div>
                <span className="font-mono text-xs text-text-secondary tabular-nums">
                  {drop.splits.length} {drop.splits.length === 1 ? "creator" : "recipients"}
                </span>
              </div>

              <div className="mt-4 flex h-2.5 w-full overflow-hidden rounded-full bg-canvas">
                {drop.splits.map((split, idx) => (
                  <div
                    key={split.id}
                    style={{ width: `${split.percentage}%` }}
                    className={`${SPLIT_BAR_TONES[idx % SPLIT_BAR_TONES.length]} ${
                      idx > 0 ? "border-l border-canvas" : ""
                    }`}
                  />
                ))}
              </div>

              <div className="mt-4 space-y-2.5">
                {drop.splits.map((split, idx) => {
                  const shareCkb = Math.round(((activePriceCkb * split.percentage) / 100) * 1000) / 1000;
                  const shareUsd = Math.round(((activePriceUsd * split.percentage) / 100) * 10000) / 10000;
                  return (
                    <div
                      key={split.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border-subtle bg-canvas px-3.5 py-2.5"
                    >
                      <div className="min-w-0 flex items-center gap-2.5">
                        <span
                          aria-hidden="true"
                          className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                            SPLIT_BAR_TONES[idx % SPLIT_BAR_TONES.length]
                          }`}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-text-primary">
                            {split.name}
                          </p>
                          <p className="font-mono text-[11px] text-text-muted">
                            {split.role} · {NODE_ROLE_LABELS[split.nodeRole]}
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0 text-right font-mono tabular-nums">
                        <p className="text-xs font-semibold text-text-primary">
                          {split.percentage}%
                        </p>
                        {!isFreeChapter ? (
                          <p className="text-[11px] text-text-secondary">
                            {formatUsd(shareUsd)} / {formatCkb(shareCkb)}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
