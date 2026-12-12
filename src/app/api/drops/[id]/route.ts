import { NextRequest, NextResponse } from "next/server";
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
    const drop = store.getDropPublic(id);
    if (!drop) {
      return NextResponse.json({ error: `Drop not found: ${id}` }, { status: 404 });
    }
    return NextResponse.json({ drop });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load drop" },
      { status: 500 }
    );
  }
}
