import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getFiberService } from "@/lib/fiber/service";
import { getStore } from "@/lib/store";
import type { CheckoutInvoiceResponse } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const invoiceRequestSchema = z.object({
  dropId: z.string().min(1),
  chapterId: z.string().min(1).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { dropId, chapterId } = invoiceRequestSchema.parse(body);

    const store = getStore();
    const fiber = getFiberService();

    let target = store.getActiveVaultTarget(dropId, chapterId);

    // If the active vault's paymentHash was already settled by a previous buyer,
    // rotate to a fresh 32-byte AES-256-GCM key & fresh .keydrop.enc vault so
    // every repeat purchase gets a clean, unique Fiber invoice & forward secrecy!
    const alreadySpent = await fiber.isPaymentHashSpent(target.vault.paymentHash);
    if (alreadySpent) {
      store.rotateVaultForTarget(dropId, chapterId);
      target = store.getActiveVaultTarget(dropId, chapterId);
    }

    const description = target.chapter
      ? `Keydrop: ${target.drop.title} — Ch.${target.chapter.index}: ${target.chapter.title}`
      : `Keydrop: ${target.drop.title}`;

    const inv = await fiber.createDropInvoice({
      amountShannons: target.priceShannons,
      description,
      paymentPreimage: target.secret.preimageHex,
      paymentHash: target.vault.paymentHash,
    });

    const ciphertextUrl = target.chapter
      ? `/api/drops/${target.drop.id}/ciphertext?chapterId=${encodeURIComponent(target.chapter.id)}&paymentHash=${encodeURIComponent(inv.paymentHash)}`
      : `/api/drops/${target.drop.id}/ciphertext?paymentHash=${encodeURIComponent(inv.paymentHash)}`;

    const response: CheckoutInvoiceResponse = {
      invoiceId: randomUUID(),
      dropId: target.drop.id,
      chapterId: target.chapter?.id,
      mode: inv.mode,
      currency: inv.currency,
      invoice: inv.invoice,
      qrDataUrl: inv.qrDataUrl,
      paymentHash: inv.paymentHash,
      amountCkb: target.priceCkb,
      amountShannons: target.priceShannons,
      amountUsd: target.priceUsd,
      expiresAt: inv.expiresAt,
      ciphertextUrl,
      ciphertextSha256: target.vault.ciphertextSha256,
      rpcTrace: inv.rpcTrace,
    };

    return NextResponse.json(response);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create Fiber invoice";
    const status =
      err instanceof z.ZodError
        ? 400
        : message.includes("not found")
          ? 404
          : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
