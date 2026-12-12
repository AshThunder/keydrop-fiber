# Keydrop — Video Demo Script (2 Minutes 45 Seconds)

**Target Duration:** `2:45` (165 seconds) — crisp, high-signal walkthrough for Nervos/BlockDev technical judges and BRI Ventures / MDI Ventures business judges.

### Pre-Recording Setup
1. Start the real 4-node Fiber cluster: `./scripts/fiber-local.sh start` (verifies CKB v0.210.0 on `:8114` and 4 `fnn` v0.10.1 nodes on `:8227–8230`, all `ChannelReady`).
2. Start Keydrop: `pnpm dev` and open `http://localhost:3000`. Confirm the navbar pill shows green **`LIVE FNN v0.10.1`**.
3. Keep a clean terminal pane ready with `./scripts/fiber-local.sh status` and `./scripts/fiber-local.sh smoke-test` output.
4. Keep desktop audio recording ON so the decrypted 24-bit stereo WAV stem plays audibly during the demo!

---

## Shot-by-Shot Script

### 0:00 – 0:20 | The Hook: Why Micro-Commerce Is Broken (20s)

- **On Screen (`/`):**
  - Open on Keydrop's Storefront hero (`"Your Fiber receipt is the decryption key."`) with the emerald **`LIVE FNN v0.10.1`** badge visible in the single-line navbar.
  - Scroll smoothly past the 5 real encrypted drops (`$0.05` serialized chapters, `$0.15` research dossier, `$0.30` audio stem, `$0.45` 35mm photo pack, `$1.20` brutalist poster kit) and pause 3 seconds on the unit-economics comparison strip.
- **Voiceover:**
  > "Try selling a five-cent webtoon chapter or a thirty-cent synth stem from Jakarta to a buyer in Tokyo. Stripe is invite-only in Indonesia and its thirty-cent floor makes sub-dollar commerce mathematically impossible. Gumroad eats nearly eighty percent of a dollar-twenty sale. Meet **Keydrop** — zero-trust, **Pay-to-Decrypt** digital commerce powered by **Nervos Fiber Network**."

---

### 0:20 – 0:55 | Showstopper: Pre-Payment Ciphertext + Live Multi-Hop `fnn` Settlement + Live Browser WAV Decryption (35s)

- **On Screen (`/drop/obsidian-modular`):**
  - Click **Obsidian Modular — 124 BPM Analog Bass & Perc Stem (`$0.30` / `30 CKB`)**, noting the 3-way split bar (**Nadia Kusuma 65% / Bima Ardi 25% / Void Signal Jakarta 10%**).
  - **Pre-Purchase Zero-Trust Proof:** Click **"Inspect Raw Ciphertext Hex"** (and point to **"Download Encrypted `.keydrop.enc`"**) showing the `KDRP v1` 65-byte header, `AES-256-GCM` IV/AuthTag, and `paymentHash = SHA256(P)` *before spending a single Shannon*.
  - **Invoice & Pay:** Click **"Pay & Decrypt via Fiber"** -> watch the real Bech32m `fibd1...` invoice settle across our live 4-node cluster (`Buyer :8227 -> Hub LSP :8228 -> Creator :8229`), the 4-stage cryptographic proof timeline tick emerald:
    1. `HTLC Settled` (~300 ms, `0.1%` hub fee)
    2. `Preimage Verified` (`SHA256(P) === header.paymentHash` verified in browser)
    3. `Browser AES-256-GCM` (real `2,048,558 B` 24-bit WAV decrypted via WebCrypto!)
    4. `Royalty Splits Settled` (collaborator & label settled in ~95 ms!)
  - **Hit Play** on the newly unlocked HTML5 audio player so the 124 BPM analog bass & percussion loop plays for 4 seconds!
- **Voiceover:**
  > "Here is how Keydrop turns Fiber's HTLC into a trustless storefront. Every file is encrypted with **AES-256-GCM** using a random 32-byte key `P`, whose `SHA-256` hash *is* the Fiber invoice's payment hash. Before paying anything, I can download or inspect the raw `.keydrop.enc` ciphertext and verify its committed hash. Now I pay this thirty-cent stem across our live four-node `fnn v0.10.1` cluster: Buyer routes through our LSP Hub to Creator. The moment the HTLC settles, Fiber returns preimage `P`, my browser verifies the hash and decrypts this real two-megabyte 24-bit WAV locally via WebCrypto — listen, it plays immediately — while the producer, sound designer, and label receive their three-way split automatically in under a hundred milliseconds."

---

### 0:55 – 1:25 | Sub-Cent Micro-Publishing (`$0.05` Chapters) & Creator Studio (30s)

- **On Screen (`/drop/signals-below-the-grid` -> `/studio`):**
  - Open **Signals Below the Grid** (`Chapter 1: Static Under Sudirman` free -> click **Chapter 2: The Preimage Broker — `$0.05` / `5 CKB`**).
  - Click **"Pay & Decrypt via Fiber"** -> ~317 ms live settlement -> Chapter 2 decrypts seamlessly inline via WebCrypto!
  - Click **`Studio`** (`/studio`) in the navbar -> show drag-and-drop file upload (`<= 15 MB`), `$0.05 / $0.25 / $0.45 / $1.50` pricing presets with live Stripe-vs-Fiber savings, and the dynamic multi-party split builder (click **"Encrypt & Publish Drop"** if time permits or show the instant `.keydrop.enc` Vault Commitment & **"Open Live Vault"** CTA).
