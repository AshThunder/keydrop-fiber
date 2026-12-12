"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowCounterClockwise,
  ArrowsClockwise,
  ArrowsLeftRight,
  Broadcast,
  CheckCircle,
  Cpu,
  HardDrives,
  Lightning,
  Plug,
  ShieldCheck,
  SlidersHorizontal,
  WarningCircle,
} from "@phosphor-icons/react";
import type {
  FiberChannelView,
  FiberMode,
  FiberNodeRole,
  FiberNodeView,
  FiberTopologySnapshot,
  PurchaseReceipt,
} from "@/lib/types";
import {
  cleanTitle,
  formatCkb,
  formatFeeUsd,
  formatShannonsAsCkb,
  formatTimestamp,
  formatUsd,
  NODE_ROLE_LABELS,
  truncateHex,
} from "@/components/format";
import { useFiberMode } from "@/components/layout/FiberModeContext";
import { RpcTraceAccordion } from "@/components/shared/RpcTraceAccordion";

export interface NetworkStatusPayload extends FiberTopologySnapshot {
  recentReceipts: PurchaseReceipt[];
}

const NODE_ORDER: FiberNodeRole[] = ["buyer", "hub", "creator", "collaborator"];

function NodeCard({ node }: { node: FiberNodeView }) {
  const totalBalance = node.totalLocalBalanceCkb + node.totalRemoteBalanceCkb;
  const localPct =
    totalBalance > 0
      ? Math.round((node.totalLocalBalanceCkb / totalBalance) * 100)
      : 50;

  return (
    <div
      className={`flex flex-col justify-between rounded-xl border p-4 ${
        node.reachable
          ? "border-border-strong bg-surface"
          : "border-rose-500/35 bg-surface/70"
      }`}
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-text-primary">
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${
                node.reachable ? "bg-emerald-400" : "bg-rose-400"
              }`}
            />
            <span>{NODE_ROLE_LABELS[node.role]}</span>
          </span>
          <span className="rounded-full border border-border-subtle bg-canvas px-2 py-0.5 font-mono text-[10px] text-text-secondary">
            {node.version ? node.version.split("-")[0] : "offline"}
          </span>
        </div>

        <p className="mt-2 truncate font-mono text-[11px] text-text-secondary">
          {node.rpcUrl}
        </p>
        <p className="mt-1 truncate font-mono text-[11px] text-text-muted tabular-nums">
          ID: {node.nodeId ? truncateHex(node.nodeId, 10, 8) : "unreachable"}
        </p>
      </div>

      <div className="mt-4 border-t border-border-subtle pt-3">
        <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
          <span className="text-emerald-300">
            Local {formatCkb(Math.round(node.totalLocalBalanceCkb * 100) / 100)}
          </span>
          <span className="text-text-secondary">
            Remote {formatCkb(Math.round(node.totalRemoteBalanceCkb * 100) / 100)}
          </span>
        </div>
        <div className="mt-1.5 flex h-1.5 w-full overflow-hidden rounded-full bg-canvas">
          <div
            style={{ width: `${localPct}%` }}
            className="bg-emerald-500 transition-all duration-300"
          />
          <div
            style={{ width: `${100 - localPct}%` }}
            className="bg-zinc-600 transition-all duration-300"
          />
        </div>
        <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-text-muted tabular-nums">
          <span>
            {node.channelCount} {node.channelCount === 1 ? "channel" : "channels"}
          </span>
          <span>{node.reachable ? "Ready" : "Unreachable"}</span>
        </div>
      </div>
    </div>
  );
}

function ChannelRow({ channel }: { channel: FiberChannelView }) {
  const cap = channel.localBalanceCkb + channel.remoteBalanceCkb;
  const localPct = cap > 0 ? Math.round((channel.localBalanceCkb / cap) * 100) : 50;
  const isReady = channel.state.toLowerCase().includes("ready");

  return (
    <div className="rounded-xl border border-border-subtle bg-canvas p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-mono text-xs font-medium text-text-primary">
          <span>{NODE_ROLE_LABELS[channel.fromNode]}</span>
          <ArrowsLeftRight size={14} className="text-emerald-400" />
          <span>{NODE_ROLE_LABELS[channel.toNode]}</span>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] ${
              isReady
                ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                : "border-amber-500/35 bg-amber-500/10 text-amber-300"
            }`}
          >
            {channel.state}
          </span>
          {channel.pendingTlcs > 0 ? (
            <span className="rounded-full border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 font-mono text-[11px] text-amber-300 tabular-nums">
              {channel.pendingTlcs} pending TLC
            </span>
          ) : null}
        </div>
      </div>

      {/* Liquidity Split Bar */}
      <div className="mt-3">
        <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
          <span className="text-emerald-300">
            Outbound: {formatCkb(Math.round(channel.localBalanceCkb * 100) / 100)} ({localPct}%)
          </span>
          <span className="text-text-secondary">
            Inbound: {formatCkb(Math.round(channel.remoteBalanceCkb * 100) / 100)} ({100 - localPct}%)
          </span>
        </div>
        <div className="mt-1.5 flex h-2 w-full overflow-hidden rounded-full bg-surface">
          <div
            style={{ width: `${localPct}%` }}
            className="bg-emerald-500 transition-all duration-300"
          />
          <div
            style={{ width: `${100 - localPct}%` }}
            className="bg-zinc-600 transition-all duration-300"
          />
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-text-muted tabular-nums">
        <span>Channel: {truncateHex(channel.channelId, 10, 8)}</span>
        <span>Capacity: {formatCkb(Math.round(channel.capacityCkb * 100) / 100)}</span>
        <span>Fee Rate: {channel.feeRateMilliShannons} ppm</span>
      </div>
    </div>
  );
}

