import QRCode from "qrcode";
import { ensure0x, sha256Hex } from "../crypto";
import {
  ckbToUsd,
  shannonsToCkb,
  type FiberChannelView,
  type FiberMode,
  type FiberNodeRole,
  type FiberNodeView,
  type FiberTopologySnapshot,
  type RouteHop,
  type RpcTraceEntry,
  type SplitPayout,
  type SplitRecipient,
} from "../types";
import {
  FnnClient,
  formatChannelState,
  fromHexToBigInt,
  isChannelReady,
  type FnnCurrency,
  type FnnNodeInfo,
  type FnnPaymentResult,
} from "./fnn-client";
import { FiberSandboxEngine } from "./sandbox-engine";

const CKB_MAINNET_GENESIS =
  "0x92b197aa1fba0f63633922c61c92375c9c074a93e85963554f5499fe1450d0e5";
const CKB_TESTNET_GENESIS =
  "0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606";

const NODE_LABELS: Record<FiberNodeRole, string> = {
  buyer: "Buyer Wallet Node",
  hub: "Keydrop LSP Router",
  creator: "Creator Studio Node",
  collaborator: "Co-Creator / Royalty Node",
};

const ALL_ROLES: FiberNodeRole[] = ["buyer", "hub", "creator", "collaborator"];

function defaultRpcUrls(): Record<FiberNodeRole, string> {
  return {
    buyer: process.env.FIBER_BUYER_RPC || "http://127.0.0.1:8227",
    hub: process.env.FIBER_HUB_RPC || "http://127.0.0.1:8228",
    creator: process.env.FIBER_CREATOR_RPC || "http://127.0.0.1:8229",
    collaborator: process.env.FIBER_COLLABORATOR_RPC || "http://127.0.0.1:8230",
  };
}

function inferCurrencyFromChainHash(chainHash?: string): FnnCurrency {
  const envCurrency = process.env.FIBER_CURRENCY as FnnCurrency | undefined;
  if (envCurrency === "Fibb" || envCurrency === "Fibt" || envCurrency === "Fibd") {
    return envCurrency;
  }
  const normalized = (chainHash || "").toLowerCase();
  if (normalized === CKB_MAINNET_GENESIS) return "Fibb";
  if (normalized === CKB_TESTNET_GENESIS) return "Fibt";
  return "Fibd";
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function generateInvoiceQrDataUrl(invoice: string): Promise<string> {
  return QRCode.toDataURL(invoice, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 280,
    color: {
      dark: "#F4F5F7",
      light: "#111317",
    },
  });
}

interface ProbeCache {
  checkedAtMs: number;
  liveAvailable: boolean;
  currency: FnnCurrency;
  pubkeysByRole: Partial<Record<FiberNodeRole, string>>;
  rolesByPubkey: Map<string, FiberNodeRole>;
}

export class FiberService {
  private rpcUrls: Record<FiberNodeRole, string> = defaultRpcUrls();
  private forcedMode: "auto" | FiberMode =
    (process.env.KEYDROP_FIBER_MODE as "auto" | FiberMode | undefined) || "auto";
  private readonly sandbox = new FiberSandboxEngine();
  private readonly recentTraces: RpcTraceEntry[] = [];
  private probeCache: ProbeCache | null = null;

  private recordTrace = (entry: RpcTraceEntry): void => {
    this.recentTraces.unshift(entry);
    if (this.recentTraces.length > 80) {
      this.recentTraces.length = 80;
    }
  };

  private recordTraces(entries: RpcTraceEntry[]): void {
    for (const e of entries) {
      this.recordTrace(e);
    }
  }

  private getClient(role: FiberNodeRole, timeoutMs = 4500): FnnClient {
    return new FnnClient(role, this.rpcUrls[role], {
      timeoutMs,
      onTrace: this.recordTrace,
    });
  }

  getConfig(): {
    rpcUrls: Record<FiberNodeRole, string>;
    forcedMode: "auto" | FiberMode;
  } {
    return {
      rpcUrls: { ...this.rpcUrls },
      forcedMode: this.forcedMode,
    };
  }

  updateConfig(params: {
    rpcUrls?: Partial<Record<FiberNodeRole, string>>;
    forcedMode?: "auto" | FiberMode;
    resetSandbox?: boolean;
  }): void {
    if (params.rpcUrls) {
      for (const role of ALL_ROLES) {
        const nextUrl = params.rpcUrls[role]?.trim();
        if (nextUrl) {
          this.rpcUrls[role] = nextUrl;
        }
      }
    }
    if (params.forcedMode) {
      this.forcedMode = params.forcedMode;
    }
    if (params.resetSandbox) {
      this.sandbox.reset();
      this.recentTraces.length = 0;
    }
    // Invalidate live probe cache immediately
    this.probeCache = null;
  }

  resetSandbox(): void {
    this.sandbox.reset();
  }

