import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Keydrop `.keydrop.enc` binary envelope v1:
 *   [0..4)   4B  ASCII magic "KDRP" (0x4b 0x44 0x52 0x50)
 *   [4..5)   1B  Version byte 0x01
 *   [5..17)  12B AES-256-GCM IV (96-bit nonce)
 *   [17..33) 16B AES-256-GCM Auth Tag (128-bit)
 *   [33..65) 32B SHA-256 Payment Hash = SHA256(preimage)
 *   [65..N)  NB  AES-256-GCM Ciphertext
 */
export const KEYDROP_MAGIC = Buffer.from("KDRP", "ascii");
export const KEYDROP_VERSION = 0x01;
export const KEYDROP_HEADER_LEN = 65;

export interface KeydropEnvelopeHeader {
  magic: string;
  version: number;
  iv: Buffer;
  authTag: Buffer;
  paymentHash: Buffer;
  ivHex: string;
  authTagHex: string;
  paymentHashHex: string; // 0x-prefixed 64-char hex
}

export interface EncryptedVaultResult {
  envelope: Buffer;
  preimageHex: string; // 0x-prefixed 32-byte key P
  paymentHashHex: string; // 0x-prefixed SHA256(P)
  ivHex: string;
  authTagHex: string;
  ciphertextSha256: string; // 0x-prefixed SHA256(envelope)
  ciphertextSize: number;
  plaintextSize: number;
}

export function strip0x(hex: string): string {
  return hex.startsWith("0x") || hex.startsWith("0X") ? hex.slice(2) : hex;
}

export function ensure0x(hex: string): string {
  return `0x${strip0x(hex).toLowerCase()}`;
}

export function hexToBuffer(hex: string): Buffer {
  const clean = strip0x(hex.trim());
  if (clean.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(clean)) {
    throw new Error("Invalid hex string");
  }
  return Buffer.from(clean, "hex");
}

/** Generate a cryptographically random 32-byte preimage P and its SHA-256 payment_hash H. */
export function generatePreimagePair(): {
  preimageHex: string;
  paymentHashHex: string;
} {
  const preimage = randomBytes(32);
  const preimageHex = `0x${preimage.toString("hex")}`;
  const paymentHashHex = sha256Hex(preimage);
  return { preimageHex, paymentHashHex };
}

/**
 * Derive a deterministic 32-byte preimage P, SHA-256 payment_hash H, and 12-byte AES-GCM IV
 * for seeded demo drops/chapters so serverless cold starts produce byte-for-byte identical
 * `.keydrop.enc` vaults across instances. Never used for user uploads or rotated live keys.
 */
export function deriveDeterministicSeedKey(seedId: string): {
  preimageHex: string;
  paymentHashHex: string;
  ivHex: string;
} {
  const preimage = createHash("sha256")
    .update(`keydrop-seed-v1:${seedId}`)
    .digest();
  const iv = createHash("sha256")
    .update(`keydrop-seed-iv-v1:${seedId}`)
    .digest()
    .subarray(0, 12);
  const paymentHash = createHash("sha256").update(preimage).digest();
  return {
    preimageHex: `0x${preimage.toString("hex")}`,
    paymentHashHex: `0x${paymentHash.toString("hex")}`,
    ivHex: iv.toString("hex"),
  };
}

/** Compute SHA-256 over raw bytes OR a hex-encoded 32-byte preimage string. */
export function sha256Hex(input: Buffer | Uint8Array | string): string {
  const bytes =
    typeof input === "string"
      ? hexToBuffer(input)
      : Buffer.from(input.buffer, input.byteOffset, input.byteLength);
  return `0x${createHash("sha256").update(bytes).digest("hex")}`;
}

/**
 * Encrypt arbitrary plaintext bytes with REAL AES-256-GCM using a 32-byte preimage key `P`.
 * If `preimageHex` or `ivHex` is omitted, cryptographically random bytes are generated.
 */
