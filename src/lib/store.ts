import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import {
  deriveDeterministicSeedKey,
  encryptToKeydropEnvelope,
  ensure0x,
  generatePreimagePair,
} from "./crypto";
import {
  buildDefaultCommissionDeliverable,
  createSeedDatabase,
  type InternalCommission,
  type InternalDrop,
  type InternalDropChapter,
  type InternalVaultRecord,
} from "./seed";
import {
  ckbToShannons,
  ckbToUsd,
  type CommissionOrder,
  type Drop,
  type DropCategory,
  type DropChapter,
  type PurchaseReceipt,
  type SplitRecipient,
  type VaultCommitment,
} from "./types";

interface PersistedDatabase {
  version: number;
  drops: InternalDrop[];
  commissions: InternalCommission[];
  receipts: PurchaseReceipt[];
  /** Lookup map for historical vaults by paymentHash so past buyers can always re-download their exact ciphertext */
  vaultIndex: Record<
    string,
    {
      vaultFileName: string;
      mimeType: string;
      originalFileName: string;
      preimageHex: string;
      ciphertextSha256: string;
      dropId: string;
      chapterId?: string;
    }
  >;
}

const DB_VERSION = 3;

function resolveWritableDataDir(): string {
  const candidates = [
    ...(process.env.KEYDROP_DATA_DIR ? [process.env.KEYDROP_DATA_DIR] : []),
    path.join(process.cwd(), ".data"),
    path.join("/tmp", "keydrop-data"),
  ];
  for (const dir of candidates) {
    try {
      fs.mkdirSync(path.join(dir, "vaults"), { recursive: true });
      fs.mkdirSync(path.join(dir, "plaintexts"), { recursive: true });
      const probeFile = path.join(dir, ".writable");
      fs.writeFileSync(probeFile, "ok");
      return dir;
    } catch {
      // Read-only filesystem (e.g. serverless container root) — fall back to /tmp
    }
  }
  throw new Error("Unable to initialize writable Keydrop data directory");
}

function toPublicChapter(ch: InternalDropChapter): DropChapter {
  const { vaultSecret: _secret, ...rest } = ch;
  void _secret;
  return rest;
}

export function toPublicDrop(drop: InternalDrop): Drop {
  const { vaultSecret: _secret, chapters, ...rest } = drop;
  void _secret;
  return {
    ...rest,
    chapters: chapters ? chapters.map(toPublicChapter) : undefined,
  };
}

export function toPublicCommission(order: InternalCommission): CommissionOrder {
  const {
    secretPreimageHex: _secret,
    deliverableVaultFileName: _fileName,
    ...rest
  } = order;
  void _secret;
  void _fileName;
  return rest;
}

export class KeydropStore {
  private readonly dataDir: string;
  private readonly vaultsDir: string;
  private readonly plaintextsDir: string;
  private readonly dbPath: string;
  private db: PersistedDatabase;

  constructor() {
    this.dataDir = resolveWritableDataDir();
    this.vaultsDir = path.join(this.dataDir, "vaults");
    this.plaintextsDir = path.join(this.dataDir, "plaintexts");
    this.dbPath = path.join(this.dataDir, "db.json");
    this.db = this.loadOrSeed();
  }

  private loadOrSeed(): PersistedDatabase {
    if (fs.existsSync(this.dbPath)) {
      try {
        const raw = fs.readFileSync(this.dbPath, "utf8");
        const parsed = JSON.parse(raw) as PersistedDatabase;
        if (
          parsed &&
          parsed.version === DB_VERSION &&
          Array.isArray(parsed.drops) &&
          parsed.drops.length > 0 &&
          this.verifySeedVaultsPresent(parsed)
        ) {
          return parsed;
        }
      } catch {
        // Corrupted or stale db.json -> re-seed cleanly
      }
    }
    return this.reseed();
  }

