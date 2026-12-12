import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { decryptKeydropEnvelopeServer } from "@/lib/crypto";
import { getStore } from "@/lib/store";
import type { DecryptedVerifyResponse } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const jsonVerifySchema = z.object({
  preimage: z.string().min(64),
  dropId: z.string().optional(),
  chapterId: z.string().optional(),
  paymentHash: z.string().optional(),
  commissionId: z.string().optional(),
  envelopeBase64: z.string().optional(),
});

/**
 * Optional server-side cryptographic verifier for `.keydrop.enc` envelopes.
 * Complements zero-trust browser WebCrypto decryption (`src/lib/webcrypto.ts`) for CLI/API audits.
 */
export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "";
    let envelopeBuffer: Buffer;
    let preimage: string;

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      preimage = String(form.get("preimage") || "").trim();
      if (!file || typeof file === "string") {
        return NextResponse.json({ error: "Missing .keydrop.enc file" }, { status: 400 });
      }
      if (!preimage) {
        return NextResponse.json({ error: "Missing preimage hex key" }, { status: 400 });
      }
      envelopeBuffer = Buffer.from(await file.arrayBuffer());
    } else {
      const body = await req.json();
      const parsed = jsonVerifySchema.parse(body);
      preimage = parsed.preimage;

      if (parsed.envelopeBase64) {
        envelopeBuffer = Buffer.from(parsed.envelopeBase64, "base64");
      } else if (parsed.commissionId) {
        const store = getStore();
        envelopeBuffer = store.readCommissionCiphertext(parsed.commissionId).buffer;
      } else if (parsed.dropId) {
        const store = getStore();
        envelopeBuffer = store.readDropCiphertext(parsed.dropId, {
          chapterId: parsed.chapterId,
          paymentHash: parsed.paymentHash,
        }).buffer;
      } else {
        return NextResponse.json(
          { error: "Provide envelopeBase64, dropId, or commissionId" },
          { status: 400 }
        );
      }
    }

    const result = decryptKeydropEnvelopeServer(envelopeBuffer, preimage);

    // Provide a short UTF-8 preview only when plaintext appears to be text
    const isLikelyText = result.plaintext
      .subarray(0, Math.min(256, result.plaintext.length))
      .every((b) => b === 9 || b === 10 || b === 13 || (b >= 32 && b <= 126) || b >= 128);

    const response: DecryptedVerifyResponse = {
      verified: true,
      paymentHashMatchesPreimage: result.paymentHashMatchesPreimage,
      paymentHashMatchesHeader: result.paymentHashMatchesPreimage,
      headerVersion: result.header.version,
      ivHex: result.header.ivHex,
      authTagHex: result.header.authTagHex,
      paymentHash: result.header.paymentHashHex,
      plaintextSize: result.plaintext.length,
      plaintextSha256: result.plaintextSha256,
      previewUtf8: isLikelyText
        ? result.plaintext.toString("utf8").slice(0, 600)
        : undefined,
    };

    return NextResponse.json(response);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Decryption verification failed";
    return NextResponse.json(
      { verified: false, error: message },
      { status: 400 }
    );
  }
}
