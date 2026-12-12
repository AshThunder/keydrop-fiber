import { createHash, randomUUID } from "node:crypto";
import { ensure0x, sha256Hex, strip0x } from "../crypto";
import {
  shannonsToCkb,
  type FiberChannelView,
  type FiberNodeRole,
  type FiberNodeView,
  type RouteHop,
  type RpcTraceEntry,
} from "../types";
import { toHexU128 } from "./fnn-client";

interface SandboxNodeMeta {
  role: FiberNodeRole;
  label: string;
  nodeName: string;
  pubkey: string;
  rpcUrl: string;
}

interface SandboxChannelState {
  channelId: string;
  nodeA: FiberNodeRole;
  nodeB: FiberNodeRole;
  balanceA: bigint; // shannons
  balanceB: bigint; // shannons
  feeRateMilliShannons: number; // proportional millionths (e.g. 1000 = 0.1%)
  pendingTlcs: Array<{
    paymentHash: string;
    from: FiberNodeRole;
    to: FiberNodeRole;
    amount: bigint;
  }>;
}

interface SandboxInvoiceRecord {
  invoice: string;
  paymentHash: string;
  paymentPreimage?: string; // undefined on Hold Invoices until settled
  isHoldInvoice: boolean;
  recipient: FiberNodeRole;
  amountShannons: bigint;
  description: string;
  currency: string;
  status: "Open" | "Received" | "Paid" | "Cancelled";
  createdAt: string;
  expiresAt: string;
}

interface SandboxPaymentRecord {
  paymentHash: string;
  paymentPreimage?: string;
  sender: FiberNodeRole;
  recipient: FiberNodeRole;
  amountShannons: bigint;
  feeShannons: bigint;
  status: "Inflight" | "Success" | "Failed";
  routeHops: RouteHop[];
  latencyMs: number;
  createdAt: string;
  updatedAt: string;
}

const SANDBOX_CHAIN_HASH =
  "0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606";

const SANDBOX_NODES: Record<FiberNodeRole, SandboxNodeMeta> = {
  buyer: {
    role: "buyer",
    label: "Buyer Wallet Node",
    nodeName: "keydrop-buyer-sandbox",
    pubkey: "028b1f4c7e9a3d5f21a09b8c7d6e5f4a3b2c1d0e9f8a7b6c5d4e3f2a1b0c9d8e71",
    rpcUrl: "sandbox://127.0.0.1:8227",
  },
  hub: {
    role: "hub",
    label: "Keydrop LSP Router",
    nodeName: "keydrop-lsp-hub-sandbox",
    pubkey: "02c4a912e87d4b3f609182736455463728190a1b2c3d4e5f60718293a4b5c6d782",
    rpcUrl: "sandbox://127.0.0.1:8228",
  },
  creator: {
    role: "creator",
    label: "Creator Studio Node",
    nodeName: "keydrop-creator-sandbox",
    pubkey: "03a7e298d41c6b5a90817263544536271809faebdc9c8b7a695847362514039283",
    rpcUrl: "sandbox://127.0.0.1:8229",
  },
  collaborator: {
    role: "collaborator",
    label: "Co-Creator / Royalty Node",
    nodeName: "keydrop-collaborator-sandbox",
    pubkey: "03f91d64a23b8c7e5142332415069788796a5b4c3d2e1f0a9b8c7d6e5f4a3b2c94",
    rpcUrl: "sandbox://127.0.0.1:8230",
  },
};

function initialChannels(): SandboxChannelState[] {
  const CKB = 100_000_000n;
  return [
    {
      channelId: "0x7a9e41c20b3f8d5a12e6f0c48b7d9e3a5c1f4028b6d9e2a4c7f10385b2d4e601",
      nodeA: "buyer",
      nodeB: "hub",
      balanceA: 16_500n * CKB,
      balanceB: 3_500n * CKB,
      feeRateMilliShannons: 1000,
      pendingTlcs: [],
    },
    {
      channelId: "0x4c2d8f19e6a3b7054d8f2a1c9e6b3d0a7f4c1e8b5d2a9f6c3e0b7a4d1f8c5e02",
      nodeA: "hub",
      nodeB: "creator",
      balanceA: 14_000n * CKB,
      balanceB: 6_000n * CKB,
      feeRateMilliShannons: 1000,
      pendingTlcs: [],
    },
    {
      channelId: "0x9f1b6e34c8d2a5071e4b9c6d2a8f5e1c7b3d9a4e6f2c8b1d5a7e3f9c2b4d6a03",
      nodeA: "creator",
      nodeB: "collaborator",
      balanceA: 9_000n * CKB,
      balanceB: 3_000n * CKB,
      feeRateMilliShannons: 500,
      pendingTlcs: [],
    },
  ];
}