  private verifySeedVaultsPresent(db: PersistedDatabase): boolean {
    for (const drop of db.drops) {
      if (drop.vaultSecret) {
        if (!fs.existsSync(path.join(this.vaultsDir, drop.vaultSecret.vaultFileName))) {
          return false;
        }
      }
      if (drop.chapters) {
        for (const ch of drop.chapters) {
          if (ch.vaultSecret) {
            if (!fs.existsSync(path.join(this.vaultsDir, ch.vaultSecret.vaultFileName))) {
              return false;
            }
          }
        }
      }
    }
    return true;
  }

  reseed(): PersistedDatabase {
    fs.mkdirSync(this.vaultsDir, { recursive: true });
    fs.mkdirSync(this.plaintextsDir, { recursive: true });

    const { drops, commissions } = createSeedDatabase(
      this.vaultsDir,
      this.plaintextsDir
    );
    const vaultIndex: PersistedDatabase["vaultIndex"] = {};

    for (const drop of drops) {
      if (drop.vaultSecret) {
        vaultIndex[drop.vaultSecret.paymentHash.toLowerCase()] = {
          vaultFileName: drop.vaultSecret.vaultFileName,
          mimeType: drop.vaultSecret.mimeType,
          originalFileName: drop.vaultSecret.originalFileName,
          preimageHex: drop.vaultSecret.preimageHex,
          ciphertextSha256: drop.vaultSecret.ciphertextSha256,
          dropId: drop.id,
        };
      }
      if (drop.chapters) {
        for (const ch of drop.chapters) {
          if (ch.vaultSecret) {
            vaultIndex[ch.vaultSecret.paymentHash.toLowerCase()] = {
              vaultFileName: ch.vaultSecret.vaultFileName,
              mimeType: ch.vaultSecret.mimeType,
              originalFileName: ch.vaultSecret.originalFileName,
              preimageHex: ch.vaultSecret.preimageHex,
              ciphertextSha256: ch.vaultSecret.ciphertextSha256,
              dropId: drop.id,
              chapterId: ch.id,
            };
          }
        }
      }
    }

    const fresh: PersistedDatabase = {
      version: DB_VERSION,
      drops,
      commissions,
      receipts: [],
      vaultIndex,
    };
    this.db = fresh;
    this.save();
    return fresh;
  }

  private save(): void {
    fs.writeFileSync(this.dbPath, JSON.stringify(this.db, null, 2), "utf8");
  }

  // ---- Drops ----

  listDrops(): Drop[] {
    return this.db.drops.map(toPublicDrop);
  }

  getDropPublic(idOrSlug: string): Drop | undefined {
    const found = this.findInternalDrop(idOrSlug);
    return found ? toPublicDrop(found) : undefined;
  }

  findInternalDrop(idOrSlug: string): InternalDrop | undefined {
    return this.db.drops.find((d) => d.id === idOrSlug || d.slug === idOrSlug);
  }

  getActiveVaultTarget(
    dropId: string,
    chapterId?: string
  ): {
    drop: InternalDrop;
    chapter?: InternalDropChapter;
    vault: VaultCommitment;
    secret: InternalVaultRecord;
    priceCkb: number;
    priceShannons: string;
    priceUsd: number;
  } {
    const drop = this.findInternalDrop(dropId);
    if (!drop) {
      throw new Error(`Drop not found: ${dropId}`);
    }

    if (drop.format === "serialized") {
      const targetChapter = chapterId
        ? drop.chapters?.find((c) => c.id === chapterId)
        : drop.chapters?.find((c) => !c.isFree);
      if (!targetChapter) {
        throw new Error(`Chapter not found on drop ${drop.id}: ${chapterId || "paid"}`);
      }
      if (targetChapter.isFree || !targetChapter.vault || !targetChapter.vaultSecret) {
        throw new Error(`Chapter ${targetChapter.id} is free and requires no payment`);
      }
      return {
        drop,
        chapter: targetChapter,
        vault: targetChapter.vault,
        secret: targetChapter.vaultSecret,
        priceCkb: targetChapter.priceCkb,
        priceShannons: targetChapter.priceShannons,
        priceUsd: targetChapter.priceUsd,
      };
    }

    if (!drop.vault || !drop.vaultSecret) {
      throw new Error(`Drop ${drop.id} has no encrypted vault`);
    }

    return {
      drop,
      vault: drop.vault,
      secret: drop.vaultSecret,
      priceCkb: drop.priceCkb,
      priceShannons: drop.priceShannons,
      priceUsd: drop.priceUsd,
    };
  }

