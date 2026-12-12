# Keydrop — Pay-to-Decrypt Digital Commerce on Nervos Fiber Network

> **Zero-trust digital storefronts, sub-cent micro-publishing, instant multi-party royalty splits, and Hold-Invoice commission escrow — powered by Nervos CKB (`ckb` v0.210.0) and Fiber Network (`fnn` v0.10.1).**

Built for **"Show Me the Use Case: Fiber Network Product Hackathon"** (Nervos Community Catalyst / CKBoost, December 2026).

---

## Why Keydrop?

Selling a `$0.05` serialized webtoon chapter, a `$0.30` audio stem, or a `$0.45` fine-art photo pack across borders is **mathematically broken** on legacy payment rails:

- **Stripe's `$0.30 + 2.9%` floor** consumes **69.6%** of a `$0.45` sale, prohibits sub-`$0.50` charges outright, and remains **preview/invite-only in Indonesia** and **not natively supported in the Philippines or Vietnam**.
- **Gumroad's `10% + $0.50` + processing (`~2.9% + $0.30`)** eats **79.6%** of a `$1.20` digital product and blocks anything below `$0.99`.
- **Cross-border creators** in Southeast Asia, Africa, and LATAM face 4–7% PayPal FX spreads, account freezes, 7–30 day payout delays, and unworkable multi-collaborator splits.

**Keydrop turns Fiber Network's HTLC payment primitive directly into a cryptographic commerce engine:**

1. **Cryptographic Pay-to-Decrypt Fair Exchange:** Every digital product is encrypted with **AES-256-GCM** using a random 32-byte key `P` whose `SHA256(P)` *is* the Fiber invoice's `payment_hash`. Buyers download the raw `.keydrop.enc` ciphertext **before paying**. Settling the Fiber invoice atomically delivers `payment_preimage = P` over the HTLC wire (`get_payment`), and the buyer's browser decrypts the file locally via WebCrypto (`SubtleCrypto`) in `< 80 ms`.
2. **Sub-Cent Micro-Publishing:** Unlocks `$0.05` pay-per-chapter fiction, `$0.15` research briefs, and `$0.30` audio stems with a `0.1%` multi-hop hub fee and zero payout minimums.
3. **Instant Multi-Hop Revenue Splits:** Co-creators, colorists, and affiliates receive their percentage shares automatically over Fiber channels (`Buyer -> Hub -> Creator -> Collaborator`) in `~78–98 ms` per split.
4. **Trust-Minimized Commission Escrow (Fiber Hold Invoices):** Buyers lock funds in a Fiber **Hold Invoice** (`new_invoice` with `payment_hash` only, omitting `payment_preimage`). Creators deliver an encrypted `.keydrop.enc` file bound to that hash and call `settle_invoice` for an atomic money-for-key swap — or `cancel_invoice` for an instant, zero-fee HTLC refund (`failed_error: "InvoiceCancelled"`).

---

## Pay-to-Decrypt Protocol Flow

```mermaid
sequenceDiagram
    autonumber
    participant B as Buyer Browser (WebCrypto)
    participant BN as Buyer fnn (:8227)
    participant H as Hub LSP fnn (:8228)
    participant CN as Creator fnn (:8229)
    participant CO as Collaborator fnn (:8230)
    participant S as Keydrop API

    Note over S: Asset encrypted with AES-256-GCM<br/>Key = P (32B), Hash = SHA256(P)
    B->>S: 1. GET /api/drops/[id]/ciphertext (pre-payment .keydrop.enc)
    B->>S: 2. POST /api/checkout/invoice
    S->>CN: new_invoice(payment_preimage=P, hash_algorithm="sha256", currency="Fibd")
    CN-->>B: Fiber Invoice (payment_hash = SHA256(P)) + QR + RPC trace
    B->>BN: 3. POST /api/checkout/pay -> send_payment({ invoice })
    BN->>H: HTLC Locked (hash = SHA256(P), 0.1% hub fee)
    H->>CN: HTLC Forwarded (hash = SHA256(P))
    CN-->>H: Settles HTLC — Reveals Preimage P
    H-->>BN: Settles HTLC — Forwards Preimage P
    BN-->>B: 4. get_payment() -> status="Success", payment_preimage=P (~280-320ms)
    Note over B: Verify SHA256(P) == header.paymentHash<br/>WebCrypto AES-256-GCM Decrypt (< 80ms)
    par Instant Royalty Split (~78-98ms)
        S->>CO: new_invoice(splitAmount)
        CN->>CO: send_payment(splitInvoice)
        CO-->>CN: Settled (0 fee, $0 payout min)
    end
```