export function encryptToKeydropEnvelope(
  plaintext: Buffer | Uint8Array,
  preimageHex?: string,
  ivHex?: string
): EncryptedVaultResult {
  const keyBuf = preimageHex ? hexToBuffer(preimageHex) : randomBytes(32);
  if (keyBuf.length !== 32) {
    throw new Error(`AES-256-GCM preimage must be exactly 32 bytes (got ${keyBuf.length})`);
  }

  const iv = ivHex ? hexToBuffer(ivHex) : randomBytes(12);
  if (iv.length !== 12) {
    throw new Error(`AES-256-GCM IV must be exactly 12 bytes (got ${iv.length})`);
  }
  const paymentHashBuf = createHash("sha256").update(keyBuf).digest();

  const cipher = createCipheriv("aes-256-gcm", keyBuf, iv);
  const plainBuf = Buffer.isBuffer(plaintext)
    ? plaintext
    : Buffer.from(plaintext.buffer, plaintext.byteOffset, plaintext.byteLength);
  const encrypted = Buffer.concat([cipher.update(plainBuf), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const versionBuf = Buffer.from([KEYDROP_VERSION]);
  const envelope = Buffer.concat([
    KEYDROP_MAGIC,
    versionBuf,
    iv,
    authTag,
    paymentHashBuf,
    encrypted,
  ]);

  const ciphertextSha256 = `0x${createHash("sha256").update(envelope).digest("hex")}`;

  return {
    envelope,
    preimageHex: `0x${keyBuf.toString("hex")}`,
    paymentHashHex: `0x${paymentHashBuf.toString("hex")}`,
    ivHex: iv.toString("hex"),
    authTagHex: authTag.toString("hex"),
    ciphertextSha256,
    ciphertextSize: envelope.length,
    plaintextSize: plainBuf.length,
  };
}

/** Parse and validate the 65-byte `.keydrop.enc` envelope header without needing the decryption key. */
export function parseKeydropEnvelope(envelope: Buffer | Uint8Array): {
  header: KeydropEnvelopeHeader;
  ciphertext: Buffer;
} {
  const buf = Buffer.isBuffer(envelope)
    ? envelope
    : Buffer.from(envelope.buffer, envelope.byteOffset, envelope.byteLength);

  if (buf.length < KEYDROP_HEADER_LEN) {
    throw new Error(
      `Invalid .keydrop.enc file: too short (${buf.length} bytes, minimum ${KEYDROP_HEADER_LEN})`
    );
  }

  const magic = buf.subarray(0, 4).toString("ascii");
  if (magic !== "KDRP") {
    throw new Error(`Invalid .keydrop.enc magic header: expected "KDRP", got "${magic}"`);
  }

  const version = buf[4];
  if (version !== KEYDROP_VERSION) {
    throw new Error(`Unsupported .keydrop.enc version: 0x${version.toString(16)}`);
  }

  const iv = Buffer.from(buf.subarray(5, 17));
  const authTag = Buffer.from(buf.subarray(17, 33));
  const paymentHash = Buffer.from(buf.subarray(33, 65));
  const ciphertext = Buffer.from(buf.subarray(65));

  return {
    header: {
      magic,
      version,
      iv,
      authTag,
      paymentHash,
      ivHex: iv.toString("hex"),
      authTagHex: authTag.toString("hex"),
      paymentHashHex: `0x${paymentHash.toString("hex")}`,
    },
    ciphertext,
  };
}

/** Decrypt a `.keydrop.enc` envelope using a 32-byte Fiber `payment_preimage` key `P`. */
export function decryptKeydropEnvelopeServer(
  envelope: Buffer | Uint8Array,
  preimageHex: string
): {
  plaintext: Buffer;
  header: KeydropEnvelopeHeader;
  paymentHashMatchesPreimage: boolean;
  plaintextSha256: string;
} {
  const { header, ciphertext } = parseKeydropEnvelope(envelope);
  const keyBuf = hexToBuffer(preimageHex);
  if (keyBuf.length !== 32) {
    throw new Error(`Invalid preimage length: expected 32 bytes, got ${keyBuf.length}`);
  }

  const computedHashHex = sha256Hex(keyBuf);
  const paymentHashMatchesPreimage =
    computedHashHex.toLowerCase() === header.paymentHashHex.toLowerCase();

  if (!paymentHashMatchesPreimage) {
    throw new Error(
      `Commitment mismatch: SHA256(preimage) ${computedHashHex} != envelope paymentHash ${header.paymentHashHex}`
    );
  }

  const decipher = createDecipheriv("aes-256-gcm", keyBuf, header.iv);
  decipher.setAuthTag(header.authTag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  const plaintextSha256 = `0x${createHash("sha256").update(plaintext).digest("hex")}`;

  return {
    plaintext,
    header,
    paymentHashMatchesPreimage,
    plaintextSha256,
  };
}