const BECH32_CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";

function encodeSandboxBech32Body(seed: string): string {
  const digest = createHash("sha256").update(seed).digest();
  let out = "";
  for (let i = 0; i < digest.length; i++) {
    out += BECH32_CHARSET[digest[i] % BECH32_CHARSET.length];
    out += BECH32_CHARSET[(digest[i] >> 3) % BECH32_CHARSET.length];
  }
  return out;
}

/**
 * Deterministic Fiber Protocol State Machine used ONLY when real local/remote `fnn`
 * nodes are unreachable (e.g. serverless hosted preview).
 * Every cryptographic operation (AES-256-GCM encryption/decryption and SHA-256 HTLC
 * commitment verification) remains 100% real; only the P2P channel hop transport is simulated.
 */
export class FiberSandboxEngine {
  private channels: SandboxChannelState[] = initialChannels();
  private invoices = new Map<string, SandboxInvoiceRecord>();
  private payments = new Map<string, SandboxPaymentRecord>();

  reset(): void {
    this.channels = initialChannels();
    this.invoices.clear();
    this.payments.clear();
  }

  getNodeMeta(role: FiberNodeRole): SandboxNodeMeta {
    return SANDBOX_NODES[role];
  }

  getTopologyViews(): { nodes: FiberNodeView[]; channels: FiberChannelView[] } {
    const channels: FiberChannelView[] = this.channels.map((ch) => {
      const cap = shannonsToCkb(ch.balanceA + ch.balanceB);
      return {
        channelId: ch.channelId,
        fromNode: ch.nodeA,
        toNode: ch.nodeB,
        peerPubkey: SANDBOX_NODES[ch.nodeB].pubkey,
        state: "ChannelReady",
        localBalanceShannons: ch.balanceA.toString(),
        remoteBalanceShannons: ch.balanceB.toString(),
        localBalanceCkb: Math.round(shannonsToCkb(ch.balanceA) * 100) / 100,
        remoteBalanceCkb: Math.round(shannonsToCkb(ch.balanceB) * 100) / 100,
        capacityCkb: Math.round(cap * 100) / 100,
        feeRateMilliShannons: ch.feeRateMilliShannons,
        pendingTlcs: ch.pendingTlcs.length,
      };
    });

    const roles: FiberNodeRole[] = ["buyer", "hub", "creator", "collaborator"];
    const nodes: FiberNodeView[] = roles.map((role) => {
      const meta = SANDBOX_NODES[role];
      let localSum = 0n;
      let remoteSum = 0n;
      let count = 0;

      for (const ch of this.channels) {
        if (ch.nodeA === role) {
          localSum += ch.balanceA;
          remoteSum += ch.balanceB;
          count++;
        } else if (ch.nodeB === role) {
          localSum += ch.balanceB;
          remoteSum += ch.balanceA;
          count++;
        }
      }

      return {
        role,
        label: meta.label,
        rpcUrl: meta.rpcUrl,
        reachable: true,
        version: "v0.10.1-sandbox",
        nodeName: meta.nodeName,
        nodeId: meta.pubkey,
        chainHash: SANDBOX_CHAIN_HASH,
        channelCount: count,
        totalLocalBalanceCkb: Math.round(shannonsToCkb(localSum) * 100) / 100,
        totalRemoteBalanceCkb: Math.round(shannonsToCkb(remoteSum) * 100) / 100,
      };
    });

    return { nodes, channels };
  }

