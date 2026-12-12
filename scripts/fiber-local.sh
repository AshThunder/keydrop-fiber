#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &>/dev/null && pwd)"
ROOT_DIR="$(cd -- "$SCRIPT_DIR/.." &>/dev/null && pwd)"
INFRA_DIR="$ROOT_DIR/infra"
BIN_DIR="$INFRA_DIR/bin"
CONFIG_DIR="$INFRA_DIR/config"
CONTRACTS_DIR="$INFRA_DIR/contracts"
DATA_DIR="$INFRA_DIR/data"
CKB_DATA_DIR="$DATA_DIR/ckb"
NODES_DATA_DIR="$DATA_DIR/nodes"
LOGS_DIR="$DATA_DIR/logs"
PIDS_DIR="$DATA_DIR/pids"

CKB_VERSION="v0.210.0"
FNN_VERSION="v0.10.1"
CKB_RPC_URL="http://127.0.0.1:8114"
FIBER_KEY_PASSWORD="${FIBER_SECRET_KEY_PASSWORD:-keydrop-devnet-password}"

# Deterministic devnet keys whose secp256k1 lock_args are pre-funded in infra/config/dev.toml
declare -A NODE_RPC_PORTS=(
  [buyer]=8227
  [hub]=8228
  [creator]=8229
  [collaborator]=8230
)

declare -A NODE_P2P_PORTS=(
  [buyer]=8237
  [hub]=8238
  [creator]=8239
  [collaborator]=8240
)

declare -A NODE_KEYS=(
  [buyer]="cccd5f7e693b60447623fb71a5983f15a426938c33699b1a81d1239cfa656cd1"
  [hub]="85af6ff21ea891dbb384b771e02317427e7b66e84b4516c03d74ca4fd5ad0500"
  [creator]="d00c06bfd800d27397002dca6fb0993d5ba6399b4238b2f29ee9deb975ffffff"
  [collaborator]="63d86723e08f0f813a36ce6aa123bb2289d90680ae1e99d4de8cdb334553f24d"
)

NODE_ORDER=(buyer hub creator collaborator)

log() {
  echo "[fiber-local] $*"
}

die() {
  echo "[fiber-local] ERROR: $*" >&2
  exit 1
}

is_pid_running() {
  local pid_file="$1"
  if [[ -f "$pid_file" ]]; then
    local pid
    pid="$(cat "$pid_file" 2>/dev/null || true)"
    if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
      return 0
    fi
  fi
  return 1
}

download_binaries() {
  mkdir -p "$BIN_DIR" "$CONTRACTS_DIR"

  local arch
  arch="$(uname -m)"
  local os
  os="$(uname -s)"
  [[ "$os" == "Linux" ]] || die "Native runner currently supports Linux (detected: $os)"

  local fnn_asset ckb_asset
  case "$arch" in
    x86_64)
      fnn_asset="fnn_${FNN_VERSION}-x86_64-linux-portable.tar.gz"
      ckb_asset="ckb_${CKB_VERSION}_x86_64-unknown-linux-gnu-portable.tar.gz"
      ;;
    aarch64|arm64)
      fnn_asset="fnn_${FNN_VERSION}-aarch64-linux-portable.tar.gz"
      ckb_asset="ckb_${CKB_VERSION}_aarch64-unknown-linux-gnu.tar.gz"
      ;;
    *)
      die "Unsupported CPU architecture: $arch"
      ;;
  esac

  if [[ ! -x "$BIN_DIR/fnn" ]]; then
    log "Downloading fnn ${FNN_VERSION} (${fnn_asset})..."
    local tmp_fnn="/tmp/keydrop_fnn_${FNN_VERSION}.tar.gz"
    curl -fL "https://github.com/nervosnetwork/fiber/releases/download/${FNN_VERSION}/${fnn_asset}" -o "$tmp_fnn"
    tar -xzf "$tmp_fnn" -C "$BIN_DIR"
    rm -f "$tmp_fnn"
    chmod +x "$BIN_DIR/fnn"
  fi

  if [[ ! -x "$BIN_DIR/ckb" ]]; then
    log "Downloading ckb ${CKB_VERSION} (${ckb_asset})..."
    local tmp_ckb="/tmp/keydrop_ckb_${CKB_VERSION}.tar.gz"
    local tmp_dir="/tmp/keydrop_ckb_extract_$$"
    mkdir -p "$tmp_dir"
    curl -fL "https://github.com/nervosnetwork/ckb/releases/download/${CKB_VERSION}/${ckb_asset}" -o "$tmp_ckb"
    tar -xzf "$tmp_ckb" -C "$tmp_dir"
    find "$tmp_dir" -maxdepth 2 -type f -name "ckb" -exec mv {} "$BIN_DIR/ckb" \;
    find "$tmp_dir" -maxdepth 2 -type f -name "ckb-cli" -exec mv {} "$BIN_DIR/ckb-cli" \;
    rm -rf "$tmp_ckb" "$tmp_dir"
    chmod +x "$BIN_DIR/ckb"
    [[ -f "$BIN_DIR/ckb-cli" ]] && chmod +x "$BIN_DIR/ckb-cli"
  fi

  for contract in auth funding-lock commitment-lock simple_udt xudt_rce; do
    if [[ ! -f "$CONTRACTS_DIR/$contract" ]]; then
      log "Downloading Fiber devnet contract: $contract..."
      curl -sSfL "https://raw.githubusercontent.com/nervosnetwork/fiber/${FNN_VERSION}/tests/deploy/contracts/${contract}" \
        -o "$CONTRACTS_DIR/$contract"
    fi
  done
}