See [docs/PROTOCOL.md](docs/PROTOCOL.md) for the exact `KDRP v1` `.keydrop.enc` binary envelope format, per-purchase key rotation, Hold-Invoice escrow state machine, and security threat model.

---

## Transparency: What Is Real vs. What Is Simulated

Keydrop runs live against a **100% real local 4-node Nervos Fiber Network (`fnn` v0.10.1) + CKB (`ckb` v0.210.0) devnet cluster** (or any configured external `fnn` testnet/devnet RPC URLs), AND automatically degrades gracefully on stateless public hosting to a transparently labeled **Hosted Protocol Sandbox** when local daemons are unreachable.

Every screen, purchase receipt, and inspector panel explicitly displays the active execution mode (`mode: "live-fnn"` vs. `mode: "hosted-sandbox"`).

| Subsystem | Live Local / Custom `fnn` Mode (`live-fnn`) | Hosted Preview Sandbox Mode (`hosted-sandbox`) |
| --- | --- | --- |
| **AES-256-GCM Encryption & `.keydrop.enc` Vaults** | **100% Real** (`node:crypto` AES-256-GCM on seeded drops + live uploads + per-purchase key rotation) | **100% Real** (identical `.keydrop.enc` ciphertext envelopes) |
| **Browser Client-Side Decryption** | **100% Real** (WebCrypto `SubtleCrypto.decrypt('AES-GCM')` + `SHA-256` commitment check in `src/lib/webcrypto.ts`) | **100% Real** (identical browser WebCrypto decryption using released `P`) |
| **Pre-Payment Ciphertext Download** | **100% Real** (`GET /api/drops/[id]/ciphertext` & `GET /api/commissions/[id]/ciphertext`) | **100% Real** (identical raw binary downloads) |
| **Seeded Digital Goods** (844 KB 35mm JPEG, brutalist editorial JPEG, 2.05 MB synthesized 24-bit stereo WAV loop, SEA research dossier, 4-chapter `$0.05` micro-novel) | **100% Real** encrypted files that render, play live in `<audio>`, or unlock inline upon decryption | **100% Real** encrypted files that render, play live in `<audio>`, or unlock inline upon decryption |
| **Fiber Payment Channels, Invoices & Multi-Hop HTLCs** | **100% Real** — 4 live `fnn` v0.10.1 nodes (`buyer <-> hub <-> creator <-> collaborator`) on CKB v0.210.0 devnet with deployed `FundingLock`, `CommitmentLock`, `CkbAuth`, `SimpleUDT`, and `XUDT` RISC-V contracts; real JSON-RPC calls (`new_invoice`, `send_payment`, `get_payment`, `get_invoice`, `settle_invoice`, `cancel_invoice`, `build_router`, `list_channels`, `node_info`) | **Simulated Transport** — deterministic 4-node protocol state machine (`fibt1sandbox...` invoices) mirroring channel balances, HTLC locks, Hold Invoices, and RPC traces (explicitly labeled `HOSTED SANDBOX`) |
| **CKB Wallet Connector** | **Real** (`@ckb-ccc/ccc@1.3.8` + `@ckb-ccc/connector-react@2.3.1`) | **Real** client-side connector (optional for sandbox testing) |
| **USD Display Prices** | Reference USD conversion alongside exact CKB & Shannon amounts (`1 CKB = $0.01` demo reference) | Reference USD conversion alongside exact CKB & Shannon amounts |