- **Voiceover:**
  > "That unlocks business models cards can't touch — like five-cent pay-per-chapter fiction. Chapter One is free; one click pays five cents over Fiber and decrypts Chapter Two inline with zero subscription lock-in. In Creator Studio, any artist can drag in a file, configure multi-party splits, and mint a real AES-256 encrypted vault in seconds — zero platform fees, zero payout minimums."

---

### 1:25 – 2:00 | Fiber Hold-Invoice Commission Escrow (`/commissions`) (35s)

- **On Screen (`/commissions`):**
  - Open **Bespoke Analog Synth EP Cover Art (`$2.50` / `250 CKB`)**.
  - **Step 1 (Buyer Lock):** Click **"Lock Funds in Hold Invoice"** -> show the live Hold Invoice created with **`payment_hash` ONLY** (no preimage!) and status flipping to **`HTLC Locked`** (`Inflight / Received`).
  - **Step 2 (Creator Atomic Delivery):** Click **"Deliver Sample File & Settle (`settle_invoice`)"** -> Keydrop encrypts the 623 KB deliverable to `P`, fires `settle_invoice({ payment_hash, payment_preimage })`, atomically settles funds to Creator, and decrypts the artwork live in the buyer's browser!
  - Briefly highlight **"Cancel & Refund (`cancel_invoice`)"** on the second seeded commission (*Fiber LSP Channel Liquidity Brief*), noting zero-fee instant HTLC release (`InvoiceCancelled`).
- **Voiceover:**
  > "For custom freelance commissions — huge across Indonesia and Southeast Asia — Keydrop uses **Fiber Hold Invoices**. The creator issues an invoice containing only the payment hash, never the preimage. The buyer locks funds in an in-flight HTLC — Keydrop never custodies a single Shannon. Once finished, the creator encrypts the deliverable under `P` and calls `settle_invoice`: money flows to the creator and the decryption key releases to the buyer in one atomic step. Need to abort? `cancel_invoice` refunds the locked HTLC instantly with zero fee and zero on-chain gas."

---

### 2:00 – 2:25 | Live 4-Node `fnn` v0.10.1 Proof & Transparency Inspector (`/network`) (25s)

- **On Screen (`/network` + brief terminal flash):**
  - Click **`Network`** (`/network`) in the navbar.
  - Show the live 4-node topology (`Buyer :8227 <-> Hub :8228 <-> Creator :8229 <-> Collaborator :8230`) with `ChannelReady` badges, shifted live CKB liquidity bars from the purchases just executed, recent receipts, and the raw `fnn` JSON-RPC wire trace (`new_invoice`, `send_payment`, `get_payment`, `build_router`, `settle_invoice`).
  - Point to the **Transparency & Mode Switch Panel** (`auto` / `live-fnn` / `hosted-sandbox` + custom RPC fields).
  - Quick 4-second cut to terminal showing `./scripts/fiber-local.sh smoke-test` passing all 4 live tests (`281 ms` 2-hop, `78 ms` split, `166 ms` hold-invoice settle, zero-fee cancel).
- **Voiceover:**
  > "And none of this is faked. In our Network Inspector you can see all four live `fnn v0.10.1` nodes on CKB devnet, real channel balances updating from the purchases we just made, and raw JSON-RPC traces — plus our one-command smoke test passing live in the terminal. When judges open our hosted preview link without local nodes, Keydrop transparently switches to a clearly badged Hosted Sandbox while keeping AES-256 encryption and browser WebCrypto decryption 100% real."

---

### 2:25 – 2:45 | Regional Vision & Closing (20s)

- **On Screen (`/`):**
  - Return cleanly to the Keydrop Storefront hero and end on the title card / repo command (`./scripts/fiber-local.sh start && pnpm dev`).
- **Voiceover:**
  > "Starting with Indonesia and Southeast Asia's creator economy — and scaling to RGB++ USDI stablecoin channels and Bitcoin Lightning Cross-Chain Hub checkout — Keydrop lets anyone sell any digital file at any price, with instant splits, zero chargebacks, and cryptographic fairness. **Keydrop: Your Fiber receipt is the decryption key.** Spin up all four nodes locally in one command."

---

## Recording Checklist
- [ ] Navbar clearly shows green **`LIVE FNN v0.10.1`** badge (not `HOSTED SANDBOX`) during live run.
- [ ] Decrypted 24-bit WAV audio loop (`obsidian-modular`) is clearly audible at `0:48`.
- [ ] Pre-payment `.keydrop.enc` hex inspection (`paymentHash`) is shown *before* clicking Pay.
- [ ] Live channel balance deltas + raw JSON-RPC wire traces are visible on `/network` at `2:05`.
- [ ] Total runtime lands cleanly between `2:35` and `2:50`.
