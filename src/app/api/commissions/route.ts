import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createCommissionSchema = z.object({
  title: z.string().min(3).max(140),
  brief: z.string().min(5).max(2000),
  deliverableSpec: z
    .string()
    .min(2)
    .max(300)
    .optional()
    .default("Encrypted master file delivered as .keydrop.enc"),
  category: z
    .enum(["photography", "design", "audio", "research", "serial", "code", "other"])
    .optional()
    .default("design"),
  buyerName: z.string().min(1).max(80).optional().default("Buyer"),
  buyerHandle: z.string().min(1).max(60).optional().default("@buyer"),
  creatorName: z.string().min(1).max(80).optional().default("Raka Pradana"),
  creatorHandle: z.string().min(1).max(60).optional().default("@rakapradana"),
  priceCkb: z.number().positive().max(100000),
});

export async function GET() {
  try {
    const store = getStore();
    const commissions = store.listCommissions();
    return NextResponse.json({ commissions, count: commissions.length });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load commissions" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = createCommissionSchema.parse(body);
    const store = getStore();
    const commission = store.createCommission(parsed);
    return NextResponse.json({ commission }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create commission";
    const status = err instanceof z.ZodError ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