---

## Verified Live `fnn` v0.10.1 Benchmarks

Measured end-to-end against our real 4-node `fnn` v0.10.1 + `ckb` v0.210.0 devnet cluster (`./scripts/fiber-local.sh smoke-test` & full Next.js API E2E suite):

| Verified Live Flow | Route | Measured Latency | Fee | Cryptographic Proof |
| --- | --- | --- | --- | --- |
| **Smoke Test: 2-Hop Pay-to-Decrypt** | `buyer -> hub -> creator` | **`281 ms`** | `0.1%` hub fee | Real AES-256-GCM decrypt from HTLC `payment_preimage` |
| **Smoke Test: 1-Hop Split Payout** | `creator -> collaborator` | **`78 ms`** | `0` | Direct channel settlement (`3-hop buyer -> collaborator`: `458 ms`) |
| **Smoke Test: Hold-Invoice Escrow** | `buyer -> hub -> creator` | **`166 ms`** (`settle_invoice`) | `0.1%` / **`0` on cancel** | Both `"Open"` and `"Received"` (HTLC-locked) `cancel_invoice` verified (`InvoiceCancelled`) |
| **E2E: `jakarta-after-rain` (`$0.45` / 45 CKB)** | 2-hop + 3-way splits | **`313 ms`** + **`98 ms` / `94 ms`** splits | `0.1%` | WebCrypto decrypted `844,111 B` JPEG byte-for-byte; repeat purchase rotated vault (`314 ms`) |
| **E2E: `obsidian-modular` (`$0.30` / 30 CKB)** | 2-hop + 3-way splits | Sub-400 ms | `0.1%` | WebCrypto decrypted `2,048,558 B` 24-bit / 44.1 kHz stereo RIFF/WAVE |
| **E2E: `signals-below-the-grid` Ch.2 (`$0.05` / 5 CKB)** | 2-hop + 2-way split | **`317 ms`** | `0.1%` | Chapter 2 Markdown decrypted inline via WebCrypto |
| **E2E: Hold-Invoice Commission (`$2.50` / 250 CKB)** | Lock -> Deliver -> Settle | Sub-350 ms | `0.1%` | WebCrypto decrypted `623,700 B` deliverable upon `settle_invoice`; `cancel_invoice` refunded with `0` fee |

---

## Quick Start

### Option A — Full Live 4-Node Nervos Fiber (`fnn` v0.10.1) + CKB Devnet Mode (Recommended for Judges)

Requires Linux (`x86_64` or `aarch64`), `curl`, `tar`, Node.js 20+, and `pnpm`. **Zero Docker required.**

```bash
# 1. Install app dependencies
pnpm install

# 2. Download portable ckb v0.210.0 & fnn v0.10.1, boot CKB devnet + 4 Fiber nodes,
#    open & fund balanced multi-hop channels (buyer <-> hub <-> creator <-> collaborator)
./scripts/fiber-local.sh start

# 3. Verify all 4 live Fiber flows (2-hop Pay-to-Decrypt, split payout,
#    Hold Invoice settle & cancel) directly against real fnn v0.10.1
./scripts/fiber-local.sh smoke-test

# 4. Launch Keydrop (auto-detects live fnn nodes on 127.0.0.1:8227-8230)
pnpm dev
```

Open `http://localhost:3000`. Keydrop automatically detects the live nodes and displays the emerald **`LIVE FNN v0.10.1`** pill in the header.

Cluster lifecycle commands:

```bash
./scripts/fiber-local.sh status   # Node PIDs, CKB tip, pubkeys, live channel balances
./scripts/fiber-local.sh serve    # Run & supervise in foreground (Ctrl+C stops cleanly)
./scripts/fiber-local.sh stop     # Stop all 4 fnn nodes + CKB devnet
./scripts/fiber-local.sh reset    # Wipe infra/data and re-initialize a clean chain
./scripts/fiber-local.sh setup    # Download binaries & write configs without starting
```

### Option B — Instant Hosted Protocol Sandbox Mode (Zero Local Nodes)

```bash
pnpm install
pnpm dev
```

When `127.0.0.1:8227–8230` (and custom `FIBER_*_RPC` env vars) are unreachable, Keydrop starts in **`HOSTED SANDBOX`** mode (amber pill in the header). All AES-256-GCM encryption, ciphertext downloads, `SHA-256` checks, and browser WebCrypto decryption remain 100% real. You can also connect custom external `fnn` testnet/devnet RPC URLs at runtime via **`/network`** (`POST /api/fiber/config`).

---

## Local 4-Node Fiber Topology

```text
  [Buyer :8227] <-- 5,000 / 1,000 CKB --> [Hub LSP :8228] <-- 5,000 / 5,000 CKB --> [Creator :8229] <-- 5,000 / 1,000 CKB --> [Collaborator :8230]
   P2P :8237          (4,900/900 usable)    P2P :8238           (4,900/4,900 usable)   P2P :8239          (4,900/900 usable)    P2P :8240
                                            0.1% hub fee
         \________________________________________|________________________________________|________________________________________/
                                                                  |
                                                      [CKB v0.210.0 Devnet L1]
                                                       RPC :8114 / P2P :8115
```

- `buyer` intentionally maintains **only one channel (`buyer <-> hub`)** so every `buyer -> creator` purchase and Hold Invoice is forced across `hub` as a genuine multi-hop HTLC route (`tlc_fee_proportional_millionths: 1000`).
- Optional RPC overrides via `.env.local`:

```bash
FIBER_BUYER_RPC=http://127.0.0.1:8227
FIBER_HUB_RPC=http://127.0.0.1:8228
FIBER_CREATOR_RPC=http://127.0.0.1:8229
FIBER_COLLABORATOR_RPC=http://127.0.0.1:8230
FIBER_CURRENCY=Fibd   # Fibd (devnet) | Fibt (testnet) | Fibb (mainnet)
```

---

## Architecture & Repository Layout

```text
keydrop/
├── infra/
│   ├── README.md                 # Exact ports, devnet contracts & empirically verified fnn v0.10.1 RPC spec
│   ├── config/                   # Shared CKB devnet genesis (dev.toml) & fnn.example.yml
│   ├── contracts/                # Official Fiber v0.10.1 RISC-V scripts (auth, funding-lock, commitment-lock, simple_udt, xudt_rce)
│   ├── bin/                      # [gitignored] Portable ckb v0.210.0 & fnn v0.10.1 binaries
│   └── data/                     # [gitignored] Runtime chain data, 4 fnn stores, logs, PIDs
├── scripts/
│   ├── fiber-local.sh            # Idempotent cluster CLI (setup|start|serve|stop|status|reset|smoke-test)
│   ├── bootstrap-channels.mjs    # Automated peer connect, channel funding, block mining & gossip convergence
│   └── smoke-test-fiber.mjs      # Zero-dep Node ESM verification of all 4 live Fiber flows
├── src/
│   ├── app/api/                  # 13 REST API routes (drops, checkout, Hold-Invoice commissions, Fiber status/config, verify)
│   ├── components/               # Interactive storefront, Pay-to-Decrypt vault, WebCrypto players, Hold-Invoice escrow, Network Inspector
│   └── lib/
│       ├── crypto.ts             # Server-side AES-256-GCM + .keydrop.enc KDRP v1 packer/unpacker
│       ├── webcrypto.ts          # Browser-native WebCrypto AES-256-GCM decryptor & SHA-256 verifier (zero Node deps)
│       ├── types.ts              # Strict shared TypeScript interfaces
│       ├── audio-synth.ts        # Programmatic 24-bit / 44.1 kHz stereo WAV synth generator
│       ├── seed.ts               # 5 real encrypted drops + 2 Hold-Invoice commission orders
│       ├── store.ts              # Persistent JSON + .keydrop.enc vault store (.data/ -> /tmp/keydrop-data/ serverless fallback)
│       └── fiber/                # fnn-client.ts (live v0.10.1 JSON-RPC), sandbox-engine.ts, auto-detect service.ts
├── docs/
│   └── PROTOCOL.md               # KDRP v1 binary spec, vault rotation, Hold-Invoice state machine & security model
├── SUBMISSION.md                 # Complete CKBoost hackathon submission (SEA market research, unit economics, GTM, roadmap)
└── DEMO_SCRIPT.md                # 2m45s shot-by-shot video demonstration script
```