  private async probeLiveCluster(force = false): Promise<ProbeCache> {
    const now = Date.now();
    if (!force && this.probeCache && now - this.probeCache.checkedAtMs < 4000) {
      return this.probeCache;
    }

    const pubkeysByRole: Partial<Record<FiberNodeRole, string>> = {};
    const rolesByPubkey = new Map<string, FiberNodeRole>();
    let buyerReady = false;
    let creatorReady = false;
    let detectedCurrency: FnnCurrency = "Fibd";

    await Promise.all(
      ALL_ROLES.map(async (role) => {
        const client = new FnnClient(role, this.rpcUrls[role], { timeoutMs: 1100 });
        try {
          const { result: info } = await client.nodeInfo();
          const pk = (info.pubkey || info.node_id || "").toLowerCase();
          if (pk) {
            pubkeysByRole[role] = pk;
            rolesByPubkey.set(pk, role);
          }
          if (role === "creator" || role === "buyer") {
            detectedCurrency = inferCurrencyFromChainHash(info.chain_hash);
            const { result: chRes } = await client.listChannels({});
            const hasReady = (chRes.channels || []).some((c) => isChannelReady(c.state));
            if (role === "buyer" && hasReady) buyerReady = true;
            if (role === "creator" && hasReady) creatorReady = true;
          }
        } catch {
          // Node unreachable in this environment; handled cleanly by fallback
        }
      })
    );

    const cache: ProbeCache = {
      checkedAtMs: now,
      liveAvailable: buyerReady && creatorReady,
      currency: detectedCurrency,
      pubkeysByRole,
      rolesByPubkey,
    };
    this.probeCache = cache;
    return cache;
  }

  async resolveMode(): Promise<{ mode: FiberMode; probe: ProbeCache }> {
    const probe = await this.probeLiveCluster(false);
    if (this.forcedMode === "hosted-sandbox") {
      return { mode: "hosted-sandbox", probe };
    }
    if (this.forcedMode === "live-fnn") {
      if (!probe.liveAvailable) {
        throw new Error(
          `Forced live-fnn mode, but Fiber nodes (${this.rpcUrls.buyer}, ${this.rpcUrls.creator}) are unreachable or have no CHANNEL_READY channels. Start them with ./scripts/fiber-local.sh start or switch mode to auto/hosted-sandbox.`
        );
      }
      return { mode: "live-fnn", probe };
    }
    return {
      mode: probe.liveAvailable ? "live-fnn" : "hosted-sandbox",
      probe,
    };
  }

  async getTopologySnapshot(): Promise<FiberTopologySnapshot> {
    const probe = await this.probeLiveCluster(true);
    const activeMode: FiberMode =
      this.forcedMode === "hosted-sandbox"
        ? "hosted-sandbox"
        : probe.liveAvailable
          ? "live-fnn"
          : "hosted-sandbox";

    if (activeMode === "hosted-sandbox") {
      const { nodes, channels } = this.sandbox.getTopologyViews();
      return {
        mode: "hosted-sandbox",
        liveAvailable: probe.liveAvailable,
        forcedMode: this.forcedMode,
        currency: "Fibt",
        networkLabel: "Hosted Protocol Sandbox (Real AES-256-GCM · Simulated Channel Transport)",
        checkedAt: new Date().toISOString(),
        nodes,
        channels,
        recentRpcTrace: this.recentTraces.slice(0, 30),
        customRpcConfig: { ...this.rpcUrls },
      };
    }

    // Live 4-node fnn cluster inspection
    const nodeResults = await Promise.all(
      ALL_ROLES.map(async (role) => {
        const client = new FnnClient(role, this.rpcUrls[role], { timeoutMs: 2500 });
        try {
          const [{ result: info }, { result: chRes }] = await Promise.all([
            client.nodeInfo(),
            client.listChannels({}),
          ]);
          return { role, info, channels: chRes.channels || [], error: undefined };
        } catch (err) {
          return {
            role,
            info: undefined as FnnNodeInfo | undefined,
            channels: [],
            error: err instanceof Error ? err.message : String(err),
          };
        }
      })
    );

    const rolesByPubkey = new Map<string, FiberNodeRole>();
    for (const nr of nodeResults) {
      const pk = (nr.info?.pubkey || nr.info?.node_id || "").toLowerCase();
      if (pk) rolesByPubkey.set(pk, nr.role);
    }

    const seenChannelIds = new Set<string>();
    const channelViews: FiberChannelView[] = [];

    for (const nr of nodeResults) {
      for (const ch of nr.channels) {
        if (seenChannelIds.has(ch.channel_id)) continue;
        seenChannelIds.add(ch.channel_id);

        const peerPk = (ch.pubkey || ch.peer_id || "").toLowerCase();
        const peerRole = rolesByPubkey.get(peerPk) || "hub";
        const localSh = fromHexToBigInt(ch.local_balance);
        const remoteSh = fromHexToBigInt(ch.remote_balance);
        const offeredTlc = fromHexToBigInt(ch.offered_tlc_balance);
        const receivedTlc = fromHexToBigInt(ch.received_tlc_balance);
        const pendingTlcs = offeredTlc > 0n || receivedTlc > 0n ? 1 : 0;

        channelViews.push({
          channelId: ch.channel_id,
          fromNode: nr.role,
          toNode: peerRole,
          peerPubkey: peerPk,
          state: formatChannelState(ch.state),
          localBalanceShannons: localSh.toString(),
          remoteBalanceShannons: remoteSh.toString(),
          localBalanceCkb: Math.round(shannonsToCkb(localSh) * 100) / 100,
          remoteBalanceCkb: Math.round(shannonsToCkb(remoteSh) * 100) / 100,
          capacityCkb: Math.round(shannonsToCkb(localSh + remoteSh) * 100) / 100,
          feeRateMilliShannons: Number(
            fromHexToBigInt(ch.tlc_fee_proportional_millionths || "0x3e8")
          ),
          pendingTlcs,
        });
      }
    }

    const nodeViews: FiberNodeView[] = nodeResults.map((nr) => {
      let localSum = 0n;
      let remoteSum = 0n;
      for (const ch of nr.channels) {
        localSum += fromHexToBigInt(ch.local_balance);
        remoteSum += fromHexToBigInt(ch.remote_balance);
      }
      return {
        role: nr.role,
        label: NODE_LABELS[nr.role],
        rpcUrl: this.rpcUrls[nr.role],
        reachable: Boolean(nr.info),
        version: nr.info?.version || "unreachable",
        nodeName: nr.info?.node_name || `fnn-${nr.role}`,
        nodeId: nr.info?.pubkey || nr.info?.node_id || "",
        chainHash: nr.info?.chain_hash || "",
        channelCount: nr.channels.length,
        totalLocalBalanceCkb: Math.round(shannonsToCkb(localSum) * 100) / 100,
        totalRemoteBalanceCkb: Math.round(shannonsToCkb(remoteSum) * 100) / 100,
        error: nr.error,
      };
    });

    const currency = probe.currency;
    const netName =
      currency === "Fibb"
        ? "CKB Mainnet"
        : currency === "Fibt"
          ? "CKB Testnet"
          : "CKB Devnet (Local 4-Node fnn v0.10.1)";

    return {
      mode: "live-fnn",
      liveAvailable: true,
      forcedMode: this.forcedMode,
      currency,
      networkLabel: `Live Fiber Network · ${netName}`,
      checkedAt: new Date().toISOString(),
      nodes: nodeViews,
      channels: channelViews,
      recentRpcTrace: this.recentTraces.slice(0, 30),
      customRpcConfig: { ...this.rpcUrls },
    };
  }

