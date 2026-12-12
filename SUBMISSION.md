# Keydrop — Hackathon Submission

**Event:** *Show Me the Use Case: Fiber Network Product Hackathon* (Nervos Community Catalyst / CKBoost, Dec 4–18, 2026)  
**Product:** **Keydrop** — Global Digital Storefront, Sub-Cent Micro-Publishing Marketplace & Protected Custom Commission Platform (Powered by Nervos Fiber Network)  
**Stack:** Next.js 16.5.1 · React 19.3.1 · TypeScript · Tailwind CSS v4 · WebCrypto AES-256-GCM · `@ckb-ccc/ccc` (`@ckb-ccc/connector-react`) · Nervos CKB (`ckb` v0.210.0) & Fiber Network (`fnn` v0.10.1)

### Submission Header & Team / Founder-Market Fit

| Field | Details |
| --- | --- |
| **Team Name** | `[Fill before CKBoost submit]` |
| **Members & Roles** | `[Fill before CKBoost submit — e.g., Full-Stack & Fiber Protocol Lead, Product/UX & Growth Lead]` |
| **Founder-Market Fit** | `[Fill before CKBoost submit — brief background in emerging-market fintech, creator tools, or CKB/Lightning systems]` |
| **Live Hosted Demo URL** | [https://keydrop-fiber.vercel.app](https://keydrop-fiber.vercel.app) *(public transparently badged Sandbox Mode + runtime custom `fnn` RPC connect on `/network`)* |
| **GitHub Repository URL** | [https://github.com/AshThunder/keydrop-fiber](https://github.com/AshThunder/keydrop-fiber) |
| **Video Demo URL (2m45s)** | `[Fill before CKBoost submit — follows DEMO_SCRIPT.md]` |
| **AI Tooling Allowance (`$20` Claim)** | `[Fill before CKBoost submit — Yes/No + optional receipt/handle if claiming organizer $20 AI tooling reimbursement]` |

---

## 1. Project Summary & Value Proposition

**Keydrop** is a **consumer-facing global digital storefront and micro-publishing marketplace** built for independent illustrators, webtoon authors, beatmakers, researchers, and digital freelancers — especially across **Indonesia, Southeast Asia, Africa, and LATAM** where Stripe is gatekept or unavailable and legacy platforms eat up to 80% of sub-$2 sales.

With Keydrop, creators publish digital work in 30 seconds and share a link anywhere (X, WhatsApp, Instagram, TikTok). Buyers click **Buy & Unlock Now** without creating an account or entering a credit card, unlock their artwork, 24-bit audio stem, report, or `$0.05` serialized chapter in ~300 ms, and keep everything organized in **My Library** — while co-creators and affiliates receive their exact revenue splits automatically in under 100 ms.

### Why Keydrop Is a Viable User-Facing Product (Not Infrastructure)

To win mainstream creators and venture adoption (the exact lens of **BRI Ventures**, **MDI Ventures**, and **BlockDev**), **users must never have to care about blockchain plumbing**:

- **Zero Jargon on the Surface:** Creators see *Publish on Keydrop*, *Set your price (even $0.05)*, *Split earnings with collaborators*, and *Publish Storefront Link*. Buyers see *Featured Releases*, *Buy & Unlock Now*, instant playback/reading/download, and *My Library*. Nobody needs to understand HTLCs, channels, or AES ciphers to buy a five-cent chapter or sell a beat pack.
- **Fiber Is the Invisible Economic Enabler:** Under the hood, Nervos Fiber Network is *why* this consumer product works economically where Gumroad, Patreon, and Stripe fail:
  1. **Profitable `$0.05–$0.50` Digital Goods:** Sub-cent off-chain routing (`0.1%` hub fee) eliminates Stripe's `$0.30 + 2.9%` and Gumroad's `10% + $0.50` floor.
  2. **Guaranteed Instant File Unlock (Zero-Trust Fair Exchange):** Every file is encrypted with **AES-256-GCM** using a 32-byte key `P` whose `SHA256(P)` is the Fiber invoice's `payment_hash`. Paying the invoice atomically returns `P` over Fiber so the buyer's browser decrypts the file locally in `< 80 ms` — zero platform custody, zero "broken download link" fraud, zero chargebacks.
  3. **Automatic Multi-Party Splits (`$0` Minimum):** Collaborators and affiliates get paid automatically on every sale (`~78–98 ms`), even on a `$0.03` affiliate share.
  4. **Protected Custom Commissions (Zero-Custody Escrow):** Buyers lock funds safely in a Fiber Hold Invoice until the creator delivers the finished work; delivery atomically releases payment and unlocks the file, while pre-delivery cancellation triggers an instant zero-fee refund.
- **Local `fnn` Cluster Is Only a Test Harness:** Our included `./scripts/fiber-local.sh` 4-node setup is strictly a reproducible testing harness so judges can verify real Fiber execution locally — Keydrop's product is the creator marketplace, checkout experience, studio, library, and protected commissions desk.

---

## 2. Target Audience & Market Research

### The Underserved Market: Emerging-Market Cross-Border Digital Creators

Our primary beachhead is **independent digital creators, illustrators, webtoon/komik authors, beatmakers, independent analysts, and digital freelancers across Indonesia, Southeast Asia (Philippines, Vietnam, Thailand, Malaysia), Africa, and LATAM** selling digital goods and custom commissions to global audiences.

#### The Structural Payment Gap in Indonesia & Southeast Asia

1. **Stripe Is Unavailable or Gatekept Where Creator Growth Is Fastest:**
   - As of 2025–2026, **Stripe** offers standard local merchant accounts in Singapore, Malaysia, and Thailand, remains **Preview / Invite-only in Indonesia**, and is **not natively supported in the Philippines or Vietnam**.
   - Creators in Indonesia, the Philippines, and Vietnam who want global card checkout must pay `$500+` for offshore US LLC incorporation (e.g., Stripe Atlas) plus ongoing US tax/compliance overhead, or remain locked out of global card commerce.
2. **Domestic Platforms Proved Micro-Pricing Demand, But Stop at National Borders:**
   - Indonesian platforms like **KaryaKarsa**, **Trakteer**, and **Saweria** proved strong everyday consumer willingness to pay `Rp 5,000–Rp 25,000` (`$0.30–$1.50`) for serialized chapters, art packs, and presets via QRIS/GoPay/OVO.
   - However, domestic platforms take **~10% platform fees**, clear solely on local rails, and do not give an Indonesian illustrator or Yogyakarta synth producer a low-fee way to sell a `$0.30` stem to buyers in Tokyo, Berlin, or San Francisco — or automatically split revenue with overseas collaborators.
3. **Gumroad & PayPal Punish Cross-Border Micro-Sellers:**
   - **Gumroad Direct Sales** charges **10% + $0.50** *plus* card processing (`~2.9% + $0.30` US cards; higher for international/FX) — and **30%** on Gumroad Discover. On a `$1.20` poster kit, Gumroad takes **79.6%** (`$0.955`), leaving the creator just **`$0.245`**. Anything under `$0.99` cannot be sold at all.
   - **PayPal** cross-border payments + local IDR/PHP currency conversion typically extract **4%–7%+** in combined fees and FX spreads, carry sudden 21-day holds or account freezes for freelancers, and expose digital sellers to 180-day friendly-fraud chargebacks.

### Unit Economics Comparison (Verified Arithmetic)

Directly comparing legacy rails against **Keydrop's live featured catalog** verified on our real 4-node `fnn` v0.10.1 cluster (`0.1%` hub routing fee, `0` direct collaborator split fee):

| Featured Release & Price Point | Stripe (US Domestic `2.9% + $0.30`)* | Gumroad Direct (`10% + $0.50` + ~`2.9% + $0.30`) | L1 Blockchain (ETH / Base / CKB L1) | **Keydrop on Fiber Network (Verified `fnn` v0.10.1)** |
| --- | --- | --- | --- | --- |
| **`$0.05` (`5 CKB`)** — Serialized Chapter (*Signals Below the Grid* Ch. 2–4) | **Impossible** (`$0.3015` fee = 603%; below `$0.50` min) | **Impossible** (below `$0.99` min) | ETH L1 unviable; cheap L1/L2 has 2–12s latency & **no atomic HTLC key swap** | **`~0.1%` hub fee (`$0.00005`)** · Author + Editor net **99.9%** · Verified **`315–317 ms`** |
| **`$0.15` (`15 CKB`)** — Research Brief (*SEA Creator Economy 2027*) | **Impossible** (`$0.3044` fee = 203%; below `$0.50` min) | **Impossible** (below `$0.99` min) | Gas + contract overhead; requires trusted download server | **`~0.1%` fee (`$0.00015`)** · Analyst + Editor net **99.9%** · Sub-350 ms |
| **`$0.30` (`30 CKB`)** — 24-bit WAV Stem + **3-Way Split** (*Obsidian Modular*) | **Impossible** (`$0.3087` fee = 102.9%; below `$0.50` min) | **Impossible** (below `$0.99` min) | 3 separate on-chain transfers required | **`~0.1%` fee (`$0.0003`)** · Verified **`315 ms`** · Producer (65%), Designer (25%), Label (10%) paid live |
| **`$0.45` (`45 CKB`)** — 35mm Photo Pack + **3-Way Split** (*Jakarta After Rain*) | **69.6% lost** (`$0.313` fee, even ignoring `$0.50` floor; 3-way split unviable) | **Impossible** (below `$0.99` min) | 3 separate on-chain transfers; public mempool | **`~0.1%` fee** · Verified **`313–320 ms`** purchase + **`94–98 ms`** instant splits · 75/18/7 paid with `$0` payout min |
| **`$1.20` (`120 CKB`)** — Brutalist Poster Kit + **2-Way Split** (*Monolith*) | **27.9%–32.9% lost** (`$0.335` domestic; higher w/ intl + FX) | **79.6% lost** (`$0.955` fee; creator keeps **`$0.245`**!) | 2–12s confirmation; custom escrow contract needed | **`~0.1%` fee (`$0.0012`)** · Studio (`$0.96`) + Architect (`$0.24`) settled atomically |
| **`$2.50` (`250 CKB`)** — Bespoke Commission (*Analog Synth EP Cover Art*) | **14.9%–17.4% lost** (domestic to intl + FX) + 180-day chargeback risk | **44.9% lost** (`$1.12` fee; creator keeps `$1.38`) + delayed payout | Escrow requires L1 contract lock & gas on both deposit & refund | **`~0.1%` fee** · **Protected Hold-Invoice Escrow** atomic unlock or **`0`-fee instant cancel** |
| **Indonesia / PH / VN Direct Payout Access** | Preview-only (ID) / Unsupported (PH, VN) | PayPal / wire FX drag + payout thresholds | Permissionless | **Permissionless 24/7** · `$0` payout minimum · Zero chargebacks |

*\*Stripe international cards add `+1.5%` and currency conversion adds `+1%–2%`; Stripe Billing adds `+0.7%`. Verified Fiber hub forwarding fee on our cluster is `tlc_fee_proportional_millionths: 1000` (`0.1%`), with `0` fee on direct 1-hop collaborator splits.*

### Bottom-Up Market Sizing (TAM / SAM / SOM)

All market estimates below are explicitly modeled bottom-up using conservative assumptions (distinct from inflated ad-sponsored creator economy figures):

| Tier | Scope & Explicit Bottom-Up Assumptions | Annual GMV | Addressable Revenue (at 1.0% Blended Take Rate + Pro SaaS) |
| --- | --- | --- | --- |
| **TAM** | **Global Direct-to-Fan Digital Goods & Independent Commissions:** ~60M independent global digital creators (illustrators, writers, musicians, designers, indie researchers) averaging `~$1,500/yr` in direct digital downloads & commissions | **`~$90B / yr`** | **`~$900M+ / yr`** |
| **SAM** | **Emerging-Market Cross-Border & Sub-Dollar Digital Commerce (SEA, Africa, LATAM):** ~15M active digital creators & freelancers across Indonesia, PH, VN, TH, MY, NG, KE, BR, MX blocked by Stripe availability, PayPal FX spreads, or `$0.50–$0.99` card floors, at `~$600/yr` addressable digital GMV | **`~$9.0B / yr`** | **`~$90M / yr`** |
| **SOM (Year 3)** | **Indonesia & ASEAN Creator Beachhead (<0.2% of SAM):** `25,000` active selling creators across Jakarta, Bandung, Yogyakarta, Manila, HCMC, and KL averaging `$200/mo` (`$2,400/yr`) in micro-releases, serialized chapters, stems, and commissions | **`$60M / yr`** (`$5M / mo`) | **`~$885K ARR`** (`$480K` from 80% Managed LSP/SDK volume at 1.0% + `$405K` from 15% Pro Studio upgrade = `3,750` creators × `$9/mo` × `12`) |

---

## 3. User Validation (CKBoost Quest 1 Discovery Plan)

> **Integrity Note:** We do not fabricate user quotes or fake traction metrics. Below are our existing behavioral proof points in Indonesia/SEA, our core testable discovery hypotheses, and our structured interview log to complete before final Dec 18 submission.

### Observed Regional Proof Points
1. **Validated Micro-Pricing Willingness in Indonesia:** Local platforms **KaryaKarsa**, **Trakteer**, and **Saweria** already demonstrate sustained grassroots buyer demand for `Rp 5,000–Rp 25,000` (`$0.30–$1.50`) chapters, art packs, and presets over QRIS/e-wallets — proving demand exists at sub-dollar price points when payment friction drops.
2. **Verified Cross-Border Friction:** Stripe remains preview/invite-only in Indonesia and unsupported in the Philippines and Vietnam; Gumroad's published `10% + $0.50` + processing schedule mathematically destroys sub-`$2` margins (`79.6%` lost on `$1.20`); and PayPal's cross-border fees + FX spreads routinely extract `4%–7%+` alongside account-freeze anxiety.

### Discovery Hypotheses Under Test
- **H1 (Micro-Publishing Margin Unlock):** Indonesian webtoon/serial authors currently pricing bundles at `$3–$5` on global platforms will unlock higher conversion by offering Chapter 1 free and `$0.05–$0.15` impulse unlocks per chapter without a login wall.
- **H2 (Collaborator Split Pain):** Independent SEA beatmakers, photographers, and illustrators lose hours monthly tracking collaborator payouts manually and will prefer automatic per-sale percentage splits with `$0` payout minimum.
- **H3 (Commission Escrow Trust):** Freelancers taking cross-border commissions on X/Discord will adopt zero-fee Hold-Invoice escrow over PayPal Goods & Services to eliminate 180-day chargebacks and 21-day holds.
- **H4 (Invisible Rail UX):** Everyday buyers will complete checkout comfortably when fiber plumbing is tucked cleanly inside *Verify Fair-Exchange Proof (Under the Hood)* and unlocked files save automatically to *My Library*.

### Creator & Buyer Interview Log *(Record 3–5 Real Interviews Before Dec 18 Submit)*

| # | Interviewee Role & City | Current Stack & Top Pain Point | Reaction to Live Keydrop Demo | Willingness to Use / Next Step | Date |
| --- | --- | --- | --- | --- | --- |
| 1 | `[Fill before CKBoost submit — e.g., Indie Illustrator, Bandung]` | `[Record real answer]` | `[Record real answer]` | `[Record real answer]` | `[YYYY-MM-DD]` |
| 2 | `[Fill before CKBoost submit — e.g., Serial Fiction / Komik Writer, Jakarta]` | `[Record real answer]` | `[Record real answer]` | `[Record real answer]` | `[YYYY-MM-DD]` |
| 3 | `[Fill before CKBoost submit — e.g., Beatmaker / Audio Producer, Yogyakarta]` | `[Record real answer]` | `[Record real answer]` | `[Record real answer]` | `[YYYY-MM-DD]` |
| 4 | `[Fill before CKBoost submit — e.g., Cross-Border Digital Buyer, Tokyo/SG/US]` | `[Record real answer]` | `[Record real answer]` | `[Record real answer]` | `[YYYY-MM-DD]` |
| 5 | `[Optional — Freelance Commission Client or Community Curator]` | `[Record real answer]` | `[Record real answer]` | `[Record real answer]` | `[YYYY-MM-DD]` |

---

## 4. Product-Market Fit, Monetization & Unit Economics

### Why Creators Switch Immediately
1. **Net-New Monetizable Inventory (Not Just Marginal Fee Savings):** Saving 2% on a `$50` course is incremental; unlocking profitable `$0.05` serialized chapters, `$0.30` modular synth stems, and automatic 3-way collaborator splits creates **brand-new revenue streams that literally cannot exist on Stripe or Gumroad**.
2. **Instant Cross-Border Payouts Without Account Freezes:** Creators in Jakarta, Bandung, Yogyakarta, Manila, or Ho Chi Minh City receive spendable funds within ~300 ms — no 14–30 day reserves, no `$10–$50` withdrawal floors, no sudden PayPal holds.
3. **Frictionless Buyer Conversion + Built-In Proof:** Buyers pay in one click without creating an account, immediately view/play/save purchases in **My Library**, and skeptical buyers can expand **Verify Fair-Exchange Proof (Under the Hood)** to verify cryptographic delivery before paying a cent.

### Sustainable Business & Monetization Model

Keydrop keeps **core P2P selling at 0% platform fee** to maximize viral adoption and channel liquidity, monetizing via high-margin managed liquidity, Creator Pro SaaS, and B2B paywall widgets:

| Revenue Stream | Pricing | Target Customer | Strategic Logic |
| --- | --- | --- | --- |
| **1. Core P2P Storefront (Self-Hosted `fnn`)** | **0% platform fee** | Technical creators, indie devs, CKB community | Zero-friction acquisition wedge driving Fiber volume & viral link sharing |
| **2. Keydrop Managed LSP (Inbound Liquidity & Auto-Rebalancing)** | **0.5%–1.0%** managed routing/LSP fee (capped) | Everyday creators wanting 1-click onboarding without managing Fiber channels | Monetizes channel liquidity provisioning cleanly while remaining **10x–30x cheaper than Gumroad** |
| **3. Keydrop Studio Pro (SaaS)** | **`$9/month`** | Full-time illustrators, beatmakers, serialized authors, indie collectives | Custom domains, branded galleries, reader/buyer analytics, scheduled chapter releases, >5 GB encrypted hosting |
| **4. B2B `<KeydropPaywall />` Micro-Paywall SDK** | **1.0% volume fee** (or enterprise license) | Indie publications, webtoon platforms, stock-media catalogs, metered AI/research APIs | Drop-in embeddable widget letting any web publisher monetize `$0.02–$0.50` articles, PDFs, or datasets over Fiber |

**Unit Economics Scale Path:** At a `1%` blended take rate across Managed LSP + B2B paywall volume, `$10M/month` in regional + global micro-commerce GMV generates **`$1.2M ARR`** in high-margin routing/SDK fees before Pro Studio subscriptions — with zero chargeback reserves or merchant-acquiring losses.

### Per-Creator Unit Economics Model (Target Steady-State)

| Metric | Blended Active Creator (`$200/mo` GMV) | Studio Pro Creator Cohort (`$350/mo` GMV) | Key Drivers & Assumptions |
| --- | --- | --- | --- |
| **Monthly ARPU** | **`$2.95 / mo`** (`$35.40 / yr`) | **`$12.50 / mo`** (`$150.00 / yr`) | Blended: `$1.60` LSP (`80%` × `1%`) + `$1.35` SaaS (`15%` × `$9`); Pro: `$9.00` SaaS + `$3.50` LSP |
| **Direct COGS / mo** | `~$0.45 / mo` | `~$1.75 / mo` | Encrypted vault storage/CDN + amortized LSP liquidity cost; **0% card acquiring or chargeback loss** |
| **Gross Margin** | **`~84.7%`** (`$2.50 / mo` GP) | **`~86.0%`** (`$10.75 / mo` GP) | Pure software + non-custodial routing margin (target band `82%–88%`) |
| **Blended CAC** | **`$4`** (viral/affiliate) – **`$12`** (community events) | **`$12`** (creator partnerships) | Every creator's storefront link + 5–15% instant affiliate split acquires new buyers & creators organically |
| **LTV (18-mo avg life)** | **`$45.00`** | **`$193.50`** | Conservative `~5.5%` monthly creator churn (`18 months` average retention) |
| **LTV / CAC** | **`3.8x` (paid) – `11.3x` (viral)** | **`16.1x`** | High capital efficiency without paid-ads dependency |
| **CAC Payback** | **`1.6 – 4.8 months`** | **`~1.1 months`** | Fast cash-cycle recovery even on small micro-selling creators |

---

## 5. Defensibility, Moat & Non-Custodial Regulatory Posture

### Non-Custodial Architecture & Regulatory Compliance
1. **Zero Custody of User Funds:** Keydrop never holds buyer deposits in an omnibus bank or custodial crypto wallet, and never acts as a Merchant of Record taking possession of creator payouts. Payments flow peer-to-peer through Fiber Network HTLC channels (`buyer -> hub -> creator -> collaborator`), and Protected Custom Commissions lock liquidity exclusively inside off-chain **Fiber Hold Invoices** (`new_invoice` with `payment_hash` only) that Keydrop servers cannot unilaterally seize or redirect.
2. **Reduced Licensing Surface + Regulated Local Off-Ramps:** Because Keydrop provides storefront software, client-side AES-256-GCM cryptography, and optional non-custodial Fiber LSP channel routing — rather than custodial fiat escrow — it avoids core money-transmitter custody traps. When fiat conversion (IDR/PHP/VND) is added in Phase 2, Keydrop integrates **licensed regional on/off-ramp partners** (e.g., Bappebti/OJK-regulated Indonesian exchanges and licensed ASEAN rails) rather than operating an unlicensed fiat gateway.
3. **Content Abuse & Fraud Mitigation:** Plaintext files are never publicly indexable unencrypted, DMCA/takedown workflows can delist abusive `.keydrop.enc` blobs on Keydrop's storefront index while preserving P2P protocol openness, and buyers hold `(ciphertext, P, Fiber receipt)` as deterministic fraud proofs against corrupt deliveries.

### Three-Layer Compounding Moat
1. **Zero-CAC Viral Storefront & Affiliate-Split Flywheel:** Every shared `/drop/[id]` link markets Keydrop natively across X, WhatsApp, Instagram, and TikTok, while instant 5–15% Fiber affiliate splits incentivize curators and labels to drive recurring traffic instead of linking to static folders.
2. **Creator Catalog + Buyer Library Switching Costs:** Creators accumulate multi-chapter serials, configured multi-party royalty graphs, and custom-domain storefronts, while buyers build a persistent **My Library** of unlocked releases — increasing retention on both sides of the marketplace.
3. **Multi-Asset SEA Fiber Liquidity Routing:** Operating deeply balanced CKB, RGB++ `USDI`, and BTC Lightning `CCH` routing channels tuned for Southeast Asian micro-commerce corridors builds a compounding payment-success-rate and fee-efficiency advantage that traditional Web2 storefronts cannot replicate.

---

## 6. User Acquisition & Go-To-Market (GTM) Strategy

### Core Loop: Creator-Owned Zero-CAC Viral Distribution
- **Share-Anywhere Storefront Links:** Every Keydrop release (`/drop/[id]`) has a 1-click **Copy Share Link** button built for **X/Twitter threads, WhatsApp Communities, Instagram Bio, TikTok pinned comments, and Discord servers** — every creator brings their own audience at `$0` CAC.
- **Built-In Instant Affiliate Splits:** Fans, newsletter curators, and indie labels earn **5%–15% instant Fiber splits** (modeled live in *Jakarta After Rain*'s 7% *Lensa Nusantara* curator split and *Obsidian Modular*'s 10% *Void Signal Jakarta* label split). Getting paid in **~94 ms** with `$0` withdrawal floor turns fans into active distributors.

### Phased Regional Beachhead (Indonesia & ASEAN First)

1. **Beachhead 1 — Indonesian & SEA Illustrators, Komik/Webtoon Authors & Indie Zines (Months 1–3):**
   - Partner with Jakarta, Bandung, and Yogyakarta creative collectives and independent comic/fiction writers who already proved micro-chapter demand on KaryaKarsa locally but lack low-fee global checkout.
   - Launch the **"5-Cent Chapter Challenge"**: onboard 50 serialized authors offering Chapter 1 free and Chapters 2–10 at `$0.05` on Keydrop.
2. **Beachhead 2 — Beatmakers, Sample Pack & Modular Synth Producers (Months 3–6):**
   - Music stems inherently involve multi-party credits (producer + sound designer + vocalist + label). Keydrop's **instant 3-way split + live decrypted 24-bit WAV deck** eliminates manual royalty spreadsheets overnight.
3. **Beachhead 3 — Cross-Border Freelance Commissions & Global Buyer Bridges (Months 6–12):**
   - Target Indonesian/Filipino/Vietnamese illustrators, 3D artists, and developers taking international commissions on X/Discord who currently lose 7–14% to PayPal/Fiverr/Upwork using **Protected Custom Commissions**.
   - Expand buyer accessibility via **CKB ecosystem wallets (`@ckb-ccc/ccc`)**, **RGB++ `USDI` stablecoin channels**, and **Bitcoin Lightning `CCH` swaps** so global buyers unlock drops directly from existing Lightning wallets without ever buying CKB first.

---

## 7. Technical Breakdown: Fiber Network & CKB Integration

Under the hood, Keydrop integrates directly with **Nervos CKB (`ckb` v0.210.0)** and **Fiber Network (`fnn` v0.10.1)** via a native Linux 4-node multi-hop testing cluster (`./scripts/fiber-local.sh start`):

```text
Buyer fnn (:8227) <-- 5k/1k CKB --> Hub LSP fnn (:8228, 0.1% fee) <-- 5k/5k CKB --> Creator fnn (:8229) <-- 5k/1k CKB --> Collaborator fnn (:8230)
                                        \___________ CKB v0.210.0 Devnet (:8114) ___________/
```

- `infra/config/dev.toml` deploys the official `nervosnetwork/fiber@v0.10.1` RISC-V contracts (`auth`, `funding-lock`, `commitment-lock`, `simple_udt`, `xudt_rce`) in genesis tx `#0` outputs `5..9`.
- `buyer` intentionally maintains **only one channel (`buyer <-> hub`)** so every purchase and custom commission escrow **must** traverse `hub` as a genuine multi-hop HTLC route (`tlc_fee_proportional_millionths: 1000`).

### Empirically Verified `fnn` v0.10.1 JSON-RPC Integration (`src/lib/fiber/fnn-client.ts`)

Every RPC call was implemented and empirically validated directly against the live `fnn Fiber v0.10.1 (d9b6bbd 2026-11-14)` binary:

| Fiber JSON-RPC Method | Role in Keydrop & Verified `fnn` v0.10.1 Schema Details |
| --- | --- |
| `node_info` & `list_channels` | Live node pubkeys, version, chain hash, and channel liquidity (`state.state_name === "ChannelReady"`, strict `0x`-hex `local_balance` / `remote_balance`) powering `/network` |
| `new_invoice` (Standard) | Creates Pay-to-Decrypt invoice with `payment_preimage: P`, lowercase `hash_algorithm: "sha256"`, `currency: "Fibd"` (`"Fibt"` testnet / `"Fibb"` mainnet), and `0x`-hex `amount` & `expiry` (with preimage strictly redacted in all RPC traces, including error paths) |
| `new_invoice` (Hold Invoice) | Creates protected commission escrow invoice passing **`payment_hash: H` ONLY** (omitting `payment_preimage`), keeping buyer funds locked in-flight until delivery |
| `send_payment` | Initiates async multi-hop payment (`status: "Created"`) for purchases, commission locks, and post-sale collaborator splits |
| `get_payment` | Polled until `status: "Success" | "Failed"`; returns the atomically disclosed **`payment_preimage = P`**, `fee`, and `failed_error` |
| `build_router` | Because official release `fnn` v0.10.1 gates `get_payment.routers` behind `#[cfg(debug_assertions)]`, Keydrop calls `build_router` to retrieve verified `router_hops` (`target`, `channel_outpoint`, `amount_received`, `incoming_tlc_expiry`) alongside live `fee > 0` proof |
| `get_invoice` | Tracks Hold Invoice lifecycle (`"Open"` -> `"Received"` when HTLC locked -> `"Paid"` or `"Cancelled"`) |
| `settle_invoice` | Creator submits `{ payment_hash: H, payment_preimage: P }` after encrypting the finished commission -> atomically releases funds to Creator and decryption key `P` to Buyer |
| `cancel_invoice` | Verified on **both** `"Open"` and `"Received"` (HTLC-locked) hold invoices -> transitions Buyer immediately to `{ status: "Failed", failed_error: "InvoiceCancelled", fee: "0x0" }` with zero L1 gas |

### Real End-to-End Cryptography & Verified Live Benchmarks
- **`.keydrop.enc` (`KDRP v1`):** `[4B "KDRP"][1B 0x01][12B IV][16B AuthTag][32B SHA256(P)][AES-256-GCM Ciphertext]` (`src/lib/crypto.ts` server packer + zero-Node-dep `src/lib/webcrypto.ts` browser decryptor).
- **Per-Purchase Vault Key Rotation (`live-fnn`):** If a drop or chapter's `paymentHash` was already settled by an earlier buyer, `POST /api/checkout/invoice` rotates to a fresh random 32-byte `P'`, re-encrypts `.keydrop.enc`, and binds the new invoice to `H' = SHA256(P')` — preventing preimage replay across buyers.
- **Verified Live `fnn` v0.10.1 Results (23/23 Desktop & Mobile Headless Chrome E2E + API Suite Passed):**
  - `./scripts/fiber-local.sh smoke-test`: 2-hop Pay-to-Decrypt **`281 ms`** (`0.1%` fee), 1-hop split **`78 ms`** (`0` fee), 3-hop **`458 ms`**, Hold-Invoice `settle_invoice` **`166 ms`**, `cancel_invoice` zero-fee refund verified on both `"Open"` & `"Received"` states.
  - Full Next.js + Headless Chrome E2E runs against live `fnn`: `jakarta-after-rain` (`$0.45`) settled in **`313–320 ms`** + 3-way splits in **`94–98 ms`** + WebCrypto decrypted **`844,111 B` JPEG** byte-for-byte identical (repeat purchase rotated vault cleanly in `314 ms`); `obsidian-modular` (`$0.30`) settled in **`315 ms`** & decrypted playable **`2,048,558 B` 24-bit stereo WAV**; `signals-below-the-grid` Ch.2 (`$0.05`) unlocked in **`315–317 ms`**; Protected Commission lock -> deliver -> `settle_invoice` decrypted **`623,700 B`** deliverable live; `cancel_invoice` refunded with `0` fee.
- **CKB Wallet & Multi-Asset Readiness:** Integrates `@ckb-ccc/ccc@1.3.8` + `@ckb-ccc/connector-react@2.3.1` in the global header, and leverages Fiber's native UDT/RGB++ asset design for seamless `USDI` stablecoin channel migration.

---

## 8. Explicit Transparency Statement (Live `fnn` vs. Sandbox Mode)

Keydrop maintains **100% transparency** between live Fiber infrastructure and hosted preview simulation:

1. **Live Fiber Mode (`mode: "live-fnn"`):**
   - Running `./scripts/fiber-local.sh start` boots a genuine `ckb` v0.210.0 devnet and 4 real `fnn` v0.10.1 nodes (`127.0.0.1:8227–8230`) with funded, `ChannelReady` channels.
   - `pnpm dev` auto-detects the live cluster and displays the emerald **`Fiber · Live`** status pill in the header (linking to `/network`), showing real shifting channel balances and live JSON-RPC wire traces on every checkout and commission.
2. **Hosted Preview Sandbox Mode (`mode: "hosted-sandbox"`):**
   - Because stateless public serverless hosting cannot run 4 persistent Rust `fnn` + `ckb` daemons, Keydrop falls back automatically to its deterministic **Sandbox Mode** (`fibt1sandbox...` invoices) when no live `fnn` RPC endpoints are reachable.
   - **100% Real in Both Modes:** AES-256-GCM encryption, `.keydrop.enc` binary vaults, pre-purchase ciphertext downloads, `SHA-256` commitment checks, all 5 real seeded media payloads (high-res JPEGs, synthesized 24-bit stereo WAV, research dossier, 4-chapter serial), and client-side WebCrypto decryption.
   - **Simulated ONLY in Sandbox Mode:** Multi-hop channel transport, HTLC state transitions, and node channel balances — clearly badged with an amber **`Sandbox Mode`** pill in the header and per-receipt disclosure. Judges can also connect any reachable live `fnn` testnet/devnet RPC URLs directly inside `/network` (`POST /api/fiber/config`).

---

## 9. Post-Hackathon Roadmap (Months 1–12)

| Phase | Timeline | Key Milestones |
| --- | --- | --- |
| **Phase 1: Testnet Beta & Client-Side Studio Encryption** | Months 1–3 | Move file encryption strictly client-side in `/studio` (zero server exposure to plaintext or `P`); deploy public Keydrop LSP node on CKB/Fiber testnet; onboard first 50 Indonesian/SEA illustrators & serialized micro-authors. |
| **Phase 2: Non-Custodial LSP + RGB++ `USDI` Stablecoin Channels** | Months 4–6 | Adopt Fiber v0.11+ light/browser LSP channel onboarding (zero-config inbound liquidity); launch **RGB++ `USDI` stablecoin pricing & settlement** eliminating volatility; partner with licensed SEA IDR/PHP/VND off-ramps. |
| **Phase 3: Cross-Chain BTC Lightning (`CCH`) Checkout** | Months 7–9 | Enable Fiber Cross-Chain Hub (`CCH`) atomic swaps so global buyers pay Keydrop storefronts from any standard Bitcoin Lightning wallet (Phoenix, Zeus, Strike, Wallet of Satoshi) while creators settle instantly in USDI/CKB on Fiber. |
| **Phase 4: Social Bot Storefronts & B2B `<KeydropPaywall />` SDK** | Months 10–12 | Launch **WhatsApp & Telegram inline Keydrop storefronts** tailored to SEA social commerce, plus an open-source React/WebComponent micro-paywall SDK for indie media, webtoon platforms, and HTTP-402 AI/data APIs. |
