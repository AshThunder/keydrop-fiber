# Keydrop Local Fiber Network Infrastructure (`ckb` v0.210.0 + `fnn` v0.10.1)

Native Linux, Docker-free, reproducible 4-node **Nervos CKB Fiber Network (`fnn` v0.10.1)** multi-hop cluster backed by a real **CKB (`ckb` v0.210.0)** devnet with deployed `FundingLock`, `CommitmentLock`, and `CkbAuth` contracts.

---

## Quick Start (for Judges & Developers)

```bash
# 1. Start CKB devnet + 4 fnn v0.10.1 nodes + open & fund multi-hop channels
./scripts/fiber-local.sh start

# 2. Check node PIDs, CKB tip, pubkeys, and live channel balances
./scripts/fiber-local.sh status

# 3. Run all 4 live end-to-end Fiber Network smoke tests
./scripts/fiber-local.sh smoke-test

# Other commands:
./scripts/fiber-local.sh serve   # Start & supervise in foreground (Ctrl+C stops cleanly)
./scripts/fiber-local.sh stop    # Stop all 4 fnn nodes + CKB devnet
./scripts/fiber-local.sh reset   # Wipe infra/data and re-initialize a clean chain
./scripts/fiber-local.sh setup   # Download binaries/contracts & write configs without starting
```

> **Requirements:** Linux (`x86_64` or `aarch64`), `curl`, `tar`, `node` v20+ (tested on Node v24.21.0). Zero npm dependencies and zero Docker required. On first run, `setup` automatically downloads official portable binaries of `ckb` v0.210.0 and `fnn` v0.10.1 into `infra/bin/` (gitignored).

---

## Topology & Ports

```
  ┌──────────┐   5,000 / 1,000 CKB   ┌──────────┐   5,000 / 5,000 CKB   ┌──────────┐   5,000 / 1,000 CKB   ┌──────────────┐
  │  buyer   │◄─────────────────────►│   hub    │◄─────────────────────►│ creator  │◄─────────────────────►│ collaborator │
  │ RPC 8227 │                       │ RPC 8228 │                       │ RPC 8229 │                       │   RPC 8230   │
  │ P2P 8237 │                       │ P2P 8238 │                       │ P2P 8239 │                       │   P2P 8240   │
  └──────────┘                       └──────────┘                       └──────────┘                       └──────────────┘
       └───────────────────────────────────── All 4 nodes settle on CKB Devnet (RPC 8114) ────────────────────────────────┘
```

| Service / Node | Role | JSON-RPC URL | P2P Port | Pre-funded Devnet CKB | Lock Arg (`secp256k1_blake160_sighash_all`) |
|---|---|---|---|---|---|
| `ckb` | CKB v0.210.0 Devnet + Indexer | `http://127.0.0.1:8114` | `8115` | 10B CKB (miner) | `0xc8328aabcd9b9e8e64fbc566c4385c3bdeb219d7` |
| `buyer` | Keydrop customer node | `http://127.0.0.1:8227` | `8237` | 500,000 CKB (5×100k) | `0x06a7d350e041eee09eeea7cb20fc1e6c7001da14` |
| `hub` | LSP routing node (0.1% fee) | `http://127.0.0.1:8228` | `8238` | 600,000 CKB (6×100k) | `0x7560004cdc269d7cdca29fd67205d9235d2c9b27` |
| `creator` | Storefront & commission seller | `http://127.0.0.1:8229` | `8239` | 500,000 CKB (5×100k) | `0x639b4a957ef467ddf92a2dcb53e94b3aa61b2382` |
| `collaborator` | Co-creator / royalty split payee | `http://127.0.0.1:8230` | `8240` | 500,000 CKB (5×100k) | `0x470dcdc5e44064909650113a274b3b36aecb6dc7` |

