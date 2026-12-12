"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  CheckCircle,
  Copy,
  DownloadSimple,
  FileLock,
  FileText,
  GitBranch,
  LockSimple,
  Plus,
  Trash,
  UploadSimple,
  WarningCircle,
} from "@phosphor-icons/react";
import {
  ckbToShannons,
  USD_PER_CKB,
  type Drop,
  type DropCategory,
  type SplitRole,
} from "@/lib/types";
import {
  cleanTitle,
  COVER_PRESETS,
  formatBytes,
  formatCkb,
  formatUsd,
  truncateHex,
} from "@/components/format";

interface DraftSplit {
  id: string;
  role: SplitRole;
  name: string;
  handle: string;
  percentage: number;
}

const PRICE_PRESETS = [
  { usd: 0.05, label: "$0.05", note: "Micro-chapter" },
  { usd: 0.25, label: "$0.25", note: "Research note" },
  { usd: 0.45, label: "$0.45", note: "Photo / stem" },
  { usd: 1.5, label: "$1.50", note: "Full kit" },
] as const;

const CATEGORY_OPTIONS: Array<{ value: DropCategory; label: string }> = [
  { value: "photography", label: "Visual Art / Photography" },
  { value: "design", label: "Visual Art / Design Kit" },
  { value: "audio", label: "Audio Stem / Sample" },
  { value: "research", label: "Research Dossier" },
  { value: "code", label: "Community / Code Asset" },
  { value: "other", label: "Community / Other" },
];

const BAR_TONES = [
  "bg-emerald-500",
  "bg-emerald-300/70",
  "bg-zinc-400",
  "bg-zinc-500",
  "bg-zinc-600",
];

function computeUnitEconomics(priceUsd: number) {
  const stripeFee = 0.3 + priceUsd * 0.029;
  const stripeNet = priceUsd - stripeFee;
  const fiberFee = priceUsd * 0.001; // 0.1% proportional routing fee
  const fiberNet = Math.max(0, priceUsd - fiberFee);
  return {
    stripeFee,
    stripeNet,
    stripeViable: stripeNet > 0,
    fiberFee,
    fiberNet,
    savingsVsStripe: Math.max(0, fiberNet - Math.max(0, stripeNet)),
  };
}

