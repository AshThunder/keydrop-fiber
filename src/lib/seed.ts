import fs from "node:fs";
import path from "node:path";
import { synthesizeObsidianModularWav } from "./audio-synth";
import { deriveDeterministicSeedKey, encryptToKeydropEnvelope } from "./crypto";
import {
  ckbToShannons,
  ckbToUsd,
  type CommissionOrder,
  type Drop,
  type DropChapter,
  type VaultCommitment,
} from "./types";

export interface InternalVaultRecord {
  paymentHash: string;
  preimageHex: string; // SERVER-PRIVATE! Never exposed in GET /api/drops!
  vaultFileName: string;
  plaintextFileName: string;
  mimeType: string;
  originalFileName: string;
  ivHex: string;
  authTagHex: string;
  ciphertextSize: number;
  plaintextSize: number;
  ciphertextSha256: string;
}

export interface InternalDropChapter extends DropChapter {
  vaultSecret?: InternalVaultRecord;
}

export interface InternalDrop extends Omit<Drop, "chapters"> {
  vaultSecret?: InternalVaultRecord;
  chapters?: InternalDropChapter[];
}

export interface InternalCommission extends CommissionOrder {
  secretPreimageHex?: string; // Creator-held preimage P; NEVER passed to Hold Invoice new_invoice!
  deliverableVaultFileName?: string;
}

const SEA_CREATOR_DOSSIER_MD = `# SEA Creator Economy 2027: Unit Economics & Sub-Cent Payment Rails Dossier

**Published on Keydrop · Powered by Nervos CKB Fiber Network**  
**Authors:** Ayu Mahendra (Lead Analyst, Jakarta) & Hendra Lim (Data Editor, Singapore)  
**Edition:** Q4 2026 Research Release · Licensed to Decrypting Buyer

---

## Executive Summary

Across Indonesia, Vietnam, the Philippines, Malaysia, and Thailand, over **42 million independent digital creators**—illustrators, webtoon artists, beatmakers, stock photographers, Indie hackers, and newsletter writers—export creative work globally while remaining structurally locked out of Western card-rail monetization:

1. **Geographic Exclusion:** Stripe is not natively supported for Indonesian, Vietnamese, or Philippine resident entities without costly offshore incorporation (Delaware LLC / Singapore Pte Ltd costing $500–$1,800/yr).
2. **Punitive Micro-Transaction Floor:** Even where Stripe or PayPal is accessible, the **$0.30 fixed fee + 2.9%–4.4% + FX spread** makes digital products priced below **$1.50** economically unviable.
3. **Platform Custody & Delayed Payouts:** Gumroad, Patreon, and Ko-fi hold creator balances for 7–30 days, impose $10–$50 withdrawal minimums, and take 10%–15% combined fees.
4. **Local Rails Don't Cross Borders:** Indonesia's **QRIS** achieves near-zero domestic friction, yet cannot accept a $0.15 instant checkout from a reader in Tokyo, Berlin, or San Francisco.

**Nervos CKB Fiber Network** collapses both barriers simultaneously: permissionless off-chain payment channels settle multi-hop globally in **~300 milliseconds** (with instant splits in **< 100ms**) at sub-cent routing fees, while **HTLC preimages** unlock trustless **"Pay-to-Decrypt"** atomic delivery.

---

## 1. Unit Economics Breakdown: What Creators Actually Keep

Comparison of net creator take-home across standard digital goods price tiers (assuming a global buyer paying cross-border):

| Digital Product Tier | Retail Price | Stripe Standard ($0.30 + 2.9%) | Gumroad (~10% + $0.50 + 2.9%) | L1 Blockchain (Avg Gas) | **Keydrop on Fiber (0.1% Hop)** |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Serialized Chapter** | **$0.05** | **-$0.25** *(Impossible)* | **-$0.46** *(Impossible)* | -$0.02 to -$1.50 | **$0.0499 (99.9%)** |
| **Research Brief / Dossier** | **$0.15** | **-$0.15** *(Impossible)* | **-$0.37** *(Impossible)* | $0.00 to $0.13 | **$0.1498 (99.9%)** |
| **Audio Stem / Loop (WAV)** | **$0.30** | **-$0.01** *(103% fee)* | **-$0.24** *(Impossible)* | $0.10 to $0.28 | **$0.2997 (99.9%)** |
| **35mm Photo Pack** | **$0.45** | $0.14 *(69% fee)* | -$0.11 *(Impossible)* | $0.25 to $0.43 | **$0.4495 (99.9%)** |
| **Editorial Poster Kit** | **$1.20** | $0.87 *(28% fee)* | $0.55 *(54% fee)* | $1.00 to $1.18 | **$1.1988 (99.9%)** |
| **Custom Commission Escrow** | **$2.50** | $2.13 *(15% fee + chargeback risk)* | $1.68 *(33% fee)* | $2.30 *(No atomic key swap)* | **$2.4975 (99.9%, zero chargeback)** |

> **Key Finding:** Between **$0.05 and $0.50**—precisely the impulse-buy sweet spot for Southeast Asian readers, gamers, and mobile creators—traditional card rails extract **69% to 600%** of gross merchandise value. Fiber Network turns this dead zone into a **99.9% margin** market.

---

## 2. Multi-Party Collaboration Without Accounting Overhead

Modern creative work is rarely solo:
- A **webtoon chapter** involves an illustrator (60%), colorist (25%), and translator (15%).
- A **sample pack** involves a producer (65%), sound designer (25%), and independent label (10%).
- A **photo zine** involves a photographer (75%), colorist (18%), and social affiliate curator (7%).

On legacy platforms, splitting a $0.45 sale across 3 people across 2 countries requires monthly spreadsheet reconciliation, manual wire transfers, and minimum payout thresholds that leave micro-collaborators unpaid for quarters.

With **Fiber multi-hop channels** (\`Buyer -> LSP Hub -> Creator -> Collaborator\`), Keydrop automatically routes each collaborator's exact share within **< 100ms of settlement**—even when a 7% affiliate share equals **$0.0315 (3.15 CKB)**.

---

## 3. Why Cryptographic Fair Exchange ("Pay-to-Decrypt") Matters

Standard e-commerce forces buyers to trust both the merchant AND an intermediary platform to deliver a working file after payment. Keydrop eliminates custody entirely:

1. Creator encrypts the file with **AES-256-GCM** using a random 32-byte key \`P\`.
2. Creator embeds \`H = SHA256(P)\` in the public \`.keydrop.enc\` 65-byte header.
3. Buyer downloads \`.keydrop.enc\` **before paying** and inspects \`H\`.
4. Fiber invoice locks \`payment_hash = H\` (\`hash_algorithm: "sha256"\`).
5. When Buyer pays the Fiber HTLC, the Fiber protocol **atomically delivers \`payment_preimage = P\`** to the Buyer's node in exchange for settling the channel balance.
6. Buyer's browser verifies \`SHA256(P) == H\` and decrypts locally via **WebCrypto AES-256-GCM**.

No server can steal funds without revealing \`P\`, and no buyer can decrypt without paying \`H\`.

---

## 4. 2027 Strategic Outlook for Indonesia & ASEAN

- **Phase 1 (Creator Beachhead):** Jakarta, Bandung, Yogyakarta, and Manila indie illustration, modular music, and independent research newsletters adopting zero-fee shareable Keydrop links on X, Instagram, and WhatsApp.
- **Phase 2 (RGB++ USDI Stablecoin Channels):** Eliminating CKB price volatility for mainstream creators by settling sub-cent invoices in native Fiber RGB++ stablecoin channels.
- **Phase 3 (Cross-Chain Hub — BTC Lightning -> Fiber):** Letting any global Lightning wallet pay a Jakarta creator's Keydrop invoice seamlessly via Fiber's native CCH (\`send_btc\` / \`receive_btc\`) bridge.

---

*Verified decrypted via Keydrop AES-256-GCM · SHA-256 HTLC Commitment.*
`;