  /**
   * Re-encrypt a drop (or chapter) with a fresh 32-byte AES-256-GCM preimage P_new
   * whenever the previous paymentHash has already been paid on Fiber, guaranteeing
   * unique payment_hashes & forward secrecy across repeat demo purchases!
   */
  rotateVaultForTarget(dropId: string, chapterId?: string): {
    vault: VaultCommitment;
    secret: InternalVaultRecord;
  } {
    const target = this.getActiveVaultTarget(dropId, chapterId);
    const plaintextPath = path.join(this.plaintextsDir, target.secret.plaintextFileName);
    if (!fs.existsSync(plaintextPath)) {
      throw new Error(`Plaintext source missing for vault rotation: ${target.secret.plaintextFileName}`);
    }
    const plaintext = fs.readFileSync(plaintextPath);
    const enc = encryptToKeydropEnvelope(plaintext);
    const hashClean = enc.paymentHashHex.replace(/^0x/, "");
    const vaultFileName = `${hashClean}.keydrop.enc`;
    fs.writeFileSync(path.join(this.vaultsDir, vaultFileName), enc.envelope);

    const baseCipherUrl = chapterId
      ? `/api/drops/${target.drop.id}/ciphertext?chapterId=${encodeURIComponent(chapterId)}&paymentHash=${encodeURIComponent(enc.paymentHashHex)}`
      : `/api/drops/${target.drop.id}/ciphertext?paymentHash=${encodeURIComponent(enc.paymentHashHex)}`;

    const nextPublic: VaultCommitment = {
      paymentHash: enc.paymentHashHex,
      ivHex: enc.ivHex,
      authTagHex: enc.authTagHex,
      ciphertextSize: enc.ciphertextSize,
      plaintextSize: enc.plaintextSize,
      ciphertextSha256: enc.ciphertextSha256,
      mimeType: target.secret.mimeType,
      originalFileName: target.secret.originalFileName,
      ciphertextUrl: baseCipherUrl,
    };

    const nextSecret: InternalVaultRecord = {
      paymentHash: enc.paymentHashHex,
      preimageHex: enc.preimageHex,
      vaultFileName,
      plaintextFileName: target.secret.plaintextFileName,
      mimeType: target.secret.mimeType,
      originalFileName: target.secret.originalFileName,
      ivHex: enc.ivHex,
      authTagHex: enc.authTagHex,
      ciphertextSize: enc.ciphertextSize,
      plaintextSize: enc.plaintextSize,
      ciphertextSha256: enc.ciphertextSha256,
    };

    if (target.chapter) {
      target.chapter.vault = nextPublic;
      target.chapter.vaultSecret = nextSecret;
    } else {
      target.drop.vault = nextPublic;
      target.drop.vaultSecret = nextSecret;
    }

    this.db.vaultIndex[enc.paymentHashHex.toLowerCase()] = {
      vaultFileName,
      mimeType: nextSecret.mimeType,
      originalFileName: nextSecret.originalFileName,
      preimageHex: nextSecret.preimageHex,
      ciphertextSha256: nextSecret.ciphertextSha256,
      dropId: target.drop.id,
      chapterId,
    };

    this.save();
    return { vault: nextPublic, secret: nextSecret };
  }

