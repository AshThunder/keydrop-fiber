import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ensure0x } from "@/lib/crypto";
import { getFiberService } from "@/lib/fiber/service";
import { getStore } from "@/lib/store";
import type { PurchaseReceipt } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const payRequestSchema = z.object({
  dropId: z.string().min(1),
  chapterId: z.string().min(1).optional(),
  invoice: z.string().min(10),
  paymentHash: z.string().min(64),
  method: z.enum(["buyer-node", "verify-external"]).optional().default("buyer-node"),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = payRequestSchema.parse(body);

    const store = getStore();
    const fiber = getFiberService();

    const target = store.getActiveVaultTarget(parsed.dropId, parsed.chapterId);
    const normalizedHash = ensure0x(parsed.paymentHash);

    // Resolve exact vault record for this paymentHash (supports concurrent buyers even if active vault rotated)
    const indexedVault = store.getVaultByPaymentHash(normalizedHash);
    const expectedPreimage = indexedVault?.preimageHex || target.secret.preimageHex;
    const mimeType = indexedVault?.mimeType || target.vault.mimeType;
    const originalFileName = indexedVault?.originalFileName || target.vault.originalFileName;

    const settled = await fiber.settleDropPurchase({
      invoice: parsed.invoice,
      paymentHash: normalizedHash,
      expectedPreimage,
      amountShannons: target.priceShannons,
      splits: target.drop.splits,
      dropTitle: target.chapter
        ? `${target.drop.title} (Ch.${target.chapter.index})`
        : target.drop.title,
      method: parsed.method,
    });

    const ciphertextUrl = target.chapter
      ? `/api/drops/${target.drop.id}/ciphertext?chapterId=${encodeURIComponent(target.chapter.id)}&paymentHash=${encodeURIComponent(normalizedHash)}`
      : `/api/drops/${target.drop.id}/ciphertext?paymentHash=${encodeURIComponent(normalizedHash)}`;

    const receipt: PurchaseReceipt = {
      receiptId: randomUUID(),
      dropId: target.drop.id,
      chapterId: target.chapter?.id,
      dropTitle: target.drop.title,
      chapterTitle: target.chapter?.title,
      mode: settled.mode,
      status: "settled",
      invoice: parsed.invoice,
      paymentHash: normalizedHash,
      paymentPreimage: settled.paymentPreimage,
      amountCkb: target.priceCkb,
      amountShannons: target.priceShannons,
      amountUsd: target.priceUsd,
      latencyMs: settled.latencyMs,
      feeShannons: settled.feeShannons,
      routeHops: settled.routeHops,
      splitPayouts: settled.splitPayouts,
      ciphertextUrl,
      ciphertextSha256: indexedVault?.ciphertextSha256 || target.vault.ciphertextSha256,
      mimeType,
      originalFileName,
      settledAt: new Date().toISOString(),
      rpcTrace: settled.rpcTrace,
    };

    store.recordPurchaseReceipt(receipt);

    return NextResponse.json(receipt);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Payment execution failed";
    if (message === "INVOICE_UNPAID") {
      return NextResponse.json(
        {
          status: "Open",
          error:
            "Invoice has not been settled yet. Pay it with an external Fiber node or click Instant Pay via Buyer Node.",
        },
        { status: 402 }
      );
    }
    const status =
      err instanceof z.ZodError
        ? 400
        : message.includes("not found")
          ? 404
          : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
