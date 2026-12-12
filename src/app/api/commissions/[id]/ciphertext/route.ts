import { NextRequest, NextResponse } from "next/server";
import { getFiberService } from "@/lib/fiber/service";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const store = getStore();
    const fiber = getFiberService();
    const { mode } = await fiber.resolveMode();
    const file = store.readCommissionCiphertext(id, {
      allowSandboxRehydrate: mode === "hosted-sandbox",
    });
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
    const message = err instanceof Error ? err.message : "Commission ciphertext not available";
    return NextResponse.json({ error: message }, { status: 404 });
  }
}
