import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getFiberService } from "@/lib/fiber/service";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const configSchema = z.object({
  forcedMode: z.enum(["auto", "live-fnn", "hosted-sandbox"]).optional(),
  rpcUrls: z
    .object({
      buyer: z.string().url().optional(),
      hub: z.string().url().optional(),
      creator: z.string().url().optional(),
      collaborator: z.string().url().optional(),
    })
    .optional(),
  resetSandbox: z.boolean().optional(),
  resetStore: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = configSchema.parse(body);

    const fiber = getFiberService();
    fiber.updateConfig({
      forcedMode: parsed.forcedMode,
      rpcUrls: parsed.rpcUrls,
      resetSandbox: parsed.resetSandbox,
    });

    if (parsed.resetStore) {
      const store = getStore();
      store.reseed();
    }

    const snapshot = await fiber.getTopologySnapshot();
    return NextResponse.json(snapshot);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update Fiber config";
    const status = err instanceof z.ZodError ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