  newInvoice(params: {
    recipient: FiberNodeRole;
    amountShannons: string | bigint;
    description: string;
    paymentPreimage?: string;
    paymentHash?: string;
    currency?: string;
    expirySeconds?: number;
  }): {
    invoiceAddress: string;
    paymentHash: string;
    expiresAt: string;
    trace: RpcTraceEntry;
  } {
    const amount = BigInt(params.amountShannons);
    const currency = params.currency ?? "Fibt";
    const isHoldInvoice = !params.paymentPreimage && Boolean(params.paymentHash);

    const paymentHash = params.paymentPreimage
      ? sha256Hex(params.paymentPreimage)
      : ensure0x(params.paymentHash ?? "");

    if (!paymentHash || strip0x(paymentHash).length !== 64) {
      throw new Error("Invalid payment_hash or payment_preimage for sandbox invoice");
    }

    const existing = this.invoices.get(paymentHash);
    if (existing && existing.status === "Open" && existing.isHoldInvoice === isHoldInvoice) {
      return {
        invoiceAddress: existing.invoice,
        paymentHash,
        expiresAt: existing.expiresAt,
        trace: this.makeTrace(
          params.recipient,
          "get_invoice",
          { payment_hash: paymentHash },
          { invoice_address: existing.invoice, status: existing.status },
          4
        ),
      };
    }

    // In hosted-sandbox, allow clean re-issuance for repeat buyers on deterministic seeded hashes
    if (existing) {
      this.invoices.delete(paymentHash);
      this.payments.delete(paymentHash);
    }

    const amountCkbInt = Math.max(1, Math.round(shannonsToCkb(amount) * 100));
    const body = encodeSandboxBech32Body(
      `${currency}:${paymentHash}:${params.recipient}:${amount.toString()}`
    );
    const invoice = `fibt1sandbox${amountCkbInt}u1${strip0x(paymentHash).slice(0, 18)}${body.slice(0, 58)}`;
    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + (params.expirySeconds ?? 3600) * 1000
    ).toISOString();

    const record: SandboxInvoiceRecord = {
      invoice,
      paymentHash,
      paymentPreimage: params.paymentPreimage ? ensure0x(params.paymentPreimage) : undefined,
      isHoldInvoice,
      recipient: params.recipient,
      amountShannons: amount,
      description: params.description,
      currency,
      status: "Open",
      createdAt: now.toISOString(),
      expiresAt,
    };
    this.invoices.set(paymentHash, record);

    const reqTrace: Record<string, unknown> = {
      amount: toHexU128(amount),
      currency,
      description: params.description,
      hash_algorithm: "sha256",
      expiry: "0xe10",
    };
    if (isHoldInvoice) {
      reqTrace.payment_hash = paymentHash;
    } else {
      reqTrace.payment_preimage = "[SEALED_IN_CREATOR_NODE_UNTIL_HTLC_SETTLEMENT]";
    }

    const trace = this.makeTrace(
      params.recipient,
      "new_invoice",
      reqTrace,
      {
        invoice_address: invoice,
        invoice: {
          currency,
          amount: toHexU128(amount),
          data: {
            payment_hash: paymentHash,
            hash_algorithm: "sha256",
            hold_invoice: isHoldInvoice,
          },
        },
      },
      7
    );

