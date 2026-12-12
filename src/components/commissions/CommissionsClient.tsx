"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  CheckCircle,
  Copy,
  DownloadSimple,
  FileImage,
  FileLock,
  FileText,
  Handshake,
  HourglassHigh,
  Key,
  LockKeyOpen,
  LockSimple,
  Plus,
  Prohibit,
  QrCode,
  ShieldCheck,
  UploadSimple,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import type { CommissionOrder, CommissionStatus, DropCategory } from "@/lib/types";
import {
  decryptKeydropEnvelopeClient,
  type ClientDecryptResult,
} from "@/lib/webcrypto";
import {
  CATEGORY_LABELS,
  cleanProse,
  cleanTitle,
  formatBytes,
  formatCkb,
  formatUsd,
  truncateHex,
} from "@/components/format";
import { MarkdownReader } from "@/components/shared/MarkdownReader";
import { RpcTraceAccordion } from "@/components/shared/RpcTraceAccordion";

interface DecryptedDeliverable {
  decryptResult: ClientDecryptResult;
  objectUrl: string;
  textContent?: string;
  mimeType: string;
  fileName: string;
}

const STATUS_META: Record<
  CommissionStatus,
  { label: string; protocol: string; tone: string }
> = {
  open: {
    label: "Open Request",
    protocol: "Ready for Hold Invoice",
    tone: "border-border-strong bg-elevated text-text-secondary",
  },
  htlc_locked: {
    label: "Funds Protected in Escrow",
    protocol: "HTLC Locked",
    tone: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  },
  delivered_settled: {
    label: "Delivered & Paid",
    protocol: "settle_invoice",
    tone: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  },
  cancelled: {
    label: "Cancelled & Refunded",
    protocol: "cancel_invoice",
    tone: "border-rose-500/40 bg-rose-500/10 text-rose-300",
  },
};

function CopyMini({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        } catch {
          // Ignore clipboard block
        }
      }}
      className="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-elevated px-2 py-1 font-mono text-[11px] text-text-secondary hover:text-text-primary"
    >
      {copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
      <span>{copied ? "Copied" : "Copy"}</span>
    </button>
  );
}

