import { randomUUID } from "node:crypto";
import type { FiberNodeRole, RpcTraceEntry } from "../types";

/**
 * Nervos CKB Fiber Network Node (`fnn` v0.10.1) JSON-RPC 2.0 Client
 * Aligned strictly with `nervosnetwork/fiber` v0.10.1 RPC schemas:
 *   - Numeric amounts/expiries: 0x-prefixed hex strings (`u128` / `u64`)
 *   - Currency enum: "Fibb" (mainnet) | "Fibt" (testnet) | "Fibd" (devnet)
 *   - HashAlgorithm enum: "sha256" | "ckb_hash"
 *   - Hash256: 0x-prefixed 32-byte hex string
 */

export type FnnCurrency = "Fibb" | "Fibt" | "Fibd";
export type FnnHashAlgorithm = "sha256" | "ckb_hash";
export type FnnInvoiceStatus = "Open" | "Cancelled" | "Expired" | "Received" | "Paid";
export type FnnPaymentStatus = "Created" | "Inflight" | "Success" | "Failed";

export interface FnnNodeInfo {
  version: string;
  commit_hash?: string;
  pubkey?: string;
  node_id?: string;
  node_name?: string | null;
  addresses?: string[];
  chain_hash?: string;
  channel_count?: string;
  pending_channel_count?: string;
  peers_count?: string;
}

export interface FnnChannelState {
  state_name?: string;
  state_flags?: string;
}

export interface FnnChannel {
  channel_id: string;
  is_public?: boolean;
  is_acceptor?: boolean;
  pubkey?: string;
  peer_id?: string;
  state: FnnChannelState | string;
  local_balance: string; // hex u128
  offered_tlc_balance?: string;
  remote_balance: string; // hex u128
  received_tlc_balance?: string;
  tlc_fee_proportional_millionths?: string;
}

export interface FnnListChannelsResult {
  channels: FnnChannel[];
}

export interface FnnInvoiceData {
  timestamp?: string;
  payment_hash?: string;
  attrs?: unknown[];
}

export interface FnnCkbInvoice {
  currency: FnnCurrency;
  amount?: string;
  signature?: string;
  data?: FnnInvoiceData;
}

export interface FnnNewInvoiceResult {
  invoice_address: string;
  invoice: FnnCkbInvoice;
}

export interface FnnGetInvoiceResult {
  invoice_address: string;
  invoice: FnnCkbInvoice;
  status: FnnInvoiceStatus;
}

export interface FnnSessionRouteNode {
  pubkey: string;
  amount: string; // hex u128
  channel_outpoint?: { tx_hash: string; index: string };
}

export interface FnnSessionRoute {
  nodes: FnnSessionRouteNode[];
}

export interface FnnPaymentResult {
  payment_hash: string;
  payment_preimage?: string | null;
  status: FnnPaymentStatus;
  created_at?: string;
  last_updated_at?: string;
  failed_error?: string | null;
  fee?: string; // hex u128
  routers?: FnnSessionRoute[];
}

export interface FnnRouterHop {
  target: string; // pubkey
  channel_outpoint: { tx_hash: string; index: string };
  amount_received: string; // hex u128
  incoming_tlc_expiry?: string;
}

export interface FnnBuildRouterResult {
  router_hops: FnnRouterHop[];
}

export interface FnnGraphNodesResult {
  nodes: Array<{
    node_name?: string;
    pubkey?: string;
    addresses?: string[];
  }>;
  last_cursor?: string;
}

export interface FnnGraphChannelsResult {
  channels: Array<{
    channel_outpoint?: { tx_hash: string; index: string };
    node1?: string;
    node2?: string;
    capacity?: string;
  }>;
  last_cursor?: string;
}

export function toHexU128(value: string | number | bigint): string {
  const n = typeof value === "bigint" ? value : BigInt(value);
  if (n < 0n) throw new Error(`Negative u128 not allowed: ${value}`);
  return `0x${n.toString(16)}`;
}

export function toHexU64(value: number | bigint): string {
  const n = typeof value === "bigint" ? value : BigInt(Math.floor(value));
  if (n < 0n) throw new Error(`Negative u64 not allowed: ${value}`);
  return `0x${n.toString(16)}`;
}

export function fromHexToBigInt(hex?: string | number | null): bigint {
  if (hex === undefined || hex === null) return 0n;
  if (typeof hex === "number") return BigInt(Math.floor(hex));
  const trimmed = hex.trim();
  if (!trimmed) return 0n;
  return BigInt(trimmed);
}

