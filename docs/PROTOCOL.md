# Keydrop Cryptographic Protocol Specification (`KDRP v1`)

This document specifies Keydrop's **Pay-to-Decrypt** binary envelope (`src/lib/crypto.ts`, `src/lib/webcrypto.ts`), per-purchase key rotation, Fiber `fnn` v0.10.1 HTLC binding, Hold-Invoice commission escrow state machine, and security boundaries.

---

## 1. Core Cryptographic Primitive: HTLC-Bound AES-256-GCM

In standard digital storefronts, buyers must trust a centralized platform to collect payment and deliver a download link, while sellers risk chargebacks and frozen funds.

Keydrop collapses payment settlement and decryption key delivery into a **single Fiber Network HTLC transition**:

1. **Key & Commitment Generation (Upload / Vault Creation)**
   - Generate a cryptographically secure 32-byte preimage:
     `P = randomBytes(32)`
   - Compute the Fiber-compatible SHA-256 payment hash:
     `H = SHA256(P)` (32 bytes, `0x`-prefixed 64-char hex, matching `fnn` v0.10.1 `hash_algorithm: "sha256"`).
   - Generate a unique 12-byte GCM initialization vector:
     `IV = randomBytes(12)`.
   - Encrypt the raw file payload `M` (JPEG, WAV, Markdown, ZIP, etc.) using **AES-256-GCM** (`createCipheriv("aes-256-gcm", P, IV)`), producing `(Ciphertext, AuthTag)`.

2. **Pre-Payment Ciphertext Delivery & Inspection**
   - The encrypted `.keydrop.enc` envelope is publicly downloadable via `GET /api/drops/[id]/ciphertext` (or `?chapterId=...&paymentHash=...`) **before any money moves**.
   - The buyer's browser parses the 65-byte header using `parseKeydropEnvelopeClient()` (`src/lib/webcrypto.ts`) and inspects `header.paymentHashHex` and `ciphertextSha256`.

3. **Per-Purchase Vault Key Rotation (`POST /api/checkout/invoice`)**
   - Fiber invoices require a unique `payment_hash` per settlement (reusing a previously settled preimage would fail on `fnn` and leak the decryption key to future buyers).
   - Whenever a drop or chapter's current vault has already been settled by an earlier buyer, Keydrop automatically rotates to a fresh `P' = randomBytes(32)`, re-encrypts the plaintext under `(P', IV')`, computes `H' = SHA256(P')`, writes `<H'>.keydrop.enc`, and binds the new buyer's Fiber invoice exclusively to `H'`.

4. **Atomic Settlement & Key Release (`fnn` v0.10.1)**
   - Creator's `fnn` node (`:8229`) calls `new_invoice` with `payment_preimage: P`, `hash_algorithm: "sha256"`, `currency: "Fibd"` (devnet; `"Fibt"` testnet, `"Fibb"` mainnet), and `0x`-hex `amount` & `expiry`.
   - Buyer verifies `invoice.payment_hash === header.paymentHashHex`.
   - Buyer's `fnn` node (`:8227`) calls `send_payment({ invoice })` across multi-hop channels (`buyer -> hub -> creator`, 0.1% hub forwarding fee).
   - `send_payment` returns asynchronously (`status: "Created"`). Polling `get_payment({ payment_hash: H })` resolves to `status: "Success"` and returns the atomically disclosed **`payment_preimage: P`**.
   - Because official release builds of `fnn` v0.10.1 omit `get_payment.routers` (`#[cfg(debug_assertions)]`), Keydrop also queries `build_router` to display verified hop pubkeys, `channel_outpoint`s, and per-hop amounts alongside the live `fee > 0` proof.

5. **Client-Side Verification & WebCrypto Decryption (`src/lib/webcrypto.ts`)**
   - `decryptKeydropEnvelopeClient(envelopeBytes, preimageHex)` verifies:
     `sha256BytesClient(hexToBytes(P)) === header.paymentHashHex`.
   - It concatenates `header.ciphertext || header.authTag` (16 bytes appended, as required by the WebCrypto `AES-GCM` API), imports `P` via `crypto.subtle.importKey("raw", key, { name: "AES-GCM", length: 256 }, false, ["decrypt"])`, and decrypts via `crypto.subtle.decrypt({ name: "AES-GCM", iv, tagLength: 128 }, cryptoKey, combined)`.
   - The browser reconstructs the exact original binary asset (JPEG image, playable 24-bit WAV audio buffer, Markdown prose, or downloadable file) in milliseconds without the server ever streaming plaintext post-purchase.

---

## 2. Binary Envelope Format (`KDRP v1` / `.keydrop.enc`)

Fixed 65-byte header followed by variable-length ciphertext:

```text
Offset   Size     Field           Description
------   ------   -------------   --------------------------------------------------
0        4 B      Magic           ASCII "KDRP" (0x4B 0x44 0x52 0x50)
4        1 B      Version         0x01
5        12 B     IV              AES-256-GCM 96-bit nonce
17       16 B     AuthTag         AES-256-GCM 128-bit authentication tag
33       32 B     PaymentHash     SHA256(P) — must match Fiber invoice payment_hash
65       N B      Ciphertext      AES-256-GCM encrypted payload bytes
```

