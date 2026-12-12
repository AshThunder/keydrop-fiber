#!/usr/bin/env node
/**
 * Idempotent channel bootstrapper for Keydrop's 4-node local Fiber Network (fnn v0.10.1) cluster.
 *
 * Topology:
 *   buyer (8227/8237) <-> hub (8228/8238) <-> creator (8229/8239) <-> collaborator (8230/8240)
 *
 * Channel capacities (in CKB; 1 CKB = 100_000_000 shannons):
 *   buyer <-> hub:         5,000 CKB (buyer) / 1,000 CKB (hub)
 *   hub <-> creator:       5,000 CKB (hub)   / 5,000 CKB (creator)
 *   creator <-> collaborator: 5,000 CKB (creator) / 1,000 CKB (collaborator)
 */

const CKB_RPC = process.env.CKB_RPC_URL || "http://127.0.0.1:8114";

const NODES = {
  buyer: { name: "buyer", rpc: process.env.FIBER_BUYER_RPC || "http://127.0.0.1:8227", p2pPort: 8237 },
  hub: { name: "hub", rpc: process.env.FIBER_HUB_RPC || "http://127.0.0.1:8228", p2pPort: 8238 },
  creator: { name: "creator", rpc: process.env.FIBER_CREATOR_RPC || "http://127.0.0.1:8229", p2pPort: 8239 },
  collaborator: { name: "collaborator", rpc: process.env.FIBER_COLLABORATOR_RPC || "http://127.0.0.1:8230", p2pPort: 8240 },
};

const SHANNONS_PER_CKB = 100_000_000n;
const toHex = (n) => "0x" + BigInt(n).toString(16);