export function NetworkInspectorClient({
  initialData,
}: {
  initialData: NetworkStatusPayload;
}) {
  const { setModeFromSnapshot } = useFiberMode();
  const [data, setData] = useState<NetworkStatusPayload>(initialData);
  const [autoPoll, setAutoPoll] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  const [rpcUrls, setRpcUrls] = useState<Record<FiberNodeRole, string>>({
    buyer: initialData.customRpcConfig?.buyer ?? "http://127.0.0.1:8227",
    hub: initialData.customRpcConfig?.hub ?? "http://127.0.0.1:8228",
    creator: initialData.customRpcConfig?.creator ?? "http://127.0.0.1:8229",
    collaborator:
      initialData.customRpcConfig?.collaborator ?? "http://127.0.0.1:8230",
  });

  const syncHeaderFromPayload = useCallback(
    (payload: FiberTopologySnapshot) => {
      const reachable = payload.nodes.find((n) => n.reachable && n.version);
      setModeFromSnapshot(payload.mode, reachable?.version);
    },
    [setModeFromSnapshot]
  );

  const fetchStatus = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/fiber/status", { cache: "no-store" });
      if (!res.ok) throw new Error(`Status check failed (${res.status})`);
      const next = (await res.json()) as NetworkStatusPayload;
      setData(next);
      syncHeaderFromPayload(next);
    } catch (err) {
      setStatusBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Unable to refresh Fiber topology",
      });
    } finally {
      setRefreshing(false);
    }
  }, [syncHeaderFromPayload]);

  useEffect(() => {
    syncHeaderFromPayload(initialData);
  }, [initialData, syncHeaderFromPayload]);

  useEffect(() => {
    if (!autoPoll) return;
    const timer = setInterval(() => {
      void fetchStatus();
    }, 5000);
    return () => clearInterval(timer);
  }, [autoPoll, fetchStatus]);

  const applyConfig = async (payload: {
    forcedMode?: "auto" | FiberMode;
    rpcUrls?: Partial<Record<FiberNodeRole, string>>;
    resetSandbox?: boolean;
    resetStore?: boolean;
    successMessage: string;
  }) => {
    setSavingConfig(true);
    setStatusBanner(null);
    try {
      const res = await fetch("/api/fiber/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          forcedMode: payload.forcedMode,
          rpcUrls: payload.rpcUrls,
          resetSandbox: payload.resetSandbox,
          resetStore: payload.resetStore,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Failed to update Fiber configuration");
      }
      await fetchStatus();
      setStatusBanner({ tone: "ok", text: payload.successMessage });
    } catch (err) {
      setStatusBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Configuration update failed",
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const orderedNodes = useMemo(() => {
    return NODE_ORDER.map((role) => data.nodes.find((n) => n.role === role)).filter(
      (n): n is FiberNodeView => Boolean(n)
    );
  }, [data.nodes]);

  const reachableCount = orderedNodes.filter((n) => n.reachable).length;
  const totalChannelCapacityCkb = useMemo(
    () => data.channels.reduce((acc, ch) => acc + ch.capacityCkb, 0),
    [data.channels]
  );
  const totalVolumeCkb = useMemo(
    () => data.recentReceipts.reduce((acc, r) => acc + r.amountCkb, 0),
    [data.recentReceipts]
  );

  const isLiveMode = data.mode === "live-fnn";

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-10 sm:px-6 lg:px-8">
      {/* Page Header + Live Controls */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-semibold tracking-tight text-text-primary sm:text-4xl">
            Fiber Payment Rail &amp; Transparency Inspector
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-text-secondary">
            Under-the-hood view of the 4-node Nervos CKB Fiber channels powering Keydrop&apos;s sub-cent payouts, live JSON-RPC wire traces, and execution-mode controls.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setAutoPoll((prev) => !prev)}
            className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors ${
              autoPoll
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                : "border-border-strong bg-surface text-text-secondary hover:text-text-primary"
            }`}
          >
            <Broadcast size={15} />
            <span>{autoPoll ? "Auto-Poll: ON (5s)" : "Auto-Poll: OFF"}</span>
          </button>

          <button
            type="button"
            disabled={refreshing}
            onClick={() => void fetchStatus()}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-60"
          >
            <ArrowsClockwise size={15} className={refreshing ? "animate-spin" : ""} />
            <span>{refreshing ? "Refreshing..." : "Refresh Topology"}</span>
          </button>
        </div>
      </div>

      {/* Status Notification */}
      {statusBanner ? (
        <div
          className={`mt-6 flex items-center gap-2.5 rounded-lg border px-4 py-3 text-xs ${
            statusBanner.tone === "ok"
              ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-200"
              : "border-rose-500/35 bg-rose-500/10 text-rose-200"
          }`}
        >
          {statusBanner.tone === "ok" ? (
            <CheckCircle size={16} weight="fill" className="shrink-0 text-emerald-400" />
          ) : (
            <WarningCircle size={16} className="shrink-0 text-rose-400" />
          )}
          <span>{statusBanner.text}</span>
        </div>
      ) : null}

      {/* Top Telemetry Strip */}
      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border-subtle bg-surface p-5">
          <p className="font-mono text-xs text-text-muted">Active Execution Mode</p>
          <div className="mt-2 flex items-center gap-2">
            <span
              aria-hidden="true"
              className={`h-2.5 w-2.5 rounded-full ${
                isLiveMode ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
            <p className="font-mono text-lg font-semibold text-text-primary">
              {isLiveMode ? "LIVE FNN" : "HOSTED SANDBOX"}
            </p>
          </div>
          <p className="mt-1 font-mono text-[11px] text-text-secondary">
            {data.networkLabel} ({data.currency})
          </p>
        </div>

        <div className="rounded-xl border border-border-subtle bg-surface p-5">
          <p className="font-mono text-xs text-text-muted">Mesh Nodes Online</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-text-primary tabular-nums">
            {reachableCount} / {orderedNodes.length}
          </p>
          <p className="mt-1 font-mono text-[11px] text-text-secondary">
            Checked {formatTimestamp(data.checkedAt)}
          </p>
        </div>

        <div className="rounded-xl border border-border-subtle bg-surface p-5">
          <p className="font-mono text-xs text-text-muted">Active Channel Liquidity</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-emerald-400 tabular-nums">
            {formatCkb(Math.round(totalChannelCapacityCkb))}
          </p>
          <p className="mt-1 font-mono text-[11px] text-text-secondary tabular-nums">
            {data.channels.length} ready {data.channels.length === 1 ? "channel" : "channels"}
          </p>
        </div>

        <div className="rounded-xl border border-border-subtle bg-surface p-5">
          <p className="font-mono text-xs text-text-muted">Recent Routed Volume</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-text-primary tabular-nums">
            {formatCkb(Math.round(totalVolumeCkb * 100) / 100)}
          </p>
          <p className="mt-1 font-mono text-[11px] text-text-secondary tabular-nums">
            {data.recentReceipts.length} settled{" "}
            {data.recentReceipts.length === 1 ? "receipt" : "receipts"} ({formatUsd(totalVolumeCkb * 0.01)})
          </p>
        </div>
      </div>

      {/* 4-Node Multi-Hop Visual Topology */}
      <section className="mt-8 rounded-xl border border-border-subtle bg-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <HardDrives size={18} className="text-emerald-400" />
            <h2 className="text-base font-semibold text-text-primary">
              4-Node Multi-Hop Fiber Topology
            </h2>
          </div>
          <span className="font-mono text-xs text-text-secondary">
            Buyer (:8227) &lt;-&gt; LSP Hub (:8228) &lt;-&gt; Creator (:8229) &lt;-&gt; Collaborator (:8230)
          </span>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {orderedNodes.map((node) => (
            <NodeCard key={node.role} node={node} />
          ))}
        </div>

        {/* Live Payment Channels */}
        <div className="mt-6 border-t border-border-subtle pt-6">
          <h3 className="text-sm font-semibold text-text-primary">
            Payment Channels ({data.channels.length})
          </h3>
          {data.channels.length === 0 ? (
            <p className="mt-3 text-xs text-text-secondary">
              No active payment channels reported. Verify local fnn daemons or switch to Hosted Sandbox mode below.
            </p>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
              {data.channels.map((channel) => (
                <ChannelRow
                  key={`${channel.fromNode}-${channel.toNode}-${channel.channelId}`}
                  channel={channel}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Mandatory Transparency & Mode Switch Panel */}
      <section className="mt-8 rounded-xl border border-border-subtle bg-surface p-6">
        <div className="flex items-center gap-2">
          <SlidersHorizontal size={18} className="text-emerald-400" />
          <h2 className="text-base font-semibold text-text-primary">
            Execution Transparency &amp; Mode Controls
          </h2>
        </div>

        {/* 3-Column Explicit Truth Matrix */}
        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-xl border border-emerald-500/30 bg-canvas p-4">
            <div className="flex items-center gap-2 font-mono text-xs font-semibold text-emerald-300">
              <ShieldCheck size={16} weight="fill" />
              <span>Always-Live Real Cryptography</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-text-secondary">
              Every drop and commission uses real AES-256-GCM encryption into .keydrop.enc files, real SHA-256 preimage hash commitments, and live browser WebCrypto SubtleCrypto decryption in both modes.
            </p>
          </div>

          <div className="rounded-xl border border-border-subtle bg-canvas p-4">
            <div className="flex items-center gap-2 font-mono text-xs font-semibold text-text-primary">
              <Lightning size={16} className="text-emerald-400" />
              <span>Live fnn v0.10.1 RPC Mode</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-text-secondary">
              Connects over JSON-RPC to 4 running Nervos CKB Fiber nodes (ports 8227 to 8230) executing real new_invoice, send_payment, build_router, settle_invoice, and cancel_invoice calls on CKB devnet.
            </p>
          </div>

          <div className="rounded-xl border border-amber-500/30 bg-canvas p-4">
            <div className="flex items-center gap-2 font-mono text-xs font-semibold text-amber-300">
              <Cpu size={16} />
              <span>Hosted Sandbox Mode</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-text-secondary">
              Used automatically on stateless cloud deployments (or when selected below) when local fnn ports are unreachable. Simulates channel liquidity and HTLC hops while keeping encryption and WebCrypto 100% live.
            </p>
          </div>
        </div>

        {/* Mode Switcher + Custom External fnn Endpoints */}
        <div className="mt-6 grid grid-cols-1 gap-6 border-t border-border-subtle pt-6 lg:grid-cols-12">
          {/* Left: Mode Selector + Reset Buttons */}
          <div className="space-y-5 lg:col-span-5">
            <div>
              <p className="text-xs font-medium text-text-primary">
                Select Fiber Execution Mode (Currently:{" "}
                <span className="font-mono text-emerald-400">{data.forcedMode}</span>)
              </p>
              <div className="mt-2.5 grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "auto", label: "Auto-Detect" },
                    { id: "live-fnn", label: "Live fnn" },
                    { id: "hosted-sandbox", label: "Sandbox" },
                  ] as const
                ).map((opt) => {
                  const active = data.forcedMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={savingConfig}
                      onClick={() =>
                        void applyConfig({
                          forcedMode: opt.id,
                          successMessage: `Execution mode switched to "${opt.label}".`,
                        })
                      }
                      className={`whitespace-nowrap rounded-lg border px-3 py-2.5 font-mono text-xs font-medium transition-colors ${
                        active
                          ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                          : "border-border-strong bg-canvas text-text-secondary hover:text-text-primary"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-[11px] text-text-muted">
                Live local fnn availability detected:{" "}
                <strong className="font-mono text-text-secondary">
                  {data.liveAvailable ? "ONLINE" : "UNREACHABLE"}
                </strong>
              </p>
            </div>

            <div className="border-t border-border-subtle pt-4">
              <p className="text-xs font-medium text-text-primary">Demo State Maintenance</p>
              <div className="mt-2.5 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={() =>
                    void applyConfig({
                      resetSandbox: true,
                      successMessage: "Sandbox channel balances and trace history reset.",
                    })
                  }
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-border-strong bg-canvas px-3.5 py-2 text-xs font-medium text-text-primary hover:bg-elevated disabled:opacity-60"
                >
                  <ArrowCounterClockwise size={14} />
                  <span>Reset Sandbox Channels</span>
                </button>

                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={() =>
                    void applyConfig({
                      resetStore: true,
                      successMessage:
                        "Demo drops catalog and Hold-Invoice commissions reseeded.",
                    })
                  }
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-border-strong bg-canvas px-3.5 py-2 text-xs font-medium text-text-primary hover:bg-elevated disabled:opacity-60"
                >
                  <ArrowCounterClockwise size={14} />
                  <span>Reset Demo Catalog</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right: Custom External fnn RPC URLs */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void applyConfig({
                rpcUrls,
                successMessage: "Custom fnn RPC endpoints saved and probed.",
              });
            }}
            className="rounded-xl border border-border-subtle bg-canvas p-4 lg:col-span-7"
          >
            <div className="flex items-center gap-2">
              <Plug size={16} className="text-emerald-400" />
              <p className="text-xs font-semibold text-text-primary">
                Connect Custom External fnn JSON-RPC Endpoints
              </p>
            </div>
            <p className="mt-1 text-xs text-text-secondary">
              Point Keydrop to your own local, Docker, or remote Fiber testnet nodes.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {NODE_ORDER.map((role) => (
                <div key={role} className="flex flex-col gap-1.5">
                  <label
                    htmlFor={`rpc-url-${role}`}
                    className="text-[11px] font-medium text-text-primary"
                  >
                    {NODE_ROLE_LABELS[role]} RPC URL
                  </label>
                  <input
                    id={`rpc-url-${role}`}
                    type="url"
                    required
                    value={rpcUrls[role]}
                    onChange={(e) =>
                      setRpcUrls((prev) => ({ ...prev, [role]: e.target.value }))
                    }
                    className="rounded-lg border border-border-strong bg-surface px-3 py-2 font-mono text-xs text-text-primary focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              ))}
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="submit"
                disabled={savingConfig}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-60"
              >
                <span>{savingConfig ? "Probing Nodes..." : "Save & Probe RPC Endpoints"}</span>
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* Recent Settled Receipts Table */}
      <section className="mt-8 rounded-xl border border-border-subtle bg-surface p-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-text-primary">
            Recent Settled Receipts
          </h2>
          <span className="font-mono text-xs text-text-secondary tabular-nums">
            {data.recentReceipts.length} recorded
          </span>
        </div>

        {data.recentReceipts.length === 0 ? (
          <p className="mt-4 text-sm text-text-secondary">
            No receipts settled in this session yet. Unlock any encrypted drop to inspect live HTLC settlement hops and preimage verification here.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-lg border border-border-subtle bg-canvas">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead>
                <tr className="border-b border-border-subtle bg-elevated/60 font-mono text-[11px] text-text-secondary">
                  <th className="px-4 py-3 font-medium">Release</th>
                  <th className="px-4 py-3 font-medium">Amount</th>
                  <th className="px-4 py-3 font-medium">Mode</th>
                  <th className="px-4 py-3 font-medium">Latency / Fee</th>
                  <th className="px-4 py-3 font-medium">Decryption Preimage</th>
                  <th className="px-4 py-3 font-medium text-right">Settled</th>
                </tr>
              </thead>
              <tbody>
                {data.recentReceipts.map((r, idx) => (
                  <tr
                    key={r.receiptId}
                    className={idx > 0 ? "border-t border-border-subtle/60" : ""}
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium text-text-primary">
                        {cleanTitle(r.dropTitle)}
                      </p>
                      {r.chapterTitle ? (
                        <p className="font-mono text-[11px] text-text-muted">
                          {cleanTitle(r.chapterTitle)}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums">
                      <span className="text-text-primary">{formatUsd(r.amountUsd)}</span>
                      <span className="ml-1.5 text-emerald-400">
                        ({formatCkb(r.amountCkb)})
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] ${
                          r.mode === "live-fnn"
                            ? "bg-emerald-500/10 text-emerald-300"
                            : "bg-amber-500/10 text-amber-300"
                        }`}
                      >
                        {r.mode}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-text-secondary tabular-nums">
                      {r.latencyMs} ms / {formatShannonsAsCkb(r.feeShannons)} (
                      {formatFeeUsd(r.feeShannons)})
                    </td>
                    <td className="px-4 py-3 font-mono text-emerald-300 tabular-nums">
                      {truncateHex(r.paymentPreimage, 10, 8)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-text-muted tabular-nums">
                      {formatTimestamp(r.settledAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Live fnn JSON-RPC Wire Trace Feed */}
      <div className="mt-8">
        <RpcTraceAccordion
          entries={data.recentRpcTrace}
          title="Recent fnn JSON-RPC Wire Trace Feed"
          defaultOpen
        />
      </div>
    </div>
  );
}