init_ckb_devnet() {
  mkdir -p "$CKB_DATA_DIR" "$LOGS_DIR" "$PIDS_DIR"

  if [[ ! -f "$CKB_DATA_DIR/ckb.toml" ]]; then
    log "Initializing CKB devnet in $CKB_DATA_DIR..."
    "$BIN_DIR/ckb" init -C "$CKB_DATA_DIR" -c dev --force \
      --ba-arg 0xc8328aabcd9b9e8e64fbc566c4385c3bdeb219d7 >/dev/null

    # Point CKB chain spec directly to our shared dev.toml (with Fiber contracts + pre-funded node cells)
    sed -i "s|spec = { file = \"specs/dev.toml\" }|spec = { file = \"${CONFIG_DIR}/dev.toml\" }|g" "$CKB_DATA_DIR/ckb.toml"

    # Enable IntegrationTest RPC module so generate_block works on devnet
    if ! grep -q '"IntegrationTest"' "$CKB_DATA_DIR/ckb.toml"; then
      sed -i 's/"Debug"/"Debug", "IntegrationTest"/g' "$CKB_DATA_DIR/ckb.toml"
    fi
  fi
}

write_node_config() {
  local name="$1"
  local rpc_port="${NODE_RPC_PORTS[$name]}"
  local p2p_port="${NODE_P2P_PORTS[$name]}"
  local key_hex="${NODE_KEYS[$name]}"
  local node_dir="$NODES_DATA_DIR/$name"

  mkdir -p "$node_dir/ckb" "$node_dir/fiber"

  # Write plaintext 64-hex key ONLY on first setup (fnn encrypts it in-place on first boot)
  if [[ ! -f "$node_dir/ckb/key" ]]; then
    printf "%s\n" "$key_hex" > "$node_dir/ckb/key"
    chmod 600 "$node_dir/ckb/key"
  fi

  cat > "$node_dir/config.yml" <<EOF
fiber:
  listening_addr: "/ip4/127.0.0.1/tcp/${p2p_port}"
  announced_addrs:
    - "/ip4/127.0.0.1/tcp/${p2p_port}"
  announced_node_name: "keydrop-${name}"
  announce_listening_addr: true
  announce_private_addr: true
  auto_announce_node: true
  chain: "${CONFIG_DIR}/dev.toml"
  auto_accept_channel_ckb_funding_amount: 0
  tlc_fee_proportional_millionths: 1000
  tlc_min_value: 0
  watchtower_check_interval_seconds: 1
  gossip_store_maintenance_interval_ms: 1000
  gossip_network_maintenance_interval_ms: 1000

rpc:
  listening_addr: "127.0.0.1:${rpc_port}"
  enabled_modules:
    - channel
    - payment
    - graph
    - info
    - invoice
    - peer
    - pubsub
    - watchtower
    - dev

ckb:
  rpc_url: "${CKB_RPC_URL}"
  tx_tracing_polling_interval_ms: 300

services:
  - fiber
  - rpc
  - ckb
EOF
}

cmd_setup() {
  download_binaries
  [[ -f "$CONFIG_DIR/dev.toml" ]] || die "Missing $CONFIG_DIR/dev.toml"
  init_ckb_devnet
  for name in "${NODE_ORDER[@]}"; do
    write_node_config "$name"
  done
  log "Setup complete:"
  log "  ckb: $("$BIN_DIR/ckb" --version)"
  log "  fnn: $("$BIN_DIR/fnn" --version)"
}