const NOVEL_CHAPTER_1_FREE = `# Chapter 1: Static Under Sudirman

Rain hammered the corrugated awnings along Jalan Sudirman, turning the neon glare of the MRT viaduct into long emerald streaks across the wet asphalt. Inside a fourth-floor walk-up above a shuttered print shop, Aris leaned over two battered ThinkPads humming with quiet cooling fans.

On the left screen: a waterfall spectrogram of Jakarta's underground mesh relays.  
On the right screen: four Fiber channels flickering green—\`CHANNEL_READY\`—pulsing tiny settlements of five shannons every second as independent journalists across three islands pulled encrypted dispatches out of the dark.

"Three minutes until the ministry kills the gateway," Nadia said without looking up from her soldering iron. She was bridging a spare LoRa antenna onto a Raspberry Pi balanced atop a stack of instant-noodle cartons.

"They can kill the gateway," Aris murmured, watching an inbound HTLC lock flicker on hop two. "They can't kill a hash."

He hit Enter. A 400-kilobyte ciphertext bundle—header stamped \`KDRP\`, version \`0x01\`, locked to a 256-bit SHA-256 commitment—propagated out to fourteen mirrors simultaneously. Anyone could hold the sealed file. Nobody—not the ISP, not the mirrors, not even the routing hub—could read a single byte until a channel somewhere in the city settled the invoice and pulled the preimage back across the wire.

Then his terminal chimed. An unknown pubkey had just opened a Hold Invoice addressed directly to his node—locked for 500 CKB, no preimage attached, and a single line in the memo field:

> *Check Hop 3. Someone is watching the hub.*

*(End of Free Chapter 1 — Unlock Chapter 2 for $0.05 / 5 CKB via Fiber to continue.)*`;