  /**
   * Check whether a payment_hash already has a Paid/Cancelled invoice on the active network,
   * so live-fnn checkout can rotate to a fresh encrypted vault for repeat buyers.
   * In hosted-sandbox mode, returns false so deterministic seeded vaults stay consistent
   * across multi-instance serverless containers on Vercel.
   */
  async isPaymentHashSpent(paymentHash: string): Promise<boolean> {
    const { mode } = await this.resolveMode();
    if (mode === "hosted-sandbox") {
      return false;
    }
    try {
      const creator = this.getClient("creator", 2000);
      const { result } = await creator.getInvoice(paymentHash);
      return result.status === "Paid" || result.status === "Cancelled" || result.status === "Expired";
    } catch {
      return false;
    }
  }

  /** Create or fetch an Open Fiber invoice bound to a drop's AES-256-GCM preimage P. */
  async createDropInvoice(params: {
    amountShannons: string;
    description: string;
    paymentPreimage: string;
    paymentHash: string;
  }): Promise<{
    mode: FiberMode;
    currency: string;
    invoice: string;
    qrDataUrl: string;
    paymentHash: string;
    expiresAt: string;
    rpcTrace: RpcTraceEntry[];
  }> {
    const { mode, probe } = await this.resolveMode();

    if (mode === "hosted-sandbox") {
      const created = this.sandbox.newInvoice({
        recipient: "creator",
        amountShannons: params.amountShannons,
        description: params.description,
        paymentPreimage: params.paymentPreimage,
        currency: "Fibt",
      });
      this.recordTrace(created.trace);
      const qrDataUrl = await generateInvoiceQrDataUrl(created.invoiceAddress);
      return {
        mode: "hosted-sandbox",
        currency: "Fibt",
        invoice: created.invoiceAddress,
        qrDataUrl,
        paymentHash: created.paymentHash,
        expiresAt: created.expiresAt,
        rpcTrace: [created.trace],
      };
    }

    const creator = this.getClient("creator");
    const traces: RpcTraceEntry[] = [];

    // Reuse an already-Open invoice if user refreshed before paying
    try {
      const existing = await creator.getInvoice(params.paymentHash);
      if (existing.result.status === "Open") {
        traces.push(existing.trace);
        const qrDataUrl = await generateInvoiceQrDataUrl(existing.result.invoice_address);
        return {
          mode: "live-fnn",
          currency: existing.result.invoice.currency || probe.currency,
          invoice: existing.result.invoice_address,
          qrDataUrl,
          paymentHash: ensure0x(params.paymentHash),
          expiresAt: new Date(Date.now() + 3600 * 1000).toISOString(),
          rpcTrace: traces,
        };
      }
    } catch {
      // Invoice does not exist yet — create a fresh one below
    }

    let currency: FnnCurrency = probe.currency;
    let createdRes;
    try {
      createdRes = await creator.newInvoice({
        amountShannons: params.amountShannons,
        currency,
        description: params.description,
        paymentPreimage: params.paymentPreimage,
        hashAlgorithm: "sha256",
        expirySeconds: 3600,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.toLowerCase().includes("currency") && currency !== "Fibt") {
        currency = "Fibt";
        createdRes = await creator.newInvoice({
          amountShannons: params.amountShannons,
          currency,
          description: params.description,
          paymentPreimage: params.paymentPreimage,
          hashAlgorithm: "sha256",
          expirySeconds: 3600,
        });
      } else {
        throw err;
      }
    }

    traces.push(createdRes.trace);
    const qrDataUrl = await generateInvoiceQrDataUrl(createdRes.result.invoice_address);

    return {
      mode: "live-fnn",
      currency,
      invoice: createdRes.result.invoice_address,
      qrDataUrl,
      paymentHash: ensure0x(
        createdRes.result.invoice?.data?.payment_hash || params.paymentHash
      ),
      expiresAt: new Date(Date.now() + 3600 * 1000).toISOString(),
      rpcTrace: traces,
    };
  }

  /**
   * Execute Fiber payment (via buyer node OR verify external wallet settlement),
   * retrieve atomic `payment_preimage`, and fan out instant multi-hop creator royalty splits.
   */
  async settleDropPurchase(params: {
    invoice: string;
    paymentHash: string;
    expectedPreimage: string;
    amountShannons: string;
    splits: SplitRecipient[];
    dropTitle: string;
    method?: "buyer-node" | "verify-external";
  }): Promise<{
    mode: FiberMode;
    paymentPreimage: string;
    latencyMs: number;
    feeShannons: string;
    routeHops: RouteHop[];
    splitPayouts: SplitPayout[];
    rpcTrace: RpcTraceEntry[];
  }> {
    const { mode, probe } = await this.resolveMode();
    const totalShannons = BigInt(params.amountShannons);
    const traces: RpcTraceEntry[] = [];

    if (mode === "hosted-sandbox") {
      if (params.method === "verify-external") {
        const check = this.sandbox.getInvoice(params.paymentHash);
        this.recordTrace(check.trace);
        if (!check.invoice || check.invoice.status !== "Paid") {
          throw new Error("INVOICE_UNPAID");
        }
      } else {
        // Rehydrate sandbox invoice if this request hit a fresh serverless container
        // (still strictly validates SHA256(expectedPreimage) === paymentHash!).
        this.sandbox.ensureInvoiceForStatelessPay({
          recipient: "creator",
          invoice: params.invoice,
          paymentHash: params.paymentHash,
          paymentPreimage: params.expectedPreimage,
          amountShannons: params.amountShannons,
          description: `Keydrop: ${params.dropTitle}`,
          currency: "Fibt",
        });
      }

      const paid = this.sandbox.sendPayment({
        sender: "buyer",
        invoice: params.invoice,
      });
      this.recordTraces(paid.traces);
      traces.push(...paid.traces);

      const preimage = paid.payment.paymentPreimage;
      if (!preimage) {
        throw new Error("Sandbox settlement did not yield payment_preimage");
      }

      const splitPayouts = this.executeSandboxSplits(
        totalShannons,
        params.splits,
        params.dropTitle,
        traces
      );

      return {
        mode: "hosted-sandbox",
        paymentPreimage: preimage,
        latencyMs: paid.payment.latencyMs,
        feeShannons: paid.payment.feeShannons.toString(),
        routeHops: paid.payment.routeHops,
        splitPayouts,
        rpcTrace: traces,
      };
    }

    // LIVE `fnn` v0.10.1 execution!
    const started = performance.now();
    const buyer = this.getClient("buyer", 8000);
    const creator = this.getClient("creator", 5000);

    let learnedPreimage: string | undefined;
    let feeShannons = "0";
    let routeHops: RouteHop[] = [];

    if (params.method === "verify-external") {
      const invRes = await creator.getInvoice(params.paymentHash);
      traces.push(invRes.trace);
      if (invRes.result.status !== "Paid") {
        throw new Error("INVOICE_UNPAID");
      }
      learnedPreimage = params.expectedPreimage;
    } else {
      const sendRes = await buyer.sendPayment({ invoice: params.invoice });
      traces.push(sendRes.trace);

      const payment = await this.pollLivePayment(
        buyer,
        sendRes.result.payment_hash || params.paymentHash,
        traces,
        8500
      );

      if (payment.status !== "Success") {
        throw new Error(
          `Fiber payment failed: ${payment.failed_error || payment.status}`
        );
      }

      learnedPreimage = payment.payment_preimage || undefined;
      if (!learnedPreimage) {
        throw new Error(
          "Fiber get_payment succeeded but omitted payment_preimage"
        );
      }

      // Cryptographically verify the preimage returned over the live Fiber HTLC wire!
      const verifiedHash = sha256Hex(learnedPreimage);
      if (verifiedHash.toLowerCase() !== ensure0x(params.paymentHash).toLowerCase()) {
        throw new Error(
          `Wire preimage mismatch: SHA256(${learnedPreimage}) != ${params.paymentHash}`
        );
      }

      feeShannons = fromHexToBigInt(payment.fee).toString();
      routeHops = await this.resolveLiveRouteHops({
        client: buyer,
        payment,
        senderRole: "buyer",
        recipientRole: "creator",
        amountShannons: params.amountShannons,
        probe,
        totalLatencyMs: Math.max(1, Math.round(performance.now() - started)),
        traces,
      });
    }

    const latencyMs = Math.max(1, Math.round(performance.now() - started));
    const splitPayouts = await this.executeLiveSplits(
      totalShannons,
      params.splits,
      params.dropTitle,
      probe.currency,
      traces
    );

    return {
      mode: "live-fnn",
      paymentPreimage: ensure0x(learnedPreimage),
      latencyMs,
      feeShannons,
      routeHops,
      splitPayouts,
      rpcTrace: traces,
    };
  }

  /** Hold Invoice Step 1: Create Hold Invoice (`payment_hash` only, NO preimage) and lock buyer HTLC! */
  async lockCommissionHoldInvoice(params: {
    amountShannons: string;
    paymentHash: string;
    description: string;
  }): Promise<{
    mode: FiberMode;
    holdInvoice: string;
    holdInvoiceQrDataUrl: string;
    paymentHash: string;
    latencyMs: number;
    feeShannons: string;
    routeHops: RouteHop[];
    rpcTrace: RpcTraceEntry[];
  }> {
    const { mode, probe } = await this.resolveMode();
    const traces: RpcTraceEntry[] = [];

    if (mode === "hosted-sandbox") {
      const inv = this.sandbox.newInvoice({
        recipient: "creator",
        amountShannons: params.amountShannons,
        paymentHash: params.paymentHash, // Hold invoice: hash only!
        description: params.description,
        currency: "Fibt",
      });
      this.recordTrace(inv.trace);
      traces.push(inv.trace);

      const locked = this.sandbox.sendPayment({
        sender: "buyer",
        invoice: inv.invoiceAddress,
      });
      this.recordTraces(locked.traces);
      traces.push(...locked.traces);

      const qrDataUrl = await generateInvoiceQrDataUrl(inv.invoiceAddress);
      return {
        mode: "hosted-sandbox",
        holdInvoice: inv.invoiceAddress,
        holdInvoiceQrDataUrl: qrDataUrl,
        paymentHash: inv.paymentHash,
        latencyMs: locked.payment.latencyMs,
        feeShannons: locked.payment.feeShannons.toString(),
        routeHops: locked.payment.routeHops,
        rpcTrace: traces,
      };
    }

    // LIVE `fnn` Hold Invoice lock
    const started = performance.now();
    const creator = this.getClient("creator", 6000);
    const buyer = this.getClient("buyer", 6000);

    const invRes = await creator.newInvoice({
      amountShannons: params.amountShannons,
      currency: probe.currency,
      description: params.description,
      paymentHash: params.paymentHash, // Omitting paymentPreimage => Hold Invoice!
      hashAlgorithm: "sha256",
      expirySeconds: 3600,
    });
    traces.push(invRes.trace);

    const holdInvoice = invRes.result.invoice_address;
    const sendRes = await buyer.sendPayment({ invoice: holdInvoice });
    traces.push(sendRes.trace);

    // Wait briefly for creator node to confirm HTLC Received (locked in-flight)
    let received = false;
    const deadline = Date.now() + 5500;
    while (Date.now() < deadline) {
      const check = await creator.getInvoice(params.paymentHash);
      if (check.result.status === "Received") {
        traces.push(check.trace);
        received = true;
        break;
      }
      if (check.result.status === "Cancelled" || check.result.status === "Expired") {
        traces.push(check.trace);
        throw new Error(`Hold invoice transitioned to ${check.result.status} before locking`);
      }
      await sleep(80);
    }

    if (!received) {
      throw new Error("Timed out waiting for Hold Invoice HTLC to reach Received state");
    }

    const payStatus = await buyer.getPayment(params.paymentHash);
    traces.push(payStatus.trace);

    const latencyMs = Math.max(1, Math.round(performance.now() - started));
    const qrDataUrl = await generateInvoiceQrDataUrl(holdInvoice);
    const routeHops = await this.resolveLiveRouteHops({
      client: buyer,
      payment: payStatus.result,
      senderRole: "buyer",
      recipientRole: "creator",
      amountShannons: params.amountShannons,
      probe,
      totalLatencyMs: latencyMs,
      traces,
    });

    return {
      mode: "live-fnn",
      holdInvoice,
      holdInvoiceQrDataUrl: qrDataUrl,
      paymentHash: ensure0x(params.paymentHash),
      latencyMs,
      feeShannons: fromHexToBigInt(payStatus.result.fee).toString(),
      routeHops,
      rpcTrace: traces,
    };
  }

  /** Hold Invoice Step 2: Creator delivers encrypted file & calls `settle_invoice(H, P)` atomically! */
  async settleCommissionHoldInvoice(params: {
    paymentHash: string;
    paymentPreimage: string;
    amountShannons?: string;
    description?: string;
    modeHint?: FiberMode;
  }): Promise<{
    mode: FiberMode;
    paymentPreimage: string;
    latencyMs: number;
    rpcTrace: RpcTraceEntry[];
  }> {
    const { mode: resolvedMode } = await this.resolveMode();
    const mode = params.modeHint ?? resolvedMode;
    const traces: RpcTraceEntry[] = [];

    if (mode === "hosted-sandbox") {
      this.sandbox.ensureHoldInvoiceLockedForStatelessAction({
        recipient: "creator",
        paymentHash: params.paymentHash,
        amountShannons: params.amountShannons ?? "25000000000",
        description: params.description ?? "Keydrop Hold Escrow",
        currency: "Fibt",
      });
      const settled = this.sandbox.settleHoldInvoice({
        paymentHash: params.paymentHash,
        paymentPreimage: params.paymentPreimage,
      });
      this.recordTraces(settled.traces);
      traces.push(...settled.traces);
      return {
        mode: "hosted-sandbox",
        paymentPreimage: ensure0x(params.paymentPreimage),
        latencyMs: 25,
        rpcTrace: traces,
      };
    }

    const started = performance.now();
    const creator = this.getClient("creator", 6000);
    const buyer = this.getClient("buyer", 6000);

    const settleRes = await creator.settleInvoice(
      params.paymentHash,
      params.paymentPreimage
    );
    traces.push(settleRes.trace);

    const payment = await this.pollLivePayment(buyer, params.paymentHash, traces, 7000);
    if (payment.status !== "Success") {
      throw new Error(
        `Hold Invoice settlement did not finalize on buyer node: ${payment.status} (${payment.failed_error || ""})`
      );
    }

    const learned = ensure0x(payment.payment_preimage || params.paymentPreimage);
    return {
      mode: "live-fnn",
      paymentPreimage: learned,
      latencyMs: Math.max(1, Math.round(performance.now() - started)),
      rpcTrace: traces,
    };
  }

  /** Hold Invoice Cancel: Creator calls `cancel_invoice(H)` for zero-fee instant buyer refund! */
  async cancelCommissionHoldInvoice(params: {
    paymentHash: string;
    amountShannons?: string;
    description?: string;
    modeHint?: FiberMode;
  }): Promise<{
    mode: FiberMode;
    rpcTrace: RpcTraceEntry[];
  }> {
    const { mode: resolvedMode } = await this.resolveMode();
    const mode = params.modeHint ?? resolvedMode;
    const traces: RpcTraceEntry[] = [];

    if (mode === "hosted-sandbox") {
      this.sandbox.ensureHoldInvoiceLockedForStatelessAction({
        recipient: "creator",
        paymentHash: params.paymentHash,
        amountShannons: params.amountShannons ?? "18000000000",
        description: params.description ?? "Keydrop Hold Escrow",
        currency: "Fibt",
      });
      const cancelled = this.sandbox.cancelHoldInvoice(params.paymentHash);
      this.recordTraces(cancelled.traces);
      traces.push(...cancelled.traces);
      return { mode: "hosted-sandbox", rpcTrace: traces };
    }

    const creator = this.getClient("creator", 6000);
    const cancelRes = await creator.cancelInvoice(params.paymentHash);
    traces.push(cancelRes.trace);
    return { mode: "live-fnn", rpcTrace: traces };
  }

  private async pollLivePayment(
    client: FnnClient,
    paymentHash: string,
    traces: RpcTraceEntry[],
    timeoutMs: number
  ): Promise<FnnPaymentResult> {
    const deadline = Date.now() + timeoutMs;
    let lastResult: FnnPaymentResult | null = null;
    let lastTrace: RpcTraceEntry | null = null;

    while (Date.now() < deadline) {
      const res = await client.getPayment(paymentHash);
      lastResult = res.result;
      lastTrace = res.trace;
      if (res.result.status === "Success" || res.result.status === "Failed") {
        traces.push(res.trace);
        return res.result;
      }
      await sleep(70);
    }

    if (lastTrace) traces.push(lastTrace);
    if (lastResult) return lastResult;
    throw new Error(`Timed out polling get_payment for ${paymentHash}`);
  }

  /**
   * Resolve live multi-hop route details.
   * Note: Release builds of `fnn` v0.10.1 omit `get_payment().routers` (gated by `debug_assertions`),
   * so we query `build_router` on the sender node to obtain authentic channel_outpoint + per-hop amounts!
   */
  private async resolveLiveRouteHops(params: {
    client: FnnClient;
    payment: FnnPaymentResult;
    senderRole: FiberNodeRole;
    recipientRole: FiberNodeRole;
    amountShannons: string;
    probe: ProbeCache;
    totalLatencyMs: number;
    traces: RpcTraceEntry[];
  }): Promise<RouteHop[]> {
    const mapped = this.mapLiveRouters(
      params.payment,
      params.senderRole,
      params.probe.rolesByPubkey,
      params.probe.pubkeysByRole,
      params.totalLatencyMs
    );
    if (mapped.length > 0) return mapped;

    const hubPk = params.probe.pubkeysByRole.hub;
    const recipientPk = params.probe.pubkeysByRole[params.recipientRole];
    const senderPk = params.probe.pubkeysByRole[params.senderRole] || "";
    const totalFee = fromHexToBigInt(params.payment.fee);

    if (hubPk && recipientPk && params.senderRole === "buyer" && params.recipientRole === "creator") {
      try {
        const built = await params.client.buildRouter({
          amountShannons: params.amountShannons,
          hopsInfo: [{ pubkey: hubPk }, { pubkey: recipientPk }],
        });
        params.traces.push(built.trace);
        const hops = built.result.router_hops || [];
        if (hops.length > 0) {
          const perHopLatency = Math.max(1, Math.round(params.totalLatencyMs / hops.length));
          let prevRole: FiberNodeRole = params.senderRole;
          let prevPk = senderPk;
          return hops.map((hop, idx) => {
            const nextPk = hop.target.toLowerCase();
            const nextRole =
              params.probe.rolesByPubkey.get(nextPk) ||
              (idx === hops.length - 1 ? params.recipientRole : "hub");
            const amt = fromHexToBigInt(hop.amount_received);
            const hopFee = idx === 0 && hops.length > 1 ? totalFee : 0n;
            const entry: RouteHop = {
              fromNode: prevRole,
              toNode: nextRole,
              fromPubkey: prevPk,
              toPubkey: nextPk,
              channelId: hop.channel_outpoint?.tx_hash || `hop-${idx + 1}`,
              amountShannons: amt.toString(),
              feeShannons: hopFee.toString(),
              latencyMs: perHopLatency,
            };
            prevRole = nextRole;
            prevPk = nextPk;
            return entry;
          });
        }
      } catch {
        // Fallback below if channel momentarily lacks outbound liquidity for build_router probe
      }
    }

    // Minimal accurate hop summary using verified live node pubkeys & measured fee
    const amountBig = BigInt(params.amountShannons);
    if (hubPk && recipientPk && params.senderRole === "buyer" && params.recipientRole === "creator") {
      const half = Math.max(1, Math.round(params.totalLatencyMs / 2));
      return [
        {
          fromNode: "buyer",
          toNode: "hub",
          fromPubkey: senderPk,
          toPubkey: hubPk,
          channelId: "live-channel-buyer-hub",
          amountShannons: (amountBig + totalFee).toString(),
          feeShannons: totalFee.toString(),
          latencyMs: half,
        },
        {
          fromNode: "hub",
          toNode: "creator",
          fromPubkey: hubPk,
          toPubkey: recipientPk,
          channelId: "live-channel-hub-creator",
          amountShannons: amountBig.toString(),
          feeShannons: "0",
          latencyMs: Math.max(1, params.totalLatencyMs - half),
        },
      ];
    }

    return [];
  }

  private mapLiveRouters(
    payment: FnnPaymentResult,
    senderRole: FiberNodeRole,
    rolesByPubkey: Map<string, FiberNodeRole>,
    pubkeysByRole: Partial<Record<FiberNodeRole, string>>,
    totalLatencyMs: number
  ): RouteHop[] {
    const firstRoute = payment.routers?.[0]?.nodes || [];
    if (firstRoute.length === 0) {
      return [];
    }

    const hops: RouteHop[] = [];
    let prevRole: FiberNodeRole = senderRole;
    let prevPubkey = pubkeysByRole[senderRole] || "";
    const perHopLatency = Math.max(1, Math.round(totalLatencyMs / firstRoute.length));
    const totalFee = fromHexToBigInt(payment.fee);

    for (let i = 0; i < firstRoute.length; i++) {
      const node = firstRoute[i];
      const nextPk = (node.pubkey || "").toLowerCase();
      const nextRole = rolesByPubkey.get(nextPk) || (i === firstRoute.length - 1 ? "creator" : "hub");
      const hopAmt = fromHexToBigInt(node.amount);
      const hopFee = i === 0 && firstRoute.length > 1 ? totalFee : 0n;

      hops.push({
        fromNode: prevRole,
        toNode: nextRole,
        fromPubkey: prevPubkey,
        toPubkey: nextPk,
        channelId: node.channel_outpoint?.tx_hash || `hop-${i + 1}`,
        amountShannons: hopAmt.toString(),
        feeShannons: hopFee.toString(),
        latencyMs: perHopLatency,
      });

      prevRole = nextRole;
      prevPubkey = nextPk;
    }

    return hops;
  }

  private computeSplitAmounts(
    totalShannons: bigint,
    splits: SplitRecipient[]
  ): Array<{ recipient: SplitRecipient; amountShannons: bigint }> {
    const results: Array<{ recipient: SplitRecipient; amountShannons: bigint }> = [];
    let allocated = 0n;
    let creatorIndex = 0;

    for (let i = 0; i < splits.length; i++) {
      const r = splits[i];
      if (r.role === "creator") creatorIndex = i;
      const share = (totalShannons * BigInt(r.percentage)) / 100n;
      allocated += share;
      results.push({ recipient: r, amountShannons: share });
    }

    // Assign any rounding remainder shannons to primary creator
    const remainder = totalShannons - allocated;
    if (results[creatorIndex] && remainder > 0n) {
      results[creatorIndex].amountShannons += remainder;
    }

    return results;
  }

  private executeSandboxSplits(
    totalShannons: bigint,
    splits: SplitRecipient[],
    dropTitle: string,
    traces: RpcTraceEntry[]
  ): SplitPayout[] {
    const shares = this.computeSplitAmounts(totalShannons, splits);
    const payouts: SplitPayout[] = [];

    for (const { recipient, amountShannons } of shares) {
      const amountCkb = Math.round(shannonsToCkb(amountShannons) * 10000) / 10000;
      if (recipient.nodeRole === "creator" || amountShannons <= 0n) {
        payouts.push({
          recipientId: recipient.id,
          role: recipient.role,
          name: recipient.name,
          handle: recipient.handle,
          nodeRole: recipient.nodeRole,
          percentage: recipient.percentage,
          amountCkb,
          amountShannons: amountShannons.toString(),
          amountUsd: ckbToUsd(amountCkb),
          status: "retained",
          latencyMs: 0,
          feeShannons: "0",
        });
        continue;
      }

      const splitSecret = sha256Hex(
        Buffer.from(`split:${recipient.id}:${Date.now()}:${Math.random()}`)
      );
      const inv = this.sandbox.newInvoice({
        recipient: recipient.nodeRole,
        amountShannons,
        paymentPreimage: splitSecret,
        description: `Keydrop split (${recipient.percentage}% ${recipient.role}): ${dropTitle}`,
        currency: "Fibt",
      });
      this.recordTrace(inv.trace);
      traces.push(inv.trace);

      const paid = this.sandbox.sendPayment({
        sender: "creator",
        invoice: inv.invoiceAddress,
      });
      this.recordTraces(paid.traces);
      traces.push(...paid.traces);

      payouts.push({
        recipientId: recipient.id,
        role: recipient.role,
        name: recipient.name,
        handle: recipient.handle,
        nodeRole: recipient.nodeRole,
        percentage: recipient.percentage,
        amountCkb,
        amountShannons: amountShannons.toString(),
        amountUsd: ckbToUsd(amountCkb),
        status: "settled",
        paymentHash: inv.paymentHash,
        latencyMs: paid.payment.latencyMs,
        feeShannons: paid.payment.feeShannons.toString(),
      });
    }

    return payouts;
  }

  private async executeLiveSplits(
    totalShannons: bigint,
    splits: SplitRecipient[],
    dropTitle: string,
    currency: FnnCurrency,
    traces: RpcTraceEntry[]
  ): Promise<SplitPayout[]> {
    const shares = this.computeSplitAmounts(totalShannons, splits);
    const creatorClient = this.getClient("creator", 6000);
    const payouts: SplitPayout[] = [];

    for (const { recipient, amountShannons } of shares) {
      const amountCkb = Math.round(shannonsToCkb(amountShannons) * 10000) / 10000;

      if (recipient.nodeRole === "creator" || amountShannons <= 0n) {
        payouts.push({
          recipientId: recipient.id,
          role: recipient.role,
          name: recipient.name,
          handle: recipient.handle,
          nodeRole: recipient.nodeRole,
          percentage: recipient.percentage,
          amountCkb,
          amountShannons: amountShannons.toString(),
          amountUsd: ckbToUsd(amountCkb),
          status: "retained",
          latencyMs: 0,
          feeShannons: "0",
        });
        continue;
      }

      const splitStart = performance.now();
      try {
        const targetClient = this.getClient(recipient.nodeRole, 5000);
        const invRes = await targetClient.newInvoice({
          amountShannons,
          currency,
          description: `Keydrop royalty (${recipient.percentage}%): ${dropTitle}`,
          hashAlgorithm: "sha256",
          expirySeconds: 600,
        });
        traces.push(invRes.trace);

        const sendRes = await creatorClient.sendPayment({
          invoice: invRes.result.invoice_address,
        });
        traces.push(sendRes.trace);

        const splitHash =
          sendRes.result.payment_hash ||
          invRes.result.invoice?.data?.payment_hash ||
          "";
        const settled = await this.pollLivePayment(
          creatorClient,
          splitHash,
          traces,
          6000
        );

        payouts.push({
          recipientId: recipient.id,
          role: recipient.role,
          name: recipient.name,
          handle: recipient.handle,
          nodeRole: recipient.nodeRole,
          percentage: recipient.percentage,
          amountCkb,
          amountShannons: amountShannons.toString(),
          amountUsd: ckbToUsd(amountCkb),
          status: settled.status === "Success" ? "settled" : "failed",
          paymentHash: splitHash,
          latencyMs: Math.max(1, Math.round(performance.now() - splitStart)),
          feeShannons: fromHexToBigInt(settled.fee).toString(),
        });
      } catch {
        payouts.push({
          recipientId: recipient.id,
          role: recipient.role,
          name: recipient.name,
          handle: recipient.handle,
          nodeRole: recipient.nodeRole,
          percentage: recipient.percentage,
          amountCkb,
          amountShannons: amountShannons.toString(),
          amountUsd: ckbToUsd(amountCkb),
          status: "failed",
          latencyMs: Math.max(1, Math.round(performance.now() - splitStart)),
          feeShannons: "0",
        });
      }
    }

    return payouts;
  }
}

declare global {
  var __keydropFiberService: FiberService | undefined;
}

export function getFiberService(): FiberService {
  if (!globalThis.__keydropFiberService) {
    globalThis.__keydropFiberService = new FiberService();
  }
  return globalThis.__keydropFiberService;
}