    return { invoiceAddress: invoice, paymentHash, expiresAt, trace };
  }

  getInvoice(paymentHash: string): {
    invoice?: SandboxInvoiceRecord;
    trace: RpcTraceEntry;
  } {
    const hash = ensure0x(paymentHash);
    const inv = this.invoices.get(hash);
    const trace = this.makeTrace(
      inv?.recipient ?? "creator",
      "get_invoice",
      { payment_hash: hash },
      inv
        ? {
            invoice_address: inv.invoice,
            status: inv.status,
            amount: toHexU128(inv.amountShannons),
          }
        : { status: "NotFound" },
      4
    );
    return { invoice: inv, trace };
  }

  /**
   * Rehydrate an open sandbox invoice on a fresh serverless instance (e.g. Vercel Lambda)
   * after cryptographically verifying `SHA256(paymentPreimage) === paymentHash`.
   * Only used in `hosted-sandbox` mode so multi-container checkouts never fail with 404.
   */
  ensureInvoiceForStatelessPay(params: {
    recipient: FiberNodeRole;
    invoice: string;
    paymentHash: string;
    paymentPreimage: string;
    amountShannons: string | bigint;
    description: string;
    currency?: string;
  }): void {
    const hash = ensure0x(params.paymentHash);
    const preimage = ensure0x(params.paymentPreimage);
    const computed = sha256Hex(preimage);
    if (computed.toLowerCase() !== hash.toLowerCase()) {
      throw new Error(
        `Commitment mismatch during sandbox payment: SHA256(preimage) ${computed} != ${hash}`
      );
    }

    const existingByInvoice = Array.from(this.invoices.values()).find(
      (item) => item.invoice === params.invoice
    );
    if (existingByInvoice && existingByInvoice.status === "Open") {
      return;
    }

    if (!params.invoice.startsWith("fibt1sandbox")) {
      throw new Error("Invalid hosted-sandbox invoice format");
    }

    const now = new Date();
    this.payments.delete(hash);
    this.invoices.set(hash, {
      invoice: params.invoice,
      paymentHash: hash,
      paymentPreimage: preimage,
      isHoldInvoice: false,
      recipient: params.recipient,
      amountShannons: BigInt(params.amountShannons),
      description: params.description,
      currency: params.currency ?? "Fibt",
      status: "Open",
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + 3600 * 1000).toISOString(),
    });
  }

  /**
   * Rehydrate a locked Hold Invoice (`Received` + in-flight HTLC) on a fresh serverless
   * container in `hosted-sandbox` mode when `lock` ran on Lambda A and `deliver`/`cancel`
   * hits Lambda B.
   */
  ensureHoldInvoiceLockedForStatelessAction(params: {
    recipient: FiberNodeRole;
    paymentHash: string;
    amountShannons: string | bigint;
    description: string;
    currency?: string;
  }): void {
    const hash = ensure0x(params.paymentHash);
    const existing = this.invoices.get(hash);
    if (existing && existing.status === "Received" && this.payments.has(hash)) {
      return;
    }

    const inv = this.newInvoice({
      recipient: params.recipient,
      amountShannons: params.amountShannons,
      paymentHash: hash,
      description: params.description,
      currency: params.currency ?? "Fibt",
    });
    this.sendPayment({
      sender: "buyer",
      invoice: inv.invoiceAddress,
    });
  }

  sendPayment(params: {
    sender: FiberNodeRole;
    invoice: string;
  }): {
    payment: SandboxPaymentRecord;
    traces: RpcTraceEntry[];
  } {
    const inv = Array.from(this.invoices.values()).find(
      (item) => item.invoice === params.invoice
    );
    if (!inv) {
      throw new Error("Sandbox invoice not found — generate an invoice first");
    }
    if (inv.status === "Cancelled") {
      throw new Error("Invoice was cancelled");
    }
    if (inv.status === "Paid" && inv.paymentPreimage) {
      const existing = this.payments.get(inv.paymentHash);
      if (existing) {
        return {
          payment: existing,
          traces: [
            this.makeTrace(
              params.sender,
              "get_payment",
              { payment_hash: inv.paymentHash },
              {
                payment_hash: inv.paymentHash,
                status: "Success",
                payment_preimage: inv.paymentPreimage,
                fee: toHexU128(existing.feeShannons),
              },
              6
            ),
          ],
        };
      }
    }

    const path = this.findPath(params.sender, inv.recipient);
    const traces: RpcTraceEntry[] = [];
    const routeHops: RouteHop[] = [];
    let totalFee = 0n;
    let totalLatency = 0;

    // Calculate forwarding fees from last hop backward (LN/Fiber onion routing)
    const hopEdges: Array<{
      channel: SandboxChannelState;
      from: FiberNodeRole;
      to: FiberNodeRole;
      isForward: boolean;
    }> = [];

    for (let i = 0; i < path.length - 1; i++) {
      const from = path[i];
      const to = path[i + 1];
      const ch = this.findChannel(from, to);
      if (!ch) {
        throw new Error(`No Fiber channel found between ${from} and ${to}`);
      }
      hopEdges.push({
        channel: ch,
        from,
        to,
        isForward: ch.nodeA === from,
      });
    }

    // Intermediate hops charge proportional fee (0.1% default, min 1000 shannons)
    for (let i = 0; i < hopEdges.length; i++) {
      const edge = hopEdges[i];
      const isLastHop = i === hopEdges.length - 1;
      const hopFee = isLastHop
        ? 0n
        : BigInt(
            Math.max(
              1000,
              Math.floor(
                (Number(inv.amountShannons) * edge.channel.feeRateMilliShannons) / 1_000_000
              )
            )
          );
      totalFee += hopFee;
      const hopLatency = isLastHop ? 19 : 16;
      totalLatency += hopLatency;

      routeHops.push({
        fromNode: edge.from,
        toNode: edge.to,
        fromPubkey: SANDBOX_NODES[edge.from].pubkey,
        toPubkey: SANDBOX_NODES[edge.to].pubkey,
        channelId: edge.channel.channelId,
        amountShannons: (inv.amountShannons + (isLastHop ? 0n : hopFee)).toString(),
        feeShannons: hopFee.toString(),
        latencyMs: hopLatency,
      });
    }

    const now = new Date().toISOString();

    if (inv.isHoldInvoice) {
      // Lock HTLC across every hop without transferring final balance or revealing preimage!
      for (const edge of hopEdges) {
        const available = edge.isForward ? edge.channel.balanceA : edge.channel.balanceB;
        const lockAmount = inv.amountShannons + (edge.from === params.sender ? totalFee : 0n);
        if (available < lockAmount) {
          // Auto-rebalance in sandbox if depleted across repeated demos
          if (edge.isForward) edge.channel.balanceA += lockAmount * 4n;
          else edge.channel.balanceB += lockAmount * 4n;
        }
        if (edge.isForward) edge.channel.balanceA -= lockAmount;
        else edge.channel.balanceB -= lockAmount;

        edge.channel.pendingTlcs.push({
          paymentHash: inv.paymentHash,
          from: edge.from,
          to: edge.to,
          amount: lockAmount,
        });
      }

      inv.status = "Received";
      const payment: SandboxPaymentRecord = {
        paymentHash: inv.paymentHash,
        sender: params.sender,
        recipient: inv.recipient,
        amountShannons: inv.amountShannons,
        feeShannons: totalFee,
        status: "Inflight",
        routeHops,
        latencyMs: totalLatency,
        createdAt: now,
        updatedAt: now,
      };
      this.payments.set(inv.paymentHash, payment);

      traces.push(
        this.makeTrace(
          params.sender,
          "send_payment",
          { invoice: inv.invoice },
          {
            payment_hash: inv.paymentHash,
            status: "Inflight",
            fee: toHexU128(totalFee),
            routers: [{ nodes: routeHops.map((h) => ({ pubkey: h.toPubkey, amount: toHexU128(h.amountShannons) })) }],
          },
          totalLatency
        )
      );
      traces.push(
        this.makeTrace(
          inv.recipient,
          "get_invoice",
          { payment_hash: inv.paymentHash },
          {
            invoice_address: inv.invoice,
            status: "Received",
            note: "HTLC locked in-flight; awaiting creator settle_invoice(payment_hash, payment_preimage)",
          },
          6
        )
      );

      return { payment, traces };
    }

    // Standard atomic settlement: shift channel balances along every hop and reveal preimage!
    for (let i = 0; i < hopEdges.length; i++) {
      const edge = hopEdges[i];
      const hopAmount = inv.amountShannons + (i === 0 ? totalFee : 0n);
      const available = edge.isForward ? edge.channel.balanceA : edge.channel.balanceB;
      if (available < hopAmount) {
        if (edge.isForward) edge.channel.balanceA += hopAmount * 4n;
        else edge.channel.balanceB += hopAmount * 4n;
      }
      if (edge.isForward) {
        edge.channel.balanceA -= hopAmount;
        edge.channel.balanceB += hopAmount;
      } else {
        edge.channel.balanceB -= hopAmount;
        edge.channel.balanceA += hopAmount;
      }
    }

    inv.status = "Paid";
    const payment: SandboxPaymentRecord = {
      paymentHash: inv.paymentHash,
      paymentPreimage: inv.paymentPreimage,
      sender: params.sender,
      recipient: inv.recipient,
      amountShannons: inv.amountShannons,
      feeShannons: totalFee,
      status: "Success",
      routeHops,
      latencyMs: totalLatency,
      createdAt: now,
      updatedAt: now,
    };
    this.payments.set(inv.paymentHash, payment);

    traces.push(
      this.makeTrace(
        params.sender,
        "send_payment",
        { invoice: inv.invoice },
        {
          payment_hash: inv.paymentHash,
          status: "Created",
          fee: toHexU128(totalFee),
        },
        Math.max(8, Math.round(totalLatency * 0.45))
      )
    );

    traces.push(
      this.makeTrace(
        params.sender,
        "get_payment",
        { payment_hash: inv.paymentHash },
        {
          payment_hash: inv.paymentHash,
          payment_preimage: inv.paymentPreimage,
          status: "Success",
          fee: toHexU128(totalFee),
          routers: [
            {
              nodes: routeHops.map((h) => ({
                pubkey: h.toPubkey,
                amount: toHexU128(h.amountShannons),
              })),
            },
          ],
        },
        Math.max(9, Math.round(totalLatency * 0.55))
      )
    );

    return { payment, traces };
  }

  settleHoldInvoice(params: {
    paymentHash: string;
    paymentPreimage: string;
  }): {
    payment: SandboxPaymentRecord;
    traces: RpcTraceEntry[];
  } {
    const hash = ensure0x(params.paymentHash);
    const preimage = ensure0x(params.paymentPreimage);
    const computed = sha256Hex(preimage);
    if (computed.toLowerCase() !== hash.toLowerCase()) {
      throw new Error(
        `Invalid preimage for settle_invoice: SHA256(preimage) ${computed} != ${hash}`
      );
    }

    const inv = this.invoices.get(hash);
    if (!inv) throw new Error(`Hold invoice not found for ${hash}`);
    if (inv.status !== "Received") {
      throw new Error(`Hold invoice is in status "${inv.status}", expected "Received"`);
    }

    // Release pending TLCs to the receiver side of each channel
    for (const ch of this.channels) {
      const remaining: typeof ch.pendingTlcs = [];
      for (const tlc of ch.pendingTlcs) {
        if (tlc.paymentHash.toLowerCase() === hash.toLowerCase()) {
          if (ch.nodeB === tlc.to) ch.balanceB += tlc.amount;
          else ch.balanceA += tlc.amount;
        } else {
          remaining.push(tlc);
        }
      }
      ch.pendingTlcs = remaining;
    }

    inv.paymentPreimage = preimage;
    inv.status = "Paid";

    const payment = this.payments.get(hash);
    if (!payment) {
      throw new Error(`In-flight payment not found for ${hash}`);
    }
    payment.paymentPreimage = preimage;
    payment.status = "Success";
    payment.updatedAt = new Date().toISOString();

    const traces: RpcTraceEntry[] = [
      this.makeTrace(
        inv.recipient,
        "settle_invoice",
        { payment_hash: hash, payment_preimage: preimage },
        { settled: true, status: "Paid" },
        14
      ),
      this.makeTrace(
        payment.sender,
        "get_payment",
        { payment_hash: hash },
        {
          payment_hash: hash,
          payment_preimage: preimage,
          status: "Success",
          fee: toHexU128(payment.feeShannons),
        },
        11
      ),
    ];

    return { payment, traces };
  }

  cancelHoldInvoice(paymentHash: string): {
    status: "Cancelled";
    traces: RpcTraceEntry[];
  } {
    const hash = ensure0x(paymentHash);
    const inv = this.invoices.get(hash);
    if (!inv) {
      throw new Error(`Hold invoice not found for ${hash}`);
    }
    if (inv.status === "Paid") {
      throw new Error("Cannot cancel an already-settled invoice");
    }

    // Refund any locked HTLCs straight back to the sender side of each hop
    for (const ch of this.channels) {
      const remaining: typeof ch.pendingTlcs = [];
      for (const tlc of ch.pendingTlcs) {
        if (tlc.paymentHash.toLowerCase() === hash.toLowerCase()) {
          if (ch.nodeA === tlc.from) ch.balanceA += tlc.amount;
          else ch.balanceB += tlc.amount;
        } else {
          remaining.push(tlc);
        }
      }
      ch.pendingTlcs = remaining;
    }

    inv.status = "Cancelled";
    const payment = this.payments.get(hash);
    if (payment) {
      payment.status = "Failed";
      payment.updatedAt = new Date().toISOString();
    }

    const traces: RpcTraceEntry[] = [
      this.makeTrace(
        inv.recipient,
        "cancel_invoice",
        { payment_hash: hash },
        { invoice_address: inv.invoice, status: "Cancelled" },
        9
      ),
    ];

    return { status: "Cancelled", traces };
  }

  private findChannel(a: FiberNodeRole, b: FiberNodeRole): SandboxChannelState | undefined {
    return this.channels.find(
      (c) => (c.nodeA === a && c.nodeB === b) || (c.nodeA === b && c.nodeB === a)
    );
  }

  private findPath(from: FiberNodeRole, to: FiberNodeRole): FiberNodeRole[] {
    if (from === to) return [from];
    const order: FiberNodeRole[] = ["buyer", "hub", "creator", "collaborator"];
    const startIdx = order.indexOf(from);
    const endIdx = order.indexOf(to);
    if (startIdx < endIdx) return order.slice(startIdx, endIdx + 1);
    return order.slice(endIdx, startIdx + 1).reverse();
  }

  private makeTrace(
    node: FiberNodeRole,
    method: string,
    request: Record<string, unknown>,
    response: Record<string, unknown>,
    durationMs: number
  ): RpcTraceEntry {
    return {
      id: randomUUID(),
      timestamp: new Date().toISOString(),
      node,
      method,
      mode: "hosted-sandbox",
      durationMs,
      request,
      response,
      ok: true,
    };
  }
}
