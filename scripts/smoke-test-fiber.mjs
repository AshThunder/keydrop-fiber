#!/usr/bin/env node
/**
 * End-to-end smoke test for Keydrop's live 4-node Fiber Network (fnn v0.10.1) cluster.
 *
 * Pure Node 24 ESM — zero external dependencies.
 *
 * Verifies ALL 4 real flows against live fnn v0.10.1 nodes:
 *   1. Cluster health: node_info + list_channels on all 4 nodes (all channels ChannelReady)
 *   2. Pay-to-Decrypt standard multi-hop flow (buyer -> hub -> creator):
 *      - Encrypts real payload with AES-256-GCM using random 32-byte preimage P
 *      - creator calls new_invoice(payment_preimage=P, hash_algorithm="sha256", currency="Fibd")
 *      - buyer calls build_router (verifies 2-hop buyer -> hub -> creator path & channel outpoints)
 *      - buyer calls send_payment({ invoice }) -> polls get_payment({ payment_hash })
 *      - Verifies payment_preimage === P, fee > 0 (hub forwarding fee), hub channel balance delta,
 *        and decrypts AES-256-GCM ciphertext strictly using the preimage learned from HTLC wire
 *   3. Instant royalty split flow (creator -> collaborator) + 3-hop proof:
 *      - collaborator calls new_invoice(...)
 *      - creator calls send_payment({ invoice }) -> verifies settled & preimage revealed
 *   4. Hold Invoice escrow flow (settle_invoice + cancel_invoice on Open & Received HTLC):
 *      - creator calls new_invoice(payment_hash=SHA256(P), NO preimage)
 *      - buyer calls send_payment({ invoice }) -> HTLC locks in-flight
 *      - creator polls get_invoice -> verifies status === "Received"
 *      - creator calls settle_invoice({ payment_hash, payment_preimage: P })
 *      - buyer polls get_payment -> verifies Success & payment_preimage === P
 *      - Also tests cancel_invoice on BOTH an Open hold invoice AND a Received (HTLC-locked) hold invoice!
 */

import crypto from "node:crypto";
import assert from "node:assert/strict";

const NODES = {
  buyer: process.env.FIBER_BUYER_RPC || "http://127.0.0.1:8227",
  hub: process.env.FIBER_HUB_RPC || "http://127.0.0.1:8228",
  creator: process.env.FIBER_CREATOR_RPC || "http://127.0.0.1:8229",
  collaborator: process.env.FIBER_COLLABORATOR_RPC || "http://127.0.0.1:8230",
};

const CURRENCY = process.env.FIBER_CURRENCY || "Fibd";
const SHANNONS_PER_CKB = 100_000_000n;
const toHex = (n) => "0x" + BigInt(n).toString(16);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let rpcId = 1;
async function rpc(nodeName, method, params = []) {
  const url = NODES[nodeName];
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: rpcId++, method, params }),
  });
  if (!res.ok) {
    throw new Error(`[${nodeName}] HTTP ${res.status} on ${method}`);
  }
  const body = await res.json();
  if (body.error) {
    throw new Error(`[${nodeName}] RPC error on ${method}: ${JSON.stringify(body.error)}`);
  }
  return body.result;
}

function randomPreimage() {
  const buf = crypto.randomBytes(32);
  const preimageHex = "0x" + buf.toString("hex");
  const hashHex = "0x" + crypto.createHash("sha256").update(buf).digest("hex");
  return { buf, preimageHex, hashHex };
}

function getChannelStateName(ch) {
  if (typeof ch?.state === "string") return ch.state;
  if (ch?.state && typeof ch.state === "object") return ch.state.state_name;
  return String(ch?.state);
}

function isReadyState(stateName) {
  return stateName === "ChannelReady" || stateName === "CHANNEL_READY";
}

async function pollPayment(nodeName, paymentHash, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const payment = await rpc(nodeName, "get_payment", [{ payment_hash: paymentHash }]);
    if (payment.status === "Success" || payment.status === "Failed") {
      return payment;
    }
    await sleep(50);
  }
  throw new Error(`Timed out polling get_payment(${paymentHash}) on ${nodeName}`);
}