- `buyer` intentionally has **only one channel** (`buyer <-> hub`) so every `buyer -> creator` purchase and Hold Invoice **must** traverse `hub` as a real multi-hop HTLC route (with real 0.1% hub forwarding fee: `tlc_fee_proportional_millionths: 1000`).
- Note that Fiber reserves 100 CKB per side on channel open (`open_channel` 5,000 CKB / `accept_channel` 1,000 CKB => 4,900 CKB / 900 CKB immediately spendable).
- Balanced liquidity (`hub <-> creator` 4,900/4,900 CKB and `creator <-> collaborator` 4,900/900 CKB) supports dozens of consecutive purchases, royalty splits, and commission escrows without rebalancing.

---

## Devnet Genesis & Fiber Contracts

`infra/config/dev.toml` deploys the official `nervosnetwork/fiber` (`v0.10.1`) devnet RISC-V contracts in genesis transaction `#0` outputs `5..9`:

| Output Index | Contract File (`infra/contracts/`) | Fiber Role |
|---|---|---|
| `5` | `auth` | `CkbAuth` cell dep |
| `6` | `funding-lock` | `FundingLock` channel funding lock script |
| `7` | `commitment-lock` | `CommitmentLock` HTLC/commitment lock script |
| `8` | `simple_udt` | `SimpleUDT` script |
| `9` | `xudt_rce` | `XUDT` script |

Both `ckb` (`ckb.toml` -> `chain.spec`) and all 4 `fnn` nodes (`config.yml` -> `fiber.chain`) point to the exact same `infra/config/dev.toml`. When `fnn` v0.10.1 loads a non-mainnet/non-testnet `dev.toml`, `ContractsContext::try_new` automatically binds outputs `5..8` to `CkbAuth`, `FundingLock`, `CommitmentLock`, and `SimpleUDT` with `hash_type: Data2`.

---

## Empirically Verified `fnn` v0.10.1 JSON-RPC Specification

Every detail below was tested directly against the live `fnn Fiber v0.10.1 (d9b6bbd 2026-11-14)` portable Linux binary.

### 1. Encoding Rules (Strict)

| Field / Concept | Required Format in `fnn` v0.10.1 | What Fails |
|---|---|---|
| `currency` (devnet) | `"Fibd"` (`"Fibt"` testnet, `"Fibb"` mainnet) | Wrong network currency rejected |
| `hash_algorithm` | `"sha256"` or `"ckb_hash"` (lowercase) | `"Sha256"` fails with `-32602 unknown variant` |
| Integer params (`u128`/`u64`) | `0x`-prefixed hex strings (`"0x1dcd6500"`, `"0xe10"`) | Decimal strings (`"500000000"`) fail with `-32602 uint hex string does not start with 0x` |
| 32-byte hashes (`Hash256`) | `0x`-prefixed 64-hex-char string | Wrong byte length rejected |
| Channel state (`list_channels`) | Object `{ "state_name": "ChannelReady" }` | Do not assume a flat string `"CHANNEL_READY"` |
| `1 CKB` in shannons | `100_000_000` (`0x5f5e100`) | — |

### 2. Standard Pay-to-Decrypt Invoice & Multi-Hop Payment

