export type FiberMode = "live-fnn" | "hosted-sandbox";

export type DropCategory =
  | "photography"
  | "design"
  | "audio"
  | "research"
  | "serial"
  | "code"
  | "other";

export type DropFormat = "single" | "serialized";

export type SplitRole = "creator" | "collaborator" | "affiliate";

export type FiberNodeRole = "buyer" | "hub" | "creator" | "collaborator";

export interface SplitRecipient {
  id: string;
  role: SplitRole;
  name: string;
  handle: string;
  percentage: number; // integer 1..100, all recipients sum to 100
  nodeRole: FiberNodeRole;
  ckbAddress?: string;
}

export interface VaultCommitment {
  paymentHash: string; // 0x + 64 hex chars = SHA256(preimage)
  ivHex: string; // 12-byte AES-256-GCM IV (24 hex chars)
  authTagHex: string; // 16-byte AES-256-GCM AuthTag (32 hex chars)
  ciphertextSize: number; // bytes of .keydrop.enc envelope
  plaintextSize: number; // bytes of original file
  ciphertextSha256: string; // 0x + 64 hex chars = SHA256(.keydrop.enc)
  mimeType: string;
  originalFileName: string;
  ciphertextUrl: string; // e.g. /api/drops/:id/ciphertext or ?chapterId=...
}

export interface DropChapter {
  id: string;
  index: number; // 1-based
  title: string;
  subtitle: string;
  wordCount: number;
  readTimeMinutes: number;
  isFree: boolean;
  priceCkb: number;
  priceShannons: string;
  priceUsd: number;
  previewText: string; // excerpt or full text when isFree === true
  vault?: VaultCommitment; // present on paid chapters (real .keydrop.enc)
}

export interface Drop {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  category: DropCategory;
  format: DropFormat;
  coverImage: string; // e.g. /images/jakarta-rain.jpg
  tags: string[];
  creatorName: string;
  creatorHandle: string;
  creatorLocation: string;
  creatorBio: string;
  priceCkb: number; // unit price (or per-chapter price for serialized drops)
  priceShannons: string;
  priceUsd: number;
  stripeComparisonNote: string;
  splits: SplitRecipient[];
  vault?: VaultCommitment; // present on format === "single"
  chapters?: DropChapter[]; // present on format === "serialized"
  purchaseCount: number;
  createdAt: string;
  featured?: boolean;
}

export interface RpcTraceEntry {
  id: string;
  timestamp: string;
  node: FiberNodeRole;
  method: string;
  mode: FiberMode;
  durationMs: number;
  request: Record<string, unknown>;
  response: Record<string, unknown>;
  ok: boolean;
  error?: string;
}

export interface RouteHop {
  fromNode: FiberNodeRole;
  toNode: FiberNodeRole;
  fromPubkey: string;
  toPubkey: string;
  channelId: string;
  amountShannons: string;
  feeShannons: string;
  latencyMs: number;
}

export interface SplitPayout {
  recipientId: string;
  role: SplitRole;
  name: string;
  handle: string;
  nodeRole: FiberNodeRole;
  percentage: number;
  amountCkb: number;
  amountShannons: string;
  amountUsd: number;
  status: "retained" | "settled" | "failed";
  paymentHash?: string;
  latencyMs: number;
  feeShannons: string;
}

export interface CheckoutInvoiceResponse {
  invoiceId: string;
  dropId: string;
  chapterId?: string;
  mode: FiberMode;
  currency: string;
  invoice: string;
  qrDataUrl: string;
  paymentHash: string;
  amountCkb: number;
  amountShannons: string;
  amountUsd: number;
  expiresAt: string;
  ciphertextUrl: string;
  ciphertextSha256: string;
  rpcTrace: RpcTraceEntry[];
}

