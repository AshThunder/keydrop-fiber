# Keydrop — Video Demo Script (2 Minutes 45 Seconds)

**Target Duration:** `2:45` (165 seconds) — opens like a polished consumer product launch for VC & product judges (BRI Ventures, MDI Ventures, BlockDev), then peels back the live cryptographic & 4-node `fnn` v0.10.1 engine under the hood for technical Nervos judges.

### Pre-Recording Setup
1. Start the local test harness: `./scripts/fiber-local.sh start` (boots CKB v0.210.0 on `:8114` and 4 real `fnn` v0.10.1 nodes on `:8227–8230`, all `ChannelReady`).
2. Start Keydrop (`pnpm dev` or production build on `http://localhost:3000`). Confirm the subtle header utility pill shows emerald **`Fiber · Live`**.
3. Keep a clean terminal pane ready with `./scripts/fiber-local.sh smoke-test` output.
4. Keep desktop audio capture ON so the decrypted 24-bit stereo WAV stem plays audibly during the demo!

---

## Shot-by-Shot Script

### 0:00 – 0:22 | The Consumer Hook: Global Storefront Without Stripe or 10% Fees (22s)

- **On Screen (`/` — Discover):**
  - Open cleanly on Keydrop's consumer hero: **"Sell digital work worldwide. Paid in milliseconds."** with the clean consumer nav (`Discover`, `Sell`, `Commissions`, `Library`) and bottom metrics strip (`Instant Payout · ~300 ms` | `Micro-Pricing · From $0.05` | `Revenue Splits · Automatic`).
  - Scroll smoothly across **Featured Releases** (`$0.05` serialized chapters, `$0.15` research dossier, `$0.30` audio stem, `$0.45` 35mm photo pack, `$1.20` brutalist poster kit) and pause 3 seconds on the Stripe vs. Gumroad vs. Keydrop creator-economics table.
- **Voiceover:**
  > "Try selling a five-cent webtoon chapter or a thirty-cent synth stem from Jakarta to a buyer in Tokyo. Stripe is invite-only in Indonesia and its thirty-cent floor makes sub-dollar digital goods impossible. Gumroad takes nearly eighty percent of a dollar-twenty sale. Meet **Keydrop** — a global digital storefront and micro-publishing marketplace where creators keep ninety-nine-point-nine percent and get paid in milliseconds, powered invisibly by **Nervos Fiber Network**."

---

### 0:22 – 1:00 | Effortless Buyer Unlock + 1-Click "Under the Hood" Cryptographic Proof (38s)

- **On Screen (`/drop/obsidian-modular`):**
  - Click **Obsidian Modular — 124 BPM Analog Bass & Perc Stem (`$0.30` / `30 CKB`)**. Show the clean Gumroad-grade product page and 3-way split breakdown (**Nadia Kusuma 65% / Bima Ardi 25% / Void Signal Jakarta 10%**).
  - **Consumer Checkout Moment:** Click **"Buy & Unlock Now: $0.30"** -> in ~315 ms the real 24-bit stereo WAV unlocks directly in the browser, **"Saved to My Library"** appears, and **hit Play** on the HTML5 audio player so the 124 BPM bass & synth stem plays audibly for 4 seconds!
  - **Peel Back the Engine (1 Click):** Click **"Verify Fair-Exchange Proof (Under the Hood)"** to expand the live cryptographic proof panel:
    - Show the 4 live completed proof stages (`HTLC Settled`, `Preimage Verified` `SHA256(P) == H`, `Browser AES-256-GCM`, `Royalty Splits Settled`), plus point to **"Download Encrypted `.keydrop.enc`"** and **"Inspect Raw Ciphertext Hex"** proving buyers can verify the sealed file *before* paying!
  - Click **`Library`** in the navbar to show the unlocked stem saved immediately in **My Library** (with direct `Open` & `Download`) alongside **Copy Share Link**.
- **Voiceover:**
  > "For buyers, it feels as effortless as Bandcamp or Gumroad — no account, no credit card. I click **Buy & Unlock Now** on this thirty-cent synth stem from Yogyakarta. Three hundred milliseconds later, the real two-megabyte 24-bit WAV unlocks right in my browser — listen, it plays immediately — and saves straight to **My Library**. And if we open **Under the Hood**, here's the magic only Fiber makes possible: every file is AES-256 encrypted to a secret key `P` whose SHA-256 hash *is* the Fiber invoice's payment hash. Paying the invoice atomically delivers key `P` to my browser for local WebCrypto decryption, while the producer, sound designer, and label split their earnings automatically in under a hundred milliseconds."

---

### 1:00 – 1:28 | `$0.05` Serialized Micro-Publishing & Creator Studio (28s)

