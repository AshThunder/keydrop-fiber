/**
 * Browser-native WebCrypto utilities for Keydrop `.keydrop.enc` verification and decryption.
 * Zero Node dependencies — safe to import directly inside React Client Components.
 *
 * Envelope format v1 (65-byte header + ciphertext):
 *   [0..4)   4B  ASCII magic "KDRP"
 *   [4..5)   1B  Version 0x01
 *   [5..17)  12B AES-256-GCM IV
 *   [17..33) 16B AES-256-GCM Auth Tag
 *   [33..65) 32B SHA-256 Payment Hash = SHA256(preimage)
 *   [65..N)  NB  AES-256-GCM Ciphertext
 */

export const KEYDROP_MAGIC_STRING = "KDRP";
export const KEYDROP_ENVELOPE_VERSION = 1;
export const KEYDROP_HEADER_BYTES = 65;

export interface ParsedEnvelopeClient {
  magic: string;
  version: number;
  iv: Uint8Array;
  authTag: Uint8Array;
  paymentHash: Uint8Array;
  ciphertext: Uint8Array;
  ivHex: string;
  authTagHex: string;
  paymentHashHex: string; // 0x-prefixed 64-char lowercase hex
  totalBytes: number;
}

export interface ClientDecryptResult {
  plaintext: Uint8Array;
  header: ParsedEnvelopeClient;
  computedHashHex: string;
  commitmentVerified: boolean;
  decryptTimeMs: number;
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.startsWith("0x") || hex.startsWith("0X") ? hex.slice(2) : hex;
  if (clean.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(clean)) {
    throw new Error("Invalid hex string");
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function bytesToHex(bytes: Uint8Array, with0x = false): string {
  let out = with0x ? "0x" : "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

/** Compute SHA-256 using browser WebCrypto `crypto.subtle.digest`. */
export async function sha256BytesClient(data: Uint8Array): Promise<string> {
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  const digest = await crypto.subtle.digest("SHA-256", copy.buffer);
  return bytesToHex(new Uint8Array(digest), true);
}

/** Parse and inspect a `.keydrop.enc` binary buffer BEFORE payment. */
export function parseKeydropEnvelopeClient(
  input: ArrayBuffer | Uint8Array
): ParsedEnvelopeClient {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.byteLength < KEYDROP_HEADER_BYTES) {
    throw new Error(
      `Invalid .keydrop.enc payload (${bytes.byteLength} bytes < ${KEYDROP_HEADER_BYTES}B header)`
    );
  }

  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (magic !== KEYDROP_MAGIC_STRING) {
    throw new Error(`Invalid Keydrop magic header: expected "KDRP", found "${magic}"`);
  }

  const version = bytes[4];
  if (version !== KEYDROP_ENVELOPE_VERSION) {
    throw new Error(`Unsupported Keydrop envelope version: ${version}`);
  }

  const iv = bytes.slice(5, 17);
  const authTag = bytes.slice(17, 33);
  const paymentHash = bytes.slice(33, 65);
  const ciphertext = bytes.slice(65);

  return {
    magic,
    version,
    iv,
    authTag,
    paymentHash,
    ciphertext,
    ivHex: bytesToHex(iv, false),
    authTagHex: bytesToHex(authTag, false),
    paymentHashHex: bytesToHex(paymentHash, true),
    totalBytes: bytes.byteLength,
  };
}

/**
 * Verify that `SHA256(paymentPreimage) === envelope.paymentHash`, then decrypt
 * the `.keydrop.enc` ciphertext live in the browser via WebCrypto AES-256-GCM.
 */
export async function decryptKeydropEnvelopeClient(
  envelopeInput: ArrayBuffer | Uint8Array,
  preimageHex: string
): Promise<ClientDecryptResult> {
  const started = performance.now();
  const header = parseKeydropEnvelopeClient(envelopeInput);
  const keyBytes = hexToBytes(preimageHex);

  if (keyBytes.byteLength !== 32) {
    throw new Error(`Preimage must be 32 bytes (received ${keyBytes.byteLength} bytes)`);
  }

  const computedHashHex = await sha256BytesClient(keyBytes);
  const commitmentVerified =
    computedHashHex.toLowerCase() === header.paymentHashHex.toLowerCase();

  if (!commitmentVerified) {
    throw new Error(
      `Cryptographic commitment failed: SHA256(preimage) ${computedHashHex} != header ${header.paymentHashHex}`
    );
  }

  // WebCrypto AES-GCM expects ciphertext || authTag (16 bytes appended)
  const combined = new Uint8Array(header.ciphertext.byteLength + header.authTag.byteLength);
  combined.set(header.ciphertext, 0);
  combined.set(header.authTag, header.ciphertext.byteLength);

  const keyCopy = new Uint8Array(keyBytes.byteLength);
  keyCopy.set(keyBytes);
  const ivCopy = new Uint8Array(header.iv.byteLength);
  ivCopy.set(header.iv);

  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyCopy.buffer,
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"]
  );

  const plainBuffer = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: ivCopy.buffer,
      tagLength: 128,
    },
    cryptoKey,
    combined.buffer
  );

  const decryptTimeMs = Math.max(0.1, Math.round((performance.now() - started) * 100) / 100);

  return {
    plaintext: new Uint8Array(plainBuffer),
    header,
    computedHashHex,
    commitmentVerified,
    decryptTimeMs,
  };
}
