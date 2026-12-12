# Keydrop — Global Digital Storefront & Micro-Publishing Marketplace for Emerging-Market Creators

> **Sell digital art packs, audio stems, research guides, `$0.05` serialized chapters, and protected custom commissions worldwide — with zero Stripe account, zero 10% platform tax, instant multi-party collaborator payouts, and guaranteed instant file unlock. Powered under the hood by Nervos Fiber Network (`fnn` v0.10.1).**

Built for **"Show Me the Use Case: Fiber Network Product Hackathon"** (Nervos Community Catalyst / CKBoost, December 2026).

**Live Hosted Demo (Sandbox Mode):** [https://keydrop-fiber.vercel.app](https://keydrop-fiber.vercel.app) · **GitHub:** [https://github.com/AshThunder/keydrop-fiber](https://github.com/AshThunder/keydrop-fiber)

---

## The Product: Gumroad + KaryaKarsa Without Stripe or 10% Fees

Independent illustrators, webtoon authors, beatmakers, and digital freelancers across **Indonesia, Southeast Asia, Africa, and LATAM** face a broken global storefront stack:

- **Stripe is unavailable or gatekept** (preview/invite-only in Indonesia; unsupported in the Philippines and Vietnam) and its **`$0.30 + 2.9%` fixed floor** makes `$0.05–$0.45` digital goods mathematically impossible.
- **Gumroad's `10% + $0.50` + processing (`~2.9% + $0.30`)** consumes **79.6%** of a `$1.20` asset, blocks anything under `$0.99`, and delays payouts.
- **Cross-border creators** lose 4–7% to PayPal FX spreads, risk arbitrary holds/chargebacks, and cannot automatically split a `$0.45` sale across a photographer, colorist, and curator.

**Keydrop gives any creator a global digital storefront in 30 seconds — and buyers an instant, zero-account checkout:**

1. **Instant Digital Storefront & My Library (`Discover` / `Sell` / `Library`):** Creators upload any digital file or serialized chapter, set any price (even `$0.05`), and share a link on X, WhatsApp, Instagram, or TikTok. Buyers click **Buy & Unlock Now**, unlock the file in ~300 ms, and access all purchased art, audio, reports, and chapters anytime in **My Library**.
2. **Sub-Dollar Micro-Publishing:** Profitably sell `$0.05` serialized novel/webtoon chapters, `$0.15` research briefs, and `$0.30` lossless 24-bit WAV audio stems — turning a dead zone for cards into a **99.9% creator-margin** business.
3. **Automatic Multi-Party Revenue Splits (`$0` Payout Minimum):** Photographers, colorists, beatmakers, sound designers, and affiliate curators receive their exact percentage shares automatically in `~78–98 ms` on every single sale — zero spreadsheets, zero withdrawal thresholds.
4. **Protected Custom Commissions (`Commissions`):** Buyers fund custom freelance work safely in escrow without handing cash upfront or trusting Keydrop with custody. Creators get paid the instant they deliver the finished file — or buyers get a full zero-fee instant refund if cancelled before delivery.

> **Invisible Rail, Zero-Trust Guarantees:** Everyday creators and buyers never need to learn what an HTLC or AES cipher is — they just click **Buy & Unlock Now** and play/read/download immediately. Under the hood, Keydrop uses **Nervos Fiber Network** so every payment atomically releases the file's real **AES-256-GCM** decryption key right inside the buyer's browser (`Verify Fair-Exchange Proof (Under the Hood)` on any drop page).

---

## Product Surfaces

| Surface | Navigation | What Creators & Buyers Do |
| --- | --- | --- |
| **Discover** (`/`) | Primary nav | Consumer storefront hero, category filters (`All`, `Visual Art`, `Audio Stem`, `Research`, `Serialized`, `Community`), featured digital releases with instant unlock & split badges, and Stripe vs. Gumroad vs. Keydrop unit-economics comparison |
| **Product Checkout** (`/drop/[id]`) | Click any release | Effortless 1-click **Buy & Unlock Now** checkout (plus **Unlock Chapter 2: $0.05** on serialized drops), **Where Your Payment Goes** split breakdown, instant Image / 24-bit WAV Audio / Markdown viewer, **Saved to My Library** + **Open Unlocked File** + **Copy Share Link**, and 1-click expandable **Verify Fair-Exchange Proof (Under the Hood)** panel (`.keydrop.enc` pre-purchase download, raw hex inspector, `SHA-256` commitment check, repeat-buyer rotation, External Fiber Wallet QR, and raw `fnn` JSON-RPC wire trace) |
| **Sell / Publish** (`/studio`) | Primary nav | **Publish on Keydrop** Creator Studio: drag-and-drop file upload (`<= 15 MB`) or Markdown chapter editor, `$0.05–$1.50` pricing presets with live Stripe-vs-Fiber earnings math, dynamic 100% collaborator split builder, **Publish Storefront Link** -> **Open Storefront Page** |
| **Commissions** (`/commissions`) | Primary nav | **Protected Custom Commissions** desk: post custom briefs, **Lock Funds in Escrow** safely until delivery, **Deliver Sample File & Get Paid** (or upload custom file) for atomic payout + browser unlock, or **Cancel & Refund Fully** for a zero-fee refund |
| **My Library** (Drawer) | Primary nav (`Library`) | Persistent buyer library (`localStorage`) listing all unlocked art packs, audio stems, reports, and chapters with direct WebCrypto **Open** and **Download** actions |
| **Fiber Payment Rail & Transparency Inspector** (`/network`) | Status pill (`Fiber · Live` / `Sandbox Mode`) & footer (`Fiber Rail Inspector`) | Optional technical judge view: live 4-node Fiber channel topology (`:8227–8230`), `ChannelReady` liquidity bars, settled receipts ledger, raw `fnn` JSON-RPC wire trace, and Mode Switch / Custom RPC settings |

---

## Featured Releases (Seeded Real Digital Goods)

Every seeded product is backed by a genuine encrypted binary asset that decrypts live in the buyer's browser:

| Release | Creator & City | Price | Automatic Splits | Unlocked Experience |
| --- | --- | --- | --- | --- |
| **Jakarta After Rain — 35mm Fine-Art Photo Pack** (`jakarta-after-rain`) | Raka Pradana · Jakarta | `$0.45` (`45 CKB`) | Photographer 75% / Colorist 18% / Curator 7% | Full-res `844 KB` 35mm JPEG master + download |
| **Monolith Brutalist Architecture — Editorial Poster Kit** (`monolith-brutalist`) | Karsa Spatial Studio · Bandung | `$1.20` (`120 CKB`) | Studio 80% / Architect 20% | Full-res editorial poster JPEG master + download |
| **Obsidian Modular — 124 BPM Analog Bass & Perc Stem** (`obsidian-modular`) | Nadia Kusuma · Yogyakarta | `$0.30` (`30 CKB`) | Producer 65% / Sound Designer 25% / Label 10% | Live playable `2.05 MB` 24-bit stereo WAV audio deck + download |
| **SEA Creator Economy 2027 — Payment Rails Dossier** (`sea-creator-dossier`) | Ayu Mahendra · Jakarta & SG | `$0.15` (`15 CKB`) | Analyst 82% / Data Editor 18% | Inline formatted Markdown research reader + download |
| **Signals Below the Grid — 4-Chapter Cyber-Noir Serial** (`signals-below-the-grid`) | Tariq Halim · Jakarta | **Ch. 1 Free · `$0.05` (`5 CKB`)/ch** | Author 85% / Editor 15% | Seamless pay-per-chapter inline reader (Ch. 2–4 individually unlocked) |
| **Bespoke Analog Synth EP Cover Art** (`comm-album-cover`) | Koji Takahashi -> Raka Pradana | `$2.50` (`250 CKB`) | Protected Commission | Live escrow lock -> atomic deliverable unlock (`623 KB` master) |
| **Fiber LSP Channel Liquidity Brief** (`comm-lsp-stress-model`) | Nusantara DeFi Guild -> Ayu Mahendra | `$1.80` (`180 CKB`) | Protected Commission | Demonstrates both atomic delivery AND zero-fee cancellation refund |

---

## How Pay-to-Decrypt Works Under the Hood

```mermaid
sequenceDiagram
    autonumber
    participant B as Buyer Browser (WebCrypto)
    participant BN as Buyer fnn (:8227)
    participant H as Hub LSP fnn (:8228)
    participant CN as Creator fnn (:8229)
    participant CO as Collaborator fnn (:8230)
    participant S as Keydrop Storefront

    Note over S: File encrypted with AES-256-GCM<br/>Key = P (32B), Commitment H = SHA256(P)
    B->>S: 1. Download sealed .keydrop.enc before paying (optional proof check)
    B->>S: 2. Click "Buy & Unlock Now" -> POST /api/checkout/invoice
    S->>CN: new_invoice(payment_preimage=P, hash_algorithm="sha256", currency="Fibd")
    CN-->>B: Fiber Invoice bound to payment_hash = SHA256(P)
    B->>BN: 3. Pay Invoice -> send_payment({ invoice })
    BN->>H: HTLC Locked (0.1% hub forwarding fee)
    H->>CN: HTLC Forwarded
    CN-->>H: Settles HTLC — Atomically Reveals Preimage P
    H-->>BN: Settles HTLC — Delivers Preimage P
    BN-->>B: 4. get_payment() returns payment_preimage = P (~280-320ms)
    Note over B: Verify SHA256(P) == header.paymentHash<br/>Browser WebCrypto AES-256-GCM Decrypt (< 80ms) -> Saved to My Library
    par Instant Collaborator Split (~78-98ms)
        S->>CO: new_invoice(splitAmount)
        CN->>CO: send_payment(splitInvoice)
        CO-->>CN: Settled instantly (0 fee, $0 payout min)
    end
```

See [docs/PROTOCOL.md](docs/PROTOCOL.md) for the exact `KDRP v1` `.keydrop.enc` binary specification, per-purchase key rotation, Hold-Invoice escrow state machine, and honest security threat model.

---

## Transparency: What Is Real vs. What Is Simulated

Keydrop runs live against a **100% real local 4-node Nervos Fiber Network (`fnn` v0.10.1) + CKB (`ckb` v0.210.0) cluster** (or any reachable external `fnn` testnet/devnet RPC URLs), AND automatically degrades gracefully on public serverless hosting to a transparently badged **Sandbox Mode** when local `fnn` daemons cannot run.

Every screen, receipt, and inspector view clearly discloses the active rail (`mode: "live-fnn"` vs. `mode: "hosted-sandbox"`).

| Subsystem | Live Fiber Mode (`live-fnn`) | Hosted Preview Sandbox Mode (`hosted-sandbox`) |
| --- | --- | --- |
| **AES-256-GCM File Encryption & `.keydrop.enc` Vaults** | **100% Real** (`node:crypto` AES-256-GCM on seeded releases, creator uploads, and per-purchase key rotation) | **100% Real** (identical `.keydrop.enc` ciphertext envelopes; deterministic seed vaults ensure stateless multi-instance resilience) |
| **Client-Side Browser Decryption** | **100% Real** (WebCrypto `SubtleCrypto.decrypt('AES-GCM')` + `SHA-256` commitment verification in `src/lib/webcrypto.ts`) | **100% Real** (identical browser WebCrypto decryption using released `P`) |
| **Pre-Purchase Ciphertext Downloads** | **100% Real** (`GET /api/drops/[id]/ciphertext` & `GET /api/commissions/[id]/ciphertext`) | **100% Real** (identical raw binary downloads) |
| **All Seeded Digital Products** (JPEGs, 2.05 MB 24-bit WAV audio loop, SEA research dossier, 4-chapter `$0.05` serial) | **100% Real** encrypted binary files that render, play live in `<audio>`, or unlock inline | **100% Real** encrypted binary files that render, play live in `<audio>`, or unlock inline |
| **Fiber Channels, Multi-Hop Invoices & Hold-Invoice Escrow** | **100% Real** — 4 live `fnn` v0.10.1 nodes (`buyer <-> hub <-> creator <-> collaborator`) on CKB v0.210.0 devnet with deployed `FundingLock`, `CommitmentLock`, `CkbAuth`, `SimpleUDT`, and `XUDT` RISC-V contracts; live JSON-RPC (`new_invoice`, `send_payment`, `get_payment`, `get_invoice`, `settle_invoice`, `cancel_invoice`, `build_router`, `list_channels`, `node_info`) | **Simulated Rail** — deterministic 4-node protocol state machine (`fibt1sandbox...` invoices) mirroring channel balances, HTLC locks, Hold Invoices, and RPC wire traces (clearly labeled **`Sandbox Mode`**) |
| **CKB Wallet Connector** | **Real** (`@ckb-ccc/ccc@1.3.8` + `@ckb-ccc/connector-react@2.3.1`) | **Real** client-side connector (optional for checkout) |
| **USD Display Prices** | Reference USD conversion paired with exact CKB & Shannon amounts (`1 CKB = $0.01` demo reference) | Reference USD conversion paired with exact CKB & Shannon amounts |

---

## Verified Live `fnn` v0.10.1 Benchmarks

Measured end-to-end against our real 4-node `fnn` v0.10.1 + `ckb` v0.210.0 local cluster (`./scripts/fiber-local.sh smoke-test` and full browser + API E2E suite):

| Live User Flow | Fiber Route | Measured Latency | Routing Fee | Verified Output |
| --- | --- | --- | --- | --- |
| **Smoke Test: 2-Hop Pay-to-Decrypt** | `buyer -> hub -> creator` | **`281 ms`** | `0.1%` hub fee | Real AES-256-GCM decrypt from HTLC `payment_preimage` |
| **Smoke Test: 1-Hop Collaborator Split** | `creator -> collaborator` | **`78 ms`** | `0` | Direct channel settlement (`3-hop buyer -> collaborator`: `458 ms`) |
| **Smoke Test: Hold-Invoice Commission** | `buyer -> hub -> creator` | **`166 ms`** (`settle_invoice`) | `0.1%` / **`0` on cancel** | Both `"Open"` and `"Received"` (HTLC-locked) `cancel_invoice` verified (`InvoiceCancelled`) |
| **E2E: `jakarta-after-rain` (`$0.45` / 45 CKB)** | 2-hop + 3-way splits | **`313–320 ms`** + **`94–98 ms`** splits | `0.1%` | Browser WebCrypto decrypted `844,111 B` JPEG byte-for-byte; repeat purchase rotated key (`314 ms`) |
| **E2E: `obsidian-modular` (`$0.30` / 30 CKB)** | 2-hop + 3-way splits | **`315 ms`** | `0.1%` | Browser WebCrypto decrypted `2,048,558 B` playable 24-bit stereo WAV |
| **E2E: `signals-below-the-grid` Ch.2 (`$0.05` / 5 CKB)** | 2-hop + 2-way split | **`315–317 ms`** | `0.1%` | Chapter 2 Markdown unlocked seamlessly inline |
| **E2E: Protected Commission (`$2.50` / 250 CKB)** | Lock -> Deliver -> Settle | Sub-350 ms | `0.1%` | Browser WebCrypto decrypted `623,700 B` deliverable; `cancel_invoice` refunded with `0` fee |

---

## Quick Start

> **Note for Judges:** `scripts/fiber-local.sh` and `infra/` are **strictly a local hackathon testing harness** included so judges can verify Keydrop end-to-end against real `fnn` v0.10.1 nodes without waiting on a shared public testnet LSP. Keydrop itself is the user-facing digital storefront and micro-publishing product.

### Option A — Run Keydrop with Real Local 4-Node Fiber Network (`fnn` v0.10.1)

Requires Linux (`x86_64` or `aarch64`), `curl`, `tar`, Node.js 20+, and `pnpm`. **Zero Docker required.**

```bash
# 1. Clone and install app dependencies
git clone https://github.com/AshThunder/keydrop-fiber.git
cd keydrop-fiber
pnpm install

# 2. Boot local CKB v0.210.0 devnet + 4 real fnn v0.10.1 nodes + funded channels
#    (On a fresh checkout, `start` automatically runs `setup` first to download
#     portable ckb/fnn binaries and initialize devnet + node configs.)
./scripts/fiber-local.sh start

# 3. Run the 4 live end-to-end Fiber verification tests (optional sanity check)
./scripts/fiber-local.sh smoke-test

# 4. Launch Keydrop (auto-detects live fnn nodes on 127.0.0.1:8227-8230)
pnpm dev
```

*(Prefer to download binaries and generate configs first without booting daemons? Run `./scripts/fiber-local.sh setup` followed by `./scripts/fiber-local.sh start`.)*

Open `http://localhost:3000`. Keydrop automatically detects the live nodes and displays the emerald **`Fiber · Live`** pill in the header (click it anytime to inspect the live 4-node rail at `/network`).

Harness lifecycle commands:

```bash
./scripts/fiber-local.sh status   # Node PIDs, CKB tip, pubkeys, live channel balances
./scripts/fiber-local.sh serve    # Run & supervise in foreground (Ctrl+C stops cleanly)
./scripts/fiber-local.sh stop     # Stop all 4 fnn nodes + CKB devnet
./scripts/fiber-local.sh reset    # Wipe infra/data and re-initialize a clean chain
./scripts/fiber-local.sh setup    # Download binaries & write configs without starting
```

### Option B — Instant Sandbox Mode (Zero Local Nodes)

```bash
pnpm install
pnpm dev
```

When `127.0.0.1:8227–8230` (and custom `FIBER_*_RPC` env vars) are unreachable, Keydrop starts in **`Sandbox Mode`**. Every AES-256-GCM vault, pre-purchase `.keydrop.enc` download, `SHA-256` verification, and browser WebCrypto unlock remains 100% real. You can also connect external `fnn` testnet/devnet RPC URLs at runtime via **`/network`** (`POST /api/fiber/config`).

---

## Local Test Harness Topology

```text
  [Buyer :8227] <-- 5,000 / 1,000 CKB --> [Hub LSP :8228] <-- 5,000 / 5,000 CKB --> [Creator :8229] <-- 5,000 / 1,000 CKB --> [Collaborator :8230]
   P2P :8237          (4,900/900 usable)    P2P :8238           (4,900/4,900 usable)   P2P :8239          (4,900/900 usable)    P2P :8240
                                            0.1% hub fee
         \________________________________________|________________________________________|________________________________________/
                                                                  |
                                                      [CKB v0.210.0 Devnet L1]
                                                       RPC :8114 / P2P :8115
```

---

## Configuration (`.env.local`)

Keydrop works out of the box with **zero environment variables required** (auto-detecting local `fnn` nodes on `127.0.0.1:8227–8230` and falling back cleanly to `Sandbox Mode` otherwise). To point at custom/remote `fnn` nodes, override currency, or customize vault storage, create `.env.local`:

```bash
# Fiber Network JSON-RPC endpoints (fnn v0.10.1)
FIBER_BUYER_RPC=http://127.0.0.1:8227
FIBER_HUB_RPC=http://127.0.0.1:8228
FIBER_CREATOR_RPC=http://127.0.0.1:8229
FIBER_COLLABORATOR_RPC=http://127.0.0.1:8230

# Fiber invoice currency prefix: Fibd (devnet) | Fibt (testnet) | Fibb (mainnet)
FIBER_CURRENCY=Fibd

# Execution mode: auto (default: live-fnn if reachable, else hosted-sandbox) | live-fnn | hosted-sandbox
KEYDROP_FIBER_MODE=auto

# Optional persistent directory for .keydrop.enc vaults & JSON store
# (Defaults to ./.data locally, automatically falling back to /tmp/keydrop-data on read-only serverless hosts)
KEYDROP_DATA_DIR=.data
```

---

## Architecture & Repository Layout

```text
keydrop/
├── src/
│   ├── app/
│   │   ├── page.tsx              # Discover storefront (/)
│   │   ├── drop/[id]/page.tsx    # Buyer checkout, instant viewer & under-the-hood proof (/drop/[id])
│   │   ├── studio/page.tsx       # Creator Studio publish flow (/studio)
│   │   ├── commissions/page.tsx  # Protected Custom Commissions desk (/commissions)
│   │   ├── network/page.tsx      # Fiber Rail Inspector & Transparency panel (/network)
│   │   └── api/                  # 13 REST API route modules (15 HTTP endpoints)
│   ├── components/               # Consumer storefront, Library drawer, WebCrypto viewers, escrow desk, rail inspector
│   └── lib/
│       ├── crypto.ts             # Server-side AES-256-GCM + .keydrop.enc KDRP v1 packer/unpacker
│       ├── webcrypto.ts          # Browser-native WebCrypto AES-256-GCM decryptor & SHA-256 verifier
│       ├── types.ts              # Strict shared TypeScript interfaces
│       ├── audio-synth.ts        # Programmatic 24-bit / 44.1 kHz stereo WAV synth generator
│       ├── seed.ts               # 5 real encrypted digital releases + 2 custom commissions
│       ├── store.ts              # Persistent vault store (.data/ -> /tmp/keydrop-data/ serverless fallback)
│       └── fiber/                # fnn-client.ts (live v0.10.1 JSON-RPC), sandbox-engine.ts, auto-detect service.ts
├── infra/                        # Local test harness configs, Fiber v0.10.1 devnet RISC-V contracts & infra/README.md
├── scripts/
│   ├── fiber-local.sh            # Local testing harness CLI (setup|start|serve|stop|status|reset|smoke-test)
│   ├── bootstrap-channels.mjs    # Automated devnet channel funding & gossip convergence
│   └── smoke-test-fiber.mjs      # Zero-dep Node ESM verification of all 4 live Fiber flows
├── docs/
│   └── PROTOCOL.md               # KDRP v1 binary spec, per-purchase rotation, Hold-Invoice state machine & threat model
├── SUBMISSION.md                 # Full CKBoost submission (SEA creator market, unit economics, PMF, GTM, roadmap)
└── DEMO_SCRIPT.md                # 2m45s consumer-first video demo script
```

---

## API Overview (13 Route Modules / 15 Endpoints)

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/drops` | List all published releases & serialized chapters (never exposes `preimageHex`) |
| `POST` | `/api/drops` | Multipart file upload (`<= 15 MB`) or JSON text release -> real AES-256-GCM `.keydrop.enc` vault |
| `GET` | `/api/drops/[id]` | Fetch release details, chapter index, collaborator split table & `paymentHash` |
| `GET` | `/api/drops/[id]/ciphertext` | Download raw `.keydrop.enc` ciphertext **pre-purchase** (`?chapterId=&paymentHash=`) |
| `POST` | `/api/checkout/invoice` | Issue Fiber invoice bound to `paymentHash` (rotates vault key `P` on repeat live purchases) |
| `POST` | `/api/checkout/pay` | Settle via `buyer-node` or `verify-external`, obtain `payment_preimage = P`, execute instant split payouts |
| `GET` / `POST` | `/api/commissions` | List or post custom protected commission briefs |
| `POST` | `/api/commissions/[id]/lock` | Issue Fiber Hold Invoice (`payment_hash` only) & lock buyer escrow funds (`htlc_locked`) |
| `POST` | `/api/commissions/[id]/deliver` | Encrypt deliverable under `P` (`SHA256(P)=H`), call `settle_invoice`, atomically pay creator & unlock buyer file |
| `POST` | `/api/commissions/[id]/cancel` | Call `cancel_invoice` for an immediate `0`-fee refund (`InvoiceCancelled`) |
| `GET` | `/api/commissions/[id]/ciphertext` | Download raw `.keydrop.enc` commission deliverable for independent WebCrypto decryption |
| `GET` | `/api/fiber/status` | Live 4-node topology, channel balances, active mode, recent RPC traces & receipts |
| `POST` | `/api/fiber/config` | Configure runtime `forcedMode`, custom external `fnn` RPC URLs, or reset sandbox/catalog state |
| `POST` | `/api/verify/decrypt` | Optional server-side `.keydrop.enc` commitment & decryption verification |

---

## Known Limitations (Hackathon MVP Scope)

- **Server-Assisted Encryption in `/studio` MVP:** Uploaded files are currently encrypted with AES-256-GCM inside the Keydrop Next.js server so 1-click demos and per-purchase live key rotation work seamlessly; Phase 1 moves encryption strictly client-side in the creator's browser paired with non-custodial creator nodes.
- **Devnet CKB Denomination & Reference USD Pricing:** Live settlement currently routes CKB shannons (`Fibd` on local devnet; `$0.01/CKB` reference display rate). Native price-stable **RGB++ `USDI`** channels are slated for Phase 2 once public stablecoin liquidity deepens.
- **Serverless Sandbox Persistence (`/tmp`):** On stateless serverless hosts (e.g., Vercel), `.keydrop.enc` vaults and runtime state use ephemeral `/tmp/keydrop-data/`. Seeded releases use deterministic vault commitments so multi-instance cold starts stay 100% consistent, while newly uploaded user drops persist per-instance until backed by S3/R2 + Postgres in Phase 1.
- **Single-Browser My Library (`localStorage`):** Unlocked receipts save locally in `localStorage` (`keydrop_library_v1`) to enable zero-login checkout; clearing browser storage clears the local library index (cross-device encrypted sync via CKB wallet signature is planned post-hackathon).
- **Local Harness Platform Support:** `./scripts/fiber-local.sh` targets native Linux (`x86_64` / `aarch64`) without Docker. macOS and Windows evaluators can run `pnpm dev` immediately in `Sandbox Mode` or point `/network` at any remote Linux/testnet `fnn` v0.10.1 RPC endpoints.

---

## Documentation

- **[SUBMISSION.md](SUBMISSION.md)** — Complete CKBoost hackathon submission (viability as a consumer product, Indonesia/SEA creator market research, unit economics vs. Stripe/Gumroad/L1, monetization, GTM, technical integration, and 12-month roadmap).
- **[DEMO_SCRIPT.md](DEMO_SCRIPT.md)** — 2 minute 45 second consumer-first video demo script peaking under the hood into live 4-node `fnn` settlement, WebCrypto WAV decryption, `$0.05` chapters, and protected commissions.
- **[docs/PROTOCOL.md](docs/PROTOCOL.md)** — `KDRP v1` binary specification, per-purchase key rotation, Hold-Invoice state machine, and honest security threat model.
- **[infra/README.md](infra/README.md)** — Local `fnn` v0.10.1 + `ckb` v0.210.0 testing harness reference and empirically verified JSON-RPC schemas.

---

## License

MIT