- **On Screen (`/drop/signals-below-the-grid` -> `/studio`):**
  - Open **Signals Below the Grid** (`Chapter 1` free -> select **Chapter 2: The Preimage Broker — `$0.05`**).
  - Click **"Unlock Chapter 2: $0.05"** -> ~315 ms live settlement -> Chapter 2 prose unlocks seamlessly inline without a subscription paywall.
  - Click **`Sell`** (`/studio`) -> show **"Publish on Keydrop"**: drag-and-drop upload (`<= 15 MB`) or Markdown chapter editor, `$0.05 / $0.25 / $0.45 / $1.50` pricing presets with live Stripe-vs-Fiber take-home math, dynamic multi-party collaborator splits, and **"Publish Storefront Link"** -> **"Open Storefront Page"**.
- **Voiceover:**
  > "Sub-cent fees unlock products cards can't touch — like five-cent pay-per-chapter fiction and webtoons. Chapter One is free; one click unlocks Chapter Two for five cents inline. And in **Sell**, any creator drags in a file, sets a price as low as five cents, splits revenue with collaborators, and publishes a shareable link in thirty seconds — zero platform fees, zero payout minimums."

---

### 1:28 – 2:00 | Protected Custom Commissions (`/commissions`) (32s)

- **On Screen (`/commissions`):**
  - Open **Protected Custom Commissions** -> **Bespoke Analog Synth EP Cover Art (`$2.50`)**.
  - **Step 1 (Buyer Escrow):** Click **"Lock Funds in Escrow"** (`Hold Invoice`) -> funds lock safely in-flight without handing cash upfront or trusting Keydrop with custody.
  - **Step 2 (Atomic Delivery):** Click **"Deliver Sample File & Get Paid"** (`settle_invoice`) -> creator encrypts and delivers the `623 KB` artwork, `settle_invoice` atomically pays the creator and releases the decryption key, and the finished cover art renders live in the buyer's browser!
  - Briefly highlight **"Cancel & Refund Fully"** (`cancel_invoice`) on the second commission (*Fiber LSP Channel Liquidity Brief*), noting an instant zero-fee refund if cancelled before delivery.
- **Voiceover:**
  > "For custom freelance commissions — huge across Southeast Asia — Keydrop offers **Protected Custom Commissions** powered by Fiber Hold Invoices. Buyers lock funds safely without trusting Keydrop with custody. The moment the creator delivers the finished file, payment and decryption unlock atomically in one step. Cancel before delivery? Funds return to the buyer instantly with zero fee and zero on-chain gas."

---

### 2:00 – 2:25 | Live 4-Node `fnn` v0.10.1 Proof & Transparency (`/network`) (25s)

- **On Screen (Click **`Fiber · Live`** pill -> `/network` + brief terminal flash):**
  - Click the emerald **`Fiber · Live`** status pill in the navbar (or footer **Fiber Rail Inspector**) to open **Fiber Payment Rail & Transparency Inspector (`/network`)**.
  - Show all four live `fnn v0.10.1` nodes (`Buyer :8227 <-> Hub :8228 <-> Creator :8229 <-> Collaborator :8230`), shifted CKB channel liquidity bars from the purchases just executed, settled receipts ledger, and raw JSON-RPC wire trace (`new_invoice`, `send_payment`, `get_payment`, `build_router`, `settle_invoice`).
  - Point to the Transparency & Mode Switch panel (`Auto` / `Live Fiber` / `Sandbox Mode`), plus a 3-second cut to terminal showing `./scripts/fiber-local.sh smoke-test` passing live.
- **Voiceover:**
  > "And every cent we just moved ran live. Clicking the live status pill opens the **Fiber Rail Inspector** showing all four real `fnn v0.10.1` nodes on CKB devnet, real channel balances shifting in real time, and raw JSON-RPC wire traces. On public hosted previews without local nodes, Keydrop transparently switches to a badged Sandbox Mode while keeping AES-256 encryption and browser WebCrypto decryption 100% real."

---

### 2:25 – 2:45 | Regional Scale Vision & Closing (20s)

- **On Screen (`/`):**
  - Return cleanly to Keydrop's Discover hero (`"Sell digital work worldwide. Paid in milliseconds."`) with `./scripts/fiber-local.sh start && pnpm dev` on the closing card.
- **Voiceover:**
  > "Starting with Indonesia and Southeast Asia's creator economy — and scaling to RGB++ USDI stablecoin channels and Bitcoin Lightning Cross-Chain Hub checkout — Keydrop lets any creator sell any digital file at any price, with instant splits, zero chargebacks, and zero platform gatekeepers. **Keydrop: Sell digital work worldwide. Paid in milliseconds.**"

---

## Recording Checklist
- [ ] Header shows emerald **`Fiber · Live`** pill (not **`Sandbox Mode`**) during live run.
- [ ] Opening 20 seconds feels unmistakably like a consumer creator marketplace (no jargon wall).
- [ ] Decrypted 24-bit WAV audio loop (`obsidian-modular`) plays audibly at `0:38`.
- [ ] Expand **Verify Fair-Exchange Proof (Under the Hood)** cleanly at `0:45` and open **My Library** drawer at `0:55`.
- [ ] Show shifted live channel balances + JSON-RPC wire traces on `/network` at `2:05`.
- [ ] Keep total runtime strictly between `2:35` and `2:50`.
