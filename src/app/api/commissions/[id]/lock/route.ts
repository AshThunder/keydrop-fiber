import { NextRequest, NextResponse } from "next/server";
import { getFiberService } from "@/lib/fiber/service";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Hold Invoice Step 1:
 * Creator commits H = SHA256(P) WITHOUT revealing P, mints a Fiber Hold Invoice
 * (`new_invoice` with `payment_hash` only), and Buyer locks funds in-flight via `send_payment`.
 */
export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const store = getStore();
    const fiber = getFiberService();

    const { mode } = await fiber.resolveMode();
    const { order, paymentHash } = store.prepareCommissionCommitment(id, {
      deterministic: mode === "hosted-sandbox",
    });

    const locked = await fiber.lockCommissionHoldInvoice({
      amountShannons: order.priceShannons,
      paymentHash,
      description: `Keydrop Hold Escrow: ${order.title}`,
    });

    const updated = store.markCommissionLocked(id, {
      mode: locked.mode,
      holdInvoice: locked.holdInvoice,
      holdInvoiceQrDataUrl: locked.holdInvoiceQrDataUrl,
      paymentHash: locked.paymentHash,
      latencyMs: locked.latencyMs,
      feeShannons: locked.feeShannons,
      routeHops: locked.routeHops,
      rpcTrace: locked.rpcTrace,
    });

    return NextResponse.json({ commission: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to lock Hold Invoice";
    const status = message.includes("not found")
      ? 404
      : message.includes("cannot be locked")
        ? 409
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