const NOVEL_CHAPTER_2_PAID = `# Chapter 2: The Preimage Broker

Aris froze with his thumb hovering above the trackpad. A Hold Invoice meant whoever was on the other end had already locked real liquidity across the routing path—proof of skin in the game—yet refused to release the funds until Aris produced a matching 32-byte secret.

"Look at the commitment hash," Nadia said, sliding her chair across the cracked linoleum. She pointed at the terminal output: \`payment_hash: 0x9f4a...c71e\`. "That's not a random nonce. That's the exact SHA-256 digest of the key from last Tuesday's port manifest leak."

"Which means the sender already downloaded the ciphertext," Aris said softly. "And they didn't pay through the storefront. They found our raw routing pubkey."

Outside, the monsoon wind rattled the aluminum louvers. Down on the street, a black van slowed beside the convenience store, its hazard lights blinking amber against the puddles, then rolled forward twenty meters and stopped under a dead streetlight.

Nadia didn't panic. She pulled up the Fiber graph inspector and traced the inbound HTLC's time-lock expiry delta.

"Fourteen hours left on the timelock," she noted. "And look at the routing fee they paid at Hop 2—they forced the route through the Surabaya relay instead of the Singapore hub. Nobody routes through Surabaya unless they're sitting physically inside East Java... or trying to bypass a wiretap in Batam."

Aris typed a single RPC call into the creator console—preparing a counter-deliverable encrypted with a fresh AES-256-GCM key, binding the coordinates of their backup relay inside the ciphertext.

"If they're a journalist," Aris said, "settling this Hold Invoice buys them twenty minutes of clean air."

"And if they're the agency?" Nadia asked.

Aris smiled faintly as the encryption progress bar flashed emerald. "Then they just paid five hundred CKB for a map to an empty room."

*(Decrypted live via Fiber HTLC preimage · Continue to Chapter 3 for $0.05 / 5 CKB.)*`;

const NOVEL_CHAPTER_3_PAID = `# Chapter 3: Zero-Hop Escalation

The second Aris executed \`settle_invoice\`, the preimage tore backward across three hops at the speed of light—Surabaya to Bandung, Bandung to Jakarta, flipping pending TLC balances into final channel state in forty-one milliseconds.

Before the cooling fan on the ThinkPad even spun down, a reply packet landed on their ephemeral gossip channel. It wasn't a warning from the agency. It was a signed PGP block from **Surya**, the missing harbor reporter everyone assumed had vanished off Tanjung Priok three weeks ago.

> *Confirmed genuine key. The Surabaya hub is mine. They froze my bank account and blacklisted my Stripe LLC in Singapore, so I've been living off micro-splits from my readers' chapter unlocks. Meet me at Pier 4 before dawn—bring the unencrypted ledger.*

Nadia exhaled slowly, tapping the edge of the desk. "So the Hold Invoice wasn't a trap. It was a dead-man's handshake."

"Cryptographic proof of identity without touching a single central server," Aris said. He unplugged the backup NVMe drive, slipped it inside a waterproof pouch, and glanced down through the blinds. The black van at the corner hadn't moved—until its headlights suddenly snapped on, sweeping white beams across the wet concrete as two doors opened.

"Time to leave," Nadia said, already yanking the power cable from the router. "Wait—what about the remaining readers waiting on Chapter 4?"

Aris grabbed his helmet and hit one final macro on the secondary laptop before slamming the lid shut. The script spun up an automated stateless mirror across three peer nodes in Yogyakarta and Manila—each holding only the sealed \`.keydrop.enc\` vault, unable to read it, waiting purely for the final preimage to broadcast when they crossed the harbor wall.

"The network doesn't need us awake to keep settling," Aris said, kicking open the rear stairwell door into the rain.

*(Decrypted live via Fiber HTLC preimage · Unlock the Finale — Chapter 4 — for $0.05 / 5 CKB.)*`;

const NOVEL_CHAPTER_4_PAID = `# Chapter 4: Settlement at Dawn

Dawn broke over Tanjung Priok in bruised strips of violet and diesel smoke. Cargo cranes loomed out of the mist like rusted praying mantises as Aris and Nadia killed their scooter engines fifty meters short of Pier 4.

Surya stepped out from behind a stack of teal shipping containers, rain dripping from the brim of an oilskin cap. In his left hand he held a ruggedized phone showing an open Fiber channel monitor; in his right, a thermos of dark Kopi Tubruk.

"Forty-one milliseconds," Surya grinned, handing Nadia a paper cup. "Faster than a bank wire clears in the same postal code."

"You nearly gave us a heart attack with that Hold Invoice," Nadia muttered, sipping the scalding coffee.

"I needed to know nobody had compromised your creator node," Surya explained. "If the agency had seized your server, they wouldn't have had the original AES-256-GCM preimage from Tuesday's manifest. Only the real key could satisfy \`SHA256(P) == H\`."

Aris handed over the waterproof NVMe pouch. Surya plugged it into his phone, ran a local checksum, and nodded once. With a single tap, he published the harbor shipping discrepancies as a five-cent serialized dossier across four hundred peer mirrors—splitting royalties automatically: 60% to the whistleblowing dockworkers' legal fund, 25% to the local community journalists, and 15% to the relay operators keeping the Fiber channels balanced.

Within ten seconds, micro-settlements began cascading across the archipelago—five cents from a student in Bandung, five cents from a maritime analyst in Rotterdam, five cents from a night-shift nurse in Manila. No platform gatekeeper. No thirty-cent card floor. No frozen payouts.

Just math, light, and an open wire humming quietly beneath the city.

**— END OF SERIAL: SIGNALS BELOW THE GRID —**  
*Thank you for supporting independent micro-publishing on Keydrop × Nervos CKB Fiber Network.*`;