export function formatChannelState(state: FnnChannelState | string): string {
  if (typeof state === "string") return state;
  if (state && typeof state === "object" && "state_name" in state && state.state_name) {
    return state.state_name;
  }
  return "Unknown";
}

export function isChannelReady(state: FnnChannelState | string): boolean {
  const normalized = formatChannelState(state).replace(/_/g, "").toLowerCase();
  return normalized === "channelready";
}

export class FnnRpcError extends Error {
  readonly code: number;
  readonly method: string;
  readonly node: FiberNodeRole;

  constructor(node: FiberNodeRole, method: string, code: number, message: string) {
    super(`[fnn:${node}] ${method} failed (${code}): ${message}`);
    this.name = "FnnRpcError";
    this.code = code;
    this.method = method;
    this.node = node;
  }
}

export interface FnnClientOptions {
  timeoutMs?: number;
  onTrace?: (entry: RpcTraceEntry) => void;
}

export class FnnClient {
  readonly role: FiberNodeRole;
  readonly rpcUrl: string;
  private readonly timeoutMs: number;
  private readonly onTrace?: (entry: RpcTraceEntry) => void;
  private rpcId = 1;

  constructor(role: FiberNodeRole, rpcUrl: string, options: FnnClientOptions = {}) {
    this.role = role;
    this.rpcUrl = rpcUrl;
    this.timeoutMs = options.timeoutMs ?? 4500;
    this.onTrace = options.onTrace;
  }