wait_for_ckb_rpc() {
  for i in $(seq 1 60); do
    if curl -sSf -X POST "$CKB_RPC_URL" \
      -H "Content-Type: application/json" \
      -d '{"jsonrpc":"2.0","id":1,"method":"get_tip_block_number","params":[]}' >/dev/null 2>&1; then
      return 0
    fi
    sleep 0.5
  done
  die "CKB RPC ($CKB_RPC_URL) failed to become ready. Check $LOGS_DIR/ckb.log"
}

wait_for_fnn_rpc() {
  local name="$1"
  local port="${NODE_RPC_PORTS[$name]}"
  local url="http://127.0.0.1:${port}"
  for i in $(seq 1 60); do
    if curl -sSf -X POST "$url" \
      -H "Content-Type: application/json" \
      -d '{"jsonrpc":"2.0","id":1,"method":"node_info","params":[]}' >/dev/null 2>&1; then
      return 0
    fi
    if ! is_pid_running "$PIDS_DIR/fnn-${name}.pid"; then
      echo "--- Tail of $LOGS_DIR/fnn-${name}.log ---" >&2
      tail -n 40 "$LOGS_DIR/fnn-${name}.log" >&2 || true
      die "fnn node '$name' exited unexpectedly during startup."
    fi
    sleep 0.5
  done
  die "fnn node '$name' RPC ($url) failed to become ready. Check $LOGS_DIR/fnn-${name}.log"
}

cmd_start() {
  if [[ ! -x "$BIN_DIR/ckb" || ! -x "$BIN_DIR/fnn" || ! -f "$CKB_DATA_DIR/ckb.toml" || ! -f "$NODES_DATA_DIR/buyer/config.yml" ]]; then
    cmd_setup
  fi

  mkdir -p "$LOGS_DIR" "$PIDS_DIR"

  # 1. Start CKB devnet with built-in indexer
  if is_pid_running "$PIDS_DIR/ckb.pid"; then
    log "CKB devnet already running (PID $(cat "$PIDS_DIR/ckb.pid"))"
  else
    log "Starting CKB devnet (RPC: $CKB_RPC_URL)..."
    nohup "$BIN_DIR/ckb" run -C "$CKB_DATA_DIR" --indexer \
      </dev/null >>"$LOGS_DIR/ckb.log" 2>&1 &
    echo $! > "$PIDS_DIR/ckb.pid"
  fi
  wait_for_ckb_rpc
  log "CKB devnet RPC is up."

  # 2. Start all 4 fnn nodes
  for name in "${NODE_ORDER[@]}"; do
    local pid_file="$PIDS_DIR/fnn-${name}.pid"
    local log_file="$LOGS_DIR/fnn-${name}.log"
    local node_dir="$NODES_DATA_DIR/$name"

    if is_pid_running "$pid_file"; then
      log "fnn '${name}' already running (PID $(cat "$pid_file"), RPC 127.0.0.1:${NODE_RPC_PORTS[$name]})"
    else
      log "Starting fnn '${name}' (RPC 127.0.0.1:${NODE_RPC_PORTS[$name]}, P2P ${NODE_P2P_PORTS[$name]})..."
      FIBER_SECRET_KEY_PASSWORD="$FIBER_KEY_PASSWORD" \
        RUST_LOG="info,fnn=info" \
        nohup "$BIN_DIR/fnn" -d "$node_dir" -c "$node_dir/config.yml" \
        </dev/null >>"$log_file" 2>&1 &
      echo $! > "$pid_file"
    fi
  done

  for name in "${NODE_ORDER[@]}"; do
    wait_for_fnn_rpc "$name"
  done
  log "All 4 fnn nodes are responding on JSON-RPC."

  # 3. Bootstrap peers + balanced multi-hop channels (idempotent)
  node "$SCRIPT_DIR/bootstrap-channels.mjs"
  log "Keydrop 4-node Fiber Network cluster is READY!"
}

stop_pid_file() {
  local label="$1"
  local pid_file="$2"
  if [[ -f "$pid_file" ]]; then
    local pid
    pid="$(cat "$pid_file" 2>/dev/null || true)"
    if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
      log "Stopping ${label} (PID ${pid})..."
      kill "$pid" 2>/dev/null || true
      for _ in $(seq 1 20); do
        if ! kill -0 "$pid" 2>/dev/null; then
          break
        fi
        sleep 0.25
      done
      if kill -0 "$pid" 2>/dev/null; then
        kill -9 "$pid" 2>/dev/null || true
      fi
    fi
    rm -f "$pid_file"
  fi
}

cmd_stop() {
  for name in "${NODE_ORDER[@]}"; do
    stop_pid_file "fnn-${name}" "$PIDS_DIR/fnn-${name}.pid"
  done
  stop_pid_file "ckb" "$PIDS_DIR/ckb.pid"
  log "All cluster processes stopped."
}