export function CommissionsClient({
  initialCommissions,
}: {
  initialCommissions: CommissionOrder[];
}) {
  const [commissions, setCommissions] = useState<CommissionOrder[]>(initialCommissions);
  const [busyById, setBusyById] = useState<Record<string, string | null>>({});
  const [errorById, setErrorById] = useState<Record<string, string | null>>({});
  const [customFileById, setCustomFileById] = useState<Record<string, File | null>>({});
  const [deliveryNoteById, setDeliveryNoteById] = useState<Record<string, string>>({});
  const [decryptedById, setDecryptedById] = useState<Record<string, DecryptedDeliverable>>({});

  // Create Commission Drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newBrief, setNewBrief] = useState("");
  const [newDeliverableSpec, setNewDeliverableSpec] = useState(
    "Encrypted master deliverable (.keydrop.enc)"
  );
  const [newCategory, setNewCategory] = useState<DropCategory>("design");
  const [newBuyerName, setNewBuyerName] = useState("Koji Takahashi");
  const [newCreatorName, setNewCreatorName] = useState("Raka Pradana");
  const [newPriceUsd, setNewPriceUsd] = useState("2.50");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const objectUrlsRef = useRef<string[]>([]);
  useEffect(() => {
    return () => {
      for (const url of objectUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
    };
  }, []);

  const replaceCommission = (updated: CommissionOrder) => {
    setCommissions((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
  };

  const decryptCommissionDeliverable = async (commission: CommissionOrder) => {
    if (!commission.paymentPreimage || !commission.deliverable) return;
    const res = await fetch(commission.deliverable.ciphertextUrl, {
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`Unable to fetch commission ciphertext (${res.status})`);
    }
    const buf = await res.arrayBuffer();
    const decryptResult = await decryptKeydropEnvelopeClient(
      buf,
      commission.paymentPreimage
    );
    const copy = new Uint8Array(decryptResult.plaintext.byteLength);
    copy.set(decryptResult.plaintext);
    const blob = new Blob([copy.buffer], {
      type: commission.deliverable.mimeType || "application/octet-stream",
    });
    const objectUrl = URL.createObjectURL(blob);
    objectUrlsRef.current.push(objectUrl);

    let textContent: string | undefined;
    if (
      commission.deliverable.mimeType.startsWith("text/") ||
      commission.deliverable.originalFileName.endsWith(".md")
    ) {
      textContent = new TextDecoder("utf-8").decode(decryptResult.plaintext);
    }

    setDecryptedById((prev) => ({
      ...prev,
      [commission.id]: {
        decryptResult,
        objectUrl,
        textContent,
        mimeType: commission.deliverable!.mimeType,
        fileName: commission.deliverable!.originalFileName,
      },
    }));
  };

  const handleLock = async (id: string) => {
    setErrorById((prev) => ({ ...prev, [id]: null }));
    setBusyById((prev) => ({ ...prev, [id]: "locking" }));
    try {
      const res = await fetch(`/api/commissions/${id}/lock`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to lock Hold Invoice");
      }
      replaceCommission(data.commission as CommissionOrder);
    } catch (err) {
      setErrorById((prev) => ({
        ...prev,
        [id]: err instanceof Error ? err.message : "Failed to lock Hold Invoice",
      }));
    } finally {
      setBusyById((prev) => ({ ...prev, [id]: null }));
    }
  };

  const handleDeliverAndSettle = async (id: string) => {
    setErrorById((prev) => ({ ...prev, [id]: null }));
    setBusyById((prev) => ({ ...prev, [id]: "delivering" }));
    try {
      const customFile = customFileById[id];
      const deliveryNote = deliveryNoteById[id]?.trim();

      let res: Response;
      if (customFile) {
        const formData = new FormData();
        formData.set("file", customFile);
        if (deliveryNote) formData.set("deliveryNote", deliveryNote);
        res = await fetch(`/api/commissions/${id}/deliver`, {
          method: "POST",
          body: formData,
        });
      } else {
        res = await fetch(`/api/commissions/${id}/deliver`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ deliveryNote: deliveryNote || undefined }),
        });
      }

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to deliver and settle Hold Invoice");
      }

      const settledCommission = data.commission as CommissionOrder;
      replaceCommission(settledCommission);

      // Immediately verify & decrypt delivered file via browser WebCrypto
      setBusyById((prev) => ({ ...prev, [id]: "decrypting" }));
      await decryptCommissionDeliverable(settledCommission);
    } catch (err) {
      setErrorById((prev) => ({
        ...prev,
        [id]: err instanceof Error ? err.message : "Delivery or decryption failed",
      }));
    } finally {
      setBusyById((prev) => ({ ...prev, [id]: null }));
    }
  };

  const handleManualDecrypt = async (commission: CommissionOrder) => {
    setErrorById((prev) => ({ ...prev, [commission.id]: null }));
    setBusyById((prev) => ({ ...prev, [commission.id]: "decrypting" }));
    try {
      await decryptCommissionDeliverable(commission);
    } catch (err) {
      setErrorById((prev) => ({
        ...prev,
        [commission.id]:
          err instanceof Error ? err.message : "Browser decryption failed",
      }));
    } finally {
      setBusyById((prev) => ({ ...prev, [commission.id]: null }));
    }
  };

  const handleCancel = async (id: string) => {
    setErrorById((prev) => ({ ...prev, [id]: null }));
    setBusyById((prev) => ({ ...prev, [id]: "cancelling" }));
    try {
      const res = await fetch(`/api/commissions/${id}/cancel`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to cancel Hold Invoice");
      }
      replaceCommission(data.commission as CommissionOrder);
    } catch (err) {
      setErrorById((prev) => ({
        ...prev,
        [id]: err instanceof Error ? err.message : "Cancellation failed",
      }));
    } finally {
      setBusyById((prev) => ({ ...prev, [id]: null }));
    }
  };

  const handleCreateCommission = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    const usdVal = Number(newPriceUsd);
    if (!Number.isFinite(usdVal) || usdVal <= 0) {
      setCreateError("Enter a positive commission budget in USD.");
      return;
    }
    const priceCkb = Math.round((usdVal / 0.01) * 100) / 100;

    setCreating(true);
    try {
      const res = await fetch("/api/commissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle.trim(),
          brief: newBrief.trim(),
          deliverableSpec: newDeliverableSpec.trim(),
          category: newCategory,
          buyerName: newBuyerName.trim() || "Buyer",
          buyerHandle: `@${(newBuyerName.trim() || "buyer").toLowerCase().replace(/[^a-z0-9]/g, "")}`,
          creatorName: newCreatorName.trim() || "Creator",
          creatorHandle: `@${(newCreatorName.trim() || "creator").toLowerCase().replace(/[^a-z0-9]/g, "")}`,
          priceCkb,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not post commission brief");
      }
      setCommissions((prev) => [data.commission as CommissionOrder, ...prev]);
      setDrawerOpen(false);
      setNewTitle("");
      setNewBrief("");
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Failed to create commission");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-10 sm:px-6 lg:px-8">
      {/* Stacked Page Header + Action */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-semibold tracking-tight text-text-primary sm:text-4xl">
            Protected Custom Commissions
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-text-secondary">
            Lock funds safely until delivery. The creator gets paid the instant they deliver your file, or cancel before delivery for a full zero-fee refund.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-all hover:bg-emerald-400 active:scale-[0.98]"
        >
          <Plus size={16} weight="bold" />
          <span>Post Commission</span>
        </button>
      </div>

      {/* Consumer Escrow Steps (with subtle protocol badges) */}
      <div className="mt-8 grid grid-cols-1 gap-4 rounded-xl border border-border-subtle bg-surface p-5 md:grid-cols-3">
        <div>
          <p className="text-xs font-semibold text-emerald-400">
            Step 1: Lock Funds Safely
          </p>
          <p className="mt-1 text-xs leading-relaxed text-text-secondary">
            Buyer reserves the commission budget in non-custodial escrow. Funds stay protected until the finished work arrives.
          </p>
          <p className="mt-2 font-mono text-[10px] text-text-muted">
            Rail: Fiber Hold Invoice
          </p>
        </div>
        <div>
          <p className="text-xs font-semibold text-emerald-400">
            Step 2A: Creator Delivers &amp; Gets Paid
          </p>
          <p className="mt-1 text-xs leading-relaxed text-text-secondary">
            Uploading the final deliverable releases payment to the creator and unlocks the file in the buyer&apos;s browser atomically.
          </p>
          <p className="mt-2 font-mono text-[10px] text-text-muted">
            Rail: settle_invoice(H, P)
          </p>
        </div>
        <div>
          <p className="text-xs font-semibold text-emerald-400">
            Step 2B: Cancel for Full Refund
          </p>
          <p className="mt-1 text-xs leading-relaxed text-text-secondary">
            Need to call off the commission before delivery? Cancel cleanly to return 100% of locked funds with zero fee.
          </p>
          <p className="mt-2 font-mono text-[10px] text-text-muted">
            Rail: cancel_invoice(H)
          </p>
        </div>
      </div>

      {/* Commissions List */}
      <div className="mt-8 space-y-6">
        {commissions.map((comm) => {
          const busy = busyById[comm.id];
          const error = errorById[comm.id];
          const decrypted = decryptedById[comm.id];
          const statusMeta = STATUS_META[comm.status];

          const stepLockedDone =
            comm.status === "htlc_locked" || comm.status === "delivered_settled";
          const stepFinalDone =
            comm.status === "delivered_settled" || comm.status === "cancelled";

          return (
            <section
              key={comm.id}
              className="rounded-xl border border-border-subtle bg-surface p-6"
            >
              {/* Header row */}
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="max-w-3xl">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-xs font-medium ${statusMeta.tone}`}
                    >
                      {comm.status === "open" ? (
                        <Handshake size={13} />
                      ) : comm.status === "htlc_locked" ? (
                        <HourglassHigh size={13} />
                      ) : comm.status === "delivered_settled" ? (
                        <CheckCircle size={13} weight="fill" />
                      ) : (
                        <Prohibit size={13} />
                      )}
                      <span>{statusMeta.label}</span>
                    </span>

                    <span className="rounded-full border border-border-subtle bg-canvas px-2 py-0.5 font-mono text-[11px] text-text-muted">
                      {statusMeta.protocol}
                    </span>

                    <span className="font-mono text-xs text-text-muted">
                      {CATEGORY_LABELS[comm.category]}
                    </span>
                    {comm.mode ? (
                      <span className="font-mono text-xs text-text-secondary">
                        ({comm.mode === "live-fnn" ? "live-fnn" : "sandbox"})
                      </span>
                    ) : null}
                  </div>

                  <h2 className="mt-3 text-xl font-semibold tracking-tight text-text-primary">
                    {cleanTitle(comm.title)}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-text-secondary">
                    {cleanProse(comm.brief)}
                  </p>
                </div>

                <div className="shrink-0 rounded-lg border border-border-subtle bg-canvas px-4 py-3 text-right font-mono tabular-nums">
                  <p className="text-xl font-semibold text-text-primary">
                    {formatUsd(comm.priceUsd)}
                  </p>
                  <p className="mt-0.5 text-xs text-emerald-400">
                    {formatCkb(comm.priceCkb)}
                  </p>
                </div>
              </div>

              {/* Counterparty & Deliverable Spec */}
              <div className="mt-5 grid grid-cols-1 gap-3 border-y border-border-subtle py-4 text-xs sm:grid-cols-3">
                <div>
                  <p className="font-mono text-[11px] text-text-muted">Buyer</p>
                  <p className="mt-0.5 font-medium text-text-primary">
                    {comm.buyerName}{" "}
                    <span className="font-mono text-text-secondary">{comm.buyerHandle}</span>
                  </p>
                </div>
                <div>
                  <p className="font-mono text-[11px] text-text-muted">Creator</p>
                  <p className="mt-0.5 font-medium text-text-primary">
                    {comm.creatorName}{" "}
                    <span className="font-mono text-text-secondary">{comm.creatorHandle}</span>
                  </p>
                </div>
                <div>
                  <p className="font-mono text-[11px] text-text-muted">Deliverable Specification</p>
                  <p className="mt-0.5 text-text-secondary">{cleanProse(comm.deliverableSpec)}</p>
                </div>
              </div>

              {/* Lifecycle State Track */}
              <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3.5 py-2.5">
                  <p className="font-mono text-xs font-medium text-emerald-300">
                    1. Brief Posted
                  </p>
                  <p className="mt-0.5 text-[11px] text-text-secondary">
                    Terms defined, awaiting buyer Hold HTLC
                  </p>
                </div>

                <div
                  className={`rounded-lg border px-3.5 py-2.5 ${
                    stepLockedDone
                      ? "border-amber-500/35 bg-amber-500/10"
                      : "border-border-subtle bg-canvas"
                  }`}
                >
                  <p
                    className={`font-mono text-xs font-medium ${
                      stepLockedDone ? "text-amber-300" : "text-text-muted"
                    }`}
                  >
                    2. HTLC Locked
                  </p>
                  <p className="mt-0.5 text-[11px] text-text-secondary">
                    {stepLockedDone
                      ? "Funds frozen in-flight (payment_hash only)"
                      : "Pending buyer lock_invoice"}
                  </p>
                </div>

                <div
                  className={`rounded-lg border px-3.5 py-2.5 ${
                    comm.status === "delivered_settled"
                      ? "border-emerald-500/40 bg-emerald-500/10"
                      : comm.status === "cancelled"
                        ? "border-rose-500/40 bg-rose-500/10"
                        : "border-border-subtle bg-canvas"
                  }`}
                >
                  <p
                    className={`font-mono text-xs font-medium ${
                      comm.status === "delivered_settled"
                        ? "text-emerald-300"
                        : comm.status === "cancelled"
                          ? "text-rose-300"
                          : "text-text-muted"
                    }`}
                  >
                    3.{" "}
                    {comm.status === "cancelled"
                      ? "Cancelled & Refunded"
                      : "Delivered & Settled"}
                  </p>
                  <p className="mt-0.5 text-[11px] text-text-secondary">
                    {stepFinalDone
                      ? comm.status === "cancelled"
                        ? "Zero-gas cancel_invoice returned buyer balance"
                        : "Preimage revealed, file decrypted locally"
                      : "Awaiting creator settle_invoice or cancel"}
                  </p>
                </div>
              </div>

              {/* Error Banner */}
              {error ? (
                <div className="mt-4 flex items-start gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
                  <WarningCircle size={16} className="mt-0.5 shrink-0 text-rose-400" />
                  <span>{error}</span>
                </div>
              ) : null}

              {/* STEP 1 ACTION: Open -> Lock Hold Invoice */}
              {comm.status === "open" ? (
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() => void handleLock(comm.id)}
                    className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-all hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-60"
                  >
                    <LockSimple size={16} weight="bold" />
                    <span>
                      {busy === "locking"
                        ? "Protecting Funds in Escrow..."
                        : "Lock Funds in Escrow"}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() => void handleCancel(comm.id)}
                    className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-border-strong bg-canvas px-4 py-2.5 text-sm font-medium text-text-secondary transition-colors hover:text-text-primary disabled:opacity-60"
                  >
                    <span>Cancel Brief</span>
                  </button>
                </div>
              ) : null}

              {/* STEP 2 PANEL: HTLC Locked -> Display Hold Invoice + Deliver OR Cancel */}
              {comm.status === "htlc_locked" ? (
                <div className="mt-5 space-y-5">
                  {/* Locked Hold Invoice Cryptographic State */}
                  <div className="grid grid-cols-1 gap-4 rounded-xl border border-amber-500/30 bg-canvas p-4 lg:grid-cols-12">
                    {comm.holdInvoiceQrDataUrl ? (
                      <div className="flex items-center justify-center lg:col-span-3">
                        <div className="rounded-lg bg-white p-2">
                          <img
                            src={comm.holdInvoiceQrDataUrl}
                            alt="Hold Invoice QR code"
                            className="h-28 w-28"
                          />
                        </div>
                      </div>
                    ) : null}

                    <div className="space-y-3 lg:col-span-9">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-amber-300">
                          <QrCode size={15} />
                          <span>Hold Invoice Locked (payment_hash ONLY, no preimage revealed)</span>
                        </span>
                        {comm.latencyMs ? (
                          <span className="font-mono text-xs text-text-secondary tabular-nums">
                            Locked in {comm.latencyMs} ms
                          </span>
                        ) : null}
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <div className="rounded-lg border border-border-subtle bg-surface p-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] text-text-muted">
                              Committed paymentHash
                            </span>
                            {comm.paymentHash ? <CopyMini value={comm.paymentHash} /> : null}
                          </div>
                          <p className="mt-1 break-all font-mono text-xs text-amber-200 tabular-nums">
                            {truncateHex(comm.paymentHash || "", 14, 12)}
                          </p>
                        </div>

                        <div className="rounded-lg border border-border-subtle bg-surface p-3">
                          <span className="font-mono text-[11px] text-text-muted">
                            Preimage Escrow Status
                          </span>
                          <p className="mt-1 font-mono text-xs text-text-primary">
                            Withheld by creator (funds cannot be claimed without P)
                          </p>
                        </div>
                      </div>

                      {comm.holdInvoice ? (
                        <div className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface px-3 py-2">
                          <span className="truncate font-mono text-[11px] text-text-secondary">
                            {comm.holdInvoice}
                          </span>
                          <CopyMini value={comm.holdInvoice} />
                        </div>
                      ) : null}
                    </div>
                  </div>

                  {/* Step 2A (Creator Delivery) vs Step 2B (Cancel & Refund) */}
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    <div className="rounded-xl border border-border-subtle bg-canvas p-4 lg:col-span-8">
                      <p className="text-sm font-semibold text-text-primary">
                        Creator Action: Upload Final File &amp; Get Paid Instantly
                      </p>
                      <p className="mt-1 text-xs text-text-secondary">
                        Attach your custom deliverable below or click Deliver Sample File to release payment and unlock the file for the buyer.
                      </p>

                      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="flex flex-col gap-1.5">
                          <span className="text-xs font-medium text-text-primary">
                            Optional Custom File
                          </span>
                          <label
                            htmlFor={`comm-file-${comm.id}`}
                            className="flex cursor-pointer items-center gap-2 rounded-lg border border-border-strong bg-surface px-3 py-2 text-xs text-text-secondary hover:text-text-primary"
                          >
                            <UploadSimple size={15} className="shrink-0 text-emerald-400" />
                            <span className="truncate">
                              {customFileById[comm.id]?.name || "Use default studio deliverable"}
                            </span>
                            <input
                              id={`comm-file-${comm.id}`}
                              type="file"
                              className="sr-only"
                              onChange={(e) =>
                                setCustomFileById((prev) => ({
                                  ...prev,
                                  [comm.id]: e.target.files?.[0] ?? null,
                                }))
                              }
                            />
                          </label>
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label
                            htmlFor={`comm-note-${comm.id}`}
                            className="text-xs font-medium text-text-primary"
                          >
                            Optional Delivery Note
                          </label>
                          <input
                            id={`comm-note-${comm.id}`}
                            type="text"
                            value={deliveryNoteById[comm.id] ?? ""}
                            onChange={(e) =>
                              setDeliveryNoteById((prev) => ({
                                ...prev,
                                [comm.id]: e.target.value,
                              }))
                            }
                            placeholder="Final graded master verified"
                            className="rounded-lg border border-border-strong bg-surface px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:border-emerald-500 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="mt-4">
                        <button
                          type="button"
                          disabled={Boolean(busy)}
                          onClick={() => void handleDeliverAndSettle(comm.id)}
                          className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-all hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-60"
                        >
                          <ShieldCheck size={17} weight="bold" />
                          <span>
                            {busy === "delivering"
                              ? "Delivering & Releasing Payout..."
                              : busy === "decrypting"
                                ? "Unlocking Deliverable..."
                                : customFileById[comm.id]
                                  ? "Deliver File & Get Paid"
                                  : "Deliver Sample File & Get Paid"}
                          </span>
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col justify-between rounded-xl border border-rose-500/25 bg-canvas p-4 lg:col-span-4">
                      <div>
                        <p className="text-sm font-semibold text-text-primary">
                          Refund Safety Path
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-text-secondary">
                          If terms change or the creator declines, cancel_invoice(H) releases locked HTLC capacity back to the buyer instantaneously with zero on-chain fee.
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={Boolean(busy)}
                        onClick={() => void handleCancel(comm.id)}
                        className="mt-4 inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-500/20 active:scale-[0.98] disabled:opacity-60"
                      >
                        <Prohibit size={15} />
                        <span>
                          {busy === "cancelling"
                            ? "Processing Zero-Fee Refund..."
                            : "Cancel & Refund Fully"}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}

              {/* STEP 3A: Delivered & Settled -> Cryptographic Proof + Decrypted File Viewer */}
              {comm.status === "delivered_settled" ? (
                <div className="mt-5 space-y-4 rounded-xl border border-emerald-500/35 bg-canvas p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <LockKeyOpen size={20} weight="fill" className="text-emerald-400" />
                      <div>
                        <p className="text-sm font-semibold text-text-primary">
                          Hold Invoice Settled &amp; Preimage Revealed
                        </p>
                        <p className="font-mono text-xs text-emerald-300">
                          settle_invoice(H, P) released {formatCkb(comm.priceCkb)} and unlocked the deliverable atomically
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!decrypted && comm.deliverable ? (
                        <button
                          type="button"
                          disabled={Boolean(busy)}
                          onClick={() => void handleManualDecrypt(comm)}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-60"
                        >
                          <Key size={14} weight="bold" />
                          <span>
                            {busy === "decrypting"
                              ? "Decrypting..."
                              : "Decrypt Deliverable in Browser"}
                          </span>
                        </button>
                      ) : null}
                      {decrypted ? (
                        <a
                          href={decrypted.objectUrl}
                          download={decrypted.fileName}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
                        >
                          <DownloadSimple size={14} weight="bold" />
                          <span>Download Decrypted Deliverable</span>
                        </a>
                      ) : null}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border border-border-subtle bg-surface p-3 font-mono text-xs">
                      <p className="text-[11px] text-text-muted">Revealed Preimage (AES-256 Key P)</p>
                      <p className="mt-1 break-all text-emerald-300 tabular-nums">
                        {truncateHex(comm.paymentPreimage || "", 14, 12)}
                      </p>
                    </div>
                    <div className="rounded-lg border border-border-subtle bg-surface p-3 font-mono text-xs">
                      <p className="text-[11px] text-text-muted">Delivered Encrypted Artifact</p>
                      <p className="mt-1 truncate text-text-primary">
                        {comm.deliverable?.originalFileName} ({formatBytes(comm.deliverable?.ciphertextSize || 0)})
                      </p>
                    </div>
                  </div>

                  {decrypted ? (
                    <div className="rounded-xl border border-border-subtle bg-surface p-4">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-2.5 font-mono text-xs">
                        <span className="inline-flex items-center gap-1.5 text-emerald-300">
                          <CheckCircle size={14} weight="fill" />
                          <span>
                            WebCrypto Verified ({decrypted.decryptResult.decryptTimeMs} ms /{" "}
                            {formatBytes(decrypted.decryptResult.plaintext.byteLength)})
                          </span>
                        </span>
                        <span className="text-text-secondary">{decrypted.fileName}</span>
                      </div>

                      {decrypted.mimeType.startsWith("image/") ? (
                        <div className="space-y-2">
                          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-text-muted">
                            <FileImage size={14} />
                            <span>Decrypted Artwork Master</span>
                          </span>
                          <img
                            src={decrypted.objectUrl}
                            alt={decrypted.fileName}
                            className="max-h-[420px] w-full rounded-lg border border-border-subtle bg-canvas object-contain"
                          />
                        </div>
                      ) : decrypted.textContent !== undefined ? (
                        <div className="max-h-[420px] overflow-y-auto pr-2">
                          <div className="mb-2 inline-flex items-center gap-1.5 font-mono text-[11px] text-text-muted">
                            <FileText size={14} />
                            <span>Decrypted Deliverable Report</span>
                          </div>
                          <MarkdownReader content={decrypted.textContent} />
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-3">
                          <span className="inline-flex items-center gap-2 text-xs text-text-primary">
                            <FileLock size={16} className="text-emerald-400" />
                            <span>{decrypted.fileName}</span>
                          </span>
                          <a
                            href={decrypted.objectUrl}
                            download={decrypted.fileName}
                            className="font-mono text-xs text-emerald-400 underline"
                          >
                            Save file
                          </a>
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* STEP 3B: Cancelled & Refunded Confirmation */}
              {comm.status === "cancelled" ? (
                <div className="mt-5 rounded-xl border border-rose-500/30 bg-rose-500/5 p-4">
                  <p className="text-sm font-semibold text-rose-200">
                    Hold Invoice Cancelled: Funds Returned to Buyer Channel
                  </p>
                  <p className="mt-1 text-xs text-text-secondary">
                    Fiber cancel_invoice released the inflight HTLC commitment with zero on-chain settlement fee.
                  </p>
                </div>
              ) : null}

              {/* Per-Commission Live fnn JSON-RPC Trace */}
              {comm.rpcTrace.length > 0 ? (
                <div className="mt-5">
                  <RpcTraceAccordion
                    entries={comm.rpcTrace}
                    title="Commission Hold-Invoice RPC Trace"
                  />
                </div>
              ) : null}
            </section>
          );
        })}
      </div>

      {/* Slide-over Modal Drawer: Post New Commission */}
      {drawerOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-commission-heading"
          className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-xs"
        >
          <div className="flex h-full w-full max-w-lg flex-col border-l border-border-strong bg-surface">
            <div className="flex items-center justify-between border-b border-border-subtle px-6 py-4">
              <h2 id="new-commission-heading" className="text-lg font-semibold text-text-primary">
                Post Custom Commission
              </h2>
              <button
                type="button"
                aria-label="Close commission form"
                onClick={() => setDrawerOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle text-text-secondary hover:text-text-primary"
              >
                <X size={16} />
              </button>
            </div>

            <form
              onSubmit={handleCreateCommission}
              className="flex flex-1 flex-col justify-between overflow-y-auto p-6"
            >
              <div className="space-y-4">
                <div className="flex flex-col gap-2">
                  <label htmlFor="comm-title" className="text-xs font-medium text-text-primary">
                    Commission Title
                  </label>
                  <input
                    id="comm-title"
                    type="text"
                    required
                    minLength={3}
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Bespoke Vinyl Sleeve Illustration"
                    className="rounded-lg border border-border-strong bg-canvas px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <label htmlFor="comm-brief" className="text-xs font-medium text-text-primary">
                    Creative Brief
                  </label>
                  <textarea
                    id="comm-brief"
                    required
                    minLength={5}
                    rows={4}
                    value={newBrief}
                    onChange={(e) => setNewBrief(e.target.value)}
                    placeholder="Describe scope, style requirements, and acceptance criteria."
                    className="rounded-lg border border-border-strong bg-canvas px-3.5 py-2.5 text-sm leading-relaxed text-text-primary placeholder:text-text-muted focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <label htmlFor="comm-spec" className="text-xs font-medium text-text-primary">
                    Deliverable Specification
                  </label>
                  <input
                    id="comm-spec"
                    type="text"
                    required
                    value={newDeliverableSpec}
                    onChange={(e) => setNewDeliverableSpec(e.target.value)}
                    className="rounded-lg border border-border-strong bg-canvas px-3.5 py-2.5 text-sm text-text-primary focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-2">
                    <label htmlFor="comm-category" className="text-xs font-medium text-text-primary">
                      Category
                    </label>
                    <select
                      id="comm-category"
                      value={newCategory}
                      onChange={(e) => setNewCategory(e.target.value as DropCategory)}
                      className="rounded-lg border border-border-strong bg-canvas px-3 py-2.5 text-sm text-text-primary focus:border-emerald-500 focus:outline-none"
                    >
                      <option value="design">Visual Art / Design</option>
                      <option value="photography">Photography</option>
                      <option value="audio">Audio / Stem</option>
                      <option value="research">Research Brief</option>
                      <option value="code">Code / Tooling</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-2">
                    <label htmlFor="comm-budget" className="text-xs font-medium text-text-primary">
                      Escrow Budget (USD)
                    </label>
                    <input
                      id="comm-budget"
                      type="number"
                      step="0.10"
                      min="0.10"
                      required
                      value={newPriceUsd}
                      onChange={(e) => setNewPriceUsd(e.target.value)}
                      className="rounded-lg border border-border-strong bg-canvas px-3.5 py-2.5 font-mono text-sm text-text-primary tabular-nums focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-2">
                    <label htmlFor="comm-buyer" className="text-xs font-medium text-text-primary">
                      Buyer Name
                    </label>
                    <input
                      id="comm-buyer"
                      type="text"
                      required
                      value={newBuyerName}
                      onChange={(e) => setNewBuyerName(e.target.value)}
                      className="rounded-lg border border-border-strong bg-canvas px-3.5 py-2.5 text-sm text-text-primary focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <label htmlFor="comm-creator" className="text-xs font-medium text-text-primary">
                      Creator Name
                    </label>
                    <input
                      id="comm-creator"
                      type="text"
                      required
                      value={newCreatorName}
                      onChange={(e) => setNewCreatorName(e.target.value)}
                      className="rounded-lg border border-border-strong bg-canvas px-3.5 py-2.5 text-sm text-text-primary focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>

                {createError ? (
                  <div className="flex items-start gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
                    <WarningCircle size={15} className="mt-0.5 shrink-0 text-rose-400" />
                    <span>{createError}</span>
                  </div>
                ) : null}
              </div>

              <div className="mt-6 flex items-center justify-end gap-3 border-t border-border-subtle pt-4">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="rounded-lg border border-border-strong bg-canvas px-4 py-2.5 text-sm font-medium text-text-secondary hover:text-text-primary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-60"
                >
                  <span>{creating ? "Posting..." : "Create Commission Brief"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