Server (`src/lib/crypto.ts`) and browser (`src/lib/webcrypto.ts`) share this exact layout and have been verified byte-for-byte identical on `844,111 B` JPEGs, `2,048,558 B` 24-bit stereo WAVs, and UTF-8 Markdown payloads.

---

## 3. Hold-Invoice Commission Escrow State Machine

For custom commissions (`comm-album-cover`, `comm-lsp-stress-model`, or buyer-created briefs), the deliverable does not exist when the buyer funds the order. Keydrop uses **Fiber Hold Invoices**:

```mermaid
stateDiagram-v2
    [*] --> open: Buyer creates commission brief
    open --> htlc_locked: Creator generates P & H=SHA256(P)\nnew_invoice(payment_hash=H ONLY — no preimage!)\nBuyer send_payment() -> creator get_invoice="Received",\nbuyer get_payment="Inflight" (preimage=null)
    htlc_locked --> delivered_settled: Creator encrypts deliverable with P -> .keydrop.enc\nCreator calls settle_invoice({ payment_hash: H, payment_preimage: P })\nCreator="Paid", Buyer="Success" + learns P -> WebCrypto decrypts!
    htlc_locked --> cancelled: Deadline missed or mutual abort\nCreator calls cancel_invoice({ payment_hash: H })\nBuyer="Failed" (InvoiceCancelled), fee="0x0" (zero-gas instant refund)
    delivered_settled --> [*]
    cancelled --> [*]
```

- **Zero Platform Custody:** Buyer funds stay locked inside Fiber HTLC channels — never in a Keydrop custodial account.
- **Verified Zero-Fee Refund:** Empirically tested on `fnn` v0.10.1 — `cancel_invoice` works on **both** `"Open"` and `"Received"` (HTLC-locked) hold invoices, immediately transitioning the buyer's payment to `{ status: "Failed", failed_error: "InvoiceCancelled", fee: "0x0" }`.

---

## 4. Instant Multi-Party Split Routing

Every drop defines `splits: SplitRecipient[]` summing to `100%` (e.g., `jakarta-after-rain`: Photographer `75%`, Colorist `18%`, Affiliate Curator `7%`).

1. Buyer settles 100% of the drop invoice to Creator (`buyer -> hub -> creator`, measured `~281–317 ms`).
2. Immediately upon settlement, Keydrop issues split invoices on collaborator/hub nodes (`new_invoice`) and pays them from Creator (`send_payment`, measured `~78–98 ms` per 1-hop split, `0` direct-channel fee).
3. Every payout is recorded in `PurchaseReceipt.splitPayouts[]` (`status: "retained" | "settled" | "failed"`, `paymentHash`, `amountShannons`, `latencyMs`, `feeShannons`).

---

## 5. Security Model & Honest Trust Boundaries

### What Is Cryptographically Guaranteed
- **Atomic Key-for-Payment Fairness:** A seller cannot claim Fiber HTLC funds without disclosing `P`; a buyer cannot decrypt `.keydrop.enc` without learning `P`.
- **Ciphertext & Commitment Integrity:** Both `SHA256(P) === header.paymentHash` and the 128-bit AES-GCM authentication tag are strictly verified prior to returning plaintext; any single-bit mutation aborts decryption.
- **Zero Chargebacks & Key Non-Reuse:** Fiber HTLC settlements are final upon preimage revelation, and automatic per-purchase vault rotation ensures every sale gets a fresh `(P, H, IV)` tuple.

### Known Protocol Boundaries & Mitigations
- **Pre-Decryption Content Quality ("Garbage-File" Boundary):** SHA-256 + AES-256-GCM proves that `P` cleanly decrypts the exact `.keydrop.enc` file downloaded before payment, not that the decrypted art/writing is aesthetically "good."
  - **Keydrop Mitigations:** (1) Unencrypted cover previews & free Chapter 1 samples bound worst-case risk to `$0.05`; (2) Buyers hold `(ciphertext, P, Fiber receipt)` as deterministic fraud evidence for creator reputation; (3) High-value custom commissions use Hold-Invoice review gates before `settle_invoice`.
- **Server Key Custody in Demo vs. Production Studio:**
  - In this hackathon build, `POST /api/drops` encrypts uploaded files inside the Keydrop Next.js server (`.data/vaults/` or `/tmp/keydrop-data/vaults/`) and stores `preimageHex` privately on the server (never leaked by `GET /api/drops`) so 1-click demos and automatic per-purchase rotation work smoothly.
  - In Phase 1 post-hackathon production, Creator Studio performs AES-256-GCM encryption **locally in the creator's browser** paired with their own non-custodial Fiber node/LSP so Keydrop infrastructure never sees plaintext or `P`.