cmd_reset() {
  cmd_stop
  log "Wiping local chain and node state ($DATA_DIR)..."
  rm -rf "$DATA_DIR"
  cmd_setup
  log "Reset complete. Run '$0 start' to boot a fresh cluster."
}

cmd_status() {
  echo "=== Keydrop Local Fiber Network Cluster Status ==="
  if is_pid_running "$PIDS_DIR/ckb.pid"; then
    local tip
    tip="$(curl -sS -X POST "$CKB_RPC_URL" -H "Content-Type: application/json" \
      -d '{"jsonrpc":"2.0","id":1,"method":"get_tip_block_number","params":[]}' 2>/dev/null \
      | node -e 'const d = JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.result ? BigInt(d.result).toString() : "n/a")' 2>/dev/null || echo "unreachable")"
    echo "  ckb devnet     : RUNNING (PID $(cat "$PIDS_DIR/ckb.pid"), RPC $CKB_RPC_URL, tip=#${tip})"
  else
    echo "  ckb devnet     : STOPPED"
  fi

  for name in "${NODE_ORDER[@]}"; do
    local pid_file="$PIDS_DIR/fnn-${name}.pid"
    local rpc_port="${NODE_RPC_PORTS[$name]}"
    local p2p_port="${NODE_P2P_PORTS[$name]}"
    if is_pid_running "$pid_file"; then
      local summary
      summary="$(node -e '
        (async () => {
          const url = process.argv[1];
          const call = async (m, p=[]) => {
            const r = await fetch(url, { method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify({jsonrpc:"2.0",id:1,method:m,params:p}) });
            const j = await r.json();
            return j.result;
          };
          const info = await call("node_info");
          const chs = await call("list_channels", [{}]);
          const list = (chs.channels || []).map(c => {
            const st = typeof c.state === "string" ? c.state : (c.state?.state_name || JSON.stringify(c.state));
            const loc = (Number(BigInt(c.local_balance)) / 1e8).toFixed(2);
            const rem = (Number(BigInt(c.remote_balance)) / 1e8).toFixed(2);
            return `${st}[local=${loc} CKB, remote=${rem} CKB]`;
          });
          console.log(`pubkey=${info.pubkey.slice(0,14)}... peers=${Number(BigInt(info.peers_count))} channels=${list.join(" | ") || "none"}`);
        })().catch(e => console.log("rpc_err=" + e.message));
      ' "http://127.0.0.1:${rpc_port}")"
      printf "  %-14s : RUNNING (PID %s, RPC :%s, P2P :%s) %s\n" \
        "$name" "$(cat "$pid_file")" "$rpc_port" "$p2p_port" "$summary"
    else
      printf "  %-14s : STOPPED (RPC :%s, P2P :%s)\n" "$name" "$rpc_port" "$p2p_port"
    fi
  done
}

cmd_smoke_test() {
  node "$SCRIPT_DIR/smoke-test-fiber.mjs"
}

cmd_serve() {
  trap 'cmd_stop; exit 0' INT TERM
  cmd_start
  log "Serving cluster in foreground (Ctrl+C or SIGTERM to stop)..."
  while true; do
    sleep 5
    for pf in "$PIDS_DIR/ckb.pid" "$PIDS_DIR/fnn-buyer.pid" "$PIDS_DIR/fnn-hub.pid" "$PIDS_DIR/fnn-creator.pid" "$PIDS_DIR/fnn-collaborator.pid"; do
      if ! is_pid_running "$pf"; then
        log "Detected exited process ($(basename "$pf")); exiting serve loop."
        cmd_stop
        exit 1
      fi
    done
  done
}

usage() {
  cat <<EOF
Usage: $0 <command>

Commands:
  setup       Download ckb ${CKB_VERSION} & fnn ${FNN_VERSION} binaries + Fiber contracts, init devnet & node configs
  start       Start CKB devnet + 4 fnn nodes (buyer/hub/creator/collaborator) and bootstrap ready multi-hop channels
  serve       Run start and keep monitoring processes in the foreground (stops cleanly on SIGINT/SIGTERM)
  stop        Stop all running fnn nodes and CKB devnet
  status      Show PIDs, CKB tip, node pubkeys, and live channel balances
  reset       Stop cluster, wipe infra/data, and re-run setup
  smoke-test  Run end-to-end tests against the live 4-node cluster
EOF
}

case "${1:-}" in
  setup)      cmd_setup ;;
  start)      cmd_start ;;
  serve)      cmd_serve ;;
  stop)       cmd_stop ;;
  status)     cmd_status ;;
  reset)      cmd_reset ;;
  smoke-test) cmd_smoke_test ;;
  *)          usage; exit 1 ;;
esac