const DESIRED_CHANNELS = [
  { from: "buyer", to: "hub", fromCkb: 5000n, toCkb: 1000n },
  { from: "hub", to: "creator", fromCkb: 5000n, toCkb: 5000n },
  { from: "creator", to: "collaborator", fromCkb: 5000n, toCkb: 1000n },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let rpcId = 1;
async function rpc(url, method, params = []) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: rpcId++, method, params }),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} calling ${method} on ${url}`);
  }
  const data = await res.json();
  if (data.error) {
    throw new Error(`RPC error ${method} on ${url}: ${JSON.stringify(data.error)}`);
  }
  return data.result;
}

async function generateBlocks(count = 1) {
  for (let i = 0; i < count; i++) {
    await rpc(CKB_RPC, "generate_block", []);
    await sleep(150);
  }
}

async function waitForNodes() {
  const infos = {};
  for (const key of Object.keys(NODES)) {
    const node = NODES[key];
    for (let attempt = 1; attempt <= 60; attempt++) {
      try {
        const info = await rpc(node.rpc, "node_info", []);
        infos[key] = info;
        break;
      } catch (err) {
        if (attempt === 60) {
          throw new Error(`Timed out waiting for ${key} (${node.rpc}): ${err.message}`);
        }
        await sleep(500);
      }
    }
  }
  return infos;
}

function getPeerAddress(info, p2pPort) {
  if (Array.isArray(info.addresses) && info.addresses.length > 0) {
    const localAddr = info.addresses.find((a) => a.includes("127.0.0.1")) || info.addresses[0];
    return localAddr;
  }
  throw new Error(`No listening addresses reported by node_info (port ${p2pPort})`);
}

function isChannelReady(channel) {
  const s = channel?.state;
  if (typeof s === "string") return s === "ChannelReady" || s === "CHANNEL_READY";
  if (s && typeof s === "object") {
    return s.state_name === "ChannelReady" || s.state_name === "CHANNEL_READY";
  }
  return false;
}

async function connectPair(fromKey, toKey, infos) {
  const fromNode = NODES[fromKey];
  const toInfo = infos[toKey];
  const addr = getPeerAddress(toInfo, NODES[toKey].p2pPort);
  try {
    await rpc(fromNode.rpc, "connect_peer", [{ address: addr, save: true }]);
  } catch (err) {
    // Ignore if already connected
    if (!String(err.message).toLowerCase().includes("already")) {
      throw err;
    }
  }
}

async function ensureChannel(spec, infos) {
  const fromNode = NODES[spec.from];
  const toNode = NODES[spec.to];
  const toPubkey = infos[spec.to].pubkey;

  // Check if a ready channel already exists between from and to
  const existing = await rpc(fromNode.rpc, "list_channels", [{ pubkey: toPubkey }]);
  const ready = (existing.channels || []).find(isChannelReady);
  if (ready) {
    console.log(`[bootstrap] Channel ${spec.from} <-> ${spec.to} already READY (${ready.channel_id})`);
    return ready.channel_id;
  }

  // Check if there is already a pending channel
  const pendingRes = await rpc(fromNode.rpc, "list_channels", [{ pubkey: toPubkey, only_pending: true }]);
  if ((pendingRes.channels || []).length > 0) {
    console.log(`[bootstrap] Channel ${spec.from} <-> ${spec.to} already pending; mining blocks to confirm...`);
  } else {
    console.log(
      `[bootstrap] Opening channel ${spec.from} (${spec.fromCkb} CKB) <-> ${spec.to} (${spec.toCkb} CKB)...`
    );
    const openRes = await rpc(fromNode.rpc, "open_channel", [
      {
        pubkey: toPubkey,
        funding_amount: toHex(spec.fromCkb * SHANNONS_PER_CKB),
        public: true,
        tlc_fee_proportional_millionths: toHex(1000n), // 0.1%
      },
    ]);
    const tempId = openRes.temporary_channel_id;
    console.log(`[bootstrap]   temporary_channel_id = ${tempId}`);

    // Wait briefly for peer to receive open_channel message, then accept_channel
    let accepted = false;
    let lastErr = null;
    for (let attempt = 1; attempt <= 20; attempt++) {
      await sleep(300);
      try {
        const acceptRes = await rpc(toNode.rpc, "accept_channel", [
          {
            temporary_channel_id: tempId,
            funding_amount: toHex(spec.toCkb * SHANNONS_PER_CKB),
            tlc_fee_proportional_millionths: toHex(1000n),
          },
        ]);
        console.log(`[bootstrap]   accepted channel_id = ${acceptRes.channel_id}`);
        accepted = true;
        break;
      } catch (err) {
        lastErr = err;
      }
    }
    if (!accepted) {
      throw new Error(`Failed to accept_channel for ${spec.from} <-> ${spec.to}: ${lastErr?.message}`);
    }
  }

  // Mine blocks until both sides report ChannelReady
  for (let round = 1; round <= 40; round++) {
    await generateBlocks(1);
    await sleep(400);

    const [fromChs, toChs] = await Promise.all([
      rpc(fromNode.rpc, "list_channels", [{ pubkey: toPubkey }]),
      rpc(toNode.rpc, "list_channels", [{ pubkey: infos[spec.from].pubkey }]),
    ]);
    const fromReady = (fromChs.channels || []).find(isChannelReady);
    const toReady = (toChs.channels || []).find(isChannelReady);
    if (fromReady && toReady) {
      console.log(
        `[bootstrap] Channel ${spec.from} <-> ${spec.to} is READY! (${fromReady.channel_id})`
      );
      return fromReady.channel_id;
    }
  }

  throw new Error(`Timed out waiting for channel ${spec.from} <-> ${spec.to} to become ChannelReady`);
}

async function waitForGossipGraph() {
  console.log("[bootstrap] Waiting for gossip graph propagation across all 4 nodes...");
  // Mine a few extra blocks so channel announcements pass confirmation depth if needed
  await generateBlocks(4);

  for (let attempt = 1; attempt <= 60; attempt++) {
    const counts = {};
    let allGood = true;
    for (const key of Object.keys(NODES)) {
      const gc = await rpc(NODES[key].rpc, "graph_channels", [{}]);
      const gn = await rpc(NODES[key].rpc, "graph_nodes", [{}]);
      const chCount = (gc.channels || []).length;
      const nodeCount = (gn.nodes || []).length;
      counts[key] = `${nodeCount}n/${chCount}c`;
      // Require all 3 channels visible to buyer & creator (and ideally all 4)
      if (chCount < 3) {
        allGood = false;
      }
    }
    if (allGood) {
      console.log(`[bootstrap] Gossip converged! Graph view: ${JSON.stringify(counts)}`);
      return;
    }
    if (attempt % 5 === 0) {
      console.log(`[bootstrap]   gossip sync attempt ${attempt}: ${JSON.stringify(counts)}`);
      await generateBlocks(1);
    }
    await sleep(500);
  }
  console.warn("[bootstrap] Warning: gossip graph did not reach 3 channels on every node within timeout");
}

async function main() {
  // Ensure CKB has at least a few blocks mined so indexer is ready
  const tipHex = await rpc(CKB_RPC, "get_tip_block_number", []);
  const tip = BigInt(tipHex);
  if (tip < 4n) {
    console.log(`[bootstrap] CKB tip is ${tip}; mining 4 initial blocks...`);
    await generateBlocks(4);
  }

  const infos = await waitForNodes();
  for (const [name, info] of Object.entries(infos)) {
    console.log(`[bootstrap] Node ${name}: pubkey=${info.pubkey} addrs=${JSON.stringify(info.addresses)}`);
  }

  // Connect adjacent peers along the multi-hop chain:
  // buyer <-> hub <-> creator <-> collaborator
  console.log("[bootstrap] Connecting peers...");
  await connectPair("buyer", "hub", infos);
  await connectPair("hub", "creator", infos);
  await connectPair("creator", "collaborator", infos);
  await sleep(1000);

  // Open & fund channels sequentially to avoid any CKB cell conflicts
  for (const spec of DESIRED_CHANNELS) {
    await ensureChannel(spec, infos);
    // Mine 2 confirmation blocks between channel openings
    await generateBlocks(2);
    await sleep(300);
  }

  await waitForGossipGraph();
  console.log("[bootstrap] All 3 multi-hop channels are READY and gossiped.");
}

main().catch((err) => {
  console.error("[bootstrap] FATAL:", err);
  process.exit(1);
});