export interface PurchaseReceipt {
  receiptId: string;
  dropId: string;
  chapterId?: string;
  dropTitle: string;
  chapterTitle?: string;
  mode: FiberMode;
  status: "settled";
  invoice: string;
  paymentHash: string;
  paymentPreimage: string; // 0x + 64 hex chars = AES-256-GCM decryption key!
  amountCkb: number;
  amountShannons: string;
  amountUsd: number;
  latencyMs: number;
  feeShannons: string;
  routeHops: RouteHop[];
  splitPayouts: SplitPayout[];
  ciphertextUrl: string;
  ciphertextSha256: string;
  mimeType: string;
  originalFileName: string;
  settledAt: string;
  rpcTrace: RpcTraceEntry[];
}

export type CommissionStatus =
  | "open"
  | "htlc_locked"
  | "delivered_settled"
  | "cancelled";

export interface CommissionOrder {
  id: string;
  title: string;
  brief: string;
  deliverableSpec: string;
  category: DropCategory;
  buyerName: string;
  buyerHandle: string;
  creatorName: string;
  creatorHandle: string;
  priceCkb: number;
  priceShannons: string;
  priceUsd: number;
  status: CommissionStatus;
  mode?: FiberMode;
  paymentHash?: string;
  holdInvoice?: string;
  holdInvoiceQrDataUrl?: string;
  paymentPreimage?: string; // ONLY populated after settle_invoice!
  deliverable?: VaultCommitment & {
    deliveryNote?: string;
  };
  latencyMs?: number;
  feeShannons?: string;
  routeHops?: RouteHop[];
  rpcTrace: RpcTraceEntry[];
  createdAt: string;
  updatedAt: string;
  lockedAt?: string;
  settledAt?: string;
  cancelledAt?: string;
}

export interface FiberChannelView {
  channelId: string;
  fromNode: FiberNodeRole;
  toNode: FiberNodeRole;
  peerPubkey: string;
  state: string;
  localBalanceShannons: string;
  remoteBalanceShannons: string;
  localBalanceCkb: number;
  remoteBalanceCkb: number;
  capacityCkb: number;
  feeRateMilliShannons: number;
  pendingTlcs: number;
}

export interface FiberNodeView {
  role: FiberNodeRole;
  label: string;
  rpcUrl: string;
  reachable: boolean;
  version: string;
  nodeName: string;
  nodeId: string;
  chainHash: string;
  channelCount: number;
  totalLocalBalanceCkb: number;
  totalRemoteBalanceCkb: number;
  error?: string;
}

export interface FiberTopologySnapshot {
  mode: FiberMode;
  liveAvailable: boolean;
  forcedMode: "auto" | FiberMode;
  currency: string;
  networkLabel: string;
  checkedAt: string;
  nodes: FiberNodeView[];
  channels: FiberChannelView[];
  recentRpcTrace: RpcTraceEntry[];
  customRpcConfig: Record<FiberNodeRole, string>;
}

export interface DecryptedVerifyResponse {
  verified: boolean;
  paymentHashMatchesPreimage: boolean;
  paymentHashMatchesHeader: boolean;
  headerVersion: number;
  ivHex: string;
  authTagHex: string;
  paymentHash: string;
  plaintextSize: number;
  plaintextSha256: string;
  previewUtf8?: string;
}

/** Canonical unit conversion helpers (1 CKB = 100,000,000 shannons, demo rate 1 CKB = $0.01) */
export const SHANNONS_PER_CKB = 100_000_000n;
export const USD_PER_CKB = 0.01;

export function ckbToShannons(ckb: number): string {
  const shannons = BigInt(Math.round(ckb * 100_000_000));
  return shannons.toString();
}

export function shannonsToCkb(shannons: string | bigint): number {
  const val = typeof shannons === "bigint" ? shannons : BigInt(shannons || "0");
  return Number(val) / 100_000_000;
}

export function ckbToUsd(ckb: number): number {
  return Math.round(ckb * USD_PER_CKB * 10000) / 10000;
}