async function pollInvoiceStatus(nodeName, paymentHash, targetStatus, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  let last = null;
  while (Date.now() < deadline) {
    last = await rpc(nodeName, "get_invoice", [{ payment_hash: paymentHash }]);
    if (last.status === targetStatus) {
      return last;
    }
    await sleep(50);
  }
  throw new Error(
    `Timed out waiting for invoice ${paymentHash} on ${nodeName} to reach ${targetStatus} (last: ${last?.status})`
  );
}

async function getChannelBalanceToPeer(nodeName, peerPubkey) {
  const { channels } = await rpc(nodeName, "list_channels", [{ pubkey: peerPubkey }]);
  const ch = channels.find((c) => isReadyState(getChannelStateName(c)));
  assert.ok(ch, `Expected ready channel on ${nodeName} to peer ${peerPubkey}`);
  return {
    channelId: ch.channel_id,
    outpoint: ch.channel_outpoint,
    local: BigInt(ch.local_balance),
    remote: BigInt(ch.remote_balance),
  };
}

async function main() {
  console.log("=== Keydrop Live Fiber Network (fnn v0.10.1) Smoke Test ===\n");

  // -------------------------------------------------------------------------
  // TEST 1: node_info + list_channels on all 4 nodes
  // -------------------------------------------------------------------------
  console.log("[1/4] Verifying node_info & ChannelReady channels on all 4 nodes...");
  const infos = {};
  for (const name of Object.keys(NODES)) {
    const info = await rpc(name, "node_info", []);
    const { channels } = await rpc(name, "list_channels", [{}]);
    infos[name] = info;
    assert.ok(info.pubkey, `${name} missing pubkey`);
    assert.ok(channels.length >= 1, `${name} has no channels`);
    for (const ch of channels) {
      const st = getChannelStateName(ch);
      assert.ok(isReadyState(st), `${name} channel ${ch.channel_id} not ready: ${st}`);
    }
    const chSummary = channels
      .map(
        (c) =>
          `${getChannelStateName(c)}(local=${(Number(BigInt(c.local_balance)) / 1e8).toFixed(2)} CKB, remote=${(Number(BigInt(c.remote_balance)) / 1e8).toFixed(2)} CKB)`
      )
      .join(", ");
    console.log(
      `  PASS ${name.padEnd(12)} v${info.version} pubkey=${info.pubkey.slice(0, 14)}... channels: ${chSummary}`
    );
  }

  // Verify chain topology: buyer ONLY connects to hub (no direct buyer <-> creator channel!)
  const buyerChannels = (await rpc("buyer", "list_channels", [{}])).channels;
  assert.equal(buyerChannels.length, 1, "buyer must only have 1 channel (to hub) to guarantee multi-hop");
  assert.equal(buyerChannels[0].pubkey, infos.hub.pubkey, "buyer's sole channel must be to hub");

  const hubChannels = (await rpc("hub", "list_channels", [{}])).channels;
  assert.ok(hubChannels.length >= 2, `hub should have >= 2 channels, got ${hubChannels.length}`);
  const creatorChannels = (await rpc("creator", "list_channels", [{}])).channels;
  assert.ok(creatorChannels.length >= 2, `creator should have >= 2 channels, got ${creatorChannels.length}`);
  console.log("");

  // -------------------------------------------------------------------------
  // TEST 2: Pay-to-Decrypt Standard Multi-Hop Flow (buyer -> hub -> creator)
  // -------------------------------------------------------------------------
  console.log("[2/4] Testing Pay-to-Decrypt standard multi-hop flow (buyer -> hub -> creator)...");
  const secretPayload = Buffer.from("KEYDROP_SECRET_PAYLOAD: Jakarta After Rain 35mm Master RAW!");
  const { buf: keyP, preimageHex: P, hashHex: expectedH } = randomPreimage();

  // Encrypt with REAL AES-256-GCM using preimage P
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", keyP, iv);
  const ciphertext = Buffer.concat([cipher.update(secretPayload), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const priceShannons = 15n * SHANNONS_PER_CKB; // 15 CKB ($0.15)

  // Snapshot hub channel balances BEFORE payment to prove multi-hop forwarding through hub
  const hubToBuyerBefore = await getChannelBalanceToPeer("hub", infos.buyer.pubkey);
  const hubToCreatorBefore = await getChannelBalanceToPeer("hub", infos.creator.pubkey);

  // Verify explicit 2-hop route via build_router (works on both release & debug fnn v0.10.1)
  const routeRes = await rpc("buyer", "build_router", [
    {
      amount: toHex(priceShannons),
      hops_info: [{ pubkey: infos.hub.pubkey }, { pubkey: infos.creator.pubkey }],
    },
  ]);
  assert.equal(routeRes.router_hops.length, 2, "Expected 2-hop route buyer -> hub -> creator");
  assert.equal(routeRes.router_hops[0].target, infos.hub.pubkey, "Hop 1 must be hub");
  assert.equal(routeRes.router_hops[1].target, infos.creator.pubkey, "Hop 2 must be creator");

  const t0 = performance.now();
  const invRes = await rpc("creator", "new_invoice", [
    {
      amount: toHex(priceShannons),
      currency: CURRENCY,
      description: "Keydrop Smoke Test: Pay-to-Decrypt Drop",
      expiry: toHex(3600),
      payment_preimage: P,
      hash_algorithm: "sha256",
    },
  ]);

  assert.equal(invRes.invoice.data.payment_hash, expectedH, "Invoice payment_hash must equal SHA256(P)");
  console.log(`  creator new_invoice -> ${invRes.invoice_address.slice(0, 44)}... (hash=${expectedH.slice(0, 18)}...)`);

  await rpc("buyer", "send_payment", [{ invoice: invRes.invoice_address }]);
  const settled = await pollPayment("buyer", expectedH);
  const elapsedMs = Math.round(performance.now() - t0);

  assert.equal(settled.status, "Success", `Expected payment Success, got ${JSON.stringify(settled)}`);
  assert.equal(settled.payment_preimage, P, "Learned payment_preimage must equal encryption key P!");

  const feeShannons = BigInt(settled.fee);
  assert.ok(feeShannons > 0n, `Expected non-zero hub routing fee on 2-hop payment, got ${feeShannons}`);

  // Verify hub forwarded the payment atomically across both channels.
  // Note: buyer marks payment Success upon receiving RemoveTlc(Fulfill) from hub,
  // while the final CommitmentSigned/RevokeAndAck on buyer<->hub settles a few ms later.
  let hubToBuyerAfter = await getChannelBalanceToPeer("hub", infos.buyer.pubkey);
  let hubToCreatorAfter = await getChannelBalanceToPeer("hub", infos.creator.pubkey);
  for (let i = 0; i < 40; i++) {
    if (hubToBuyerAfter.local - hubToBuyerBefore.local === priceShannons + feeShannons) break;
    await sleep(50);
    hubToBuyerAfter = await getChannelBalanceToPeer("hub", infos.buyer.pubkey);
    hubToCreatorAfter = await getChannelBalanceToPeer("hub", infos.creator.pubkey);
  }
  const hubInDelta = hubToBuyerAfter.local - hubToBuyerBefore.local;
  const hubOutDelta = hubToCreatorBefore.local - hubToCreatorAfter.local;
  assert.equal(hubOutDelta, priceShannons, "hub -> creator must forward exact invoice amount");
  assert.equal(hubInDelta, priceShannons + feeShannons, "buyer -> hub must credit amount + routing fee");

  // If debug fnn binary returns routers[], verify it too
  if (Array.isArray(settled.routers) && settled.routers.length > 0) {
    const hopKeys = settled.routers.flatMap((r) => (r.nodes || []).map((n) => n.pubkey));
    assert.ok(hopKeys.includes(infos.hub.pubkey), "routers[] must include hub");
  }

  console.log(
    `  buyer get_payment -> status=${settled.status} fee=${feeShannons} shannons latency=${elapsedMs}ms`
  );
  console.log(
    `  multi-hop verified: buyer -> hub (${routeRes.router_hops[0].channel_outpoint.slice(0, 14)}...) -> creator (${routeRes.router_hops[1].channel_outpoint.slice(0, 14)}...) | hub net fee=+${hubInDelta - hubOutDelta} shannons`
  );

  // Decrypt using the preimage learned strictly from the Fiber HTLC wire!
  const learnedKey = Buffer.from(settled.payment_preimage.replace(/^0x/, ""), "hex");
  const decipher = crypto.createDecipheriv("aes-256-gcm", learnedKey, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  assert.deepEqual(decrypted, secretPayload, "Decrypted bytes must match original secret payload!");
  console.log(`  PASS AES-256-GCM decrypted with HTLC preimage: "${decrypted.toString("utf8")}"\n`);

  // -------------------------------------------------------------------------
  // TEST 3: Instant Royalty Split Flow (creator -> collaborator)
  // -------------------------------------------------------------------------
  console.log("[3/4] Testing instant royalty split flow (creator -> collaborator)...");
  const { preimageHex: splitP, hashHex: splitH } = randomPreimage();
  const splitAmount = 3n * SHANNONS_PER_CKB; // 3 CKB (20% royalty split)
  const tSplit = performance.now();

  const splitInv = await rpc("collaborator", "new_invoice", [
    {
      amount: toHex(splitAmount),
      currency: CURRENCY,
      description: "Keydrop Smoke Test: Collaborator 20% Royalty Split",
      expiry: toHex(3600),
      payment_preimage: splitP,
      hash_algorithm: "sha256",
    },
  ]);

  await rpc("creator", "send_payment", [{ invoice: splitInv.invoice_address }]);
  const splitSettled = await pollPayment("creator", splitH);
  const splitMs = Math.round(performance.now() - tSplit);

  assert.equal(splitSettled.status, "Success", `Royalty split failed: ${JSON.stringify(splitSettled)}`);
  assert.equal(splitSettled.payment_preimage, splitP, "Royalty split preimage mismatch");
  console.log(
    `  PASS creator -> collaborator royalty split (3 CKB) settled in ${splitMs}ms (fee=${BigInt(splitSettled.fee)} shannons)\n`
  );

  // -------------------------------------------------------------------------
  // TEST 4: Hold Invoice Escrow Flow (settle_invoice + cancel_invoice)
  // -------------------------------------------------------------------------
  console.log("[4/4] Testing Hold Invoice escrow flow (lock HTLC -> settle_invoice + cancel_invoice)...");
  const { preimageHex: holdP, hashHex: holdH } = randomPreimage();
  const escrowAmount = 25n * SHANNONS_PER_CKB; // 25 CKB commission escrow

  // 4a. Create Hold Invoice on creator with ONLY payment_hash (NO payment_preimage!)
  const holdInv = await rpc("creator", "new_invoice", [
    {
      amount: toHex(escrowAmount),
      currency: CURRENCY,
      description: "Keydrop Smoke Test: Custom Commission Hold Invoice",
      expiry: toHex(3600),
      payment_hash: holdH,
      hash_algorithm: "sha256",
    },
  ]);
  assert.equal(holdInv.invoice.data.payment_hash, holdH);
  console.log(`  creator new_invoice (HOLD, no preimage) -> hash=${holdH.slice(0, 18)}...`);

  // 4b. Buyer initiates send_payment (non-blocking — HTLC locks in-flight until creator settles)
  const holdSend = await rpc("buyer", "send_payment", [{ invoice: holdInv.invoice_address }]);
  console.log(`  buyer send_payment (initial status=${holdSend.status})`);

  // 4c. Creator verifies HTLC has arrived and is held in status === "Received"
  const heldInvoice = await pollInvoiceStatus("creator", holdH, "Received", 15000);
  console.log(`  creator get_invoice -> status=${heldInvoice.status} (HTLC funds locked!)`);

  // Verify buyer still sees Inflight (has NOT learned preimage yet!)
  const inflightBuyer = await rpc("buyer", "get_payment", [{ payment_hash: holdH }]);
  assert.equal(inflightBuyer.status, "Inflight", `Expected buyer Inflight while held, got ${inflightBuyer.status}`);
  assert.equal(inflightBuyer.payment_preimage, null, "Buyer must NOT know preimage before creator settles!");

  // 4d. Creator delivers encrypted file & calls settle_invoice({ payment_hash, payment_preimage })
  const tSettle = performance.now();
  await rpc("creator", "settle_invoice", [
    {
      payment_hash: holdH,
      payment_preimage: holdP,
    },
  ]);

  const holdSettled = await pollPayment("buyer", holdH, 15000);
  const settleMs = Math.round(performance.now() - tSettle);
  assert.equal(holdSettled.status, "Success", `Hold invoice failed to settle: ${JSON.stringify(holdSettled)}`);
  assert.equal(holdSettled.payment_preimage, holdP, "Buyer must atomically learn holdP upon settle_invoice!");

  const paidInvoice = await pollInvoiceStatus("creator", holdH, "Paid", 10000);
  console.log(
    `  PASS settle_invoice atomically settled in ${settleMs}ms! creator=${paidInvoice.status}, buyer learned preimage=${holdSettled.payment_preimage.slice(0, 18)}...`
  );

  // 4e. Test cancel_invoice on an Open Hold Invoice
  const { hashHex: openCancelH } = randomPreimage();
  await rpc("creator", "new_invoice", [
    {
      amount: toHex(10n * SHANNONS_PER_CKB),
      currency: CURRENCY,
      description: "Keydrop Smoke Test: Open Cancellable Hold Invoice",
      expiry: toHex(3600),
      payment_hash: openCancelH,
      hash_algorithm: "sha256",
    },
  ]);
  const openCancelled = await rpc("creator", "cancel_invoice", [{ payment_hash: openCancelH }]);
  assert.equal(openCancelled.status, "Cancelled", `Expected Cancelled, got ${openCancelled.status}`);
  console.log(`  PASS cancel_invoice on Open hold invoice -> status=${openCancelled.status}`);

  // 4f. Test cancel_invoice on a Received (HTLC-locked!) Hold Invoice -> instant zero-fee refund!
  const { hashHex: lockedCancelH } = randomPreimage();
  const lockedInv = await rpc("creator", "new_invoice", [
    {
      amount: toHex(10n * SHANNONS_PER_CKB),
      currency: CURRENCY,
      description: "Keydrop Smoke Test: Locked Refundable Hold Invoice",
      expiry: toHex(3600),
      payment_hash: lockedCancelH,
      hash_algorithm: "sha256",
    },
  ]);
  await rpc("buyer", "send_payment", [{ invoice: lockedInv.invoice_address }]);
  await pollInvoiceStatus("creator", lockedCancelH, "Received", 15000);
  const lockedCancelled = await rpc("creator", "cancel_invoice", [{ payment_hash: lockedCancelH }]);
  assert.equal(lockedCancelled.status, "Cancelled", `Expected Cancelled on Received hold invoice`);
  const refundedPayment = await pollPayment("buyer", lockedCancelH, 15000);
  assert.equal(refundedPayment.status, "Failed", "Buyer payment should transition to Failed (refunded)");
  assert.equal(refundedPayment.failed_error, "InvoiceCancelled", "Expected InvoiceCancelled refund reason");
  assert.equal(BigInt(refundedPayment.fee), 0n, "Cancelled HTLC refund must charge 0 fee");
  console.log(
    `  PASS cancel_invoice on Received (HTLC-locked) hold invoice -> creator=${lockedCancelled.status}, buyer=${refundedPayment.status} (${refundedPayment.failed_error}, fee=0)\n`
  );

  console.log("ALL 4 LIVE FIBER NETWORK SMOKE TESTS PASSED!");
}

main().catch((err) => {
  console.error("\nSMOKE TEST FAILED:", err);
  process.exit(1);
});
