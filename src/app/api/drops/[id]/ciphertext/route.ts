import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Downloads the raw AES-256-GCM `.keydrop.enc` binary envelope BEFORE purchase.
 * Buyers and auditors can verify the 65-byte KDRP header (`paymentHash = SHA256(key)`)
 * against the Fiber invoice before committing a single shannon!
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const chapterId = req.nextUrl.searchParams.get("chapterId") || undefined;
    const paymentHash = req.nextUrl.searchParams.get("paymentHash") || undefined;

    const store = getStore();
    const file = store.readDropCiphertext(id, { chapterId, paymentHash });

    const safeFileName = file.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
    return new NextResponse(new Uint8Array(file.buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${safeFileName}"`,
        "Content-Length": String(file.buffer.byteLength),
        "Cache-Control": "no-store",
        "X-Keydrop-Version": "1",
        "X-Keydrop-Payment-Hash": file.paymentHash,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Ciphertext not found";
    const status = message.includes("not found") ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