  getVaultByPaymentHash(paymentHash: string): {
    vaultFilePath: string;
    mimeType: string;
    originalFileName: string;
    preimageHex: string;
    ciphertextSha256: string;
    dropId: string;
    chapterId?: string;
  } | undefined {
    const key = ensure0x(paymentHash).toLowerCase();
    const rec = this.db.vaultIndex[key];
    if (!rec) return undefined;
    const vaultFilePath = path.join(this.vaultsDir, rec.vaultFileName);
    if (!fs.existsSync(vaultFilePath)) return undefined;
    return {
      vaultFilePath,
      mimeType: rec.mimeType,
      originalFileName: rec.originalFileName,
      preimageHex: rec.preimageHex,
      ciphertextSha256: rec.ciphertextSha256,
      dropId: rec.dropId,
      chapterId: rec.chapterId,
    };
  }

  readDropCiphertext(
    dropId: string,
    options?: { chapterId?: string; paymentHash?: string }
  ): {
    buffer: Buffer;
    fileName: string;
    paymentHash: string;
    ciphertextSha256: string;
  } {
    if (options?.paymentHash) {
      const indexed = this.getVaultByPaymentHash(options.paymentHash);
      if (indexed && indexed.dropId === dropId) {
        const buffer = fs.readFileSync(indexed.vaultFilePath);
        return {
          buffer,
          fileName: `${indexed.originalFileName}.keydrop.enc`,
          paymentHash: ensure0x(options.paymentHash),
          ciphertextSha256: indexed.ciphertextSha256,
        };
      }
    }

    const target = this.getActiveVaultTarget(dropId, options?.chapterId);
    const fullPath = path.join(this.vaultsDir, target.secret.vaultFileName);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`Encrypted vault file missing on disk: ${target.secret.vaultFileName}`);
    }
    return {
      buffer: fs.readFileSync(fullPath),
      fileName: `${target.secret.originalFileName}.keydrop.enc`,
      paymentHash: target.vault.paymentHash,
      ciphertextSha256: target.vault.ciphertextSha256,
    };
  }

  createDrop(params: {
    title: string;
    subtitle: string;
    description: string;
    category: DropCategory;
    creatorName: string;
    creatorHandle: string;
    creatorLocation?: string;
    priceCkb: number;
    coverImage?: string;
    tags?: string[];
    splits: SplitRecipient[];
    fileBuffer: Buffer;
    originalFileName: string;
    mimeType: string;
  }): Drop {
    const slugBase = params.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 36);
    const shortId = randomUUID().slice(0, 6);
    const id = `${slugBase || "drop"}-${shortId}`;

    const enc = encryptToKeydropEnvelope(params.fileBuffer);
    const hashClean = enc.paymentHashHex.replace(/^0x/, "");
    const vaultFileName = `${hashClean}.keydrop.enc`;
    const plaintextFileName = `drop-${id}.bin`;

    fs.writeFileSync(path.join(this.vaultsDir, vaultFileName), enc.envelope);
    fs.writeFileSync(path.join(this.plaintextsDir, plaintextFileName), params.fileBuffer);

    const ciphertextUrl = `/api/drops/${id}/ciphertext`;
    const publicVault: VaultCommitment = {
      paymentHash: enc.paymentHashHex,
      ivHex: enc.ivHex,
      authTagHex: enc.authTagHex,
      ciphertextSize: enc.ciphertextSize,
      plaintextSize: enc.plaintextSize,
      ciphertextSha256: enc.ciphertextSha256,
      mimeType: params.mimeType,
      originalFileName: params.originalFileName,
      ciphertextUrl,
    };

    const secretVault: InternalVaultRecord = {
      paymentHash: enc.paymentHashHex,
      preimageHex: enc.preimageHex,
      vaultFileName,
      plaintextFileName,
      mimeType: params.mimeType,
      originalFileName: params.originalFileName,
      ivHex: enc.ivHex,
      authTagHex: enc.authTagHex,
      ciphertextSize: enc.ciphertextSize,
      plaintextSize: enc.plaintextSize,
      ciphertextSha256: enc.ciphertextSha256,
    };

    const priceUsd = ckbToUsd(params.priceCkb);
    const stripeFee = 0.3 + priceUsd * 0.029;
    const stripePct = priceUsd > 0 ? Math.round((stripeFee / priceUsd) * 100) : 100;

    const newDrop: InternalDrop = {
      id,
      slug: id,
      title: params.title,
      subtitle: params.subtitle,
      description: params.description,
      category: params.category,
      format: "single",
      coverImage: params.coverImage || "/images/hero-vault.jpg",
      tags: params.tags?.length ? params.tags : ["AES-256-GCM", "Creator Upload", "Fiber"],
      creatorName: params.creatorName,
      creatorHandle: params.creatorHandle.startsWith("@")
        ? params.creatorHandle
        : `@${params.creatorHandle}`,
      creatorLocation: params.creatorLocation || "Global · Fiber Network",
      creatorBio: "Independent digital creator publishing zero-trust encrypted drops on Keydrop.",
      priceCkb: params.priceCkb,
      priceShannons: ckbToShannons(params.priceCkb),
      priceUsd,
      stripeComparisonNote:
        priceUsd <= 0.3
          ? `Impossible on Stripe ($${priceUsd.toFixed(2)} <= $0.30 fixed fee). Fiber settles 99.9% atomically.`
          : `Stripe takes ~${stripePct}% ($${stripeFee.toFixed(2)}). Fiber settles 99.9% with instant splits.`,
      splits: params.splits,
      vault: publicVault,
      vaultSecret: secretVault,
      purchaseCount: 0,
      createdAt: new Date().toISOString(),
      featured: false,
    };

    this.db.drops.unshift(newDrop);
    this.db.vaultIndex[enc.paymentHashHex.toLowerCase()] = {
      vaultFileName,
      mimeType: params.mimeType,
      originalFileName: params.originalFileName,
      preimageHex: enc.preimageHex,
      ciphertextSha256: enc.ciphertextSha256,
      dropId: id,
    };
    this.save();

    return toPublicDrop(newDrop);
  }

  recordPurchaseReceipt(receipt: PurchaseReceipt): void {
    const drop = this.findInternalDrop(receipt.dropId);
    if (drop) {
      drop.purchaseCount += 1;
    }
    this.db.receipts.unshift(receipt);
    if (this.db.receipts.length > 100) {
      this.db.receipts.length = 100;
    }
    this.save();
  }

  listReceipts(limit = 20): PurchaseReceipt[] {
    return this.db.receipts.slice(0, limit);
  }

  // ---- Commissions (Hold Invoice Escrow) ----

  listCommissions(): CommissionOrder[] {
    return this.db.commissions.map(toPublicCommission);
  }

  findInternalCommission(id: string): InternalCommission | undefined {
    return this.db.commissions.find((c) => c.id === id);
  }

  getCommissionPublic(id: string): CommissionOrder | undefined {
    const found = this.findInternalCommission(id);
    return found ? toPublicCommission(found) : undefined;
  }

  createCommission(params: {
    title: string;
    brief: string;
    deliverableSpec: string;
    category: DropCategory;
    buyerName: string;
    buyerHandle: string;
    creatorName: string;
    creatorHandle: string;
    priceCkb: number;
  }): CommissionOrder {
    const now = new Date().toISOString();
    const id = `comm-${randomUUID().slice(0, 8)}`;
    const order: InternalCommission = {
      id,
      title: params.title,
      brief: params.brief,
      deliverableSpec: params.deliverableSpec,
      category: params.category,
      buyerName: params.buyerName,
      buyerHandle: params.buyerHandle.startsWith("@")
        ? params.buyerHandle
        : `@${params.buyerHandle}`,
      creatorName: params.creatorName,
      creatorHandle: params.creatorHandle.startsWith("@")
        ? params.creatorHandle
        : `@${params.creatorHandle}`,
      priceCkb: params.priceCkb,
      priceShannons: ckbToShannons(params.priceCkb),
      priceUsd: ckbToUsd(params.priceCkb),
      status: "open",
      rpcTrace: [],
      createdAt: now,
      updatedAt: now,
    };

    this.db.commissions.unshift(order);
    this.save();
    return toPublicCommission(order);
  }

  prepareCommissionCommitment(
    id: string,
    options?: { deterministic?: boolean }
  ): {
    order: InternalCommission;
    paymentHash: string;
    secretPreimageHex: string;
  } {
    const order = this.findInternalCommission(id);
    if (!order) throw new Error(`Commission not found: ${id}`);
    if (order.status !== "open" && order.status !== "cancelled") {
      throw new Error(`Commission ${id} is currently "${order.status}" and cannot be locked again`);
    }

    const pair = options?.deterministic
      ? deriveDeterministicSeedKey(`commission:${id}`)
      : generatePreimagePair();
    order.secretPreimageHex = pair.preimageHex;
    order.paymentHash = pair.paymentHashHex;
    order.updatedAt = new Date().toISOString();
    this.save();
    return {
      order,
      paymentHash: pair.paymentHashHex,
      secretPreimageHex: pair.preimageHex,
    };
  }

  markCommissionLocked(
    id: string,
    data: {
      mode: "live-fnn" | "hosted-sandbox";
      holdInvoice: string;
      holdInvoiceQrDataUrl: string;
      paymentHash: string;
      latencyMs: number;
      feeShannons: string;
      routeHops: CommissionOrder["routeHops"];
      rpcTrace: CommissionOrder["rpcTrace"];
    }
  ): CommissionOrder {
    const order = this.findInternalCommission(id);
    if (!order) throw new Error(`Commission not found: ${id}`);
    const now = new Date().toISOString();
    order.status = "htlc_locked";
    order.mode = data.mode;
    order.holdInvoice = data.holdInvoice;
    order.holdInvoiceQrDataUrl = data.holdInvoiceQrDataUrl;
    order.paymentHash = data.paymentHash;
    order.latencyMs = data.latencyMs;
    order.feeShannons = data.feeShannons;
    order.routeHops = data.routeHops;
    order.rpcTrace = [...order.rpcTrace, ...data.rpcTrace];
    order.lockedAt = now;
    order.updatedAt = now;
    this.save();
    return toPublicCommission(order);
  }

  attachAndEncryptCommissionDeliverable(
    id: string,
    params: {
      fileBuffer: Buffer;
      originalFileName: string;
      mimeType: string;
      deliveryNote?: string;
      deterministicIvHex?: string;
    }
  ): {
    order: InternalCommission;
    preimageHex: string;
    paymentHash: string;
    deliverable: VaultCommitment & { deliveryNote?: string };
  } {
    const order = this.findInternalCommission(id);
    if (!order) throw new Error(`Commission not found: ${id}`);
    if (order.status !== "htlc_locked") {
      throw new Error(`Commission ${id} must be in "htlc_locked" state before delivery (currently "${order.status}")`);
    }
    if (!order.secretPreimageHex || !order.paymentHash) {
      throw new Error(`Commission ${id} missing creator commitment preimage`);
    }

    // Encrypt deliverable with the EXACT preimage P matching Hold Invoice payment_hash H = SHA256(P)!
    const enc = encryptToKeydropEnvelope(
      params.fileBuffer,
      order.secretPreimageHex,
      params.deterministicIvHex
    );
    if (enc.paymentHashHex.toLowerCase() !== order.paymentHash.toLowerCase()) {
      throw new Error("Deliverable encryption hash mismatch against locked Hold Invoice!");
    }

    const hashClean = enc.paymentHashHex.replace(/^0x/, "");
    const vaultFileName = `comm-${order.id}-${hashClean.slice(0, 16)}.keydrop.enc`;
    fs.writeFileSync(path.join(this.vaultsDir, vaultFileName), enc.envelope);

    const deliverable: VaultCommitment & { deliveryNote?: string } = {
      paymentHash: enc.paymentHashHex,
      ivHex: enc.ivHex,
      authTagHex: enc.authTagHex,
      ciphertextSize: enc.ciphertextSize,
      plaintextSize: enc.plaintextSize,
      ciphertextSha256: enc.ciphertextSha256,
      mimeType: params.mimeType,
      originalFileName: params.originalFileName,
      ciphertextUrl: `/api/commissions/${order.id}/ciphertext`,
      deliveryNote: params.deliveryNote,
    };

    order.deliverable = deliverable;
    order.deliverableVaultFileName = vaultFileName;
    order.updatedAt = new Date().toISOString();
    this.save();

    return {
      order,
      preimageHex: order.secretPreimageHex,
      paymentHash: order.paymentHash,
      deliverable,
    };
  }

  markCommissionSettled(
    id: string,
    data: {
      paymentPreimage: string;
      latencyMs: number;
      rpcTrace: CommissionOrder["rpcTrace"];
    }
  ): CommissionOrder {
    const order = this.findInternalCommission(id);
    if (!order) throw new Error(`Commission not found: ${id}`);
    const now = new Date().toISOString();
    order.status = "delivered_settled";
    order.paymentPreimage = ensure0x(data.paymentPreimage);
    order.latencyMs = data.latencyMs;
    order.rpcTrace = [...order.rpcTrace, ...data.rpcTrace];
    order.settledAt = now;
    order.updatedAt = now;
    this.save();
    return toPublicCommission(order);
  }

  markCommissionCancelled(
    id: string,
    rpcTrace: CommissionOrder["rpcTrace"]
  ): CommissionOrder {
    const order = this.findInternalCommission(id);
    if (!order) throw new Error(`Commission not found: ${id}`);
    const now = new Date().toISOString();
    order.status = "cancelled";
    order.rpcTrace = [...order.rpcTrace, ...rpcTrace];
    order.cancelledAt = now;
    order.updatedAt = now;
    this.save();
    return toPublicCommission(order);
  }

  readCommissionCiphertext(
    id: string,
    options?: { allowSandboxRehydrate?: boolean }
  ): {
    buffer: Buffer;
    fileName: string;
    paymentHash: string;
  } {
    const order = this.findInternalCommission(id);
    if (!order) {
      throw new Error(`No encrypted deliverable available for commission ${id}`);
    }
    if (order.deliverableVaultFileName && order.deliverable) {
      const fullPath = path.join(this.vaultsDir, order.deliverableVaultFileName);
      if (fs.existsSync(fullPath)) {
        return {
          buffer: fs.readFileSync(fullPath),
          fileName: `${order.deliverable.originalFileName}.keydrop.enc`,
          paymentHash: order.deliverable.paymentHash,
        };
      }
    }

    // Serverless hosted-sandbox fallback: if GET /ciphertext hits a fresh Lambda container
    // after deliver ran on another Lambda, deterministically reconstruct the exact `.keydrop.enc`!
    if (options?.allowSandboxRehydrate) {
      const seedKey = deriveDeterministicSeedKey(`commission:${id}`);
      const fallback = buildDefaultCommissionDeliverable(
        order.id,
        order.title,
        order.category,
        order.brief
      );
      const enc = encryptToKeydropEnvelope(
        fallback.buffer,
        seedKey.preimageHex,
        seedKey.ivHex
      );
      return {
        buffer: enc.envelope,
        fileName: `${fallback.fileName}.keydrop.enc`,
        paymentHash: enc.paymentHashHex,
      };
    }

    throw new Error(`No encrypted deliverable available for commission ${id}`);
  }
}

declare global {
  var __keydropStore: KeydropStore | undefined;
}

export function getStore(): KeydropStore {
  if (!globalThis.__keydropStore) {
    globalThis.__keydropStore = new KeydropStore();
  }
  return globalThis.__keydropStore;
}