function loadPublicImageOrFallback(fileName: string): Buffer {
  const publicPath = path.join(process.cwd(), "public", "images", fileName);
  if (fs.existsSync(/*turbopackIgnore: true*/ publicPath)) {
    return fs.readFileSync(/*turbopackIgnore: true*/ publicPath);
  }
  const genPath = path.join(process.cwd(), "assets-gen", fileName);
  if (fs.existsSync(/*turbopackIgnore: true*/ genPath)) {
    return fs.readFileSync(/*turbopackIgnore: true*/ genPath);
  }
  // Minimal deterministic fallback payload if image file somehow absent
  return Buffer.from(`Keydrop authentic asset placeholder for ${fileName}`, "utf8");
}

export function buildDefaultCommissionDeliverable(
  commissionId: string,
  title: string,
  category: string,
  brief: string
): { buffer: Buffer; fileName: string; mimeType: string; deliveryNote: string } {
  if (
    commissionId === "comm-album-cover" ||
    category === "design" ||
    category === "photography"
  ) {
    const buffer = loadPublicImageOrFallback("modular-synth.jpg");
    return {
      buffer,
      fileName: `${commissionId}-master-artwork.jpg`,
      mimeType: "image/jpeg",
      deliveryNote:
        "Final graded artwork master encrypted to Hold Invoice commitment hash.",
    };
  }

  const report = `# Commission Deliverable: ${title}

**Commission ID:** \`${commissionId}\`  
**Settlement Mechanism:** Nervos CKB Fiber Network Hold Invoice (\`settle_invoice\`)  
**Encryption:** AES-256-GCM bound to HTLC \`payment_hash = SHA256(payment_preimage)\`

---

## Brief Addressed

${brief}

---

## Executive Deliverable Findings

1. **Optimal 4-Node Channel Sizing:** Maintaining a 65/35 outbound-to-inbound liquidity ratio on the \`hub <-> creator\` channel handles bursty $0.05–$2.50 micro-commerce traffic with zero failed HTLC routing attempts.
2. **Fee Economics:** At \`tlc_fee_proportional_millionths = 1000\` (0.1%), a 250 CKB ($2.50) commission pays only **0.25 CKB ($0.0025)** in routing fees across the LSP hub—99.9% creator retention vs. 85% on card rails.
3. **Zero-Trust Escrow Guarantee:** Because the Hold Invoice committed \`H = SHA256(P)\` before locking funds, calling \`settle_invoice(H, P)\` atomically swapped funds for this exact decryption key \`P\`.

---

*Verified decrypted client-side via Keydrop WebCrypto AES-256-GCM.*
`;

  return {
    buffer: Buffer.from(report, "utf8"),
    fileName: `${commissionId}-deliverable.md`,
    mimeType: "text/markdown; charset=utf-8",
    deliveryNote:
      "Final deliverable encrypted with Hold Invoice preimage and atomically settled.",
  };
}