**Create invoice bound to AES-256-GCM encryption key `P` (`creator` `:8229`):**
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "new_invoice",
  "params": [{
    "amount": "0x59682f00",
    "currency": "Fibd",
    "description": "Keydrop drop purchase",
    "expiry": "0xe10",
    "payment_preimage": "0x<32-byte-hex-P>",
    "hash_algorithm": "sha256"
  }]
}
```
Response includes `invoice_address` (`fibd...`) and `invoice.data.payment_hash` (`0x<SHA256(P)>`).

**Send payment (`buyer` `:8227`):**
```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "method": "send_payment",
  "params": [{ "invoice": "fibd..." }]
}
```
`send_payment` returns immediately with `"status": "Created"`. Poll `get_payment`:
```json
{
  "jsonrpc": "2.0",
  "id": 3,
  "method": "get_payment",
  "params": [{ "payment_hash": "0x<SHA256(P)>" }]
}
```
Settled response:
```json
{
  "payment_hash": "0x...",
  "payment_preimage": "0x<32-byte-hex-P>",
  "status": "Success",
  "created_at": "0x...",
  "last_updated_at": "0x...",
  "failed_error": null,
  "fee": "0x16e360",
  "custom_records": null
}
```

> **Release Binary Note (`routers` field):** In official release builds of `fnn` v0.10.1 (`crates/fiber-lib/src/rpc/payment.rs`), the `routers` field on `GetPaymentCommandResult` is gated behind `#[cfg(debug_assertions)]` and omitted from JSON responses. To obtain explicit hop pubkeys, `channel_outpoint`s, and per-hop forwarded amounts on release binaries, call `build_router`:
> ```json
> {
>   "jsonrpc": "2.0",
>   "id": 4,
>   "method": "build_router",
>   "params": [{
>     "amount": "0x59682f00",
>     "hops_info": [
>       { "pubkey": "<hub_pubkey>" },
>       { "pubkey": "<creator_pubkey>" }
>     ]
>   }]
> }
> ```
> Returns `{ "router_hops": [{ "target", "channel_outpoint", "amount_received", "incoming_tlc_expiry" }, ...] }`. Multi-hop routing is also directly proven by `fee > 0` (0.1% hub forwarding fee) and atomic channel balance updates across `buyer <-> hub` and `hub <-> creator`.

### 3. Hold Invoice Escrow Lifecycle (Custom Commissions)

1. **Create Hold Invoice (`creator` `:8229`):** call `new_invoice` with `"payment_hash": "0x<SHA256(P)>"` and **omit** `payment_preimage`. Status starts `"Open"`.
2. **Lock Buyer HTLC (`buyer` `:8227`):** call `send_payment({ invoice })`. Buyer's `get_payment` stays `"Inflight"` with `"payment_preimage": null`; creator's `get_invoice` transitions to `"Received"`.
3. **Atomic Delivery & Settlement (`creator` `:8229`):** after encrypting the deliverable with `P`, call:
   ```json
   {
     "jsonrpc": "2.0",
     "id": 5,
     "method": "settle_invoice",
     "params": [{
       "payment_hash": "0x<SHA256(P)>",
       "payment_preimage": "0x<32-byte-hex-P>"
     }]
   }
   ```
   Returns `null`. Within ~100 ms, creator's `get_invoice` reaches `"Paid"` and buyer's `get_payment` reaches `"Success"` with `"payment_preimage": "0x<P>"`.
4. **Instant Zero-Fee Refund (`creator` `:8229`):** calling `cancel_invoice([{ "payment_hash": "0x..." }])` works on **both** `"Open"` and `"Received"` (HTLC-locked) hold invoices! Creator receives `"status": "Cancelled"`, and buyer's `get_payment` immediately transitions to `"status": "Failed"`, `"failed_error": "InvoiceCancelled"`, `"fee": "0x0"`.

---

## Directory Layout

```
infra/
├── .gitignore                # Ignores bin/, data/, *.log, *.pid
├── README.md                 # This document
├── config/
│   ├── dev.toml              # Shared CKB devnet spec (Fiber contracts + pre-funded node cells)
│   └── fnn.example.yml       # Reference fnn v0.10.1 config (devnet & testnet scripts)
├── contracts/                # Official Fiber v0.10.1 devnet RISC-V contracts (~344 KB)
├── bin/                      # [gitignored] Portable ckb v0.210.0 & fnn v0.10.1 binaries
└── data/                     # [gitignored] Runtime CKB chain, 4 fnn stores, logs/, pids/

scripts/
├── fiber-local.sh            # Cluster lifecycle CLI (setup|start|serve|stop|status|reset|smoke-test)
├── bootstrap-channels.mjs    # Idempotent peer connect, channel open/accept, block mining & gossip wait
└── smoke-test-fiber.mjs      # Zero-dep Node 24 ESM verification of all 4 live Fiber flows
```