  private async call<TResult>(
    method: string,
    params: Record<string, unknown>[] | [] = []
  ): Promise<{ result: TResult; trace: RpcTraceEntry }> {
    const id = this.rpcId++;
    const started = performance.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    const requestPayload = params.length > 0 ? params[0] : {};

    try {
      const res = await fetch(this.rpcUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id,
          method,
          params,
        }),
        signal: controller.signal,
        cache: "no-store",
      });

      const durationMs = Math.max(1, Math.round(performance.now() - started));

      if (!res.ok) {
        const text = await res.text().catch(() => res.statusText);
        const trace: RpcTraceEntry = {
          id: randomUUID(),
          timestamp: new Date().toISOString(),
          node: this.role,
          method,
          mode: "live-fnn",
          durationMs,
          request: sanitizeTraceObject(requestPayload, method === "new_invoice"),
          response: { httpStatus: res.status, body: text },
          ok: false,
          error: `HTTP ${res.status}: ${text}`,
        };
        this.onTrace?.(trace);
        throw new Error(`HTTP ${res.status} calling ${method} on ${this.rpcUrl}: ${text}`);
      }

      const json = (await res.json()) as {
        result?: TResult;
        error?: { code: number; message: string; data?: unknown };
      };

      if (json.error) {
        const trace: RpcTraceEntry = {
          id: randomUUID(),
          timestamp: new Date().toISOString(),
          node: this.role,
          method,
          mode: "live-fnn",
          durationMs,
          request: sanitizeTraceObject(requestPayload, method === "new_invoice"),
          response: { error: json.error },
          ok: false,
          error: json.error.message,
        };
        this.onTrace?.(trace);
        throw new FnnRpcError(this.role, method, json.error.code, json.error.message);
      }

      const result = json.result as TResult;
      const trace: RpcTraceEntry = {
        id: randomUUID(),
        timestamp: new Date().toISOString(),
        node: this.role,
        method,
        mode: "live-fnn",
        durationMs,
        request: sanitizeTraceObject(requestPayload, method === "new_invoice"),
        response: sanitizeTraceObject(
          (result && typeof result === "object"
            ? (result as Record<string, unknown>)
            : { value: result }) as Record<string, unknown>,
          false
        ),
        ok: true,
      };
      this.onTrace?.(trace);
      return { result, trace };
    } finally {
      clearTimeout(timer);
    }
  }

  async nodeInfo(): Promise<{ result: FnnNodeInfo; trace: RpcTraceEntry }> {
    return this.call<FnnNodeInfo>("node_info", []);
  }

  async listChannels(params?: {
    pubkey?: string;
    include_closed?: boolean;
  }): Promise<{ result: FnnListChannelsResult; trace: RpcTraceEntry }> {
    return this.call<FnnListChannelsResult>("list_channels", [params ?? {}]);
  }

  async newInvoice(params: {
    amountShannons: string | bigint;
    currency: FnnCurrency;
    description: string;
    paymentPreimage?: string;
    paymentHash?: string;
    hashAlgorithm?: FnnHashAlgorithm;
    expirySeconds?: number;
  }): Promise<{ result: FnnNewInvoiceResult; trace: RpcTraceEntry }> {
    const rpcParams: Record<string, unknown> = {
      amount: toHexU128(params.amountShannons),
      currency: params.currency,
      description: params.description,
      hash_algorithm: params.hashAlgorithm ?? "sha256",
      expiry: toHexU64(params.expirySeconds ?? 3600),
    };
    // Fiber invariant: payment_preimage and payment_hash are mutually exclusive.
    // Omitting payment_preimage and passing payment_hash creates a Hold Invoice!
    if (params.paymentPreimage) {
      rpcParams.payment_preimage = params.paymentPreimage;
    } else if (params.paymentHash) {
      rpcParams.payment_hash = params.paymentHash;
    }
    return this.call<FnnNewInvoiceResult>("new_invoice", [rpcParams]);
  }

  async getInvoice(
    paymentHash: string
  ): Promise<{ result: FnnGetInvoiceResult; trace: RpcTraceEntry }> {
    return this.call<FnnGetInvoiceResult>("get_invoice", [{ payment_hash: paymentHash }]);
  }

  async parseInvoice(
    invoice: string
  ): Promise<{ result: { invoice: FnnCkbInvoice }; trace: RpcTraceEntry }> {
    return this.call<{ invoice: FnnCkbInvoice }>("parse_invoice", [{ invoice }]);
  }

  async settleInvoice(
    paymentHash: string,
    paymentPreimage: string
  ): Promise<{ result: Record<string, unknown>; trace: RpcTraceEntry }> {
    return this.call<Record<string, unknown>>("settle_invoice", [
      {
        payment_hash: paymentHash,
        payment_preimage: paymentPreimage,
      },
    ]);
  }

  async cancelInvoice(
    paymentHash: string
  ): Promise<{ result: FnnGetInvoiceResult; trace: RpcTraceEntry }> {
    return this.call<FnnGetInvoiceResult>("cancel_invoice", [{ payment_hash: paymentHash }]);
  }

  async sendPayment(params: {
    invoice: string;
    maxFeeAmountShannons?: string | bigint;
    timeoutSeconds?: number;
  }): Promise<{ result: FnnPaymentResult; trace: RpcTraceEntry }> {
    const rpcParams: Record<string, unknown> = {
      invoice: params.invoice,
    };
    if (params.maxFeeAmountShannons !== undefined) {
      rpcParams.max_fee_amount = toHexU128(params.maxFeeAmountShannons);
    }
    if (params.timeoutSeconds !== undefined) {
      rpcParams.timeout = toHexU64(params.timeoutSeconds);
    }
    return this.call<FnnPaymentResult>("send_payment", [rpcParams]);
  }

  async getPayment(
    paymentHash: string
  ): Promise<{ result: FnnPaymentResult; trace: RpcTraceEntry }> {
    return this.call<FnnPaymentResult>("get_payment", [{ payment_hash: paymentHash }]);
  }

  async buildRouter(params: {
    amountShannons: string | bigint;
    hopsInfo: Array<{ pubkey: string }>;
  }): Promise<{ result: FnnBuildRouterResult; trace: RpcTraceEntry }> {
    return this.call<FnnBuildRouterResult>("build_router", [
      {
        amount: toHexU128(params.amountShannons),
        hops_info: params.hopsInfo,
      },
    ]);
  }

  async graphNodes(
    limit = 20
  ): Promise<{ result: FnnGraphNodesResult; trace: RpcTraceEntry }> {
    return this.call<FnnGraphNodesResult>("graph_nodes", [{ limit: toHexU64(limit) }]);
  }

  async graphChannels(
    limit = 20
  ): Promise<{ result: FnnGraphChannelsResult; trace: RpcTraceEntry }> {
    return this.call<FnnGraphChannelsResult>("graph_channels", [{ limit: toHexU64(limit) }]);
  }
}

/**
 * Redact `payment_preimage` inside `new_invoice` request traces so the RPC inspector
 * never leaks an unpaid secret key before the HTLC actually settles!
 */
function sanitizeTraceObject(
  obj: Record<string, unknown>,
  redactPreimage: boolean
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (redactPreimage && k === "payment_preimage" && typeof v === "string") {
      out[k] = "[SEALED_IN_CREATOR_NODE_UNTIL_HTLC_SETTLEMENT]";
    } else if (v && typeof v === "object" && !Array.isArray(v)) {
      out[k] = sanitizeTraceObject(v as Record<string, unknown>, redactPreimage);
    } else {
      out[k] = v;
    }
  }
  return out;
}
