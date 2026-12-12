"use client";

import { useState } from "react";
import { CaretDown, CaretRight, CheckCircle, TerminalWindow, WarningCircle } from "@phosphor-icons/react";
import type { RpcTraceEntry } from "@/lib/types";
import { formatTimestamp, NODE_ROLE_LABELS } from "@/components/format";

export function RpcTraceAccordion({
  entries,
  title = "Live fnn JSON-RPC Wire Trace",
  defaultOpen = false,
}: {
  entries: RpcTraceEntry[];
  title?: string;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  if (entries.length === 0) {
    return null;
  }

  const toggleItem = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="rounded-xl border border-border-subtle bg-surface">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-elevated/50"
      >
        <div className="flex items-center gap-2.5">
          <TerminalWindow size={18} className="text-accent" />
          <span className="text-sm font-medium text-text-primary">{title}</span>
          <span className="rounded-full border border-border-subtle bg-elevated px-2 py-0.5 font-mono text-xs text-text-secondary tabular-nums">
            {entries.length} {entries.length === 1 ? "call" : "calls"}
          </span>
        </div>
        {open ? (
          <CaretDown size={16} className="text-text-secondary" />
        ) : (
          <CaretRight size={16} className="text-text-secondary" />
        )}
      </button>

      {open ? (
        <div className="border-t border-border-subtle p-3">
          <div className="flex flex-col gap-2">
            {entries.map((entry) => {
              const isExpanded = Boolean(expandedIds[entry.id]);
              return (
                <div
                  key={entry.id}
                  className="overflow-hidden rounded-lg border border-border-subtle bg-canvas"
                >
                  <button
                    type="button"
                    onClick={() => toggleItem(entry.id)}
                    className="flex w-full flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-surface"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      {entry.ok ? (
                        <CheckCircle size={15} className="text-emerald-400" />
                      ) : (
                        <WarningCircle size={15} className="text-rose-400" />
                      )}
                      <span className="font-mono text-xs font-medium text-text-primary">
                        {entry.method}
                      </span>
                      <span className="rounded-full bg-elevated px-2 py-0.5 font-mono text-[11px] text-text-secondary">
                        {NODE_ROLE_LABELS[entry.node]}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[11px] ${
                          entry.mode === "live-fnn"
                            ? "bg-emerald-500/10 text-emerald-300"
                            : "bg-amber-500/10 text-amber-300"
                        }`}
                      >
                        {entry.mode === "live-fnn" ? "live-fnn" : "sandbox"}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-xs text-text-secondary tabular-nums">
                      <span>{entry.durationMs} ms</span>
                      <span>{formatTimestamp(entry.timestamp)}</span>
                      {isExpanded ? <CaretDown size={14} /> : <CaretRight size={14} />}
                    </div>
                  </button>

                  {isExpanded ? (
                    <div className="grid grid-cols-1 gap-3 border-t border-border-subtle bg-canvas p-3 lg:grid-cols-2">
                      <div>
                        <p className="mb-1.5 font-mono text-[11px] text-text-secondary">
                          RPC Request
                        </p>
                        <pre className="max-h-56 overflow-auto rounded-lg border border-border-subtle bg-surface p-2.5 font-mono text-[11px] leading-relaxed text-text-secondary">
                          {JSON.stringify(entry.request, null, 2)}
                        </pre>
                      </div>
                      <div>
                        <p className="mb-1.5 font-mono text-[11px] text-text-secondary">
                          RPC Response
                        </p>
                        <pre className="max-h-56 overflow-auto rounded-lg border border-border-subtle bg-surface p-2.5 font-mono text-[11px] leading-relaxed text-emerald-200/90">
                          {JSON.stringify(entry.response, null, 2)}
                        </pre>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
