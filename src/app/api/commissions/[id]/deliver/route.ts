import { NextRequest, NextResponse } from "next/server";
import { deriveDeterministicSeedKey } from "@/lib/crypto";
import { getFiberService } from "@/lib/fiber/service";
import { buildDefaultCommissionDeliverable } from "@/lib/seed";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Hold Invoice Step 2:
 * Creator uploads (or auto-attaches) the finished deliverable -> server encrypts it with
 * the creator's secret key P where SHA256(P) == locked payment_hash -> calls `settle_invoice(H, P)`
 * -> Fiber atomically releases funds to Creator AND delivers P to Buyer to decrypt!
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const store = getStore();
    const fiber = getFiberService();

    let existing = store.findInternalCommission(id);
    if (!existing) {
      return NextResponse.json({ error: `Commission not found: ${id}` }, { status: 404 });
    }

    const { mode: activeMode } = await fiber.resolveMode();

    // Serverless hosted-sandbox resilience: if `lock` ran on Lambda A and `deliver`
    // hits a cold Lambda B where db.json still shows "open", transparently rehydrate
    // the deterministic Hold Invoice lock before settling (live-fnn stays 100% strict!).
    if (existing.status !== "htlc_locked") {
      if (activeMode === "hosted-sandbox" && existing.status === "open") {
        const prepared = store.prepareCommissionCommitment(id, { deterministic: true });
        const locked = await fiber.lockCommissionHoldInvoice({
          amountShannons: prepared.order.priceShannons,
          paymentHash: prepared.paymentHash,
          description: `Keydrop Hold Escrow: ${prepared.order.title}`,
        });
        store.markCommissionLocked(id, {
          mode: locked.mode,
          holdInvoice: locked.holdInvoice,
          holdInvoiceQrDataUrl: locked.holdInvoiceQrDataUrl,
          paymentHash: locked.paymentHash,
          latencyMs: locked.latencyMs,
          feeShannons: locked.feeShannons,
          routeHops: locked.routeHops,
          rpcTrace: locked.rpcTrace,
        });
        existing = store.findInternalCommission(id)!;
      } else {
        return NextResponse.json(
          {
            error: `Commission must be in "htlc_locked" state before delivery (currently "${existing.status}")`,
          },
          { status: 409 }
        );
      }
    }

    let fileBuffer: Buffer;
    let originalFileName: string;
    let mimeType: string;
    let deliveryNote: string | undefined;
    let usedDefaultDeliverable = false;

    const contentType = req.headers.get("content-type") || "";
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const uploaded = form.get("file");
      const content = form.get("content");
      deliveryNote = String(form.get("deliveryNote") || "").trim() || undefined;

      if (uploaded && typeof uploaded !== "string" && uploaded.size > 0) {
        fileBuffer = Buffer.from(await uploaded.arrayBuffer());
        originalFileName = uploaded.name || `${id}-deliverable.bin`;
        mimeType = uploaded.type || "application/octet-stream";
      } else if (typeof content === "string" && content.trim().length > 0) {
        fileBuffer = Buffer.from(content, "utf8");
        originalFileName = String(form.get("fileName") || `${id}-deliverable.md`);
        mimeType = "text/markdown; charset=utf-8";
      } else {
        const fallback = buildDefaultCommissionDeliverable(
          id,
          existing.title,
          existing.category,
          existing.brief
        );
        fileBuffer = fallback.buffer;
        originalFileName = fallback.fileName;
        mimeType = fallback.mimeType;
        deliveryNote = deliveryNote || fallback.deliveryNote;
        usedDefaultDeliverable = true;
      }
    } else {
      let body: Record<string, unknown> = {};
      try {
        body = (await req.json()) as Record<string, unknown>;
      } catch {
        // Allow empty body for 1-click demo delivery
      }
      deliveryNote =
        typeof body.deliveryNote === "string" ? body.deliveryNote : undefined;
      if (typeof body.content === "string" && body.content.trim().length > 0) {
        fileBuffer = Buffer.from(body.content, "utf8");
        originalFileName =
          typeof body.fileName === "string" && body.fileName.trim()
            ? body.fileName.trim()
            : `${id}-deliverable.md`;
        mimeType =
          typeof body.mimeType === "string" && body.mimeType.trim()
            ? body.mimeType.trim()
            : "text/markdown; charset=utf-8";
      } else {
        const fallback = buildDefaultCommissionDeliverable(
          id,
          existing.title,
          existing.category,
          existing.brief
        );
        fileBuffer = fallback.buffer;
        originalFileName = fallback.fileName;
        mimeType = fallback.mimeType;
        deliveryNote = deliveryNote || fallback.deliveryNote;
        usedDefaultDeliverable = true;
      }
    }

    const deterministicIvHex =
      (existing.mode ?? activeMode) === "hosted-sandbox" && usedDefaultDeliverable
        ? deriveDeterministicSeedKey(`commission:${id}`).ivHex
        : undefined;

    const encrypted = store.attachAndEncryptCommissionDeliverable(id, {
      fileBuffer,
      originalFileName,
      mimeType,
      deliveryNote,
      deterministicIvHex,
    });

    const settled = await fiber.settleCommissionHoldInvoice({
      paymentHash: encrypted.paymentHash,
      paymentPreimage: encrypted.preimageHex,
      amountShannons: existing.priceShannons,
      description: `Keydrop Hold Escrow: ${existing.title}`,
      modeHint: existing.mode,
    });

    const updated = store.markCommissionSettled(id, {
      paymentPreimage: settled.paymentPreimage,
      latencyMs: settled.latencyMs,
      rpcTrace: settled.rpcTrace,
    });

    return NextResponse.json({ commission: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to settle commission Hold Invoice";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