export function CreatorStudioClient() {
  const [payloadMode, setPayloadMode] = useState<"file" | "markdown">("file");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [creatorName, setCreatorName] = useState("Raka Pradana");
  const [creatorHandle, setCreatorHandle] = useState("@rakapradana");
  const [category, setCategory] = useState<DropCategory>("photography");
  const [description, setDescription] = useState("");
  const [coverImage, setCoverImage] = useState<string>(COVER_PRESETS[0].path);
  const [priceUsdInput, setPriceUsdInput] = useState("0.45");

  const [markdownFileName, setMarkdownFileName] = useState("dispatch.md");
  const [markdownContent, setMarkdownContent] = useState(
    "# Independent Dispatch\n\nEncrypted locally as a `.keydrop.enc` AES-256-GCM vault. Only buyers who settle the Fiber Network HTLC receive the 32-byte decryption preimage."
  );

  const [splits, setSplits] = useState<DraftSplit[]>([
    {
      id: "s-1",
      role: "creator",
      name: "Raka Pradana",
      handle: "@rakapradana",
      percentage: 75,
    },
    {
      id: "s-2",
      role: "collaborator",
      name: "Sinta Dewi",
      handle: "@sintacolor",
      percentage: 18,
    },
    {
      id: "s-3",
      role: "affiliate",
      name: "Lensa Nusantara",
      handle: "@lensanusantara",
      percentage: 7,
    },
  ]);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdDrop, setCreatedDrop] = useState<Drop | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const parsedPriceUsd = useMemo(() => {
    const val = Number(priceUsdInput);
    return Number.isFinite(val) && val > 0 ? val : 0;
  }, [priceUsdInput]);

  const priceCkb = useMemo(() => {
    if (parsedPriceUsd <= 0) return 0;
    return Math.round((parsedPriceUsd / USD_PER_CKB) * 100) / 100;
  }, [parsedPriceUsd]);

  const priceShannons = useMemo(() => {
    if (priceCkb <= 0) return "0";
    return ckbToShannons(priceCkb);
  }, [priceCkb]);

  const economics = useMemo(
    () => computeUnitEconomics(parsedPriceUsd),
    [parsedPriceUsd]
  );

  const splitSum = useMemo(
    () => splits.reduce((acc, s) => acc + (Number.isFinite(s.percentage) ? s.percentage : 0), 0),
    [splits]
  );

  const handleUpdateSplit = (id: string, patch: Partial<DraftSplit>) => {
    setSplits((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const handleAddSplit = () => {
    if (splits.length >= 5) return;
    const remaining = Math.max(1, 100 - splitSum);
    setSplits((prev) => [
      ...prev,
      {
        id: `s-${Date.now()}`,
        role: "collaborator",
        name: "Collaborator",
        handle: "@collab",
        percentage: remaining > 0 ? remaining : 10,
      },
    ]);
  };

  const handleRemoveSplit = (id: string) => {
    if (splits.length <= 1) return;
    setSplits((prev) => prev.filter((item) => item.id !== id));
  };

  const handleDropFile = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      setErrorMessage("File exceeds the 15 MB studio upload limit.");
      return;
    }
    setErrorMessage(null);
    setSelectedFile(file);
    if (!title.trim()) {
      const baseName = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
      setTitle(baseName.charAt(0).toUpperCase() + baseName.slice(1));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (title.trim().length < 2) {
      setErrorMessage("Enter a release title of at least 2 characters.");
      return;
    }
    if (priceCkb <= 0 || priceCkb > 100000) {
      setErrorMessage("Enter a valid USD price above $0.01.");
      return;
    }
    if (splitSum !== 100) {
      setErrorMessage(`Revenue splits must total 100% (currently ${splitSum}%).`);
      return;
    }
    if (payloadMode === "file" && !selectedFile) {
      setErrorMessage("Attach a file to encrypt or switch to Write Markdown Drop.");
      return;
    }
    if (payloadMode === "markdown" && markdownContent.trim().length === 0) {
      setErrorMessage("Write content for your encrypted Markdown release.");
      return;
    }

    setSubmitting(true);
    try {
      const normalizedSplits = splits.map((s) => ({
        role: s.role,
        name: s.name.trim() || "Recipient",
        handle: s.handle.trim() || "@recipient",
        percentage: Math.round(s.percentage),
      }));

      let res: Response;
      if (payloadMode === "file" && selectedFile) {
        const formData = new FormData();
        formData.set("title", title.trim());
        formData.set(
          "subtitle",
          subtitle.trim() || "AES-256-GCM pay-to-decrypt release on Keydrop"
        );
        formData.set(
          "description",
          description.trim() ||
            "Encrypted digital release sealed into a verifiable .keydrop.enc container and unlocked atomically via Nervos CKB Fiber HTLC preimage."
        );
        formData.set("category", category);
        formData.set("creatorName", creatorName.trim() || "Independent Creator");
        formData.set("creatorHandle", creatorHandle.trim() || "@creator");
        formData.set("priceCkb", String(priceCkb));
        formData.set("coverImage", coverImage);
        formData.set("splits", JSON.stringify(normalizedSplits));
        formData.set("file", selectedFile);

        res = await fetch("/api/drops", {
          method: "POST",
          body: formData,
        });
      } else {
        res = await fetch("/api/drops", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim(),
            subtitle:
              subtitle.trim() || "Encrypted Markdown release on Keydrop",
            description:
              description.trim() ||
              "Encrypted digital publication unlocked atomically via Nervos CKB Fiber HTLC preimage.",
            category,
            creatorName: creatorName.trim() || "Independent Creator",
            creatorHandle: creatorHandle.trim() || "@creator",
            priceCkb,
            coverImage,
            splits: normalizedSplits,
            content: markdownContent,
            fileName: markdownFileName.trim() || "release.md",
            mimeType: "text/markdown; charset=utf-8",
          }),
        });
      }

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to encrypt and publish drop");
      }

      setCreatedDrop(data.drop as Drop);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to publish encrypted drop"
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyStorefrontLink = async () => {
    if (!createdDrop) return;
    const url = `${window.location.origin}/drop/${createdDrop.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-10 sm:px-6 lg:px-8">
      {/* Stacked Page Header */}
      <div className="max-w-2xl">
        <h1 className="text-3xl font-semibold tracking-tight text-text-primary sm:text-4xl">
          Publish on Keydrop
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-text-secondary">
          Upload a file or write a chapter, price it as low as $0.05, and automatically split every sale with collaborators worldwide.
        </p>
      </div>

      {/* Created Drop Vault Confirmation Banner */}
      {createdDrop && createdDrop.vault ? (
        <div className="mt-8 rounded-xl border border-emerald-500/40 bg-surface p-6 shadow-[0_0_40px_-14px_rgba(16,185,129,0.28)]">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle size={24} weight="fill" className="mt-0.5 shrink-0 text-emerald-400" />
              <div>
                <h2 className="text-lg font-semibold text-text-primary">
                  Published &amp; Ready to Sell: {cleanTitle(createdDrop.title)}
                </h2>
                <p className="mt-1 text-sm text-text-secondary">
                  Your storefront page is live and sealed for instant buyer unlock. Share the link anywhere to start getting paid.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleCopyStorefrontLink()}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-border-strong bg-elevated px-3.5 py-2 text-xs font-medium text-text-primary hover:bg-subtle active:scale-[0.98]"
              >
                {copiedLink ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                <span>{copiedLink ? "Link Copied" : "Copy Storefront Link"}</span>
              </button>

              <Link
                href={`/drop/${createdDrop.id}`}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 active:scale-[0.98]"
              >
                <span>Open Storefront Page</span>
                <ArrowRight size={14} weight="bold" />
              </Link>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 border-t border-border-subtle pt-5 sm:grid-cols-3">
            <div className="rounded-lg border border-border-subtle bg-canvas p-3.5">
              <p className="font-mono text-[11px] text-text-muted">paymentHash = SHA256(P)</p>
              <p className="mt-1 break-all font-mono text-xs text-emerald-300 tabular-nums">
                {truncateHex(createdDrop.vault.paymentHash, 14, 12)}
              </p>
            </div>
            <div className="rounded-lg border border-border-subtle bg-canvas p-3.5">
              <p className="font-mono text-[11px] text-text-muted">Sealed .keydrop.enc Size</p>
              <p className="mt-1 font-mono text-xs text-text-primary tabular-nums">
                {formatBytes(createdDrop.vault.ciphertextSize)} ({createdDrop.vault.mimeType})
              </p>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border-subtle bg-canvas p-3.5">
              <div>
                <p className="font-mono text-[11px] text-text-muted">Public Ciphertext</p>
                <p className="mt-1 font-mono text-xs text-text-primary">/drop/{createdDrop.id}</p>
              </div>
              <a
                href={createdDrop.vault.ciphertextUrl}
                download
                className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-2.5 py-1.5 font-mono text-xs text-text-secondary hover:text-text-primary"
              >
                <DownloadSimple size={14} />
                <span>.enc</span>
              </a>
            </div>
          </div>
        </div>
      ) : null}

      {/* Main Studio Form Layout */}
      <form onSubmit={handleSubmit} className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left Column (7 cols): Asset Payload + Release Details */}
        <div className="space-y-6 lg:col-span-7">
          {/* Payload Source Switcher */}
          <div className="rounded-xl border border-border-subtle bg-surface p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-text-primary">
                1. Upload your file or write a chapter
              </h2>
              <div
                role="tablist"
                aria-label="Choose payload source"
                className="grid grid-cols-2 gap-1 rounded-lg border border-border-subtle bg-canvas p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={payloadMode === "file"}
                  onClick={() => setPayloadMode("file")}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    payloadMode === "file"
                      ? "bg-elevated text-text-primary"
                      : "text-text-secondary hover:text-text-primary"
                  }`}
                >
                  <UploadSimple size={14} />
                  <span>Upload File</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={payloadMode === "markdown"}
                  onClick={() => setPayloadMode("markdown")}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    payloadMode === "markdown"
                      ? "bg-elevated text-text-primary"
                      : "text-text-secondary hover:text-text-primary"
                  }`}
                >
                  <FileText size={14} />
                  <span>Write Markdown</span>
                </button>
              </div>
            </div>

            {payloadMode === "file" ? (
              <div className="mt-4">
                <label
                  htmlFor="studio-file-upload"
                  className="mb-2 block text-xs font-medium text-text-primary"
                >
                  Source File to Encrypt (up to 15 MB)
                </label>
                <input
                  id="studio-file-upload"
                  ref={fileInputRef}
                  type="file"
                  onChange={(e) => handleDropFile(e.target.files?.[0])}
                  className="sr-only"
                />
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    handleDropFile(e.dataTransfer.files?.[0]);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-6 py-10 text-center transition-colors ${
                    dragActive
                      ? "border-emerald-400 bg-emerald-500/10"
                      : "border-border-strong bg-canvas hover:border-emerald-500/40"
                  }`}
                >
                  <FileLock size={28} className="text-emerald-400" />
                  {selectedFile ? (
                    <div className="mt-3">
                      <p className="text-sm font-medium text-text-primary">
                        {selectedFile.name}
                      </p>
                      <p className="mt-1 font-mono text-xs text-emerald-300 tabular-nums">
                        {formatBytes(selectedFile.size)} / {selectedFile.type || "application/octet-stream"}
                      </p>
                      <p className="mt-2 text-xs text-text-secondary">
                        Click or drop another file to replace
                      </p>
                    </div>
                  ) : (
                    <div className="mt-3">
                      <p className="text-sm font-medium text-text-primary">
                        Drop any image, WAV/MP3 stem, PDF, ZIP, or code archive here
                      </p>
                      <p className="mt-1 text-xs text-text-secondary">
                        Sealed server-side with a fresh 32-byte AES-256-GCM key bound to a Fiber HTLC hash
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="flex flex-col gap-2">
                  <label
                    htmlFor="studio-md-filename"
                    className="text-xs font-medium text-text-primary"
                  >
                    Output File Name
                  </label>
                  <input
                    id="studio-md-filename"
                    type="text"
                    value={markdownFileName}
                    onChange={(e) => setMarkdownFileName(e.target.value)}
                    placeholder="research-brief.md"
                    className="rounded-lg border border-border-strong bg-canvas px-3.5 py-2.5 font-mono text-sm text-text-primary placeholder:text-text-muted focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <label
                    htmlFor="studio-md-content"
                    className="text-xs font-medium text-text-primary"
                  >
                    Markdown Release Body
                  </label>
                  <textarea
                    id="studio-md-content"
                    rows={8}
                    value={markdownContent}
                    onChange={(e) => setMarkdownContent(e.target.value)}
                    className="rounded-lg border border-border-strong bg-canvas px-3.5 py-2.5 font-mono text-xs leading-relaxed text-text-primary placeholder:text-text-muted focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Release Metadata */}
          <div className="rounded-xl border border-border-subtle bg-surface p-6">
            <h2 className="text-base font-semibold text-text-primary">
              2. Release Details
            </h2>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2 sm:col-span-2">
                <label
                  htmlFor="studio-title"
                  className="text-xs font-medium text-text-primary"
                >
                  Release Title
                </label>
                <input
                  id="studio-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Midnight Tape Loop Vol. 2"
                  className="rounded-lg border border-border-strong bg-canvas px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-2 sm:col-span-2">
                <label
                  htmlFor="studio-subtitle"
                  className="text-xs font-medium text-text-primary"
                >
                  Short Subtitle
                </label>
                <input
                  id="studio-subtitle"
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="24-bit analog stereo stem encrypted for instant Fiber unlock"
                  className="rounded-lg border border-border-strong bg-canvas px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-2">
                <label
                  htmlFor="studio-creator"
                  className="text-xs font-medium text-text-primary"
                >
                  Creator Name
                </label>
                <input
                  id="studio-creator"
                  type="text"
                  required
                  value={creatorName}
                  onChange={(e) => setCreatorName(e.target.value)}
                  className="rounded-lg border border-border-strong bg-canvas px-3.5 py-2.5 text-sm text-text-primary focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-2">
                <label
                  htmlFor="studio-handle"
                  className="text-xs font-medium text-text-primary"
                >
                  Creator Handle
                </label>
                <input
                  id="studio-handle"
                  type="text"
                  required
                  value={creatorHandle}
                  onChange={(e) => setCreatorHandle(e.target.value)}
                  className="rounded-lg border border-border-strong bg-canvas px-3.5 py-2.5 font-mono text-sm text-text-primary focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-2 sm:col-span-2">
                <label
                  htmlFor="studio-category"
                  className="text-xs font-medium text-text-primary"
                >
                  Storefront Category
                </label>
                <select
                  id="studio-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as DropCategory)}
                  className="rounded-lg border border-border-strong bg-canvas px-3.5 py-2.5 text-sm text-text-primary focus:border-emerald-500 focus:outline-none"
                >
                  {CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-2 sm:col-span-2">
                <label
                  htmlFor="studio-description"
                  className="text-xs font-medium text-text-primary"
                >
                  Description
                </label>
                <textarea
                  id="studio-description"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe what buyers receive once their browser decrypts the .keydrop.enc archive."
                  className="rounded-lg border border-border-strong bg-canvas px-3.5 py-2.5 text-sm leading-relaxed text-text-primary placeholder:text-text-muted focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Cover Plate Selector */}
            <div className="mt-5">
              <p className="mb-2 text-xs font-medium text-text-primary">
                Storefront Cover Plate
              </p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {COVER_PRESETS.map((preset) => {
                  const selected = coverImage === preset.path;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setCoverImage(preset.path)}
                      className={`overflow-hidden rounded-lg border text-left transition-all ${
                        selected
                          ? "border-emerald-500 ring-1 ring-emerald-500/50"
                          : "border-border-subtle hover:border-border-strong"
                      }`}
                    >
                      <div className="aspect-[16/10] w-full bg-canvas">
                        <img
                          src={preset.path}
                          alt={preset.label}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <p className="truncate bg-canvas px-2 py-1.5 font-mono text-[10px] text-text-secondary">
                        {preset.label}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column (5 cols): Sub-Cent Pricing + Multi-Party Split Builder + Submit */}
        <div className="space-y-6 lg:col-span-5">
          {/* Pricing & Live Stripe vs Fiber Math */}
          <div className="rounded-xl border border-border-subtle bg-surface p-6">
            <h2 className="text-base font-semibold text-text-primary">
              3. Set your price (even $0.05)
            </h2>

            <div className="mt-4 flex flex-col gap-2">
              <label
                htmlFor="studio-price-usd"
                className="text-xs font-medium text-text-primary"
              >
                Price in USD (Demo Rate: 1 CKB = $0.01)
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 font-mono text-sm text-text-secondary">
                  $
                </span>
                <input
                  id="studio-price-usd"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max="1000"
                  required
                  value={priceUsdInput}
                  onChange={(e) => setPriceUsdInput(e.target.value)}
                  className="w-full rounded-lg border border-border-strong bg-canvas py-2.5 pr-3.5 pl-8 font-mono text-sm text-text-primary tabular-nums focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Quick Presets */}
            <div className="mt-3 grid grid-cols-4 gap-2">
              {PRICE_PRESETS.map((preset) => {
                const active = Math.abs(parsedPriceUsd - preset.usd) < 0.001;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setPriceUsdInput(preset.usd.toFixed(2))}
                    className={`rounded-lg border px-2.5 py-2 text-center transition-colors ${
                      active
                        ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                        : "border-border-subtle bg-canvas text-text-secondary hover:border-border-strong hover:text-text-primary"
                    }`}
                  >
                    <p className="font-mono text-xs font-semibold tabular-nums">
                      {preset.label}
                    </p>
                    <p className="mt-0.5 text-[10px] opacity-80">{preset.note}</p>
                  </button>
                );
              })}
            </div>

            {/* Live CKB & Shannons readout */}
            <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-border-subtle bg-canvas p-3.5 font-mono tabular-nums">
              <div>
                <p className="text-[11px] text-text-muted">Fiber Invoice Amount</p>
                <p className="mt-0.5 text-sm font-semibold text-emerald-400">
                  {formatCkb(priceCkb)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-text-muted">Raw Shannons</p>
                <p className="mt-0.5 truncate text-xs text-text-primary">
                  {priceShannons}
                </p>
              </div>
            </div>

            {/* Stripe vs Fiber Retention Comparison */}
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-border-subtle bg-canvas p-3.5">
                <p className="font-mono text-[11px] text-text-muted">Stripe Net ($0.30 + 2.9%)</p>
                <p
                  className={`mt-1 font-mono text-base font-semibold tabular-nums ${
                    economics.stripeViable ? "text-text-primary" : "text-rose-400"
                  }`}
                >
                  {economics.stripeNet < 0
                    ? `-${formatUsd(Math.abs(economics.stripeNet))}`
                    : formatUsd(economics.stripeNet)}
                </p>
                <p className="mt-0.5 text-[11px] text-text-secondary">
                  {economics.stripeViable
                    ? `${Math.round((economics.stripeFee / Math.max(0.01, parsedPriceUsd)) * 100)}% lost to card fee`
                    : "Impossible below $0.30"}
                </p>
              </div>

              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3.5">
                <p className="font-mono text-[11px] text-emerald-300">Keydrop on Fiber Net</p>
                <p className="mt-1 font-mono text-base font-semibold text-emerald-400 tabular-nums">
                  {formatUsd(economics.fiberNet)}
                </p>
                <p className="mt-0.5 text-[11px] text-text-secondary">
                  99.9% retained, instant split
                </p>
              </div>
            </div>
          </div>

          {/* Dynamic Multi-Party Revenue Split Builder */}
          <div className="rounded-xl border border-border-subtle bg-surface p-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <GitBranch size={17} className="text-emerald-400" />
                <h2 className="text-base font-semibold text-text-primary">
                  4. Split earnings with collaborators
                </h2>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 font-mono text-xs tabular-nums ${
                  splitSum === 100
                    ? "bg-emerald-500/15 text-emerald-300"
                    : "bg-rose-500/15 text-rose-300"
                }`}
              >
                Total: {splitSum}%
              </span>
            </div>

            {/* Segmented allocation bar */}
            <div className="mt-4 flex h-2.5 w-full overflow-hidden rounded-full bg-canvas">
              {splits.map((s, idx) => (
                <div
                  key={s.id}
                  style={{ width: `${Math.max(0, Math.min(100, s.percentage))}%` }}
                  className={`${BAR_TONES[idx % BAR_TONES.length]} ${
                    idx > 0 ? "border-l border-canvas" : ""
                  }`}
                />
              ))}
            </div>

            <div className="mt-4 space-y-3">
              {splits.map((split, idx) => (
                <div
                  key={split.id}
                  className="rounded-lg border border-border-subtle bg-canvas p-3.5"
                >
                  <div className="grid grid-cols-12 gap-2.5">
                    <div className="col-span-5 flex flex-col gap-1">
                      <label
                        htmlFor={`split-name-${split.id}`}
                        className="text-[11px] font-medium text-text-secondary"
                      >
                        Recipient {idx + 1}
                      </label>
                      <input
                        id={`split-name-${split.id}`}
                        type="text"
                        required
                        value={split.name}
                        onChange={(e) =>
                          handleUpdateSplit(split.id, { name: e.target.value })
                        }
                        className="rounded-md border border-border-strong bg-surface px-2.5 py-1.5 text-xs text-text-primary focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div className="col-span-4 flex flex-col gap-1">
                      <label
                        htmlFor={`split-role-${split.id}`}
                        className="text-[11px] font-medium text-text-secondary"
                      >
                        Role
                      </label>
                      <select
                        id={`split-role-${split.id}`}
                        value={split.role}
                        onChange={(e) =>
                          handleUpdateSplit(split.id, {
                            role: e.target.value as SplitRole,
                          })
                        }
                        className="rounded-md border border-border-strong bg-surface px-2 py-1.5 text-xs text-text-primary focus:border-emerald-500 focus:outline-none"
                      >
                        <option value="creator">Creator</option>
                        <option value="collaborator">Collaborator</option>
                        <option value="affiliate">Affiliate</option>
                      </select>
                    </div>

                    <div className="col-span-3 flex flex-col gap-1">
                      <label
                        htmlFor={`split-pct-${split.id}`}
                        className="text-[11px] font-medium text-text-secondary"
                      >
                        Share %
                      </label>
                      <div className="flex items-center gap-1">
                        <input
                          id={`split-pct-${split.id}`}
                          type="number"
                          min={1}
                          max={100}
                          value={split.percentage}
                          onChange={(e) =>
                            handleUpdateSplit(split.id, {
                              percentage: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                            })
                          }
                          className="w-full rounded-md border border-border-strong bg-surface px-2 py-1.5 font-mono text-xs text-text-primary tabular-nums focus:border-emerald-500 focus:outline-none"
                        />
                        {splits.length > 1 ? (
                          <button
                            type="button"
                            aria-label={`Remove ${split.name}`}
                            onClick={() => handleRemoveSplit(split.id)}
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border-subtle text-text-secondary hover:border-rose-500/40 hover:text-rose-400"
                          >
                            <Trash size={13} />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {splits.length < 5 ? (
              <button
                type="button"
                onClick={handleAddSplit}
                className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-border-strong bg-canvas px-3 py-2 text-xs font-medium text-text-secondary transition-colors hover:border-emerald-500/40 hover:text-text-primary"
              >
                <Plus size={14} />
                <span>Add Collaborator or Affiliate</span>
              </button>
            ) : null}

            {/* Form Error */}
            {errorMessage ? (
              <div className="mt-4 flex items-start gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
                <WarningCircle size={16} className="mt-0.5 shrink-0 text-rose-400" />
                <span>{errorMessage}</span>
              </div>
            ) : null}

            {/* Primary Submit CTA */}
            <button
              type="submit"
              disabled={submitting || splitSum !== 100}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-emerald-500 px-4 py-3 text-sm font-semibold text-zinc-950 transition-all hover:bg-emerald-400 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <LockSimple size={17} weight="bold" />
              <span>
                {submitting
                  ? "Publishing Storefront Link..."
                  : "Publish Storefront Link"}
              </span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
