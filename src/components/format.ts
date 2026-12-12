import type { DropCategory, FiberNodeRole } from "@/lib/types";

/**
 * Normalizes backend-seeded titles so visible UI never renders em-dashes.
 */
export function cleanTitle(input: string): string {
  return input
    .replace(/\s*\u2014\s*/g, ": ")
    .replace(/\s*\u2013\s*/g, " - ")
    .trim();
}

/**
 * Normalizes backend-seeded prose so visible UI stays free of em-dashes and raw markdown backticks.
 */
export function cleanProse(input: string): string {
  return input
    .replace(/\s*\u2014\s*/g, ", ")
    .replace(/\s*\u2013\s*/g, "-")
    .replace(/`/g, "")
    .trim();
}

/**
 * Normalizes markdown prose while preserving inline code backticks for MarkdownReader.
 */
export function cleanMarkdownInline(input: string): string {
  return input
    .replace(/\s*\u2014\s*/g, ", ")
    .replace(/\s*\u2013\s*/g, "-")
    .trim();
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatUsd(usd: number): string {
  if (!Number.isFinite(usd)) return "$0.00";
  if (usd > 0 && usd < 0.01) return `$${usd.toFixed(4)}`;
  return `$${usd.toFixed(2)}`;
}

export function formatCkb(ckb: number): string {
  if (!Number.isFinite(ckb)) return "0 CKB";
  const formatted = Number.isInteger(ckb)
    ? ckb.toLocaleString("en-US")
    : ckb.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  return `${formatted} CKB`;
}

export function formatShannonsAsCkb(shannons: string | bigint): string {
  const raw = typeof shannons === "bigint" ? shannons : BigInt(shannons || "0");
  const ckb = Number(raw) / 100_000_000;
  if (ckb === 0) return "0 CKB";
  if (ckb < 0.0001) return `${raw.toString()} shannons`;
  return `${ckb.toFixed(4)} CKB`;
}

export function formatFeeUsd(shannons: string | bigint): string {
  const raw = typeof shannons === "bigint" ? shannons : BigInt(shannons || "0");
  const ckb = Number(raw) / 100_000_000;
  const usd = ckb * 0.01;
  if (usd === 0) return "$0.00";
  if (usd < 0.0001) return "<$0.0001";
  return `$${usd.toFixed(4)}`;
}

export function truncateHex(value: string, head = 10, tail = 8): string {
  if (!value) return "";
  if (value.length <= head + tail + 3) return value;
  return `${value.slice(0, head)}...${value.slice(-tail)}`;
}

export function formatTimestamp(iso: string): string {
  try {
    const date = new Date(iso);
    return `${date.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
      timeZone: "UTC",
    })} UTC`;
  } catch {
    return iso;
  }
}

export const CATEGORY_LABELS: Record<DropCategory, string> = {
  photography: "Visual Art",
  design: "Visual Art",
  audio: "Audio Stem",
  research: "Research",
  serial: "Serialized",
  code: "Community",
  other: "Community",
};

export const NODE_ROLE_LABELS: Record<FiberNodeRole, string> = {
  buyer: "Buyer Node",
  hub: "LSP Hub",
  creator: "Creator Node",
  collaborator: "Collaborator Node",
};

export const COVER_PRESETS = [
  {
    id: "jakarta-rain",
    label: "Nocturnal Street (35mm)",
    path: "/images/jakarta-rain.jpg",
  },
  {
    id: "monolith-architecture",
    label: "Brutalist Monolith",
    path: "/images/monolith-architecture.jpg",
  },
  {
    id: "modular-synth",
    label: "Modular Synth Hardware",
    path: "/images/modular-synth.jpg",
  },
  {
    id: "hero-vault",
    label: "Obsidian Vault Prism",
    path: "/images/hero-vault.jpg",
  },
] as const;

export function formatHexDump(bytes: Uint8Array, maxBytes = 192): string[] {
  const limit = Math.min(bytes.length, maxBytes);
  const lines: string[] = [];
  for (let offset = 0; offset < limit; offset += 16) {
    const slice = bytes.slice(offset, Math.min(offset + 16, limit));
    const addr = offset.toString(16).padStart(4, "0");
    const hexPart = Array.from(slice)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join(" ")
      .padEnd(47, " ");
    const asciiPart = Array.from(slice)
      .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : "."))
      .join("");
    lines.push(`${addr}  ${hexPart}  |${asciiPart}|`);
  }
  return lines;
}
