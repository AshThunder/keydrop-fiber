import { NextRequest, NextResponse } from "next/server";
import { getFiberService } from "@/lib/fiber/service";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Hold Invoice Cancel:
 * Calls Fiber `cancel_invoice({ payment_hash })` so locked HTLC funds return cleanly
 * to the buyer's channel with zero on-chain settlement fee.
 */
export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const store = getStore();
    const fiber = getFiberService();

    const existing = store.findInternalCommission(id);
    if (!existing) {
      return NextResponse.json({ error: `Commission not found: ${id}` }, { status: 404 });
    }
    if (existing.status === "delivered_settled") {
      return NextResponse.json(
        { error: "Cannot cancel an already-settled commission" },
        { status: 409 }
      );
    }

    if (existing.paymentHash && existing.status === "htlc_locked") {
      const cancelled = await fiber.cancelCommissionHoldInvoice({
        paymentHash: existing.paymentHash,
        amountShannons: existing.priceShannons,
        description: `Keydrop Hold Escrow: ${existing.title}`,
        modeHint: existing.mode,
      });
      const updated = store.markCommissionCancelled(id, cancelled.rpcTrace);
      return NextResponse.json({ commission: updated });
    }

    // Serverless hosted-sandbox resilience: if `lock` ran on Lambda A and `cancel` hit a
    // cold Lambda B where db.json still shows "open", execute sandbox `cancel_invoice` cleanly.
    const { mode: activeMode } = await fiber.resolveMode();
    if (activeMode === "hosted-sandbox" && existing.status === "open") {
      const prepared = store.prepareCommissionCommitment(id, { deterministic: true });
      const cancelled = await fiber.cancelCommissionHoldInvoice({
        paymentHash: prepared.paymentHash,
        amountShannons: existing.priceShannons,
        description: `Keydrop Hold Escrow: ${existing.title}`,
        modeHint: "hosted-sandbox",
      });
      const updated = store.markCommissionCancelled(id, cancelled.rpcTrace);
      return NextResponse.json({ commission: updated });
    }

    // Cancelling an open brief before locking funds
    const updated = store.markCommissionCancelled(id, []);
    return NextResponse.json({ commission: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to cancel commission";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
