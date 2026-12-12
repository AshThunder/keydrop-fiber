import { NextResponse } from "next/server";
import { getFiberService } from "@/lib/fiber/service";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const fiber = getFiberService();
    const store = getStore();
    const snapshot = await fiber.getTopologySnapshot();
    const recentReceipts = store.listReceipts(10);
    return NextResponse.json({
      ...snapshot,
      recentReceipts,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to inspect Fiber status" },
      { status: 500 }
    );
  }
}