---

## Seeded Encrypted Catalog (5 Live Drops + 2 Escrow Commissions)

| ID / Drop | Creator & Location | Price | Splits | Real Encrypted Payload |
| --- | --- | --- | --- | --- |
| `jakarta-after-rain` — **Jakarta After Rain (35mm Photo Pack)** | Raka Pradana · Jakarta | `$0.45` (`45 CKB`) | 75% / 18% / 7% | `844 KB` high-res JPEG master |
| `monolith-brutalist` — **Monolith Brutalist Architecture Poster Kit** | Karsa Spatial Studio · Bandung | `$1.20` (`120 CKB`) | 80% / 20% | High-res editorial print JPEG master |
| `obsidian-modular` — **Obsidian Modular 124 BPM Bass & Perc Stem** | Nadia Kusuma · Yogyakarta | `$0.30` (`30 CKB`) | 65% / 25% / 10% | `2.05 MB` synthesized 24-bit stereo WAV (plays live!) |
| `sea-creator-dossier` — **SEA Creator Economy 2027 Dossier** | Ayu Mahendra · Jakarta/SG | `$0.15` (`15 CKB`) | 82% / 18% | Full quantitative ASEAN payment rails Markdown report |
| `signals-below-the-grid` — **Signals Below the Grid (4-Ch Serial)** | Tariq Halim · Jakarta | **Ch.1 Free · `$0.05` (`5 CKB`)/ch** | 85% / 15% | 3 individually encrypted Markdown chapters (`ch-2`..`ch-4`) |
| `comm-album-cover` — **Analog Synth EP Cover Art (Commission)** | Koji Takahashi -> Raka Pradana | `$2.50` (`250 CKB`) | Hold Invoice | Atomic `settle_invoice` delivery + WebCrypto decrypt |
| `comm-lsp-stress-model` — **Fiber LSP Liquidity Brief (Commission)** | Nusantara DeFi Guild -> Ayu Mahendra | `$1.80` (`180 CKB`) | Hold Invoice | Demonstrates both `settle_invoice` AND zero-fee `cancel_invoice` |

---

## Product Surfaces (5 Interactive Routes)