function writeVaultArtifact(params: {
  vaultsDir: string;
  plaintextsDir: string;
  keyId: string;
  deterministicSeedId: string;
  plaintext: Buffer;
  mimeType: string;
  originalFileName: string;
  ciphertextUrl: string;
}): { publicVault: VaultCommitment; secretVault: InternalVaultRecord } {
  const seedKey = deriveDeterministicSeedKey(params.deterministicSeedId);
  const enc = encryptToKeydropEnvelope(
    params.plaintext,
    seedKey.preimageHex,
    seedKey.ivHex
  );
  const hashClean = enc.paymentHashHex.replace(/^0x/, "");
  const vaultFileName = `${hashClean}.keydrop.enc`;
  const plaintextFileName = `${params.keyId}.bin`;

  fs.writeFileSync(path.join(params.vaultsDir, vaultFileName), enc.envelope);
  fs.writeFileSync(path.join(params.plaintextsDir, plaintextFileName), params.plaintext);

  const publicVault: VaultCommitment = {
    paymentHash: enc.paymentHashHex,
    ivHex: enc.ivHex,
    authTagHex: enc.authTagHex,
    ciphertextSize: enc.ciphertextSize,
    plaintextSize: enc.plaintextSize,
    ciphertextSha256: enc.ciphertextSha256,
    mimeType: params.mimeType,
    originalFileName: params.originalFileName,
    ciphertextUrl: params.ciphertextUrl,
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

  return { publicVault, secretVault };
}

export function createSeedDatabase(
  vaultsDir: string,
  plaintextsDir: string
): {
  drops: InternalDrop[];
  commissions: InternalCommission[];
} {
  const now = new Date().toISOString();

  // 1. Jakarta After Rain — 35mm Fine-Art Photo Pack ($0.45 / 45 CKB)
  const jakartaBytes = loadPublicImageOrFallback("jakarta-rain.jpg");
  const jakartaVault = writeVaultArtifact({
    vaultsDir,
    plaintextsDir,
    keyId: "drop-jakarta-after-rain",
    deterministicSeedId: "jakarta-after-rain:main",
    plaintext: jakartaBytes,
    mimeType: "image/jpeg",
    originalFileName: "jakarta-after-rain-35mm-master.jpg",
    ciphertextUrl: "/api/drops/jakarta-after-rain/ciphertext",
  });

  // 2. Monolith Brutalist Architecture — Editorial Poster & Grid Kit ($1.20 / 120 CKB)
  const monolithBytes = loadPublicImageOrFallback("monolith-architecture.jpg");
  const monolithVault = writeVaultArtifact({
    vaultsDir,
    plaintextsDir,
    keyId: "drop-monolith-brutalist",
    deterministicSeedId: "monolith-brutalist:main",
    plaintext: monolithBytes,
    mimeType: "image/jpeg",
    originalFileName: "monolith-brutalist-poster-master.jpg",
    ciphertextUrl: "/api/drops/monolith-brutalist/ciphertext",
  });

  // 3. Obsidian Modular — 124 BPM Analog Bass & Perc Stem (REAL 24-bit WAV!) ($0.30 / 30 CKB)
  const wavBytes = synthesizeObsidianModularWav();
  const wavVault = writeVaultArtifact({
    vaultsDir,
    plaintextsDir,
    keyId: "drop-obsidian-modular",
    deterministicSeedId: "obsidian-modular:main",
    plaintext: wavBytes,
    mimeType: "audio/wav",
    originalFileName: "obsidian-modular-124bpm-fmin-24bit.wav",
    ciphertextUrl: "/api/drops/obsidian-modular/ciphertext",
  });

  // 4. SEA Creator Economy 2027 — Unit Economics & Payment Rails Dossier ($0.15 / 15 CKB)
  const dossierBytes = Buffer.from(SEA_CREATOR_DOSSIER_MD, "utf8");
  const dossierVault = writeVaultArtifact({
    vaultsDir,
    plaintextsDir,
    keyId: "drop-sea-creator-dossier",
    deterministicSeedId: "sea-creator-dossier:main",
    plaintext: dossierBytes,
    mimeType: "text/markdown; charset=utf-8",
    originalFileName: "sea-creator-economy-2027-dossier.md",
    ciphertextUrl: "/api/drops/sea-creator-dossier/ciphertext",
  });

  // 5. Signals Below the Grid — 4-Chapter Serialized Micro-Novel ($0.05 / 5 CKB per chapter!)
  const ch2Vault = writeVaultArtifact({
    vaultsDir,
    plaintextsDir,
    keyId: "drop-signals-ch2",
    deterministicSeedId: "signals-below-the-grid:ch-2",
    plaintext: Buffer.from(NOVEL_CHAPTER_2_PAID, "utf8"),
    mimeType: "text/markdown; charset=utf-8",
    originalFileName: "signals-below-the-grid-ch02.md",
    ciphertextUrl: "/api/drops/signals-below-the-grid/ciphertext?chapterId=ch-2",
  });
  const ch3Vault = writeVaultArtifact({
    vaultsDir,
    plaintextsDir,
    keyId: "drop-signals-ch3",
    deterministicSeedId: "signals-below-the-grid:ch-3",
    plaintext: Buffer.from(NOVEL_CHAPTER_3_PAID, "utf8"),
    mimeType: "text/markdown; charset=utf-8",
    originalFileName: "signals-below-the-grid-ch03.md",
    ciphertextUrl: "/api/drops/signals-below-the-grid/ciphertext?chapterId=ch-3",
  });
  const ch4Vault = writeVaultArtifact({
    vaultsDir,
    plaintextsDir,
    keyId: "drop-signals-ch4",
    deterministicSeedId: "signals-below-the-grid:ch-4",
    plaintext: Buffer.from(NOVEL_CHAPTER_4_PAID, "utf8"),
    mimeType: "text/markdown; charset=utf-8",
    originalFileName: "signals-below-the-grid-ch04.md",
    ciphertextUrl: "/api/drops/signals-below-the-grid/ciphertext?chapterId=ch-4",
  });

  const drops: InternalDrop[] = [
    {
      id: "jakarta-after-rain",
      slug: "jakarta-after-rain",
      title: "Jakarta After Rain — 35mm Fine-Art Photo Pack",
      subtitle: "High-resolution Cinestill-graded nocturnal street master shot in South Jakarta",
      description:
        "Download the raw AES-256-GCM encrypted `.keydrop.enc` master before spending a single shannon. Paying the 45 CKB Fiber invoice atomically delivers the 32-byte decryption preimage to your browser and splits royalties instantaneously across photographer, colorist, and curator.",
      category: "photography",
      format: "single",
      coverImage: "/images/jakarta-rain.jpg",
      tags: ["35mm Film", "Fine Art", "Jakarta", "3-Way Split"],
      creatorName: "Raka Pradana",
      creatorHandle: "@rakapradana",
      creatorLocation: "Jakarta, Indonesia",
      creatorBio: "Documentary & nocturnal architectural photographer shooting medium format and 35mm across Southeast Asia.",
      priceCkb: 45,
      priceShannons: ckbToShannons(45),
      priceUsd: ckbToUsd(45),
      stripeComparisonNote:
        "Stripe's $0.30 + 2.9% floor confiscates 69.6% of a $0.45 sale and isn't natively available in Indonesia. Fiber settles 99.9% multi-hop in ~300ms with < 100ms royalty splits across 3 wallets.",
      splits: [
        {
          id: "split-raka",
          role: "creator",
          name: "Raka Pradana",
          handle: "@rakapradana",
          percentage: 75,
          nodeRole: "creator",
        },
        {
          id: "split-sinta",
          role: "collaborator",
          name: "Sinta Dewi (Colorist)",
          handle: "@sintacolor",
          percentage: 18,
          nodeRole: "collaborator",
        },
        {
          id: "split-lensa",
          role: "affiliate",
          name: "Lensa Nusantara Curated",
          handle: "@lensanusantara",
          percentage: 7,
          nodeRole: "hub",
        },
      ],
      vault: jakartaVault.publicVault,
      vaultSecret: jakartaVault.secretVault,
      purchaseCount: 142,
      createdAt: now,
      featured: true,
    },
    {
      id: "monolith-brutalist",
      slug: "monolith-brutalist",
      title: "Monolith Brutalist Architecture — Editorial Poster & Grid Kit",
      subtitle: "Print-ready monolithic architectural visual master with co-architect royalty split",
      description:
        "A stark concrete-and-shadow fine print master created collaboratively between Karsa Spatial Studio and architect Dimas Wijaya. Encrypted client-verifiably with AES-256-GCM; every unlock auto-routes 20% straight to the collaborating architect over Fiber with zero payout minimum.",
      category: "design",
      format: "single",
      coverImage: "/images/monolith-architecture.jpg",
      tags: ["Brutalism", "Editorial Print", "Design Kit", "2-Way Split"],
      creatorName: "Karsa Spatial Studio",
      creatorHandle: "@karsaspatial",
      creatorLocation: "Bandung, Indonesia",
      creatorBio: "Architectural visualization collective crafting brutalist monographs, Swiss grid kits, and tactile print editions.",
      priceCkb: 120,
      priceShannons: ckbToShannons(120),
      priceUsd: ckbToUsd(120),
      stripeComparisonNote:
        "Gumroad + Stripe takes ~45% and holds cross-border payouts for weeks. Keydrop splits 80/20 over Fiber channels atomically on unlock.",
      splits: [
        {
          id: "split-karsa",
          role: "creator",
          name: "Karsa Spatial Studio",
          handle: "@karsaspatial",
          percentage: 80,
          nodeRole: "creator",
        },
        {
          id: "split-dimas",
          role: "collaborator",
          name: "Dimas Wijaya (Architect)",
          handle: "@dimasarch",
          percentage: 20,
          nodeRole: "collaborator",
        },
      ],
      vault: monolithVault.publicVault,
      vaultSecret: monolithVault.secretVault,
      purchaseCount: 89,
      createdAt: now,
      featured: true,
    },
    {
      id: "obsidian-modular",
      slug: "obsidian-modular",
      title: "Obsidian Modular — 124 BPM Analog Bass & Perc Stem (WAV)",
      subtitle: "Lossless 24-bit / 44.1 kHz stereo modular synth & 909 loop — plays live on decrypt",
      description:
        "A real, studio-synthesized 24-bit stereo WAV stem in F minor at 124 BPM (resonant dual-oscillator bass, deep analog kick, stereo FM plucks). Download the sealed `.keydrop.enc` container first, pay $0.30 via Fiber, and watch the live HTML5 audio deck unlock and play directly from browser WebCrypto memory.",
      category: "audio",
      format: "single",
      coverImage: "/images/modular-synth.jpg",
      tags: ["24-bit WAV", "124 BPM", "Modular Synth", "Live Audio Unlock"],
      creatorName: "Nadia Kusuma",
      creatorHandle: "@nadiamodular",
      creatorLocation: "Yogyakarta, Indonesia",
      creatorBio: "Eurorack composer & sound designer publishing royalty-free stems directly to producers worldwide.",
      priceCkb: 30,
      priceShannons: ckbToShannons(30),
      priceUsd: ckbToUsd(30),
      stripeComparisonNote:
        "Stripe's $0.30 fixed fee consumes 100% of a $0.30 audio stem! Fiber routes this 3-way producer/designer/label split for < $0.0005.",
      splits: [
        {
          id: "split-nadia",
          role: "creator",
          name: "Nadia Kusuma (Producer)",
          handle: "@nadiamodular",
          percentage: 65,
          nodeRole: "creator",
        },
        {
          id: "split-bima",
          role: "collaborator",
          name: "Bima Ardi (Sound Designer)",
          handle: "@bimasynth",
          percentage: 25,
          nodeRole: "collaborator",
        },
        {
          id: "split-voidlabel",
          role: "affiliate",
          name: "Void Signal Jakarta",
          handle: "@voidsignaljkt",
          percentage: 10,
          nodeRole: "hub",
        },
      ],
      vault: wavVault.publicVault,
      vaultSecret: wavVault.secretVault,
      purchaseCount: 214,
      createdAt: now,
      featured: true,
    },
    {
      id: "sea-creator-dossier",
      slug: "sea-creator-dossier",
      title: "SEA Creator Economy 2027 — Unit Economics & Payment Rails Dossier",
      subtitle: "Data-backed research brief on why 85% of SEA creators are locked out of Stripe",
      description:
        "Complete quantitative analysis comparing Stripe, Gumroad, L1 blockchains, and Nervos CKB Fiber Network across $0.05–$2.50 digital goods tiers, cross-border FX leakage in Indonesia & ASEAN, and Pay-to-Decrypt cryptographic fair exchange. Unlocks a live inline reader + downloadable Markdown report.",
      category: "research",
      format: "single",
      coverImage: "/images/hero-vault.jpg",
      tags: ["Market Research", "ASEAN Fintech", "Unit Economics", "$0.15 Micro-Report"],
      creatorName: "Ayu Mahendra",
      creatorHandle: "@ayumahendra",
      creatorLocation: "Jakarta & Singapore",
      creatorBio: "Independent fintech researcher covering ASEAN payment rails, creator monetization, and Layer-2 settlement economics.",
      priceCkb: 15,
      priceShannons: ckbToShannons(15),
      priceUsd: ckbToUsd(15),
      stripeComparisonNote:
        "Mathematically impossible on Stripe ($0.15 < $0.30 fixed fee). Fiber enables profitable 15-cent independent research.",
      splits: [
        {
          id: "split-ayu",
          role: "creator",
          name: "Ayu Mahendra",
          handle: "@ayumahendra",
          percentage: 82,
          nodeRole: "creator",
        },
        {
          id: "split-hendra",
          role: "collaborator",
          name: "Hendra Lim (Data Editor)",
          handle: "@hendralim",
          percentage: 18,
          nodeRole: "collaborator",
        },
      ],
      vault: dossierVault.publicVault,
      vaultSecret: dossierVault.secretVault,
      purchaseCount: 318,
      createdAt: now,
      featured: true,
    },
    {
      id: "signals-below-the-grid",
      slug: "signals-below-the-grid",
      title: "Signals Below the Grid — Serialized Cyber-Noir Micro-Novel",
      subtitle: "4-chapter Jakarta thriller · Chapter 1 free, Chapters 2–4 unlock at $0.05 each!",
      description:
        "Pay-per-chapter serialized publishing unlocked by sub-cent Fiber payments. Read Chapter 1 free, then unlock Chapters 2, 3, and 4 individually for just 5 CKB ($0.05) each—every chapter is its own AES-256-GCM encrypted `.keydrop.enc` vault decrypted live in your browser with zero subscription lock-in.",
      category: "serial",
      format: "serialized",
      coverImage: "/images/hero-vault.jpg",
      tags: ["$0.05 / Chapter", "Micro-Publishing", "Cyber-Noir", "4 Chapters"],
      creatorName: "Tariq Halim",
      creatorHandle: "@tariqwrites",
      creatorLocation: "Jakarta, Indonesia",
      creatorBio: "Speculative fiction novelist pioneering zero-subscription, five-cent-per-chapter serialized publishing.",
      priceCkb: 5,
      priceShannons: ckbToShannons(5),
      priceUsd: ckbToUsd(5),
      stripeComparisonNote:
        "A $0.05 chapter has a -500% margin on Stripe ($0.30 fee floor). Fiber makes nickel-per-chapter reading effortless worldwide.",
      splits: [
        {
          id: "split-tariq",
          role: "creator",
          name: "Tariq Halim (Author)",
          handle: "@tariqwrites",
          percentage: 85,
          nodeRole: "creator",
        },
        {
          id: "split-meiling",
          role: "collaborator",
          name: "Mei-Ling Tan (Editor)",
          handle: "@meilingedits",
          percentage: 15,
          nodeRole: "collaborator",
        },
      ],
      chapters: [
        {
          id: "ch-1",
          index: 1,
          title: "Static Under Sudirman",
          subtitle: "Free Preview · Four green channels humming above the monsoon",
          wordCount: 310,
          readTimeMinutes: 2,
          isFree: true,
          priceCkb: 0,
          priceShannons: "0",
          priceUsd: 0,
          previewText: NOVEL_CHAPTER_1_FREE,
        },
        {
          id: "ch-2",
          index: 2,
          title: "The Preimage Broker",
          subtitle: "An anonymous 500 CKB Hold Invoice arrives through the Surabaya relay",
          wordCount: 340,
          readTimeMinutes: 2,
          isFree: false,
          priceCkb: 5,
          priceShannons: ckbToShannons(5),
          priceUsd: ckbToUsd(5),
          previewText:
            "Aris froze with his thumb hovering above the trackpad. A Hold Invoice meant whoever was on the other end had already locked real liquidity across the routing path...",
          vault: ch2Vault.publicVault,
          vaultSecret: ch2Vault.secretVault,
        },
        {
          id: "ch-3",
          index: 3,
          title: "Zero-Hop Escalation",
          subtitle: "Forty-one milliseconds after settle_invoice, a ghost answers from Tanjung Priok",
          wordCount: 325,
          readTimeMinutes: 2,
          isFree: false,
          priceCkb: 5,
          priceShannons: ckbToShannons(5),
          priceUsd: ckbToUsd(5),
          previewText:
            "The second Aris executed settle_invoice, the preimage tore backward across three hops at the speed of light—Surabaya to Bandung, Bandung to Jakarta...",
          vault: ch3Vault.publicVault,
          vaultSecret: ch3Vault.secretVault,
        },
        {
          id: "ch-4",
          index: 4,
          title: "Settlement at Dawn",
          subtitle: "Pier 4, a waterproof NVMe drive, and five-cent streams across the archipelago",
          wordCount: 330,
          readTimeMinutes: 2,
          isFree: false,
          priceCkb: 5,
          priceShannons: ckbToShannons(5),
          priceUsd: ckbToUsd(5),
          previewText:
            "Dawn broke over Tanjung Priok in bruised strips of violet and diesel smoke. Cargo cranes loomed out of the mist like rusted praying mantises...",
          vault: ch4Vault.publicVault,
          vaultSecret: ch4Vault.secretVault,
        },
      ],
      purchaseCount: 476,
      createdAt: now,
      featured: true,
    },
  ];

  const commissions: InternalCommission[] = [
    {
      id: "comm-album-cover",
      title: "Bespoke Analog Synth EP Cover Art (3000×3000 Master)",
      brief:
        "Need a moody dark-obsidian architectural cover plate for my upcoming 4-track modular techno EP. Funds will lock in a Fiber Hold Invoice (`payment_hash` only); creator encrypts the finished deliverable to the same hash and settles atomically upon delivery.",
      deliverableSpec: "High-res JPEG/PNG master + color grade notes encrypted as .keydrop.enc",
      category: "design",
      buyerName: "Koji Takahashi",
      buyerHandle: "@koji_modular",
      creatorName: "Raka Pradana",
      creatorHandle: "@rakapradana",
      priceCkb: 250,
      priceShannons: ckbToShannons(250),
      priceUsd: ckbToUsd(250),
      status: "open",
      rpcTrace: [],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "comm-lsp-stress-model",
      title: "Fiber LSP Channel Liquidity & Fee Stress-Test Brief",
      brief:
        "Commissioning a concise analytical brief modeling outbound/inbound liquidity balance and proportional fee optimization for a 4-hop Southeast Asia micro-publishing Fiber hub. Demonstrates instant Hold-Invoice locking AND zero-gas `cancel_invoice` refund safety.",
      deliverableSpec: "Markdown analytical report + JSON parameter matrix (.keydrop.enc)",
      category: "research",
      buyerName: "Nusantara DeFi Guild",
      buyerHandle: "@nusantaraguild",
      creatorName: "Ayu Mahendra",
      creatorHandle: "@ayumahendra",
      priceCkb: 180,
      priceShannons: ckbToShannons(180),
      priceUsd: ckbToUsd(180),
      status: "open",
      rpcTrace: [],
      createdAt: now,
      updatedAt: now,
    },
  ];

  return { drops, commissions };
}
