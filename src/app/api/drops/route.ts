import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getStore } from "@/lib/store";
import type { DropCategory, FiberNodeRole, SplitRecipient, SplitRole } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const splitSchema = z.object({
  id: z.string().optional(),
  role: z.enum(["creator", "collaborator", "affiliate"]),
  name: z.string().min(1).max(80),
  handle: z.string().min(1).max(60),
  percentage: z.number().int().min(1).max(100),
  nodeRole: z.enum(["buyer", "hub", "creator", "collaborator"]).optional(),
});

const jsonDropSchema = z.object({
  title: z.string().min(2).max(120),
  subtitle: z.string().max(180).optional().default("Encrypted digital release on Keydrop"),
  description: z.string().max(2000).optional().default("Zero-trust AES-256-GCM pay-to-decrypt file powered by Nervos CKB Fiber Network."),
  category: z
    .enum(["photography", "design", "audio", "research", "serial", "code", "other"])
    .optional()
    .default("other"),
  creatorName: z.string().min(1).max(80).optional().default("Independent Creator"),
  creatorHandle: z.string().min(1).max(60).optional().default("@creator"),
  creatorLocation: z.string().max(80).optional(),
  priceCkb: z.number().positive().max(100000),
  coverImage: z.string().max(300).optional(),
  tags: z.array(z.string().max(32)).max(8).optional(),
  splits: z.array(splitSchema).min(1).max(5).optional(),
  content: z.string().min(1),
  fileName: z.string().min(1).max(120).optional().default("release.md"),
  mimeType: z.string().max(120).optional().default("text/markdown; charset=utf-8"),
});

function defaultNodeRoleForSplit(role: SplitRole): FiberNodeRole {
  if (role === "creator") return "creator";
  if (role === "collaborator") return "collaborator";
  return "hub";
}

function normalizeSplits(
  rawSplits: z.infer<typeof splitSchema>[] | undefined,
  creatorName: string,
  creatorHandle: string
): SplitRecipient[] {
  if (!rawSplits || rawSplits.length === 0) {
    return [
      {
        id: "split-primary",
        role: "creator",
        name: creatorName,
        handle: creatorHandle.startsWith("@") ? creatorHandle : `@${creatorHandle}`,
        percentage: 100,
        nodeRole: "creator",
      },
    ];
  }

  const total = rawSplits.reduce((acc, s) => acc + s.percentage, 0);
  if (total !== 100) {
    throw new Error(`Revenue splits must sum to exactly 100% (got ${total}%)`);
  }

  return rawSplits.map((s, idx) => ({
    id: s.id || `split-${idx + 1}`,
    role: s.role,
    name: s.name,
    handle: s.handle.startsWith("@") ? s.handle : `@${s.handle}`,
    percentage: s.percentage,
    nodeRole: s.nodeRole ?? defaultNodeRoleForSplit(s.role),
  }));
}

export async function GET(req: NextRequest) {
  try {
    const store = getStore();
    const category = req.nextUrl.searchParams.get("category");
    let drops = store.listDrops();
    if (category && category !== "all") {
      drops = drops.filter((d) => d.category === category);
    }
    return NextResponse.json({ drops, count: drops.length });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load drops" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const store = getStore();
    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const title = String(form.get("title") || "").trim();
      const subtitle =
        String(form.get("subtitle") || "").trim() ||
        "Encrypted digital release on Keydrop";
      const description =
        String(form.get("description") || "").trim() ||
        "Zero-trust AES-256-GCM pay-to-decrypt release powered by Nervos CKB Fiber Network.";
      const category = (String(form.get("category") || "other") as DropCategory) || "other";
      const creatorName = String(form.get("creatorName") || "Independent Creator").trim();
      const creatorHandle = String(form.get("creatorHandle") || "@creator").trim();
      const creatorLocation = String(form.get("creatorLocation") || "").trim() || undefined;
      const priceCkb = Number(form.get("priceCkb") || 25);
      const coverImage = String(form.get("coverImage") || "").trim() || undefined;

      if (title.length < 2) {
        return NextResponse.json({ error: "Title must be at least 2 characters" }, { status: 400 });
      }
      if (!Number.isFinite(priceCkb) || priceCkb <= 0 || priceCkb > 100000) {
        return NextResponse.json(
          { error: "priceCkb must be a positive number <= 100000" },
          { status: 400 }
        );
      }

      let parsedSplits: z.infer<typeof splitSchema>[] | undefined;
      const splitsRaw = form.get("splits");
      if (typeof splitsRaw === "string" && splitsRaw.trim()) {
        const json = JSON.parse(splitsRaw);
        parsedSplits = z.array(splitSchema).min(1).max(5).parse(json);
      }

      let tags: string[] | undefined;
      const tagsRaw = form.get("tags");
      if (typeof tagsRaw === "string" && tagsRaw.trim()) {
        tags = tagsRaw
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 8);
      }

      let fileBuffer: Buffer;
      let originalFileName: string;
      let mimeType: string;

      const uploadedFile = form.get("file");
      const textContent = form.get("content");

      if (uploadedFile && typeof uploadedFile !== "string" && uploadedFile.size > 0) {
        if (uploadedFile.size > 15 * 1024 * 1024) {
          return NextResponse.json(
            { error: "File exceeds 15 MB demo upload limit" },
            { status: 413 }
          );
        }
        const arrayBuf = await uploadedFile.arrayBuffer();
        fileBuffer = Buffer.from(arrayBuf);
        originalFileName = uploadedFile.name || "encrypted-drop.bin";
        mimeType = uploadedFile.type || "application/octet-stream";
      } else if (typeof textContent === "string" && textContent.trim().length > 0) {
        fileBuffer = Buffer.from(textContent, "utf8");
        originalFileName = String(form.get("fileName") || "drop-content.md").trim();
        mimeType = "text/markdown; charset=utf-8";
      } else {
        return NextResponse.json(
          { error: "Please attach a file (`file`) or provide text content (`content`)" },
          { status: 400 }
        );
      }

      const splits = normalizeSplits(parsedSplits, creatorName, creatorHandle);
      const drop = store.createDrop({
        title,
        subtitle,
        description,
        category,
        creatorName,
        creatorHandle,
        creatorLocation,
        priceCkb,
        coverImage,
        tags,
        splits,
        fileBuffer,
        originalFileName,
        mimeType,
      });

      return NextResponse.json({ drop }, { status: 201 });
    }

    // JSON drop creation (great for Markdown essays, research briefs, code kits, automated tests)
    const body = await req.json();
    const parsed = jsonDropSchema.parse(body);
    const splits = normalizeSplits(parsed.splits, parsed.creatorName, parsed.creatorHandle);

    const drop = store.createDrop({
      title: parsed.title,
      subtitle: parsed.subtitle,
      description: parsed.description,
      category: parsed.category,
      creatorName: parsed.creatorName,
      creatorHandle: parsed.creatorHandle,
      creatorLocation: parsed.creatorLocation,
      priceCkb: parsed.priceCkb,
      coverImage: parsed.coverImage,
      tags: parsed.tags,
      splits,
      fileBuffer: Buffer.from(parsed.content, "utf8"),
      originalFileName: parsed.fileName,
      mimeType: parsed.mimeType,
    });

    return NextResponse.json({ drop }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create encrypted drop";
    const status = err instanceof z.ZodError || message.includes("sum to") ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