| Route | Surface | What Judges Can Test Live |
| --- | --- | --- |
| `/` | **Storefront & Discovery** | Asymmetric hero, 6 category filters (`All`, `Visual Art`, `Audio Stem`, `Research`, `Serialized`, `Community`), all 5 real encrypted drops, and Stripe vs. Gumroad vs. Keydrop unit-economics strip |
| `/drop/[id]` | **Pay-to-Decrypt Vault** | Pre-payment `.keydrop.enc` download & live `KDRP` hex dump, multi-party split bar, Fiber invoice + QR, Buyer Node / External Wallet checkout, 4-stage proof timeline, live browser WebCrypto viewer (Image, 24-bit WAV Audio player, `$0.05` serialized chapter reader), and raw `fnn` RPC trace |
| `/studio` | **Creator Studio** | Drag-and-drop file upload (`<= 15 MB`) or Markdown composer, `$0.05–$1.50` pricing presets with live Stripe-vs-Fiber net math, dynamic 100% split builder, instant AES-256-GCM vault publishing |
| `/commissions` | **Hold-Invoice Escrow Desk** | Create custom briefs, **Lock Funds in Hold Invoice** (`payment_hash` only), **Deliver Sample/Custom File & Settle (`settle_invoice`)** with live WebCrypto decrypt, or **Cancel & Refund (`cancel_invoice`)** with `0` fee |
| `/network` | **Network & Transparency Inspector** | Live 4-node topology (`:8227–8230`), `ChannelReady` liquidity bars, auto-poll, recent receipts ledger, raw `fnn` JSON-RPC wire trace, and Mode Switch / Custom RPC config panel |

---

## API Overview (13 Route Modules / 15 Endpoints)

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/drops` | List all encrypted drops & serialized micro-publications (never exposes `preimageHex`) |
| `POST` | `/api/drops` | Multipart file upload or JSON text drop -> real AES-256-GCM `.keydrop.enc` vault |
| `GET` | `/api/drops/[id]` | Fetch single drop metadata, chapter index, split table & `paymentHash` |
| `GET` | `/api/drops/[id]/ciphertext` | Download raw `.keydrop.enc` ciphertext **pre-payment** (`?chapterId=&paymentHash=`) |
| `POST` | `/api/checkout/invoice` | Create Fiber invoice bound to `paymentHash` (auto-rotates vault key `P` on repeat purchases) |
| `POST` | `/api/checkout/pay` | Pay via `buyer-node` or `verify-external`, retrieve `payment_preimage = P`, execute instant split payouts |
| `GET` / `POST` | `/api/commissions` | List or create custom Hold-Invoice commission orders |
| `POST` | `/api/commissions/[id]/lock` | Create Fiber Hold Invoice (`payment_hash` only) & lock buyer HTLC (`htlc_locked`) |
| `POST` | `/api/commissions/[id]/deliver` | Encrypt deliverable under `P` (`SHA256(P)=H`), call `settle_invoice`, atomically release key & funds |
| `POST` | `/api/commissions/[id]/cancel` | Call `cancel_invoice` to immediately release locked HTLC with `0` fee (`InvoiceCancelled`) |
| `GET` | `/api/commissions/[id]/ciphertext` | Download raw `.keydrop.enc` commission deliverable for independent WebCrypto decryption |
| `GET` | `/api/fiber/status` | Live 4-node topology, channel balances, active mode, recent RPC traces & receipts |
| `POST` | `/api/fiber/config` | Configure runtime `forcedMode`, custom external `fnn` RPC URLs, or reset sandbox/store state |
| `POST` | `/api/verify/decrypt` | Optional server-side `.keydrop.enc` commitment & decryption verification |

---

## Documentation

- **[SUBMISSION.md](SUBMISSION.md)** — Full CKBoost submission (Indonesia/SEA market research, unit economics vs. Stripe/Gumroad/L1, PMF, monetization, GTM, technical integration, and 12-month roadmap).
- **[DEMO_SCRIPT.md](DEMO_SCRIPT.md)** — 2 minute 45 second shot-by-shot video script covering live 4-node `fnn` settlement, browser WebCrypto decryption, `$0.05` micro-publishing, and Hold-Invoice escrow.
- **[docs/PROTOCOL.md](docs/PROTOCOL.md)** — `KDRP v1` binary envelope specification, per-purchase vault key rotation, Hold-Invoice state machine, and security threat model.
- **[infra/README.md](infra/README.md)** — Local 4-node `fnn` v0.10.1 + `ckb` v0.210.0 infrastructure setup and empirically verified JSON-RPC schemas.

---

## License

MIT
